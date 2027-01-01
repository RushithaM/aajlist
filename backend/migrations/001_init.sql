CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  name text NOT NULL,
  password_hash text NOT NULL,
  timezone text NOT NULL,
  reminders_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Only a hash of the session token is stored, so a leaked table cannot be used to log in.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL,
  position int NOT NULL DEFAULT 0,
  UNIQUE (user_id, id)
);
CREATE UNIQUE INDEX lists_user_name ON lists(user_id, lower(name));

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  list_id uuid NOT NULL,
  title text NOT NULL,
  notes text NOT NULL DEFAULT '',
  due_date date NOT NULL,
  due_time time,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  remind boolean NOT NULL DEFAULT true,
  -- When the date, time or reminder was last set. Reminders due before this are never sent.
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  reminded_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- The pair makes it impossible to put a task in another person's list.
  FOREIGN KEY (user_id, list_id) REFERENCES lists(user_id, id)
);
CREATE INDEX tasks_user_due ON tasks(user_id, due_date);
CREATE INDEX tasks_reminders ON tasks(due_date) WHERE remind AND reminded_at IS NULL AND completed_at IS NULL;

CREATE TABLE steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX steps_task ON steps(task_id);

CREATE TABLE push_subscriptions (
  endpoint text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_user ON push_subscriptions(user_id);
