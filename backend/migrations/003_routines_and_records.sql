-- A task that repeats. Its days are made ahead as ordinary tasks, so each one can be moved, ticked or deleted alone.
CREATE TABLE routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  list_id uuid NOT NULL,
  -- Changing "this and later days" starts a new routine in the same series.
  series uuid NOT NULL DEFAULT gen_random_uuid(),
  -- {n} in the title is replaced by a number that goes up by one each time.
  title text NOT NULL,
  count_from int,
  notes text NOT NULL DEFAULT '',
  due_time time,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  remind boolean NOT NULL DEFAULT true,
  freq text NOT NULL CHECK (freq IN ('week', 'month')),
  -- Monday is 1 and Sunday is 7. Only used when freq is 'week'.
  days int[] NOT NULL DEFAULT '{}',
  starts date NOT NULL,
  ends date,
  made_until date,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, list_id) REFERENCES lists(user_id, id)
);
CREATE INDEX routines_user ON routines(user_id);
ALTER TABLE tasks ADD COLUMN routine_id uuid REFERENCES routines(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN occurrence date;
CREATE UNIQUE INDEX tasks_occurrence ON tasks(routine_id, occurrence);

-- Finished tasks that were deleted later. Only the day is kept, so streaks and totals stay true.
CREATE TABLE finished_days (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  list_id uuid,
  day date NOT NULL,
  count int NOT NULL
);
CREATE INDEX finished_days_user ON finished_days(user_id);

DO $$
DECLARE t text; r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['routines', 'finished_days'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
      EXECUTE format('REVOKE ALL ON %I FROM %I', t, r);
    END LOOP;
  END LOOP;
END $$;
