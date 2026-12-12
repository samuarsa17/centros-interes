# Centros de Interés — I.E. San Francisco de Asís

Web application for signing students up for **Centros de Interés** and assigning them to one. Centros de Interés
are extracurricular groups at a public school in Bucaramanga, Colombia, such as robotics, dance, football and
creative writing. It was built as an internship project for the Software Development Technology program at UNAB.

- Live site: **https://centros-interes-sfa.pages.dev**. It is hosted on Cloudflare Pages and redeployed on every
  push to `main`.
- Data and authentication: **Supabase** (PostgreSQL, Auth, Row Level Security and Edge Functions).
- The code, identifiers, comments and user interface are in **Spanish**, the language of the school.

Spanish version: [`README.md`](README.md). The full documentation is in Spanish, in [`docs/`](docs/).

## Users

| Role | How they sign in | What they can do |
|---|---|---|
| **Student** (grades 1–11) | School ID code and the password printed on their card | Pick 3 groups in order of preference, only among the ones open to their grade and only while sign-up is open. |
| **Lead teacher** | School email and the password printed on their card | See their groups and, once the assignment is **approved**, the list of their students, downloadable as Excel. Read-only. |
| **Coordination** | Email, password and a 6-digit code from an authenticator app (two-factor authentication is mandatory) | Manage the groups, teachers, students and their accounts. Open and close sign-up. Generate, adjust and approve the assignment. Download the reports. |

Preschool students do not sign in. Their homeroom teachers choose a group for the whole class.

## How the assignment works

The algorithm assigns students in three rounds: first choices, then second choices, then third choices. Each group
has a capacity, 35 by default. When a group has more applicants than free places, a **seeded random draw** picks who
gets in, and the places are split in proportion among the classes, so the same seed always gives the same result.
Students left without a place are marked **pending**, with the reason.

Coordination reviews the proposal and can make manual adjustments. Each adjustment needs a written reason, can never
go over capacity and is logged. Then coordination approves the proposal. The database records every generation,
approval and reopening in a log that cannot be edited.

## Architecture

```
Browser (React 19 + TypeScript)  ──►  Supabase: Auth · REST API (RLS) · Edge Functions · PostgreSQL
        ▲
Cloudflare Pages  ◄── GitHub (main)
```

The frontend has three layers:
- `src/pages`: the screens;
- `src/data`: data access, the only layer that talks to Supabase;
- `src/lib`: pure business rules, unit-tested.

Each data module defines an **interface**, such as `RepositorioOferta`. Screens receive it through a `fuente` prop.
In the app it is the Supabase implementation; in screen tests it is an in-memory implementation that applies the
same rules (`src/data/enMemoria.ts`), and that one is never bundled.

Every business rule is enforced **twice**:
- in the UI, to give immediate feedback;
- in the database, through RLS policies, triggers and all-or-nothing RPC functions, so the rules cannot be bypassed.

The browser only ever holds the publishable key. The secret key lives in the Edge Functions that create accounts.

## Running locally

Requirements:
- [Node.js](https://nodejs.org) 22 or later;
- a `.env.local` file with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Use the publishable key only,
  never the secret one.

```bash
npm install      # install dependencies
npm run dev      # start the app at http://localhost:5173 (real sign-in against Supabase)
npm test         # run the 242 automated tests (Vitest: business rules and screens)
npx tsc -b       # type-check
npm run lint     # lint (oxlint)
npm run build    # type-check and build the production bundle into dist/
```

`ejemplos/estudiantes_prueba.xlsx` contains **fictitious** students for trying the Excel import. `npm run simulacion`
re-runs the 2027 simulation with 928 fictitious students.

## Rebuilding the database from scratch

The first 9 tables were created directly in Supabase, before migrations were used. So the migrations alone are not
enough, and the database is rebuilt from the full snapshot in `supabase/esquema/`. Details are in
[`supabase/esquema/LEEME.md`](supabase/esquema/LEEME.md). The order is:

1. Create an empty Supabase project.
2. **Base schema:** run `supabase/esquema/esquema_2026-12-11.sql`. It creates the tables, functions, triggers, RLS
   policies and grants.
3. **Migrations:** do **not** run them. The 15 files in `supabase/migrations/` are already included in the schema
   and are kept as change history.
4. **Group offer data:** run `supabase/esquema/datos_oferta_2026-12-11.sql`, or load a full backup instead.
5. Deploy the three Edge Functions and set the `ORIGENES_PERMITIDOS` secret.
6. Create the first coordination account with `app_metadata.rol = "coordinacion"`.
7. Set the new project URL and publishable key in Cloudflare Pages.

## Repository layout

```
src/pages/          Screens and their tests (*.test.tsx)
src/data/           Data-access interfaces, Supabase implementations, in-memory test implementations
src/lib/            Pure rules: assignment algorithm, validations, reports, with unit tests
src/pruebas/        Fictitious data and helpers for the screen tests
supabase/esquema/   Full database schema and the school's group offer, to rebuild the database
supabase/migrations/  Schema changes (already applied, and included in esquema/)
supabase/functions/   Edge Functions: create and reset student and teacher accounts
scripts/            2027 simulation, backup script and manual tests against Supabase
docs/               Technical document, user and operations manuals, diagrams, validation log, presentation
```

## Privacy

The students are minors, and their data is protected under Colombian Law 1581 of 2012.
- Students never see the lead teacher, the capacity or their own assignment.
- Teachers only see their own students, only after approval, and never their ID code or their preferences.
- The sign-in error is the same for an unknown code and for a wrong password.
- The code and the tests use only fictitious data.

## Author

Samuel Arévalo Sánchez. Tutor: Meredy Siza Moreno.
