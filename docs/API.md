# GreenCampus API contract

Base path `/api`. Bodies are JSON, except where **multipart** is noted. The session is an httpOnly cookie.
Ids are strings called `id`. Dates are ISO strings. A missing value is `null`, never left out.

**Errors** always look like this. `fields` maps a form field to its message. `code` is one of `LOGIN_REQUIRED`, `NOT_APPROVED`, `PASSWORD_CHANGE_REQUIRED` or missing.

```json
{ "error": { "message": "Check the highlighted fields and try again.", "fields": { "mobile": "Enter a 10-digit mobile number." }, "code": null } }
```

**Status codes:** 400 invalid input, 401 not logged in, 403 not allowed, 404 not found, 409 conflicts with the current state, 429 too many tries.
**Paged lists** return `{ items, page, pages, total }` and accept `page` (from 1) and `limit` (default 20, max 100). A page past the end returns the last page, so use the `page` in the answer.

## Shared shapes

```ts
Department  { id, name, code, isCommonArea }
Location    { id, block, floor, name, label, active }        // label: "IT Block, 2nd floor, Lab 2"
Account     { id, name, email, collegeEmail, mobile, role, department: Department|null, rollNo, regNo, photo,
              accountStatus, rejectReason, mustChangePassword, isSample, createdAt, approvedAt }

role          "student" | "faculty" | "hod" | "campus_admin"
accountStatus "pending_approval" | "active" | "rejected" | "deactivated"
category      "water" | "electricity" | "waste" | "green" | "other"
severity      "low" | "medium" | "high"
status        "pending" | "in_progress" | "resolved"

IssueSummary {
  id, code, category, severity, description, status, priority,
  verified,            // true once any faculty member verified it
  supportCount, verifyCount, reopenCount,
  overdue,             // not resolved and past dueAt
  dueAt, createdAt, resolvedAt,
  photo,               // first "before" photo
  department: Department, location: Location, exactSpot, isSample,
  isMine, supportedByMe, verifiedByMe,
  needsCheck,          // the reporter still has to say if it is fixed
  can: { support, verify }
}

IssueDetail = IssueSummary + {
  beforePhotos: string[], afterPhotos: string[],     // newest fix last
  remark,              // the HOD's remark from the latest fix
  resolvedBy: { name, role } | null,
  resolutionHours,     // reported to resolved, 1 decimal, or null
  rating: { stars, comment, at } | null,
  reporter: { id, name, role, department, rollNo, regNo, mobile } | null,
                       // null unless the viewer is the reporter, the issue's HOD or the campus admin.
                       // rollNo, regNo and mobile are null for an HOD when the reporter is from another department
  history: [{ id, action, note, photo, at, who }],
                       // who: "You", a staff name, or "A student" / "A faculty member" / "The reporter" / "GreenCampus"
  can: { support, verify, start, resolve, setCategory, remark, hide, move, cancel, confirm, reopen }
}
```

`can` is worked out on the server for the person asking. The website shows a button only when its flag is true.
History actions: `reported supported verified category_changed remark started resolved confirmed reopened moved escalated hidden`.

## Public (no login)

| Route | Returns |
| --- | --- |
| `GET /health` | `{ ok, name, time }`. 503 with `ok: false` while the database is unreachable |
| `GET /public/options` | `{ departments: Department[] (no common areas), securityPhone: string\|null, twoFactor: boolean }` |
| `GET /public/map` | `{ blocks: [{ department: Department, block, open, priority, high }], totals: { open, resolved } }` counts only. `open` is pending + in progress, `priority` is their summed priority, `high` is true if any is high severity or overdue. Every active block is listed, even with 0 open |

## Accounts: `/auth`

