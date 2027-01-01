<div align="center">

<img src="docs/icon.svg" width="76" alt="">

# Aajlist

**A calm to-do app for your day.** Type a task the way you'd say it, and get reminded before it's due.

[Open the app](https://aajlist.vercel.app) | [Features](#features) | [Run it locally](#run-it-locally) | [Deploy your own](#deploy-your-own) | [Security](#security)

![React 19](https://img.shields.io/badge/React-19-3F6B47?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3F6B47?logo=typescript&logoColor=white)
![Fastify 5](https://img.shields.io/badge/Fastify-5-3F6B47?logo=fastify&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-3F6B47?logo=postgresql&logoColor=white)

</div>

![Adding a task in plain words, ticking one off, and dragging another to a new day in the calendar](docs/demo.gif)

*Aaj* means *today* in Hindi. Aajlist runs in the browser and installs on iPhone, Android and computers, with no app store needed.

## Features

- **Plain words.** "Dinner with Ravi on 5th 8pm #personal" becomes a task with its date, time and list. It also reads "tonight", "kal" and "every weekday".
- **Repeating tasks.** Every day, Monday to Friday, chosen days or every month. Change one day, or that day and all later ones. A number in the title can count up, as in "Save ₹1, ₹2, ₹3".
- **Needs attention.** Late tasks wait at the top of Home, one tap from today or tomorrow.
- **Calendar.** See the whole month, and drag a task to another day.
- **Reminders.** A notification arrives 10 minutes before a task, or at 8 in the morning if it has no time.
- **Progress.** Streaks, weekly totals, and a map of your last 30 weeks.
- **Keyboard first on computers.** Press `Ctrl K` to search, jump or add.
- **Your data is yours.** Download every task as a spreadsheet, or delete the account, from Profile.

Light and dark themes, screen reader labels, large text and reduced motion are supported.

## Screenshots

| Home | Calendar |
|---|---|
| ![Home, with today's tasks, late tasks and the week so far](docs/home.webp) | ![Month calendar with the chosen day beside it](docs/calendar.webp) |
| **Tasks** | **Progress** |
| ![Task list with the open task beside it](docs/tasks.webp) | ![Weekly totals, lists and a map of past weeks](docs/progress.webp) |

**On a phone**

![Home, new task, calendar and progress on a phone](docs/phone.webp)

<details>
<summary><b>Dark theme</b></summary>

![Home in the dark theme](docs/dark.webp)

</details>

## How it is built

```mermaid
flowchart LR
  B["Browser or installed app"] -->|one address| V["Vercel<br/>React frontend"]
  V -->|"/api"| R["Render<br/>Fastify backend"]
  R --> D[("PostgreSQL<br/>Supabase")]
  R -.->|reminders| P["Apple, Google or Mozilla<br/>push service"]
  P -.-> B
```

| Part | Made with |
|---|---|
| `frontend/` | React, TypeScript, Vite, React Router, TanStack Query, plain CSS |
| `backend/` | Node, Fastify, TypeScript, Zod, PostgreSQL, Web Push |
| Tests | Vitest, with PGlite as a real in-memory PostgreSQL |

The browser only talks to the frontend address, and Vercel passes `/api` on to the backend. This keeps the login cookie first-party, which Safari needs.

## Run it locally

You need [Node 22](https://nodejs.org) or newer. You do not need a database: development uses a built-in one, saved in `backend/.data/`.

```bash
git clone https://github.com/RushithaM/aajlist.git
cd aajlist/backend
npm install
cp .env.example .env
npm run dev
```

In a second terminal:

```bash
cd aajlist/frontend
npm install
npm run dev
```

Open http://localhost:5173 and create an account.

### Run the tests

```bash
npm test    # in backend/ or frontend/
```

### Settings

The backend reads these from `backend/.env`:

| Name | What it is |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Leave it blank locally to use the built-in database. |
| `APP_ORIGIN` | The frontend address. Changes are only accepted from here. |
| `PORT` | Port for the backend. 4000 in the example file. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional reminder keys. Without them, the backend creates its own and keeps them in the database. |

To rename the app, edit `VITE_APP_NAME` in `frontend/.env`. That file is public, so never put a secret in it.

## Deploy your own

Fork the repository first. The steps use Supabase, Render and Vercel, which all have free plans.

1. **Database.** Create a Supabase project and copy the **Session pooler** string from **Connect**.
2. **Backend.** In `render.yaml`, set `APP_ORIGIN` to the address your frontend will have. On Render, create a Blueprint from your fork and enter the string from step 1 as `DATABASE_URL`.
3. **Frontend.** In `frontend/vercel.json`, set the `/api` destination to your Render address. On Vercel, import your fork and set the root directory to `frontend`.
4. If Vercel gave you a different address, update `APP_ORIGIN` to match.

Tables and reminder keys are created when the backend first starts.

**Good to know**

- Render's free plan sleeps after 15 quiet minutes. The next visit then takes about a minute, and no reminders go out while it sleeps. `backend/scripts/morning-wake-up.sql` shows one way to keep it awake for part of the day.
- Run one backend instance. Login limits are kept in memory, so each extra instance would count separately.
- On iPhone, reminders work only after the app is added to the Home Screen.

## Keyboard shortcuts

| Key | What it does |
|---|---|
| `Ctrl K`, `⌘K` or `/` | Search, jump to a page, or add a task |
| `N` | Add a task in plain words |
| `J` / `K` or arrows | Move through the tasks |
| `X` | Tick off the selected task |
| `Ctrl Z` or `⌘Z` | Undo the last change |

## Security

- Passwords are hashed with scrypt. The database keeps only a hash of each session token.
- The session cookie is `HttpOnly`, `Secure` and `SameSite=Lax`. Changing the password logs out every other device.
- Login attempts are limited per address and account together, so a stranger cannot lock someone out.
- Every query is limited to the logged-in person, and the tests check that one account cannot reach another's tasks.
- A strict Content Security Policy allows scripts only from the app itself.

Found a security problem? Please report it privately from the repository's **Security** tab, not in a public issue.

## Not here yet

- Resetting a forgotten password
- Shared lists
- Making changes offline. Without a connection, the app shows the tasks it last loaded.
