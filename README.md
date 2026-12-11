# Flâsh Ai Admin Panel Website

Burmese static site (GitHub Pages) + the Auth Worker API.
For the owner only — password-gated, no public access to user data.

> Status: **LIVE** — https://ziyinpromax.github.io/flash-ai-admin/
> (published 2026-12-11, v1.0.4). Worker URL wired in `config.js`
> (https://flash-ai-auth.zilin22290.workers.dev). Email (OTP)
> configured — SendGrid secrets live since 2026-12-11 15:04.

## Publish steps

1. Deploy the Worker first (see `../auth-worker/README.md`) and
   copy its URL.
2. Edit `config.js`: set `WORKER_URL` to that URL.
3. Publish with the repo script (uploads `index.html`, `app.js`,
   `config.js` to `ziyinpromax/flash-ai-admin` and enables Pages):
```sh
python3 ../tools/publish_v104.py
```
4. Open the Pages URL, e.g.
   `https://ziyinpromax.github.io/flash-ai-admin/` and log in
   with the admin password (the one whose hash is the Worker's
   `ADMIN_PASSWORD_HASH` secret).

## What it does
- Login with the admin password (token kept in sessionStorage only).
- Stats: total users, new today, blocked count.
- User list + search by Gmail / name / username. **Gmail only —
  no phone column** (identity moved to Gmail 2026-12-11).
- Per-user Block / Unblock (blocked users cannot log in — the app
  checks status on login and shows a plain message).
- Delete user, recent login activity.
- AI Models (v1.0.8 Phase A): add Model Name + Key + provider +
  model id + version (+ endpoint URL for Other), mark one model
  as the Workflow Expert, delete models. Keys are shown only
  masked (first 4 + last 4) after saving, never again in full.
- Task Models (v1.0.8 Phase B): for each of the six tasks
  (Code Writer, Q&A အမေးအဖြေ, Website, APK / Web App Builder,
  Workflow, My Phone Control) pick which model answers it
  (dropdown of existing models + "— none —" to clear), Save per
  task. One chat for all tasks — each task uses its assigned
  model. Display names only, never keys.
- Never shows user passwords or OTP codes (the API never returns them).
