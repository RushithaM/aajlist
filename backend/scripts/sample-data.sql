-- Fills one existing account with sample tasks, for trying the app out. Dates follow today.
-- Use: npm run sample-data -- someone@example.com
-- It stops if the account is missing or already has tasks, so nobody's real work is touched.
DO $$
DECLARE
  who uuid; zone text; d date; work uuid; personal uuid; health uuid; home uuid; doc uuid; n int;
BEGIN
  SELECT id, timezone INTO who, zone FROM users WHERE email = lower('{{email}}');
  IF who IS NULL THEN RAISE EXCEPTION 'No account uses that email. Create it in the app first.'; END IF;
  IF EXISTS (SELECT 1 FROM tasks WHERE user_id = who) THEN RAISE EXCEPTION 'That account already has tasks, so nothing was added.'; END IF;
  d := (now() AT TIME ZONE zone)::date;

  INSERT INTO lists (user_id, name, color, position) VALUES
    (who, 'Work', 'indigo', 0), (who, 'Personal', 'amber', 1), (who, 'Health', 'pink', 2), (who, 'Home', 'blue', 3)
  ON CONFLICT (user_id, lower(name)) DO UPDATE SET color = excluded.color, position = excluded.position;
  SELECT id INTO work FROM lists WHERE user_id = who AND lower(name) = 'work';
  SELECT id INTO personal FROM lists WHERE user_id = who AND lower(name) = 'personal';
  SELECT id INTO health FROM lists WHERE user_id = who AND lower(name) = 'health';
  SELECT id INTO home FROM lists WHERE user_id = who AND lower(name) = 'home';

  -- Overdue, today, tomorrow and the weeks ahead
  INSERT INTO tasks (user_id, list_id, title, notes, due_date, due_time, priority) VALUES
    (who, home, 'Pay electricity bill', '', d - 1, NULL, 'high'),
    (who, work, 'Update documentation', 'The setup guide still shows the old sign up steps.', d, '16:00', 'medium'),
    (who, health, 'Evening walk', '', d, NULL, 'low'),
    (who, home, 'Buy groceries', 'Milk, rice, tomatoes, coffee.', d + 1, '11:00', 'low'),
    (who, personal, 'Call mom', '', d + 1, '18:00', 'medium'),
    (who, work, 'Team check-in', '', d + 3, '10:00', 'medium'),
    (who, health, 'Morning run', '', d + 5, '07:00', 'low'),
    (who, work, 'Send invoice', '', d + 6, NULL, 'high'),
    (who, work, 'Team check-in', '', d + 10, '10:00', 'medium'),
    (who, health, 'Dentist appointment', 'Bring the last X-ray.', d + 12, '17:00', 'high'),
    (who, personal, 'Book train tickets', '', d + 12, NULL, 'medium'),
    (who, work, 'Prepare the demo', '', d + 14, '15:00', 'high'),
    (who, work, 'Team check-in', '', d + 17, '10:00', 'medium'),
    (who, health, 'Yoga class', '', d + 19, '18:30', 'low'),
    (who, home, 'Pay rent', '', d + 21, NULL, 'high'),
    (who, personal, 'Family lunch', '', d + 25, '13:00', 'medium'),
    (who, work, 'Monthly review', '', d + 28, '11:00', 'medium');
  SELECT id INTO doc FROM tasks WHERE user_id = who AND title = 'Update documentation';
  INSERT INTO steps (task_id, title, done) VALUES (doc, 'Update the setup guide', true);
  INSERT INTO steps (task_id, title) VALUES (doc, 'Add new screenshots');
  INSERT INTO steps (task_id, title) VALUES (doc, 'Ask Ravi to review it');

  -- Finished today and over the last four days, which makes a five-day streak
  INSERT INTO tasks (user_id, list_id, title, due_date, due_time, priority, completed_at)
  SELECT who, v.list, v.title, d - v.ago, v.at, v.priority,
         least(now(), ((d - v.ago) + coalesce(v.at, time '19:00') + interval '20 minutes') AT TIME ZONE zone)
  FROM (VALUES
    (0, work, 'Review project proposal', time '09:00', 'high'), (0, work, 'Reply to client emails', time '10:00', 'medium'),
    (1, work, 'Fix the login page', time '11:00', 'high'), (1, personal, 'Renew library card', NULL, 'low'), (1, work, 'Write release notes', time '16:00', 'medium'),
    (2, health, 'Evening walk', NULL, 'low'),
    (3, work, 'Team check-in', time '10:00', 'medium'), (3, personal, 'Collect parcel', time '13:00', 'low'), (3, work, 'Plan the week', time '09:00', 'medium'),
    (4, work, 'Draft project proposal', time '15:00', 'high'), (4, personal, 'Call the bank', time '12:00', 'medium')
  ) AS v(ago, list, title, at, priority);

  -- Older finished tasks, thinner the further back they go. Five days ago is left empty on purpose.
  FOR n IN 6..200 LOOP
    INSERT INTO tasks (user_id, list_id, title, due_date, priority, completed_at)
    SELECT who, CASE g.i % 4 WHEN 0 THEN work WHEN 1 THEN personal WHEN 2 THEN work ELSE health END,
           (ARRAY['Clear the inbox', 'Water the plants', 'Review pull requests', 'Stretch for ten minutes', 'Prepare meeting notes', 'Sort old photos', 'Back up the laptop', 'Evening walk'])[g.i % 8 + 1],
           d - n, 'medium', ((d - n) + time '18:00') AT TIME ZONE zone
    FROM (SELECT n * 5 + s AS i FROM generate_series(1, CASE WHEN n IN (15, 25) THEN 0 WHEN n BETWEEN 16 AND 24 THEN 1 + n % 2 WHEN n < 60 THEN (n * 7 % 5) / 2 ELSE (n * 7 % 11) / 8 END) AS s) AS g;
  END LOOP;
END $$;
