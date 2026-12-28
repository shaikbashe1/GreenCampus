# Putting GreenCampus online

This guide takes you from the project on your laptop to a web address anyone can open, using only free plans. Allow about an hour the first time.

Everything here was checked against the providers' own documentation on **28 December 2026**. Free plans change often, so if a screen does not match this guide, trust the screen.

## The short version

| What | Where | Cost |
| --- | --- | --- |
| The whole app, server and website together | Render, free web service | Nothing |
| The database | MongoDB Atlas, free cluster | Nothing |
| Issue photos | Cloudinary, free plan | Nothing |
| Email | Brevo or another provider, free plan | Nothing |

**One service runs everything.** After `npm run build`, the Express server also serves the website, so you do not need a separate host for the front end. Fewer moving parts, fewer things to go wrong.

## Why not Vercel

Vercel is excellent for websites, but it cannot run this server, for two reasons we confirmed in its own documentation:

- **The overdue check must run every minute.** On Vercel's free Hobby plan, scheduled jobs run **once per day**, and "cron expressions that would run more frequently will fail during deployment" ([Vercel cron jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing), page updated 5 November 2026). Overdue issues would be noticed once a day instead of every minute.
- **Vercel runs short-lived functions, not a long-running server.** A function stops after 300 seconds at most on Hobby ([Vercel function limits](https://vercel.com/docs/functions/limitations)). GreenCampus keeps one process alive that holds live Socket.IO connections and the scheduled job. That is a different shape of program.

We could not confirm whether Vercel functions can act as a WebSocket server; its limitations page does not mention WebSockets either way, and other sources disagree. Even if they can, the once-a-day schedule still rules it out.

You *could* put the built website on Vercel and the API on Render, but then you have two services, two addresses and cross-site cookie problems to solve. There is no benefit here. This guide uses Render for both.

**If you still want to use Vercel**, deploy only the client and point it at the API with a rewrite. We have not written a `vercel.json` for that, because splitting the app would make the session cookie cross-site, and that needs `SameSite=None`, which the server does not currently set.

## What Render's free plan really gives you

All quoted from [Render's free plan documentation](https://render.com/docs/free):

- **It sleeps.** Render "spins down a Free web service that goes 15 minutes without receiving any inbound traffic". Waking up "takes about one minute".
- **750 hours a month** per workspace, shared across your free services. One service left running all month uses roughly all of it.
- **0.1 CPU and 512 MB of memory.** This is a small machine. It is fine for a demo and for a few dozen people.
- **No email over the usual ports.** "Free web services can't send outbound network traffic on ports 25, 465, or 587, commonly used for SMTP." See the email section below.
- **No credit card needed** to start.

**Before your demo, open the site a minute or two early** so it is awake when your audience arrives.

### Hosts we did not compare

We were asked to compare Fly.io, Railway, Koyeb, Cyclic, Northflank, Google Cloud Run and Oracle Cloud Always Free. We ran out of time and **did not verify any of them**, so this guide does not rank them. Render is recommended because we checked it properly and because the app already understands it: the server reads Render's own `RENDER_EXTERNAL_URL` and `RENDER` variables without you configuring anything. If you want an always-on service with no sleeping, those other hosts are worth your own research.

---

## Step 1: The database

1. Sign up at [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a **free cluster**. Pick a region near you; for India, Mumbai (`ap-south-1`) is a good choice.
2. Under **Database Access**, add a database user. Use the **Autogenerate Secure Password** button and copy the password somewhere safe. Give it the **Read and write to any database** role.
3. Under **Network Access**, add the entry `0.0.0.0/0`. Render does not give free services a fixed outbound address, so there is no narrower range you can use. The database is still protected by the username, password and TLS.
4. Press **Connect**, choose **Drivers**, and copy the connection string. It looks like this:

```
mongodb+srv://USERNAME:PASSWORD@cluster0.abcde.mongodb.net/greencampus?retryWrites=true&w=majority
```

Replace `USERNAME` and `PASSWORD` with the ones you made, and put `greencampus` after the `/` so the app gets its own database. If your password contains `@`, `:`, `/` or `#`, percent-encode it, or just generate one without those characters.

**Transactions work on the free cluster.** The app uses them so that a sign-up and its ID card are saved together or not at all. MongoDB supports transactions "on replica sets and sharded clusters" ([MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/)), and every Atlas free cluster has a "Replication Factor set to 3 Nodes" running MongoDB 8.0 ([Atlas free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)). So you get a real replica set, and transactions behave exactly as they do in the tests.

**The free cluster's limits**, from the same page:

| Limit | Value | What it means here |
| --- | --- | --- |
| Storage | 0.5 GB | Thousands of issues. Photos do not count, they live in Cloudinary |
| Connections | 500 | Plenty for one server |
| Operations | 100 per second | Past this, Atlas slows you down rather than failing |
| Data transfer | 10 GB in and 10 GB out per 7 days | Generous for a campus app |
| Idle | Paused "after 30 days of inactivity" | Press Resume in Atlas if that happens |

## Step 2: Photos

Render's disk is wiped every time the service restarts or wakes, so photos saved on it disappear. Set up Cloudinary and they will not.

1. Sign up at [cloudinary.com](https://cloudinary.com). The free plan costs nothing and needs no credit card.
2. From the dashboard, copy the **Cloud name**, **API Key** and **API Secret**.

The free plan gives **25 credits a month**, where one credit is 1,000 transformations, 1 GB of storage **or** 1 GB of delivery ([Cloudinary pricing](https://cloudinary.com/pricing)). GreenCampus shrinks each photo before uploading, so a campus demo uses a tiny fraction of this.

**ID cards never go to Cloudinary.** They are kept in their own database collection and served only to the reviewer and the owner. That stays true online. Do not change it.

## Step 3: Email

Render's free plan blocks the usual email ports, so a normal SMTP setup will not send. You have three choices:

1. **Skip email for now.** The app is built for this: every message is saved in the campus admin's **Email outbox** page, where it can be read and copied by hand. Nothing breaks. For a demo this is usually enough.
2. **Try port 2525.** Several providers, including Brevo and Mailtrap, accept SMTP on port 2525, and Render's documentation does not list that port as blocked. **We could not confirm this works on Render's free plan**, so test it before relying on it. Set `SMTP_PORT=2525`.
3. **Pay for the smallest Render plan**, where ports 465 and 587 are open.

If you try option 2, [Brevo](https://www.brevo.com) gives 300 emails a day free. Create an SMTP key and use `smtp-relay.brevo.com`, port 2525, with your login and that key.

While testing, set `EMAIL_REDIRECT_TO` to your own address. Every email then goes to you, with the real recipient shown in the subject. Nobody at the college gets a surprise message.

## Step 4: Put the code on GitHub

Render deploys from GitHub. From the project folder:

```powershell
git push -u origin main
```

`.env` and `DEMO-LOGINS.md` are ignored by Git, so your passwords stay on your laptop. Check with `git status` before pushing if you want to be sure.

## Step 5: Create the Render service

1. Sign up at [render.com](https://render.com) with your GitHub account.
2. Press **New** and choose **Web Service**, then pick the GreenCampus repository.
3. Fill in:

| Field | Value |
| --- | --- |
| Name | `greencampus` |
| Region | Singapore is closest to India |
| Branch | `main` |
| Runtime | Node |
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm start` |
| Instance type | Free |

4. Add the settings below under **Environment**, then press **Create Web Service**.

Alternatively, the repository contains `render.yaml`. Choose **New → Blueprint** instead and Render reads every setting from that file, asking you only for the secrets.

### What to put in each setting

**Required:**

| Setting | Value |
| --- | --- |
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | The connection string from step 1 |
| `JWT_SECRET` | A long random string. Press Render's **Generate** button, or run `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `ADMIN_EMAIL` | Your own email address |
| `ADMIN_PASSWORD` | 10 characters or more. You must change it at the first login |
| `SEED_ON_START` | `true` for the very first deployment only, then remove it (see step 6) |
| `SEED_PASSWORD` | 8 characters or more, for the demo accounts |

**Leave `PUBLIC_URL` unset.** The server falls back to Render's own `RENDER_EXTERNAL_URL`, so links in emails and QR codes point at the live address automatically. Set it only if you later use your own domain name.

**Optional, each one adds a feature:**

| Setting | Effect when set |
| --- | --- |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Photos survive restarts. Strongly recommended |
| `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` | The "Continue with Google" button appears. Both hold the same value, which is not a secret |
| `GEMINI_API_KEY` | ID cards are read by Google's AI instead of the built-in reader. Recommended online, see the warning below |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Emails are sent instead of only being saved |
| `EMAIL_REDIRECT_TO` | Every email goes to this one address while you test |
| `SECURITY_PHONE` | Shown on high-severity electricity reports |
| `TIMEZONE` | Defaults to `Asia/Kolkata` |
| `OVERDUE_HIGH_MINUTES`, `OVERDUE_MEDIUM_MINUTES`, `OVERDUE_LOW_MINUTES` | Use `2` to show an escalation live during a demo |

> **About `VITE_GOOGLE_CLIENT_ID`:** anything starting with `VITE_` is baked into the website when it is built, not read when it runs. If you add it after the first deployment, press **Manual Deploy → Clear build cache & deploy**, or the button will not appear.

> **About reading ID cards:** the built-in reader works without any key, but it is slow and memory-hungry on a 0.1 CPU machine with 512 MB of memory. Online, set `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey), which is free and does the work on Google's side. We did not measure the built-in reader on a Render free instance, so if sign-ups time out, this is the first thing to change.

## Step 6: First run

1. Watch the deployment log. The first build takes several minutes.
2. When it says your service is live, open `https://your-name.onrender.com/api/health`. You should see `{"ok":true,...}`.
3. Because you set `SEED_ON_START=true`, the departments, places, demo accounts and sample issues are created on that first start. Check the log for the summary line.
4. **Now remove `SEED_ON_START`** and deploy again. Leaving it on is harmless, because the seed adds only what is missing, but removing it makes startup faster and removes any doubt.
5. Open the site, log in as your `ADMIN_EMAIL` with your `ADMIN_PASSWORD`, and choose a new password when asked.

To check everything from the command line:

```powershell
node scripts/check-deploy.js https://your-name.onrender.com
```

That script was not finished in time, so if it is missing, use the checklist below instead.

## Step 7: Google sign-in on the live address

If you set up Google sign-in locally, the live address must be added too, or the button will fail.

1. Open [the Google Cloud credentials page](https://console.cloud.google.com/apis/credentials) and edit your OAuth client.
2. Under **Authorized JavaScript origins**, add `https://your-name.onrender.com`. Exactly that: no trailing slash, no path.
3. Save, and allow a few minutes for it to take effect.

Google requires HTTPS for real addresses, which Render provides. `localhost` is the only exception, which is why it works on your laptop.

## Does it actually work? A checklist

Open the live address and go through this in order:

- [ ] `/api/health` says `ok: true`
- [ ] The landing page loads and the campus map shows real counts
- [ ] A new student can sign up with an ID card photo
- [ ] That sign-up appears in the HOD's **Approvals** page, with the card beside the details
- [ ] A student can send a report with a photo, and the photo opens afterwards
- [ ] The HOD sees the new issue **without reloading the page**, which proves live updates work
- [ ] The campus admin's **Email outbox** holds the "new issue" email
- [ ] Set `OVERDUE_HIGH_MINUTES=2`, report a high-severity issue, wait three minutes, and the overdue email appears in the outbox. This proves the scheduled job runs. Put the setting back afterwards

## When something is wrong

| What you see | Most likely cause |
| --- | --- |
| Deployment fails with "Set JWT_SECRET before starting in production" | `JWT_SECRET` is empty. The server refuses to start without it, on purpose |
| Deployment fails with "Set MONGODB_URI before starting in production" | The connection string is missing |
| The log shows a server selection timeout | Atlas **Network Access** does not have `0.0.0.0/0`, or the password in the connection string is wrong or not percent-encoded |
| The site loads but every action fails | Open `/api/health`. If it says `ok: false`, the database connection dropped |
| Logging in does nothing | `NODE_ENV` is not `production`, so the session cookie is not marked `Secure` and the browser drops it over HTTPS |
| Photos show as broken after a restart | Cloudinary is not set up. Render wipes the disk on every restart |
| The Google button is missing | `VITE_GOOGLE_CLIENT_ID` was added after the build. Deploy again with the build cache cleared |
| The first visit takes a minute | The service was asleep. This is normal on the free plan |

## If the demo is tomorrow

The fastest safe path, about 30 minutes:

1. Atlas free cluster, user, `0.0.0.0/0`, copy the connection string.
2. Cloudinary account, copy the three values.
3. Push to GitHub.
4. Render web service with `NODE_VERSION`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SEED_PASSWORD`, `SEED_ON_START=true` and the three Cloudinary values.
5. Wait for the build, open `/api/health`, log in as the admin, change the password.
6. Walk the checklist above.

Skip Google sign-in and email for a first demo. Both are extras, and the app works properly without them. Email is still visible in the outbox page, which is honestly a better demo anyway: you can show the message that would have been sent.

**On the day:** open the site a few minutes early so it is awake, and keep a tab open so it stays awake.

## Keeping it honest

A few things are worth saying out loud to anyone judging the project:

- The free plan sleeps after 15 minutes. That is a cost decision, not a flaw in the app.
- The free database holds 0.5 GB, which is thousands of issues but not years of a real campus.
- Email sits in the outbox unless SMTP is configured, by design, so a missing mail server never loses a message or blocks a report.
