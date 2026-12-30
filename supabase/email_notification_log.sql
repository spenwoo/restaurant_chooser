-- Delivery history used to prevent duplicate immediate emails and reminders.
create table if not exists public.email_notification_log (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  notification_type text not null,
  target_id uuid not null,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now()
);

create index if not exists email_notification_log_reminders_idx
  on public.email_notification_log(notification_type, target_id, recipient_id, sent_at desc);

alter table public.email_notification_log enable row level security;
revoke all on public.email_notification_log from anon, authenticated;
grant all on public.email_notification_log to service_role;