| Route | Body | Returns |
| --- | --- | --- |
| `GET /me` | | `{ user: Account\|null }`, always 200 |
| `POST /signup/student` **multipart** | `name, email, collegeEmail?, mobile, rollNo, department (id), password`, file `idCard` | 201 `{ user }`, signed in, `pending_approval` |
| `POST /signup/faculty` **multipart** | `name, email, mobile, regNo, department (id), password`, files `photo`, `idCard` | 201 `{ user }` |
| `PUT /application` **multipart** | Rejected person only. Same fields as sign-up without `password`; files optional | `{ user }` back to `pending_approval` |
| `POST /login` | `{ email, password }` (email or college email) | `{ user }`, or `{ twoFactorRequired: true, challenge }` |
| `POST /google` | `{ credential }` from Google Identity Services | `{ user }` when that address has an account, else `{ needsSignup: true, signup: { name, email, token } }` |
| `POST /verify-code` | `{ challenge, code }` | `{ user }` |
| `POST /logout` | | `{ ok: true }` |
| `POST /check-id-card` **multipart** | `name`, `idNumber`, file `idCard` | `{ ok, reason, found: { college, name, idNumber }, checked }`. Reads the card without saving anything, so the sign-up screen can show the result before the account is made |
| `POST /change-password` | `{ currentPassword, newPassword }` | `{ user }`. 10+ characters for the campus admin, 8+ for others |
| `POST /forgot-password` | `{ email }` (email or college email) | `{ ok: true }` always. Emails a 24-hour link to the account's main email. Nothing is sent for the campus admin, a deactivated account, or within 2 minutes of the last link. 5 tries per 15 minutes |
| `PATCH /profile` **multipart** (active) | `mobile?`, file `photo?` (at least one) | `{ user }`. Name, roll and registration numbers cannot be changed |
| `GET /set-password/:token` | | `{ name, email, department: Department\|null }`, 404 if used or expired |
| `POST /set-password` | `{ token, password }` | `{ user }`, signed in |

**Continue with Google.** `POST /google` verifies the credential with Google and uses only the address Google confirms. An existing
account (matched on `email` or `collegeEmail`) is logged in exactly as the password login does, with the same cookie and the same rules
for waiting, rejected and deactivated accounts. The campus admin is refused with 403 and must use the email and password. An address
with no account gets `needsSignup`, and its 20-minute `token` goes to the sign-up form.

Both sign-up routes accept an optional `googleToken` field. With it, `password` is not required and no password is stored, and the
address comes from the token, so anything in the `email` field is ignored. An expired or invalid token gives 401 with
`code: "GOOGLE_RESTART"`. Someone who signed up this way, and then tries the password form, is told to use Google instead.
Without `GOOGLE_CLIENT_ID` on the server, `POST /google` answers 503 and the client hides the button.

`GET /id-documents/:userId` returns the image itself. Only the owner, the reviewing HOD (students and faculty of their department) and the campus admin may open it. An HOD's own card is for the owner and the campus admin only. Anyone else gets 403.

## Approvals: `/approvals` (HOD for their department, campus admin for all)

| Route | Body | Returns |
| --- | --- | --- |
| `GET /?status=pending_approval&q=&department=&role=&page=` | | Paged `Applicant[]` plus `pendingCount`. `Applicant` = `Account` + `{ hasIdCard, departmentHasHod }` |
| `POST /:id/approve` | | `{ user }`. Deletes the ID card, emails the person |
| `POST /:id/reject` | `{ reason }` | `{ user }`. Emails the reason |
| `POST /bulk-approve` | `{ ids: [] }` | `{ approved, skipped }` |

## Campus admin only: `/admin`

