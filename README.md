# Aajlist

A simple to-do app that installs on iPhone and Android from the browser.

```
frontend/   React, TypeScript and Vite. Hosted on Vercel.
backend/    Fastify, TypeScript and PostgreSQL. Hosted on Render.
render.yaml Backend hosting settings.
```

## Run it on your computer

You need Node 22 or newer. You do not need a database: development uses a built-in one, saved in `backend/.data/`.

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and create an account.

Run `npm test` in either folder for its tests.

## Sample data

Create an account in the app first, then fill it with sample tasks (today, overdue, the month ahead and past months):

```
cd backend
npm run sample-data -- someone@example.com
```

It stops if the account already has tasks, so real work is never touched.

## Put it online

Push this folder to a GitHub repository first.

1. **Database.** Create a PostgreSQL database and copy its connection string. On Supabase, use the **Session pooler** string from **Connect**. Its certificate is checked with the copy in `backend/certs/`.
2. **Backend.** On Render, create a Blueprint from the repository and fill in `DATABASE_URL` with the connection string from step 1. Your frontend address is `APP_ORIGIN` in `render.yaml`.
3. **Frontend.** In `frontend/vercel.json`, set the `/api` destination to your Render address. On Vercel, import the repository and set the root directory to `frontend`.
4. Update `APP_ORIGIN` in `render.yaml` if Vercel gave you a different address.

The database tables and the keys for sending reminders are created when the backend starts.

## Shortcuts on a computer

| Key | What it does |
|---|---|
| `⌘K` or `Ctrl K`, or `/` | Search, jump to a page, or add a task |
| `N` | Add a task in plain words, such as `Pay rent tomorrow 5pm #personal !high` |
| `J` / `K` or arrows | Move through the tasks |
| `X` | Tick off the selected task |
| `⌘Z` or `Ctrl Z` | Undo the last change |

In the calendar, drag a task to another day to move it.

## Good to know

- **The browser only talks to the frontend address.** Vercel passes `/api` on to Render. This keeps the login cookie first-party, which Safari needs.
- **Reminders** go out 10 minutes before a task with a time, and at 8:00 in the morning for a task without one. On iPhone the app must be on the Home Screen first.
- **Render's free plan sleeps** after 15 quiet minutes. The first visit then takes about a minute, and reminders are not sent while it sleeps.
- **Animations** switch off when the device asks for less motion.
- **Offline**, the app shows the tasks it last loaded, and says that changes need a connection. Logging out removes them from the device.
- **Repeating tasks** are kept in `routines`. Their days are made up to a year ahead as ordinary tasks, so one day can be moved or ticked alone. A change to "this and later days" starts a new routine in the same series.
- **Plain words** are read by `frontend/src/parse.ts`. Add a line to `parse.test.ts` for any phrase it gets wrong.
- **Run one backend instance.** The login limits are kept in memory, so each extra instance would count separately.

## Security

- Passwords are hashed with scrypt, and the database keeps only a hash of each session token.
- The session cookie is `HttpOnly`, `Secure`, `SameSite=Lax` and limited to one host. Sessions last 60 days from the last visit, and changing the password ends the others.
- Changes are only accepted from `APP_ORIGIN`.
- Login attempts are limited per address and account together, so a stranger cannot lock someone out.
- Every query is limited to the logged-in person, and the tests check that one account cannot reach another's tasks.

## Change the name

Edit `VITE_APP_NAME` in `frontend/.env`.

## Not in this version

Forgot password (it needs an email-sending service) and shared lists.
