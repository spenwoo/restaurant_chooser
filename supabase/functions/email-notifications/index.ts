import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://www.woocarestaurantchooser.fyi',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const publishableKeys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}') as Record<string, string>;
const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>;
const publishableKey = publishableKeys.default;
const secretKey = secretKeys.default;
const resendKey = (Deno.env.get('RESEND_API_KEY') || '').replace(/[^\x21-\x7e]/g, '');
const sender = 'Restaurant Chooser <notifications@woocarestaurantchooser.fyi>';
const appUrl = 'https://woocarestaurantchooser.fyi';
if (!publishableKey || !secretKey) throw new Error('Supabase publishable and secret API keys are required');
const admin = createClient(supabaseUrl, secretKey);

type Member = { user_id: string; player_name: string };
type Email = { to: string; subject: string; eyebrow?: string; title: string; body: string; detail?: string; action: string; url: string };

function html(email: Email) {
  const safe = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  return `<div style="margin:0;background:#fcfbfb;padding:32px 16px;font-family:Arial,sans-serif;color:#172b45"><div style="max-width:520px;margin:auto;border:1px solid #dce3e8;border-radius:16px;overflow:hidden;background:#fff"><div style="height:6px;background:linear-gradient(90deg,#fcfbfb 0 20%,#a3cbe5 20% 40%,#41a7ae 40% 60%,#979ea4 60% 80%,#316da0 80%)"></div><div style="padding:28px"><a href="${email.url}" style="font-size:15px;font-weight:700;letter-spacing:.2px;color:#172b45;text-decoration:none">Restaurant Chooser</a>${email.eyebrow ? `<div style="margin-top:28px;font-size:11px;font-weight:700;letter-spacing:1.6px;color:#316da0;text-transform:uppercase">${safe(email.eyebrow)}</div>` : ''}<h1 style="font-size:28px;line-height:1.15;margin:${email.eyebrow ? '10px 0 12px' : '28px 0 12px'};color:#172b45">${safe(email.title)}</h1><p style="font-size:16px;line-height:1.55;margin:0;color:#435568">${safe(email.body)}</p>${email.detail ? `<p style="font-size:14px;line-height:1.45;margin:10px 0 0;color:#6f7c87">${safe(email.detail)}</p>` : ''}<a href="${email.url}" style="display:inline-block;margin-top:24px;background:#316da0;color:#fff;text-decoration:none;padding:14px 20px;border-radius:8px;font-weight:700;font-size:15px">${safe(email.action)}</a></div></div></div>`;
}

async function send(email: Email, type: string, targetId: string, recipientId: string) {
  const reminderDay = type === 'approval_reminder' ? `:${new Date().toISOString().slice(0, 10)}` : '';
  const eventKey = `${type}:${targetId}:${recipientId}${reminderDay}`;
  const { data: existing } = await admin.from('email_notification_log').select('id').eq('event_key', eventKey).maybeSingle();
  if (existing) return;
  const { data: userResult, error: userError } = await admin.auth.admin.getUserById(recipientId);
  if (userError || !userResult.user?.email) throw new Error('Recipient email is unavailable');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: sender, to: [userResult.user.email], subject: email.subject, html: html(email), text: `${email.title}\n\n${email.body}\n\n${email.url}` }),
  });
  if (!response.ok) {
    const providerMessage = (await response.text()).slice(0, 1000);
    console.error('Email provider rejected request:', response.status, providerMessage);
    throw new Error(`Email provider returned ${response.status}: ${providerMessage}`);
  }
  const { error } = await admin.from('email_notification_log').insert({ event_key: eventKey, notification_type: type, target_id: targetId, recipient_id: recipientId });
  if (error && error.code !== '23505') throw error;
}

async function members(coupleId: string): Promise<Member[]> {
  const { data, error } = await admin.from('couple_members').select('user_id,player_name').eq('couple_id', coupleId);
  if (error) throw error;
  return data as Member[];
}

async function approvalEmail(target: { id: string; couple_id: string; name: string; cuisine?: string; neighborhood?: string; requested_by?: string; added_by?: string }, type: 'restaurant_approval' | 'removal_approval', reminder = false) {
  const senderId = type === 'restaurant_approval' ? target.added_by! : target.requested_by!;
  const recipient = (await members(target.couple_id)).find(m => m.user_id !== senderId);
  if (!recipient) return;
  const subject = reminder ? 'Reminder: approval needed' : 'Approval needed';
  await send({
    to: '', url: `${appUrl}/?view=pending`, subject,
    title: 'Approval needed',
    body: reminder ? 'A request is still waiting for your review.' : 'A request is waiting for your review.',
    action: 'Review request',
  }, reminder ? 'approval_reminder' : type, target.id, recipient.user_id);
}

