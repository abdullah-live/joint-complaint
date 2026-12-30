# Joint Complaint

[![CI](https://github.com/abdullah-live/joint-complaint/actions/workflows/ci.yml/badge.svg)](https://github.com/abdullah-live/joint-complaint/actions/workflows/ci.yml)

Write a joint complaint to a landlord or public authority, share one link, collect signatures, and download everything as one PDF. Self-hosted, in English and German.

| Signing | Organising |
|---|---|
| ![Signing page with the letter, name fields and a drawn signature](docs/sign.png) | ![Organiser page with QR code and signature list](docs/organiser.png) |

## Features

**Writing and collecting**

- **Eight templates**, for example for heating failures, mould, service charges, noise, schools and workplaces
- **Drafts** that only the organiser can see until they are published
- **Private link, QR code and a printable notice** for each complaint, with your own headline and the number of signatures
- **Signature goal** with a progress bar, and an optional deadline
- **Photos as evidence**, shown to signers and included in the PDF. Camera data such as the GPS position is removed.
- **Translations** of the letter into up to five more languages, added by the organiser. People always sign the original.

**Signing**

- **On any device**, by finger, pen or mouse, without an account. Names can use Latin, Greek or Cyrillic letters, so that every name prints.
- **Confirmation as a PDF** with the signed letter and a private withdrawal link
- **Locked content**: once someone has signed, the letter and photos cannot change. A revised version is a new complaint that needs new signatures; the original stays as it was signed.
- **Duplicate hints** that only the organiser sees

**Sending and afterwards**

- **PDF export** with the letter, a numbered signature table (Latin, Greek and Cyrillic characters) and then the photos, ready to print and staple. Blank lines can be added for people who sign on paper.
- **Status** from ready to send to resolved, which signers can see on their page
- **Follow-up letters** that refer to the original complaint
- **Automatic deletion** after a retention period you choose

One installation has one organiser and any number of complaints.

## Tech stack

| Part | Technology |
|---|---|
| App and API | [Next.js](https://nextjs.org) (App Router), React, TypeScript in strict mode |
| Database | MongoDB, with the official Node.js driver |
| Validation | Zod |
| PDF | jsPDF, created in the organiser's browser |
| Styling | One plain CSS file; Lora, DM Sans and DM Mono served by the app itself |
| Tests | Vitest and Playwright |
| Hosting | Vercel, or any server with Node.js 22 |

## Run it locally

You need Node.js 22.12 or newer.

```bash
npm install
cp .env.example .env.local
npm run hash-password      # copy the printed line into .env.local
```

Set `SESSION_SECRET` in `.env.local` as well; the file explains how. Then start the two parts in separate terminals:

```bash
npm run dev:db             # throwaway local MongoDB, downloaded on first use
npm run dev                # http://localhost:3000
```

Open <http://localhost:3000/admin> to sign in.

## Settings

All settings are environment variables, described in [.env.example](.env.example). The app does not start if a required one is missing.

| Name | Required | Purpose |
|---|---|---|
| `APP_URL` | yes | Public address. Requests from any other origin are refused. |
| `MONGODB_URI` | yes | Database connection |
| `ADMIN_PASSWORD_HASH` | yes | Hash of the organiser password |
| `SESSION_SECRET` | yes | Signs sessions; at least 32 random characters |
| `MONGODB_DB` | no | Database name, default `joint_complaint` |
| `RETENTION_DAYS` | no | Days until deletion after closing or the deadline, default 180 |
| `MAX_SIGNATURES` | no | Most signatures one complaint accepts, default 200, at most 10,000 |
| `TIME_ZONE` | no | For deadlines and dates, default `Europe/Berlin` |
| `DATA_PROCESSORS` | no | Hosting and database companies named in the privacy notice |
| `IMPRINT_URL` | no | Link to your legal notice |
| `TRUSTED_IP_HEADER` | no | Client IP header set by your own proxy (not needed on Vercel) |

A complaint without a deadline counts as finished after 365 days.

## Deploy to Vercel

1. Create a MongoDB Atlas database, and a database user with `readWrite` on that database only.
2. Import this repository in Vercel.
3. Add the settings above under **Environment Variables**. Use your `https://` address for `APP_URL`.
4. Deploy, then sign in at `/admin`.

Atlas must accept connections from Vercel, whose addresses change. If you allow all addresses, the database password is your only protection there, so make it long and random.

On another server, run `npm run build` and `npm start` behind a proxy that provides HTTPS and sets `TRUSTED_IP_HEADER`. Without it, clients could fake their address and avoid the rate limits. If the header holds several addresses, the last one counts, so it must be the one your proxy added.

Close port 3000 in the server's firewall, so that the app can be reached only through the proxy. If the proxy runs on the same server, you can also start the app with `npm start -- -H 127.0.0.1`, which accepts connections from that server only.

## How it is built

```text
src/
  app/            pages and API routes
    c/[slug]/     public signing page and privacy notice
    withdraw/     withdrawal page
    admin/        organiser area
    api/          JSON API; every route uses the wrapper in lib/http.ts
  components/     forms and buttons
  lib/
    schemas.ts    validation rules
    store.ts      all database reads and writes
    session.ts    organiser sign-in
    rate-limit.ts limits against abuse (client-ip.ts, view-limit.ts)
    png.ts        signature image checks
    pdf.ts        PDF layout
    i18n.ts       English and German texts
  proxy.ts        Content-Security-Policy
tests/            unit and browser tests
```

See [SECURITY.md](SECURITY.md) for the security design and its limits.

## Tests

```bash
npm run lint && npm run typecheck && npm test
npm run build && npx playwright install chromium && npm run test:e2e
```

Tests use a throwaway database and never read your `.env.local` database.

## Before you collect real signatures

- **You are responsible for the data.** Check that the built-in privacy notice fits your case, and that you have data processing agreements with your providers.
- **A drawn signature is a simple electronic signature.** Some procedures require handwritten signatures or an official form. Ask the recipient first.
- The app does not verify who signs. This project is not legal advice.

## Licence

[MIT](LICENSE). The bundled Noto Sans font is under the [SIL Open Font License](public/fonts/OFL.txt).