| Route | Body | Returns |
| --- | --- | --- |
| `GET /departments` | | `{ items: [Department + { hod: Hod\|null, counts: { people, locations, openIssues } }] }`, `Hod` = `Account` + `{ passwordSet }` |
| `POST /departments` | `{ name, code }` | 201 `{ department }` |
| `PATCH /departments/:id` | `{ name?, code? }` | `{ department }` |
| `DELETE /departments/:id` | | `{ ok }`, 409 if it still has people, places or issues |
| `POST /departments/:id/hod` **multipart** | `name, email, mobile, regNo, replace?`, files `photo`, `idCard` | 201 `{ department }`. 409 if there is an HOD and `replace` is not `"true"` |
| `POST /departments/:id/hod/promote` | `{ userId, replace? }` | `{ department }`. Approved faculty of that department only |
| `DELETE /departments/:id/hod` | | `{ department }`. Deactivates the HOD |
| `GET /departments/:id/faculty` | | `{ items: Account[] }` active faculty who can be promoted |
| `GET /locations?department=` | | `{ items: [Location + { department: Department, issueCount }] }` |
| `POST /locations` | `{ department, block, floor, name }` | 201 `{ location }` |
| `PATCH /locations/:id` | `{ block?, floor?, name?, active? }` | `{ location }` |
| `DELETE /locations/:id` | | `{ removed: "deleted"\|"switched_off" }` (switched off when it has issues) |
| `GET /users?q=&role=&department=&status=&page=` | | Paged `[Account + { passwordSet }]` |
| `POST /users/:id/deactivate` / `reactivate` / `password-link` | | `{ user }`. `password-link` emails a new 24-hour link |
| `DELETE /users/:id` | | `{ ok }`. Only a student or faculty account that was never approved, which frees its roll number, mobile and email. 409 for anyone else |
| `GET /audit?q=&page=` | | Paged `[{ id, actorName, action, target, note, createdAt }]` |
| `GET /outbox?state=&page=` | | Paged `[{ id, to, subject, state, error, attempts, sensitive, createdAt, sentAt }]` plus `smtpReady`. state: `queued sent failed not_sent` |
| `GET /outbox/:id` | | `{ email }` = the above + `html` with photos pointing at real addresses |
| `POST /outbox/:id/retry` | | `{ email }`, 409 when `sensitive` |
| `GET /qr?department=` | | `{ publicUrl, items: [{ location: Location, department: Department, url, image }] }`, `image` is an SVG data URL, `url` is `PUBLIC_URL/report?loc=<id>` |

## Issues: `/issues` (approved accounts)

Students and faculty can read every issue on campus. An HOD can read and change only their own department: anything else is 404.

| Route | Body | Returns |
| --- | --- | --- |
| `GET /` | Filters below | Paged `IssueSummary[]` |
| `GET /mine` | `page` | Paged, plus `counts: { total, pending, in_progress, resolved }` |
| `GET /similar?location=&category=` | | `{ items: IssueSummary[] }` open issues at that place, max 5 |
| `POST /` **multipart** (student, faculty) | `location (id), exactSpot?, category, severity, description`, files `photos` (1 to 3) | 201 `{ issue: IssueDetail, notified: "HOD"\|"campus admin" }` |
| `GET /export.csv` (HOD, campus admin) | Same filters | CSV download |
| `GET /:id` | id or code such as `GC-0001` | `{ issue: IssueDetail }` |
| `POST /:id/support` (student) | | `{ issue }`. Not your own, once only |
| `POST /:id/verify` (faculty) | | `{ issue }`. Not your own, once only |
| `POST /:id/start` (HOD, campus admin) | | `{ issue }` pending to in_progress |
| `POST /:id/resolve` **multipart** (HOD, campus admin) | `remark`, file `photo` | `{ issue }` in_progress to resolved |
| `PATCH /:id` (HOD, campus admin) | `{ category }` | `{ issue }` |
| `POST /:id/remarks` (HOD, campus admin) | `{ note }` | `{ issue }` |
| `POST /:id/hide` (HOD, campus admin) | `{ kind: "duplicate"\|"spam", reason }` | `{ ok: true }`. Once resolved, only the campus admin can |
| `POST /:id/move` (campus admin) | `{ location (id), note? }` | `{ issue }`. The location decides the new department |
| `POST /:id/cancel` (reporter) | | `{ ok: true }`. Only while pending. The report leaves every list and count |
| `POST /:id/confirm` (reporter) | `{ stars: 1-5, comment? }` | `{ issue }` |
| `POST /:id/reopen` **multipart** (reporter) | `reason`, file `photo?` | `{ issue }` resolved to in_progress |

**Filters:** `category, status, severity, department (id), location (id), block, from, to (YYYY-MM-DD, campus time), q, overdue=1, verified=1, sort=priority|newest|oldest, page, limit`. `category`, `status` and `severity` accept a comma-separated list; `status=open` means pending and in progress. `priority` sorts by priority, then oldest first. The default sort is `priority` for HOD and campus admin and `newest` for everyone else. `q` searches code, description, exact spot and place names.

