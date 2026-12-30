# Email notifications

The notification sender is `notifications@woocarestaurantchooser.fyi`. The email layout uses the app palette, a thin geometric color strip, one event label, one bold heading, short copy, and one action button. Copy is intentionally short:

- Pending restaurant or removal: subject and heading “Approval needed”; body “A request is waiting for your review.” with a “Review request” button. Restaurant names and details are omitted so the message stays generic when several requests are pending.
- Reminder: subject “Reminder: approval needed”; heading “Approval needed”; body “A request is still waiting for your review.” A reminder can go out once every three days while the request is pending.
- New game: both accounts receive “Dinner is in motion.”
- Turn change: the player whose turn it is receives “Dinner is one choice away.”

## Provider setup

Email delivery uses Resend. Before it can send from the chosen address:

1. Add `woocarestaurantchooser.fyi` to a Resend account and verify it.
2. Add the DNS records Resend provides at the domain’s DNS host, then wait for Resend to show the domain as verified.
3. Create a Resend API key. Keep it private; do not put it in `app.js` or commit it.
4. Add the key as the Supabase Edge Function secret `RESEND_API_KEY`.
5. Deploy `supabase/functions/email-notifications` and apply `supabase/email_notification_log.sql` to the Supabase project.
6. In Supabase Cron, schedule the `email-notifications` Edge Function with body `{ "type": "approval_reminders" }` every three days. Use the project’s secret key for the scheduled invocation’s authorization, never its publishable key.

The app invokes the function after a restaurant suggestion or removal request is submitted, after a game starts, and when a game passes to the next player. The function sends only after confirming the request/game in Supabase. Reminder delivery checks pending requests and the last delivery timestamp.