async function remindOutstandingApprovals() {
  const [{ data: restaurants, error: restaurantError }, { data: removals, error: removalError }] = await Promise.all([
    admin.from('restaurants').select('id,couple_id,name,cuisine,neighborhood,added_by,created_at').eq('approved', false),
    admin.from('restaurant_removal_requests').select('id,couple_id,restaurant_name,cuisine,neighborhood,requested_by,created_at').eq('status', 'pending'),
  ]);
  if (restaurantError) throw restaurantError;
  if (removalError) throw removalError;
  const reminderCutoff = new Date(Date.now() - 3 * 86400000).toISOString();
  for (const item of restaurants || []) {
    if (item.created_at > reminderCutoff) continue;
    const recipient = (await members(item.couple_id)).find(m => m.user_id !== item.added_by);
    if (!recipient) continue;
    const { data: recent } = await admin.from('email_notification_log').select('id').in('notification_type', ['restaurant_approval', 'approval_reminder']).eq('target_id', item.id).eq('recipient_id', recipient.user_id).gte('sent_at', reminderCutoff).limit(1).maybeSingle();
    if (!recent) await approvalEmail(item, 'restaurant_approval', true);
  }
  for (const row of removals || []) {
    if (row.created_at > reminderCutoff) continue;
    const recipient = (await members(row.couple_id)).find(m => m.user_id !== row.requested_by);
    if (!recipient) continue;
    const { data: recent } = await admin.from('email_notification_log').select('id').in('notification_type', ['removal_approval', 'approval_reminder']).eq('target_id', row.id).eq('recipient_id', recipient.user_id).gte('sent_at', reminderCutoff).limit(1).maybeSingle();
    if (!recent) await approvalEmail({ ...row, name: row.restaurant_name }, 'removal_approval', true);
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization') || '';
    const isScheduled = req.headers.get('apikey') === secretKey;
    const body = await req.json();
    if (body.type === 'approval_reminders' && isScheduled) {
      await remindOutstandingApprovals();
      return Response.json({ ok: true }, { headers: corsHeaders });
    }
    if (!authHeader || isScheduled) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });
    const userClient = createClient(supabaseUrl, publishableKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });

    if (body.type === 'test_email') {
      const { data: membership, error: membershipError } = await admin.from('couple_members').select('couple_id').eq('user_id', user.id).maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) return Response.json({ error: 'Shared table not found' }, { status: 403, headers: corsHeaders });
      const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
      const { data: recentTest } = await admin.from('email_notification_log').select('id').eq('notification_type', 'test_email').eq('recipient_id', user.id).gte('sent_at', oneMinuteAgo).limit(1);
      if (recentTest?.length) return Response.json({ error: 'A test email was sent recently. Try again in a minute.' }, { status: 429, headers: corsHeaders });
      for (const recipient of await members(membership.couple_id)) {
        await send({ to: '', url: appUrl, subject: 'Restaurant Chooser email test', title: 'Email notifications are working', body: 'This is a test email for your shared Restaurant Chooser account.', action: 'Open Restaurant Chooser' }, 'test_email', String(body.id || crypto.randomUUID()), recipient.user_id);
      }
    } else if (body.type === 'restaurant_approval') {
      const { data, error } = await admin.from('restaurants').select('id,couple_id,name,cuisine,neighborhood,added_by,approved').eq('id', body.id).maybeSingle();
      if (error) throw error;
      if (!data || data.approved || data.added_by !== user.id) throw new Error('Approval request not found');
      await approvalEmail(data, 'restaurant_approval');
    } else if (body.type === 'removal_approval') {
      const { data, error } = await admin.from('restaurant_removal_requests').select('id,couple_id,restaurant_name,cuisine,neighborhood,requested_by,status').eq('id', body.id).maybeSingle();
      if (error) throw error;
      if (!data || data.status !== 'pending' || data.requested_by !== user.id) throw new Error('Removal request not found');
      await approvalEmail({ ...data, name: data.restaurant_name }, 'removal_approval');
    } else if (body.type === 'game_started') {
      const { data, error } = await admin.from('game_sessions').select('id,couple_id,started_by,starter_name,status').eq('id', body.id).maybeSingle();
      if (error) throw error;
      if (!data || data.started_by !== user.id || data.status !== 'in_progress') throw new Error('Game not found');
      for (const recipient of await members(data.couple_id)) {
        await send({ to: '', url: `${appUrl}/?view=game`, subject: 'A new game has started', title: 'Choose where to eat', body: 'A new game has started. Open it to see the five options.', action: 'Open game' }, 'game_started', data.id, recipient.user_id);
      }
    } else if (body.type === 'game_turn') {
      const { data, error } = await admin.from('game_sessions').select('id,couple_id,started_by,current_player,status,round').eq('id', body.id).maybeSingle();
      if (error) throw error;
      if (!data || data.status !== 'in_progress') throw new Error('Game not found');
      const allMembers = await members(data.couple_id);
      if (!allMembers.some(m => m.user_id === user.id)) throw new Error('Not a game member');
      const recipient = allMembers.find(m => m.player_name === data.current_player);
      if (recipient) await send({ to: '', url: `${appUrl}/?view=game`, subject: 'It’s your turn · Restaurant Chooser', title: 'Its your turn to choose', body: 'The other player has made their picks. Open the game to make yours.', action: 'Open game' }, `game_turn_${data.round}`, data.id, recipient.user_id);
    } else return Response.json({ error: 'Unknown notification type' }, { status: 400, headers: corsHeaders });

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (error) {
    console.error('Email notification failed:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Email notification failed' }, { status: 500, headers: corsHeaders });
  }
});