`GET /locations` (approved accounts) returns `{ departments: [Department + { locations: Location[] }] }`, active places only, for the report form and filters.

## Dashboard and engagement (approved accounts)

`GET /dashboard?days=7|30|90` (default 30, sets the length of `trend`) returns the following. An HOD gets their department only; everyone else gets the campus.

```ts
{ scope: "campus" | "department", department: Department|null,
  totals: { total, pending, in_progress, resolved, overdue },
  byCategory: [{ category, total, pending, in_progress, resolved }],       // always all five
  byDepartment: [{ department: Department, total, pending, in_progress, resolved }],
  trend: [{ date: "2026-12-01", reported, resolved }],                      // `days` days, campus time, no gaps
  averageResolutionHours: number|null,
  averageRating: { stars, count } | null,
  ratings: [{ department: Department, stars, count }],
  sdg: [{ goal: 6, name, category, total, resolved }],
  mine: { total, pending, in_progress, resolved } | null }                  // students and faculty
```

`GET /leaderboard` returns
```ts
{ students: [{ rank, name, department: Department, resolved, badge, isMe }],   // top five, at least 1 resolved
  departments: [{ rank, department, total, resolved, resolutionRate, averageResolutionHours, averageRating }],  // no common areas; rate 0 to 1; averageRating is a number|null here, not { stars, count }
  me: { resolved, badges: [{ key, name, threshold, earned }], next: { name, remaining }|null } | null }
```

`GET /insights` (HOD, campus admin) returns `{ items: [{ id, tone: "urgent"|"advice"|"good", category, title, detail, action, link }] }`. `link` is a path in the website such as `/manage/queue?location=<id>&category=water`.

## Notifications: `/notifications`

Open to everyone with a login, including people who are waiting or rejected, because that is how they learn the result.

| Route | Returns |
| --- | --- |
| `GET /` | `{ items: [{ id, text, link, issueId, createdAt, readAt }] (latest 40), unread, pendingApprovals }`. `pendingApprovals` is a number for HOD and campus admin, otherwise null |
| `POST /read` `{ ids? }` | `{ unread }`. Without `ids`, marks everything read |

## Live updates

Socket.IO on the same address. `changed` `{ topic: "issues"|"people" }` and `notification` tell the browser to ask the API again.

## Links used in emails and notifications

`/issues/:id` for any issue (staff are sent on to the queue), `/manage/approvals`, `/waiting`, `/set-password?token=...`, `/report?loc=<locationId>`.

## Workers and tasks

| Route | Who | Body | Returns |
| --- | --- | --- | --- |
| `GET /workers` | HOD, campus admin | | `{ items: [{ id, name, email, phone, trade, available, busyWith }] }` |
| `POST /workers`, `PATCH /workers/:id`, `DELETE /workers/:id` | campus admin | `{ name, email, phone, trade, available? }` | `{ worker }` or `{ ok }` |
| `GET /issues/:id/task` | HOD, campus admin | | `{ task, suggestedTrade, canAssign, emailReady }` |
| `POST /issues/:id/assign` | HOD, campus admin | `{ workerId, note? }` | 201 `{ task }`, 409 if the worker is busy or the issue already has a task |
| `POST /issues/:id/task/approve`, `/send-back` `{ reason }`, `/cancel` | HOD, campus admin | | `{ ok }` |
| `GET /tasks/:token`, `GET /tasks/:token/photos/:index` | the private link | | `{ task }` or the photo. Never says who reported it |
| `POST /tasks/:token/accept`, `/start`, `/decline` `{ reason }`, `/submit` **multipart** `remark`, `photos` | the private link | | `{ task }` |

`trade`: `plumber electrician cleaner gardener general`. Task `state`: `sent accepted started submitted approved declined cancelled`.

## Help assistant

`POST /assistant` (no login) `{ message, lang: "en"|"te" }` returns `{ reply, link, source: "ai"|"guide" }`. `ai` needs `GEMINI_API_KEY`; otherwise the built-in guide answers.
