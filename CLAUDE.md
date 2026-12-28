# GreenCampus conventions

Smart Campus Sustainability Management System. React client in `client/`, Express and MongoDB server in `server/`, npm workspaces, plain JavaScript (ES modules).

## Commands
- `npm run setup` creates `.env` with random secrets. `npm run seed` adds the campus admin and demo data. `npm run seed:fresh` wipes the local database first.
- `npm run dev` starts the local MongoDB (port 27027), the server (5000) and the client (5173).
- `npm test` runs the API tests against a temporary MongoDB. One file: `npm test -- test/issues.test.js`.

## Rules
- `docs/API.md` is the contract between client and server. Change it in the same commit as the code.
- Enforce every permission on the server, using `server/src/middleware/auth.js` and `services/access.js`. The client only hides what the server would refuse.
- Validate input with zod through `parse()` in `server/src/lib/validate.js`. Throw `HttpError` helpers from `lib/errors.js` with messages that say how to fix the problem.
- State changes use one conditional update (`findOneAndUpdate` with the expected current state), so two clicks cannot apply twice.
- ID cards live only in the `idDocuments` collection. Never write one to disk, Cloudinary, logs or a public route.
- Show the reporter's name only to the reporter, the HOD and the campus admin.
- Send email with `queueEmail()` and never await delivery. Escape user text (`emailLayout()` does).
- Issue statuses are only `pending`, `in_progress` and `resolved`. "Verified" is a flag.
- Leave hidden issues out of every list and count (`hidden: null`).

## Interface
- Colours come from the tokens in `client/src/index.css`. Never write a hex value in a component. Status colours mean status or urgency only.
- Text sizes are 14, 16, 20, 24 and 32 px only: `text-sm`, `text-base`, `text-lg`, `text-xl`, `text-2xl`.
- Use the shared parts in `client/src/components/ui`. Every screen needs a loading skeleton, an empty state with a next step, and an error state with a way forward.
- Buttons say what they do ("Send report") and the toast repeats the words ("Report sent"). Sentence case, no emoji, no all-caps labels, no gradients.
- Touch targets are at least 44 px. Status always has an icon and a word.
