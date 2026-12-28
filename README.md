# GreenCampus

A Smart Campus Sustainability Management System. Students and faculty report water, electricity, waste and green space problems with a photo. The department's HOD fixes them with proof. Everyone can follow the progress, and a dashboard shows where the campus can do better.

Built for SustainTech Sprint 2K26 (LBRCE) by Team T34, Full Stack Development. It supports Sustainable Development Goals 6, 7, 11, 12 and 13.

## Start it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. You do not need to install MongoDB.

```bash
npm install
npm run setup     # creates .env with random passwords
npm run seed      # adds the campus admin, demo accounts and sample issues
npm run dev       # starts the database, the server and the website
```

Open http://localhost:5173.

The first run downloads a local copy of MongoDB (about 600 MB). After that everything works offline. Data is kept in `.data/` and photos in `uploads/`. Neither goes into Git.

| Command | What it does |
| --- | --- |
| `npm run dev` | Database, server and website, with live reload |
| `npm test` | API tests, including the full acceptance story |
| `npm run seed` | Adds demo data once. Running it again changes nothing |
| `npm run seed:fresh` | Wipes the local database and starts over. Refuses to touch a remote one |
| `npm run reset-admin` | Sets the campus admin's password back to `ADMIN_PASSWORD` in `.env` |
| `npm run build` then `npm start` | Builds the website and serves everything from one server on port 5000 |

## Demo logins

Everyone uses the same login page. The role decides the home screen.

| Role | Email | Password |
| --- | --- | --- |
| Student (CSE) | `student@example.com` | `SEED_PASSWORD` in `.env` |
| Second student (IT) | `student2@example.com` | `SEED_PASSWORD` in `.env` |
| Faculty (IT) | `faculty@example.com` | `SEED_PASSWORD` in `.env` |
| HOD of IT | `it.hod@example.com` | `SEED_PASSWORD` in `.env` |
| HOD of CSE | `cse.hod@example.com` | `SEED_PASSWORD` in `.env` |
| Student waiting for approval | `pending@example.com` | `SEED_PASSWORD` in `.env` |
| Campus admin | `ADMIN_EMAIL` in `.env` | `ADMIN_PASSWORD` in `.env`. You choose a new one at the first login |

All demo people, ID cards and photos are made up. Sample issues carry a "Sample" label.

## How the six deliverables are met

| Deliverable | Where to see it |
| --- | --- |
| 1. User registration and login | **Sign up** for students and faculty with ID card approval, one **Log in** page for every role, HODs registered by the campus admin through a one-time link |
| 2. Issue reporting | **Report a problem**: photo, place, details. Water leakage, electricity wastage, waste management, green space and other environmental problems |
| 3. Issue management | HOD and campus admin **Queue**: set the category, Start work, Mark resolved with an "after" photo. Statuses are Pending, In Progress and Resolved |
| 4. Search and filtering | **All issues** and **Queue**: category, location and status, plus department, severity, dates and keyword |
| 5. Dashboard and analytics | **Dashboard**: total, pending, in progress and resolved, issues by category, 30-day trend, resolution time, ratings and SDG summary |
| 6. Sustainability suggestions | **Tips** for water, electricity, waste and pollution, one tip after every report, and **Insights** that suggest what to inspect |

## Three-minute demo

**Before you start.** Run `npm run seed:fresh`, then `npm run dev`. Use three separate browsers or profiles so the logins do not replace each other: the student, the IT HOD, and the campus admin (log in once beforehand to set the new password). Keep two photos ready, one "before" and one "after".

| Time | Who | Show |
| --- | --- | --- |
| 0:00 | Nobody logged in | The landing page. The campus map shows open problems per block, and the colour gets stronger as priority rises |
| 0:20 | Campus admin | **Approvals**: Kiran Babu's typed details beside the sample ID card. Approve. The ID card image is deleted at that moment |
| 0:45 | Student | **Report a problem**: add the photo, choose IT Block, choose Water leakage, Send report. Point out the issue number and the tip |
| 1:15 | IT HOD | The new issue appears in the queue without a reload. Press **Start work**, then **Mark resolved** with the "after" photo and a remark |
| 1:55 | Student | The bell says it is fixed. Open it, drag the before and after slider, choose **Yes, it's fixed** and give 4 stars |
| 2:20 | Campus admin | **Dashboard**: the counts have moved. **Insights**: three water problems in one washroom, so "Ask for a plumbing inspection here." |
| 2:45 | Campus admin | **QR sheets**: print one per room, scan it, and the place is already filled in |

If someone asks about trust: faculty can verify an issue, other students add "Me too", nobody can support their own report, and only fixed issues count towards badges.

## Show it on a phone

1. Connect the laptop and the phone to the same hotspot.
2. In `.env`, set `PUBLIC_URL` to the laptop's address, for example `http://192.168.1.20:5173`. `npm run dev` prints the address to use.
3. Restart `npm run dev`. If Windows asks, allow Node.js on your network.
4. Open the address on the phone, or scan a code from **QR sheets**.

Reporting, the camera and QR codes work this way. Installing the app on a phone needs HTTPS, so that works on the laptop (`npm run build`, `npm start`, then http://localhost:5000) or on a real host.

## Settings in `.env`

`npm run setup` creates this file from `.env.example`. Never commit it.

| Setting | Meaning |
| --- | --- |
| `SERVER_PORT` | Port of the API server, 5000 by default |
| `NODE_ENV` | Use `production` only on a real host with HTTPS |
| `MONGODB_URI` | Leave empty for the built-in local database, or use your own or an Atlas address |
| `JWT_SECRET` | Signs the login sessions. Required in production |
| `PUBLIC_URL` | Address used in emails and QR codes |
| `TIMEZONE` | Campus time for dates and charts |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The one campus admin, created by the seed. 10 characters or more |
| `ADMIN_2FA` | `on` sends a 6-digit code at every admin login. Without email it is printed in the server console |
| `SEED_PASSWORD`, `SEED_*_EMAIL` | Demo accounts |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email. Without these, every email waits in the campus admin's **Email outbox** |
| `EMAIL_REDIRECT_TO` | Sends every email to one address while testing |
| `CLOUDINARY_*` | Stores issue photos on Cloudinary instead of this computer. ID cards never go there |
| `SECURITY_PHONE` | Shown when someone reports a high-severity electricity problem |
| `OVERDUE_HIGH_MINUTES`, `OVERDUE_MEDIUM_MINUTES`, `OVERDUE_LOW_MINUTES` | Time allowed before an issue is overdue. Use 1 or 2 to show an escalation live |

## Make it yours

- **Departments, places and sample issues:** `server/src/seed/data.js`, or the campus admin's **Departments** and **Places** pages.
- **Campus map:** move or resize blocks in `client/src/config/campusMap.js`. A new block appears on the map by itself.
- **Tips:** `client/src/data/tips.js`.

## How it is built

React, Vite, Tailwind CSS, TanStack Query and Recharts in `client/`. Node.js, Express, MongoDB and Socket.IO in `server/`. The API is described in `docs/API.md`, and the working rules are in `CLAUDE.md`.

**Privacy.** ID cards sit in their own database collection, only the reviewer and the owner can open them, and a student's or faculty member's card is deleted on approval. Photos are re-encoded, which removes GPS data. A reporter's name is visible only to them, the HOD and the campus admin.
