-- Invoke the approval-reminder handler every three days at 09:00 UTC.
-- Add the Supabase default secret API key to Vault as `email_notification_secret_key` first.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'project_url') then
    perform vault.create_secret(
      'https://npnklinsrevzynpmoili.supabase.co',
      'project_url',
      'Restaurant Chooser Supabase project URL'
    );
  end if;
end;
$$;

select cron.unschedule(jobid)
from cron.job
where jobname = 'email-approval-reminders';

select cron.schedule(
  'email-approval-reminders',
  '0 9 */3 * *',
  $$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
        || '/functions/v1/email-notifications',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'email_notification_secret_key')
      ),
      body := jsonb_build_object('type', 'approval_reminders'),
      timeout_milliseconds := 10000
    );
  $$
);
