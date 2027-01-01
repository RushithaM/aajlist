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

## Put it online

Push this folder to a GitHub repository first.

1. **Database.** Create a PostgreSQL database and copy its connection string. Render's free database expires after 30 days, so use a paid one or another provider for anything you want to keep.
2. **Reminder keys.** In `backend/`, run `npm run keys` once and keep both keys. Changing them later turns reminders off on every device.
3. **Backend.** On Render, create a Blueprint from the repository and fill in:
   - `DATABASE_URL`: the connection string from step 1
   - `APP_ORIGIN`: your frontend address, such as `https://aajlist.vercel.app`, with no slash at the end
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`: the keys from step 2
   - `VAPID_SUBJECT`: `mailto:` followed by your email
4. **Frontend.** In `frontend/vercel.json`, replace `YOUR-BACKEND.onrender.com` with your Render address. On Vercel, import the repository and set the root directory to `frontend`.
5. Update `APP_ORIGIN` on Render if Vercel gave you a different address.

The database tables are created when the backend starts.

## Good to know

- **The browser only talks to the frontend address.** Vercel passes `/api` on to Render. This keeps the login cookie first-party, which Safari needs.
- **Reminders** go out 10 minutes before a task with a time, and at 8:00 in the morning for a task without one. On iPhone the app must be on the Home Screen first.
- **Render's free plan sleeps** after 15 quiet minutes. The first visit then takes about a minute, and reminders are not sent while it sleeps.
- **Offline**, the app opens but needs a connection to show or change tasks.
- **Run one backend instance.** The login limits are kept in memory, so each extra instance would count separately.

## Security

- Passwords are hashed with scrypt, and the database keeps only a hash of each session token.
- The session cookie is `HttpOnly`, `Secure`, `SameSite=Lax` and limited to one host. Sessions last 60 days.
- Changes are only accepted from `APP_ORIGIN`.
- Login attempts are limited per address and per account.
- Every query is limited to the logged-in person, and the tests check that one account cannot reach another's tasks.

## Change the name

Edit `VITE_APP_NAME` in `frontend/.env`.

## Not in this version

Forgot password (it needs an email-sending service), repeating tasks and shared lists.
