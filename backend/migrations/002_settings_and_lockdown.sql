-- Values the backend creates for itself, such as the keys used to send reminders.
CREATE TABLE settings (
  name text PRIMARY KEY,
  value jsonb NOT NULL
);

-- Supabase also offers a public web API over these tables. Only the backend may read them, so
-- row level security is on with no rules, and the public roles lose their access.
-- The backend is not affected, because it owns the tables. Do the same for any new table.
DO $$
DECLARE t text; r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'sessions', 'lists', 'tasks', 'steps', 'push_subscriptions', 'settings', 'migrations'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
      EXECUTE format('REVOKE ALL ON %I FROM %I', t, r);
    END LOOP;
  END LOOP;
END $$;
