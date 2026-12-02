# Pathology Lab website

TanStack Start (React 19, streaming SSR, type-safe file routes) in front of Frappe.
**Frappe is the only source of truth**: tests, prices, packages, lab settings, bookings,
reports and staff accounts all live there. This app keeps no database of its own.

```
Browser ──HTML stream / server functions──▶ TanStack Start (Node)
                                              src/functions/*  →  src/server/frappe.ts
                                              • "Lab Website" API token (public pages)
                                              • staff member's own Frappe session (/desk, /admin)
                                              ▼
                                     Frappe  /api/method/pathology_lab.api.*
```

The browser never calls Frappe. Secrets and the staff `sid` stay on the server; the
Frappe site can stay private to the website host.

## Where things live

| | |
|---|---|
| `src/routes/` | Pages. `tests.index.tsx` keeps filters in the URL (`?q=&cat=&maxPrice=&fast=&sample=&sort=&view=`) and streams results; `tests.$slug.tsx` renders SEO `<head>` from Frappe; `_staff.*` is guarded by the Frappe session. |
| `src/functions/` | `createServerFn` RPCs (zod-validated) — the only bridge to Frappe. |
| `src/server/` | Server-only: env, Frappe client, sealed staff-session cookie. |
| `src/queries/` | TanStack Query options shared by loaders and components (SSR-hydrated). |
| `src/routes/api/reports.$labTest.ts` | Streams a released Lab Test PDF from Frappe. |
| `../pathology_lab/api/` | Whitelisted Frappe methods (`catalog`, `booking`, `reports`, `desk`, `admin`, `auth`). |
| `../pathology_lab/services/` | Catalogue + booking rules (prices and totals are computed here, never trusted from the browser). |

## Frappe setup (once per site)

```bash
bench --site <site> migrate                                   # custom fields, roles, permissions
bench --site <site> execute pathology_lab.setup.demo.seed           # optional: the 18 demo tests + 4 packages
bench --site <site> execute pathology_lab.setup.website_user.create # prints FRAPPE_API_KEY / FRAPPE_API_SECRET
```

Staff need the **Lab Staff** role on their Frappe user. After signing in they land on `/desk`
(the day's lab visits: confirm, mark sample collected / completed, mark paid) and can switch to
`/admin` (tests & prices).

To put a test on the website: open the Lab Test Template in Desk → *Website* section →
set a URL slug, category, MRP, fasting hours, report time, and tick *Listed on website*.
Packages are Lab Test Templates of type *Grouped*. Opening hours, contact details and the visit
slot schedule (a Practitioner Schedule) are on **Website Settings → Lab Website**. Patients visit the
lab; there is no home collection and no collection fee.
Bookings arrive as **Sales Orders** (*Lab Booking* tab, `SAL-ORD-YYYY-#####`); link a submitted Lab
Test to its booking (*Website booking* field) and the patient can download it from `/reports`.

## Run it

```bash
cp .env.example .env    # fill in FRAPPE_URL, the API key/secret, and a 32+ char SESSION_SECRET
npm install
npm run dev             # http://localhost:3000 (bench must be running)
```

Production (any Node 22 host that can reach Frappe):

```bash
npm run build           # → .output/
PORT=3000 npm start     # node --env-file-if-exists=.env .output/server/index.mjs
```

Put it behind HTTPS (the staff cookie is `Secure` in production). Set `FRAPPE_SITE` if
`FRAPPE_URL` points at a multi-site bench by IP.

## Checks

```bash
npm run typecheck
bench --site <site> run-tests --module pathology_lab.tests.test_website_api
bench --site <site> run-tests --module pathology_lab.tests.test_desk
```
