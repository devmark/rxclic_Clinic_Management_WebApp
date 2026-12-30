# rxclic

**Your clinic, in sync.**

A multi-clinic management portal for independent practices. Each clinic can register patients, review bookings, maintain clinical records and issue branded prescriptions and invoices.

[Client workflow, architecture diagrams and data model](ARCHITECTURE.md)

## Examples

[Sign-in screen](docs/examples/landing.png) · [Sample prescription](docs/examples/record.pdf) · [Sample invoice](docs/examples/invoice.pdf)

The examples use fictional data. Run `node backend/test/examples.js` from the repository root to refresh both PDFs. Add a provider registration number in Settings and age and review instructions in Records & Rx when applicable.

## Quick start with Docker

Install Docker Desktop or Docker Engine with Compose. Run the following from the repository root in PowerShell. On a new checkout, create the environment file once and replace the sample password with a random one before the first start.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env before continuing
docker compose up --build --wait
docker compose ps
```

Open [rxclic](http://localhost:8080). No default accounts are created. The database uses a named volume. For existing installations, retain the Compose project name, PGDATABASE and PGUSER overrides in .env so the app continues using the same volume and credentials. Keep the original password in .env for later starts. Changing the environment variable alone does not reset a password on an existing database.

| Setting | Use |
|---|---|
| PGPASSWORD | Required PostgreSQL password. Keep .env private. |
| WEB_PORT | Host port, defaults to 8080 |
| SECURE_COOKIE | Leave at 0 on local HTTP. Set to 1 behind HTTPS. |

Use `docker compose logs -f app` to troubleshoot. `docker compose down` stops the services and preserves the database volume. The health check at [GET /api/health](http://localhost:8080/api/health) queries PostgreSQL.

## First clinic walkthrough

1. **Owner** — Choose Register at the site root. Use an email address and a password of 10–128 characters. Enter clinic details, provider name, currency and an optional PNG or JPEG logo up to 500 KB. Choose a permanent unique URL such as `oak-clinic`.
2. **Reception** — Open Patients, register the patient's name, then copy the invite. Share the URL and registration number privately with that patient. The first person with the number can claim it.
3. **Patient** — Open the clinic link in a separate browser profile. Register using the number, an email address and a password. Use all three again for future sign-ins. Request an appointment. A local link works on the host computer only.
4. **Scheduling** — Return to the admin browser and refresh. Approve or reject the request under Appointments. Calendar shows the day's schedule. Notifications are in-app.
5. **Visit** — Under Patients, choose Record. Enter diagnosis, treatment, prescription and patient instructions. Optionally attach a PDF, PNG or JPEG up to 1.5 MB. Both parties can open Records & Rx to download or print the prescription. All record fields are patient-visible.
6. **Billing** — Choose Bill on the patient card. Add services, quantities, rates, a discount and tax. Review the total and issue the invoice. Download or print under Billing. Use Mark paid after collecting payment separately. This records full payments only.
7. **Communication** — Publish articles to the clinic portal. Patients can read the articles and mark notifications as read.

## Development

Use Node.js 24 and npm. The test environment uses an embedded PostgreSQL implementation. It starts empty and discards test data on exit.

```powershell
Set-Location backend
npm ci
npm test
# Optional end-to-end check with installed Microsoft Edge
node test/browser.js
```

For local development with a disposable database, set `$env:EMBEDDED='1'` and `$env:HOST='127.0.0.1'` then run `npm start`. Open http://127.0.0.1:5000. The Docker image uses PostgreSQL via PGHOST, PGDATABASE, PGUSER and PGPASSWORD.

| Path | Responsibility |
|---|---|
| frontend/index.html, style.css | Application shell, responsive layout, reduced motion and themes |
| frontend/views.js | Login, onboarding, dashboards, forms and calendar |
| frontend/app.js | Browser events, requests, downloads and local theme preference |
| backend/src/server.js | Express routes, sessions, clinic permissions and validation |
| backend/src/db.js, schema.sql | PostgreSQL pool and initial schema |
| backend/src/pdf.js | Branded PDF rendering |
| backend/test/ | Isolation, workflow and browser tests |
| Dockerfile, docker-compose.yaml | Application image and persistent PostgreSQL service |

## Stage 1 boundaries

Use synthetic data for evaluation. This is a fresh schema with no import from earlier browser storage or databases. One administrator manages each clinic. Each browser profile has one active session. The calendar assumes one simultaneous appointment per clinic. PDF fonts support Latin text, so verify names and prescription text before printing. Documents use the latest clinic branding. There is no payment gateway, electronic signature, email delivery or password recovery.

Before using real patient information, complete security and privacy review, identity verification, invite expiry and recovery, audit logging, data retention, encrypted backups and restoration testing. Verify local prescription and invoice requirements. The current setup targets a local Docker host. EKS and managed database deployment are deferred.
