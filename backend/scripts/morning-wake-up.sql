-- Only for Render's free plan, and already applied to the live Supabase database.
-- The free server sleeps after 15 quiet minutes, and a sleeping server sends no reminders. These
-- requests keep it awake from 7:50 to about 9:05 AM India time (the schedules below are in UTC).
-- To stop: SELECT cron.unschedule('wake-server-1'); SELECT cron.unschedule('wake-server-2');
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
SELECT cron.schedule('wake-server-1', '20,30,40,50 2 * * *', $$SELECT net.http_get('https://aajlist-api.onrender.com/api/health', timeout_milliseconds := 60000)$$);
SELECT cron.schedule('wake-server-2', '0,10,20 3 * * *', $$SELECT net.http_get('https://aajlist-api.onrender.com/api/health', timeout_milliseconds := 60000)$$);
