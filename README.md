# OotaGPT

A practical smart mess management and food waste optimisation application for a single college mess operator. Record meal-level waste, manage the weekly timetable and grocery stock, and use evidence from your kitchen to plan better meals.

**Deployment boundary:** authentication is intentionally absent. Run locally or in a trusted demonstration environment. For private Vercel demonstrations, enable Deployment Protection; see deployment security below. Seeded records are synthetic demonstration data, not evidence of real-world waste reduction.

## Problem and solution

Fixed menus and preparation quantities can overlook attendance, available stock and historical waste. OotaGPT records plate waste, unserved cooked surplus and preparation waste separately, computes deterministic analytics, and asks Groq (with automatic Gemini fallback) for practical menu and operational suggestions. No custom machine learning model is trained.

## Features

Exactly five primary pages:

- **Dashboard:** database-derived summary metrics, daily trends, category distribution, waste by meal, normalised menu combination performance, recent logs, highest/lowest waste meals, inventory summary and latest AI summary; 7-day, 30-day and all-time filters.
- **Weekly Menu:** editable Monday–Sunday timetable with four meals daily. Commas add/remove dishes. One active timetable, saved to MongoDB.
- **Daily Waste Log:** create, edit, delete with confirmation, date/meal filters, pagination, sorting, menu autofill and editable historical snapshots. Preview consumption and cooked waste before saving.
- **Grocery Inventory:** manual quantities, case-insensitive search/uniqueness, expiry and out-of-stock indicators. Quantities in incompatible units are never summed.
- **AI Recommendations:** persisted structured analysis, category/priority grouping, deterministic cooking quantities, proposed seven-day menu with reasoning, suggested purchases and explicit confirmation before menu replacement.

All pages include loading/error/empty handling; mutations show toast feedback. The layout uses a forest-green identity, responsive navigation, accessible labelled inputs, Lucide icons and shadcn-style Radix UI components.

## Stack and architecture

React + Vite + TypeScript + Tailwind CSS + React Router + Recharts → same-origin `/api` → one Express Node.js Function on Vercel → Mongoose + MongoDB Atlas. Only the backend calls Groq and Gemini. Analytics are shared by the dashboard and AI input preparation.

```text
OotaGPT/
├── api/index.ts                 # One Vercel Node.js Function; no listen()
├── vercel.json                  # Root install/build, API and SPA routing
├── .env.example                 # Production and local variable reference
├── frontend/
│   ├── src/
│   │   ├── components/ui/       # Button; common dialogs, tables and states
│   │   ├── pages/               # Five primary pages
│   │   ├── services/            # API client and calendar helpers
│   │   ├── types/
│   │   ├── App.tsx
│   │   └── styles.css
│   └── .env.example
├── backend/
│   ├── src/
│   │   ├── config/              # Validated environment
│   │   ├── models/              # Four Mongoose models
│   │   ├── services/            # Analytics and AI providers
│   │   ├── validators/          # Shared Zod request/response schemas
│   │   ├── tests/               # Unit, mocked provider and isolated DB tests
│   │   ├── app.ts               # REST routes and central error handling
│   │   └── server.ts
│   ├── scripts/seed.ts
│   └── .env.example
├── package.json
└── package-lock.json
```

Routes live in a single Express module to keep this project small. Frontend forms import the backend's pure Zod schemas; these contain no environment variables or credentials.

## Local installation

Prerequisites: Node.js **22.x** (22.12+; `.nvmrc` and workspace engines agree), npm, and MongoDB (local community edition or Atlas).

```sh
npm install
cp backend/.env.example backend/.env
```

Start a local MongoDB service, or configure Atlas below. Then:

```sh
npm run seed
npm run dev
```

If port 5000 is occupied (for example, by macOS AirPlay Receiver), set `PORT=5001` in your server environment file. Restart `npm run dev`; Vite reads the same port automatically. No frontend URL variable is needed.

Open http://localhost:5173. Browser API requests use http://localhost:5173/api and are proxied to the local Express port (5000 by default). `npm install` at the root installs both workspaces. `npm run dev` starts both concurrently and stops both when interrupted.

Local server variables can live in root `.env` or the existing `backend/.env`. Process variables take precedence, followed by root `.env`, then `backend/.env`. Tests never load these files; Vercel production reads `process.env` directly. Only MongoDB connectivity is required for core functionality. AI provider credentials can remain blank.

### MongoDB Atlas

Create a cluster, create a database user with read/write permissions for your target database, and allow your development machine's IP in Atlas Network Access. Copy the connection URI into `backend/.env`, URL-encoding credentials when needed:

```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@YOUR_CLUSTER/ootagpt_demo
```

Do not commit credentials. Local startup fails clearly if MongoDB cannot be reached; production API requests return a safe 503. Existing unique indexes initialise on the first connection; they are never dropped or synchronised destructively.

### Environment variables

Backend (`backend/.env`):

| Variable                       | Purpose / default example                                    |
| ------------------------------ | ------------------------------------------------------------ |
| `PORT`                         | API port, `5000`                                             |
| `NODE_ENV`                     | `development`, `test`, or `production`                       |
| `MONGODB_URI`                  | Required; `mongodb://localhost:27017/ootagpt_demo`           |
| `FRONTEND_URL`                 | Optional extra authorised origin; not required in production |
| `GROQ_API_KEY`                 | Optional backend-only Groq key                               |
| `GROQ_MODEL`                   | Optional supported Groq model ID                             |
| `GEMINI_API_KEY`               | Optional backend-only Google AI Studio key                   |
| `GEMINI_MODEL`                 | Optional Gemini model ID; `gemini-3.5-flash-lite`            |
| `FOOD_QUANTITY_BUFFER_PERCENT` | Heuristic buffer, default `5`, valid 0–50                    |

The frontend needs no environment variables. Requests always use relative `/api` URLs. The Vite development proxy reads `PORT` from process/root/backend environment configuration (default 5000). `VITE_API_URL` is ignored and can be removed from old local files. Never put secrets in `VITE_` variables.

### AI providers: Groq primary, Gemini fallback

Groq remains primary. Each generation uses the same system instructions, aggregated analytics, manager constraints and Zod schema regardless of provider. A valid Groq response returns immediately; Gemini is called sequentially only after an eligible Groq failure. Both insights (including the legacy combined endpoint) and schedule generation/revisions use this shared service. Only the final locally validated result is saved, with its actual `provider` and `model`; legacy records without `provider` remain readable. The UI shows no intermediate provider error and preserves its previous result if generation fails.

Create a key in the [Groq console](https://console.groq.com/keys) and select an available model supporting JSON output. GPT-OSS 20B/120B use strict JSON Schema; other configured Groq models use JSON object mode. See [Groq structured outputs](https://console.groq.com/docs/structured-outputs).

For Gemini, obtain a Developer API key from [Google AI Studio](https://aistudio.google.com/api-keys). Add these server-side settings to `backend/.env` locally and to the appropriate Production/Preview environments in Vercel:

```env
GEMINI_API_KEY=your_google_ai_studio_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Keep `GROQ_API_KEY` and `GROQ_MODEL` for primary generation. Both pairs are independently optional: both means Groq then Gemini; one complete pair means that provider alone; neither leaves AI unavailable while non-AI features keep working. A partial pair is skipped. Restart the local backend after changing environment variables; Vercel changes require a redeploy. Never use a `VITE_` prefix for either key.

The official [Gemini 3.5 Flash-Lite documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) lists this stable low-latency model with structured output support (verified December 15, 2026). Model IDs stay configurable because availability and account quotas change. Confirm access in AI Studio; incompatible/unavailable models produce a safe generation error rather than invalid persisted data. Gemini uses the official `@google/genai` SDK, JSON MIME type and JSON Schema, followed by the same local Zod validation. No account-specific live Gemini compatibility check is possible without its key.

Fallback handles rate limits/token quota, 5xx, timeouts/network errors, invalid JSON/schema, invalid credentials, and unavailable/unsupported models. Quota failures switch immediately, without retries or waiting for reset. Safety refusals are terminal and never trigger fallback. Application input validation and database errors remain outside the fallback service. If all configured fallback services fail, the UI receives “AI services are temporarily unavailable. Please try again later.” Groq-only configurations retain their existing actionable errors.

All attempts share one **30-second deadline** within the unchanged 60-second Vercel function. With both providers configured, Groq gets at most 14 seconds; Gemini gets up to 15 seconds within the remaining budget, with 500ms reserved for finishing. No provider starts with less than 1 second remaining. Requests are aborted on timeout/completion; aborting cannot cancel work already executing at the remote provider. Gemini SDK retries are explicitly disabled (`attempts: 1`). Groq-only configurations retain one repair retry for malformed output within the same deadline; no quota retries. Insights allow 3,072 output tokens and schedules 4,096. Existing 30-day aggregated evidence, instruction limits and deterministic calculations are retained.

Safe structured `[AI]` function logs record operation, provider/model, duration, success/failure category, fallback, final provider and token counts when available. They exclude keys, prompts, raw responses and stored data. Vercel logs provide diagnostics; no extra infrastructure is used. Fallback improves availability but cannot guarantee it: both providers can exhaust quota or fail, and instance-local application rate/concurrency controls still apply.

## Seed data

`npm run seed` inserts one complete Indian mess menu, 18 inventory ingredients and up to 120 meal logs across the current 30-day window. Attendance varies by weekday/weekend and meal, with high/low waste combinations and groceries approaching expiry. Dates use the Asia/Kolkata calendar.

The seed never deletes or overwrites existing records; unique keys and insert-only upserts make reruns safe. By default the database name must end in `demo` or `test`. To intentionally add synthetic records to another database, set `SEED_ALLOW_NON_DEMO=true`. Prefer a separate demo database. No AI call is required.

## Commands and production

```sh
npm run dev          # Both apps
npm run seed         # Non-destructive demo data
npm run typecheck    # Both TypeScript projects
npm run lint         # ESLint for both workspaces
npm test             # Business logic, mocked providers and isolated MongoDB HTTP tests
npm run build        # frontend/dist and backend/dist
npm run start -w backend
```

Integration tests use `mongodb-memory-server`, which launches a real isolated MongoDB process with an ephemeral database. The first test run downloads a MongoDB binary and needs network/localhost process permissions. No application database or live provider credentials are used. Unit/provider tests alone: `npm exec -w backend -- vitest run src/tests/core.test.ts`.

Production uses the single-project Vercel configuration below. `npm run start -w backend` is retained for a conventional local Node server, but is never executed by the Vercel function. `npm run build` builds the static frontend, compiles the backend and checks the serverless entry without opening database connections or calling AI providers.

## Database collections

Mongoose timestamps are enabled throughout.

| Model / collection                   | Stored data                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `WeeklyMenu` / `weeklymenus`         | Singleton `_id: active`; seven days with dish arrays for breakfast/lunch/snacks/dinner                                   |
| `WasteLog` / `wastelogs`             | Date, meal type, menu snapshot, students, prepared kg, three waste weights and optional notes; unique `(date, mealType)` |
| `InventoryItem` / `inventoryitems`   | Name, unique normalised name, quantity, unit, optional expiry date/notes                                                 |
| `Recommendation` / `recommendations` | Validated AI output, deterministic quantities, generation timestamp, model, input constraints and source date range      |

Calendar dates are stored as validated `YYYY-MM-DD` strings; they are never converted to local-midnight timestamps. Existing waste snapshots do not change when menus change. Derived analytics are computed, not persisted.

## API

Success: `{ "success": true, "data": ... }`. Errors: `{ "success": false, "message": "..." }`. Validation returns 400, missing records 404, duplicates/concurrent generation 409, AI rate limits 429, unavailable credentials 503 and provider/structure failures 502/504. Request bodies are limited to 100 KB. No secrets or provider stack traces are returned.

| Method             | Endpoint                                  | Purpose                                                                                                       |
| ------------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| GET                | `/api/health`                             | Database connectivity                                                                                         |
| GET, PUT           | `/api/menu`                               | Read/replace active `{ days: [...] }` timetable                                                               |
| GET                | `/api/waste-logs`                         | Paginated `{ items, total, page, limit }`; `from`, `to`, `mealType`, `page`, `limit`, `order` (`asc`/`desc`)  |
| POST               | `/api/waste-logs`                         | Create log                                                                                                    |
| GET, PATCH, DELETE | `/api/waste-logs/:id`                     | Read/update/delete log                                                                                        |
| GET                | `/api/inventory`                          | Items, optional `search`                                                                                      |
| POST               | `/api/inventory`                          | Create ingredient                                                                                             |
| GET, PATCH, DELETE | `/api/inventory/:id`                      | Read/update/delete ingredient                                                                                 |
| GET                | `/api/analytics/dashboard`                | Analytics, optional inclusive `from` / `to`                                                                   |
| POST               | `/api/recommendations/generate`           | Optional `expectedStudents`, `additionalInstructions`                                                         |
| GET                | `/api/recommendations/latest`             | Latest saved result or null                                                                                   |
| POST               | `/api/recommendations/:id/apply`          | Replace menu, requires `{ "confirmed": true }`                                                                |
| POST               | `/api/recommendations/schedule/generate`  | Independent timetable generation; optional `expectedStudents`, `additionalInstructions`, `previousScheduleId` |
| GET                | `/api/recommendations/schedule/latest`    | Latest persisted timetable proposal, or null                                                                  |
| POST               | `/api/recommendations/schedule/:id/apply` | Confirmed timetable replacement; `{ "confirmed": true }` required                                             |

A waste log accepts `date`, `mealType` (`Breakfast`, `Lunch`, `Snacks`, `Dinner`), `menuItems` string array, positive integer `studentCount`, positive `foodPreparedKg`, nonnegative `plateWasteKg`, `surplusWasteKg`, `preparationWasteKg`, optional `notes`. Plate + surplus cannot exceed prepared food. PATCH merges supplied fields and validates the entire resulting record. Inventory accepts `name`, nonnegative `quantity`, `unit` (`kg`, `g`, `litres`, `ml`, `pieces`, `packets`), optional `expiryDate` and `notes`; empty expiry clears it.

## Analytics formulas

- Total recorded waste = plate + surplus + preparation.
- Cooked food waste = plate + surplus.
- Estimated cooked food consumed = prepared − cooked food waste.
- Cooked waste percentage = total cooked waste ÷ total prepared × 100.
- Cooked waste per student-meal = total cooked waste ÷ total students served.
- Prepared/consumed per student-meal = total prepared/consumed ÷ total students served.
- Suggested quantity per meal type = historical consumed per student × expected students × (1 + buffer percent / 100).

Aggregate percentages use ratios of sums, not averages of percentages. Empty denominators produce zero. A minimum of three records for a meal type is required for quantity suggestions; otherwise none are produced for that meal. Without a supplied attendance value, historical average attendance for each meal is rounded to an integer. The default 5% buffer is an initial heuristic, not a trained prediction.

Menu combinations are grouped after trimming, lowercasing, collapsing spaces and sorting dish names. Meal-level waste cannot establish that a particular dish is unpopular. Preparation waste is separate because raw ingredient input weight is unknown. Expired means before today; expiring soon includes today through three days ahead. Quantities are not automatically deducted.

## AI workflow and limitations

The backend retrieves the current menu, inventory and the last 30 calendar days of logs, calculates totals, attendance, daily trends, meal statistics, preparation/consumption ratios, inventory expiry counts and the top 10 waste-associated menu combinations. It sends this bounded evidence and optional constraints to the shared Groq/Gemini service. The model provides explanations and menu ideas; numerical cooking suggestions are always replaced with backend calculations. JSON is locally validated and saved only after validation. Groq and Gemini share one 30-second deadline; see the provider section for timeouts and retry rules. Generation is limited to three requests/minute/IP and one concurrent generation per function instance. These are best-effort, instance-local controls; parallel instances have independent memory.

The prompt forbids unsafe use of expired ingredients, discarded plate waste or cooked surplus, fabricated historical statistics, guaranteed reduction and unsupported nutrition claims. LLM text can still be imperfect and requires operator review. Exact recipes and ingredient needs are unavailable; suggested purchases are qualitative. No historical logs means waste-based recommendations are unavailable, although menu/inventory suggestions are allowed. Missing API keys, provider outages or invalid output leave the rest of the application functional.

No authentication, student accounts, payments, attendance system, automatic inventory deduction, supplier workflows, nutrition optimisation, custom ML, sensors, Redis, Docker, microservices or realtime infrastructure are included.

## Browser checks

`npm run test:e2e` uses locally installed Google Chrome and the running frontend at port 5173. **Run this against an isolated seeded demo database**, since it adds/deletes test records and temporarily edits/restores a menu cell. Start both applications with `npm run dev` first. These checks cover desktop CRUD, menu persistence after refresh, missing AI credentials and a 390px mobile drawer/layout. The AI credential error check expects both provider keys to be blank.

## Verification results

Verified during implementation:

- 55 unit/provider/database API tests passed after the serverless migration, including cold imports, cache concurrency/recovery, safe DB failures and bounded AI retries.
- 7 Chrome end-to-end checks passed against a fresh isolated seeded Express/MongoDB application through the relative `/api` proxy.
- TypeScript checking (frontend, backend tests and root serverless entry), ESLint and production builds passed.
- Dependency installation audit reported zero known vulnerabilities after updates.
- Seed inserted 120 valid meal logs and 18 groceries; a rerun inserted zero additional logs.

Live Groq connectivity and complete seven-day response validation were subsequently verified with a synthetic empty dataset; generation with stored data was subsequently verified with explicit user approval. Provider behavior was checked with mocked success, malformed JSON, retry, rate limit and network failure responses. Builds may print harmless third-party Zod comment-annotation warnings.

### Troubleshooting Groq generation

Restart the backend after changing `backend/.env`. Authentication errors, model availability, token/request limits and temporary outages now have distinct safe messages. Groq's HTTP 400 `json_validate_failed` / `failed_generation` responses trigger Gemini fallback when configured; Groq-only setups retain one structure-repair retry. Generated output is still validated before persistence. Insights specify a 3072-token completion budget and schedules 4096; GPT-OSS models use low reasoning effort and exclude reasoning from the returned content. Model-specific settings are not applied to other configured models.

The recommendation context omits MongoDB IDs/timestamps and notes, projects only evidence fields, and rounds model-facing weights/ratios to three decimals to keep requests within provider limits. Dashboard calculations and persisted waste records retain their original precision. Live end-to-end verification with operator-approved stored data succeeded: 120 source records, seven menu days, four deterministic quantity suggestions, and successful save/retrieval of the generated recommendation.

## Landing page

The public introduction is at `/`; the operational dashboard is now at `/dashboard`. The other workspace routes remain `/menu`, `/waste-log`, `/inventory` and `/recommendations`. The landing page works without MongoDB or Groq and contains a clearly labelled illustrative preview, not live analytics.

The landing uses the official React Bits TypeScript/CSS **BlurText**, **Magnet**, and **SpotlightCard** components, installed as local source under `frontend/src/components/react-bits/`. Their original license is preserved there. Motion preferences are respected, navigation works with keyboard and touch, and the FAQ and workspace preview are interactive.

Run `npm exec -- playwright test tests/landing.spec.ts` with the frontend running to check landing interactions, mobile navigation, dashboard entry and horizontal overflow without mutating application data.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for component and photo attribution.

## Workspace visual design

The operational workspace shares the landing page’s forest-green and lime palette. `frontend/src/workspace.css` scopes its styles to `.app-shell`, keeping landing styles independent. The refreshed dashboard includes a food-focused banner, seven database-derived metric cards, category proportion bars, a labelled donut chart, historical charts and quick links into operational pages. Shared navigation, cards, tables, forms and mobile navigation use the same design.

Read-only UI checks: `npm exec -- playwright test tests/workspace.spec.ts tests/landing.spec.ts`. These five checks cover metric values against real API data, 7/30-day/all-time filters, charts, all five mobile workspace routes, landing navigation and responsive overflow. They do not create, edit or delete application records.

## Deploy to Vercel — one repository, one project

The frontend and backend share **one Vercel project and domain**, deployed from this repository root. Vercel serves `frontend/dist` as static assets and runs `api/index.ts` as one Node.js Function that exports the existing Express app. `backend/src/server.ts` is local-only; it is not imported by the function. No Next.js migration, separate backend host, database migration or automatic seed is involved.

### Deployment steps and exact dashboard settings

1. Push the complete repository, including `api/`, both workspaces, `vercel.json` and `package-lock.json`, to GitHub. Never commit `.env` files.
2. Create an Atlas database and a database user with read/write and index-creation access for that database. Copy its URI and URL-encode credentials where needed.
3. Configure Atlas Network Access for your deployment's outbound connectivity. Serverless outbound addresses may vary; use an appropriate supported network policy. Allowing `0.0.0.0/0` grants broad network reachability and should only be considered deliberately with strong credentials and deployment access protection.
4. Import the GitHub repository into **one** Vercel project. Root Directory: the repository root (`.`), not `frontend` or `backend`.
5. Framework Preset: **Vite**. Install Command: **`npm ci`**. Build Command: **`npm run build`**. Output Directory: **`frontend/dist`**. Node.js Version: **22.x**. The tracked `vercel.json` declares these build values and the function duration.
6. Add server-side variables in Vercel Settings → Environment Variables for the desired Production/Preview environments: `MONGODB_URI` (required), `GROQ_API_KEY` and `GROQ_MODEL` (optional together), `GEMINI_API_KEY` and `GEMINI_MODEL` (optional fallback pair), `FOOD_QUANTITY_BUFFER_PERCENT=5` (optional; default 5). Vercel supplies production runtime variables. `PORT`, `FRONTEND_URL` and `VITE_API_URL` are not required for production.
7. Enable **Vercel Deployment Protection** where available for the intended demo audience, then deploy. Check that your plan supports the configured `maxDuration: 60`; if lowering it, also lower the AI time budgets and allow time for DB work.
8. Visit `https://YOUR_DOMAIN/api/health`; expect JSON with `success: true` and `data.database: connected`. Test an unknown `/api/...` URL; expect JSON 404, never frontend HTML.
9. Open and refresh `/`, `/dashboard`, `/menu`, `/waste-log`, `/inventory` and `/recommendations`. Verify JS/CSS and `/images/indian-thali.jpg` load. The existing singular `/waste-log` page route is preserved.
10. On a dedicated demo database, verify timetable updates, waste/inventory CRUD, analytics, saved recommendations and confirmed menu replacement. Seeding is optional and **manual**: run `npm run seed` locally with the intended Atlas URI. Deployment never seeds or deletes data.

No separate frontend/backend projects or external backend URL are needed. See [Vercel rewrite configuration](https://vercel.com/docs/routing/rewrites) and [function duration settings](https://vercel.com/docs/functions/configuring-functions/duration).

### API, SPA and static routing

`vercel.json` routes `/api/:path*` to `/api/index` before the SPA fallback. Express uses the original `/api/...` request path and query string, preserving all REST methods and contracts. The SPA rewrite explicitly excludes the `api` namespace. Vercel's filesystem routing serves existing static files; other frontend paths load `index.html` so React Router can handle refreshes. The default TypeScript Function runtime is Node.js, not Edge.

### Cached MongoDB connections

`backend/src/config/database.ts` caches a connection and pending connection promise on `globalThis`. Concurrent cold requests share the promise; warm requests reuse the pool. Failed promises are cleared so later requests can retry. A disconnected cached connection is replaced. Model registration reuses `mongoose.models` to avoid recompilation errors.

Each instance has its own pool (maximum 5 connections, minimum 0, 30-second idle limit, 5-second server selection/connect timeout, 10-second socket timeout). Queries have a 5-second maximum execution time. Pool reuse is **within a warm instance only**, not global across Vercel. Requests never disconnect after responding; no background workers or persistent filesystem writes exist. Startup/import/build never seeds data. Health and database-dependent routes await readiness; connection failures return structured 503s without secrets.

### Local Vercel-compatible workflow

Normal local development remains `npm install` then `npm run dev`, using Vite's `/api` proxy and the existing local Express listener. You do not need Vercel credentials for this workflow.

For Vercel's own emulator/build, first link your intended single project using `npx vercel link`, then retrieve its local settings with `npx vercel pull --environment=preview`. Environment files written by the CLI stay ignored. After linking, run:

```sh
npx vercel dev       # Single-origin Vercel emulator, usually port 3000
npx vercel build    # Local deployment build; does not deploy
```

These CLI commands require account access/project settings. The Vercel `devCommand` launches only the frontend on the CLI-assigned port; Vercel itself handles `/api`, and the standalone Vite proxy is disabled when `VERCEL` is set. They do not replace the normal development command. A static-only `vite preview` does not emulate `/api`; use the Vite dev proxy or `vercel dev` for full-stack checks.

### Security and serverless limits

Authentication is deliberately absent. A public deployment exposes **database mutation endpoints and potentially billable AI generation** to anyone who can access it. Protect private demonstrations with Vercel Deployment Protection where available. CORS and instance-local rate limiting are not authentication and do not prevent direct API requests. No Redis or shared limiter has been introduced.

Records persist in Atlas; in-memory generation/rate guards reset on cold starts and do not coordinate between instances. Cold starts and Atlas pool limits can affect latency. AI execution is synchronous and bounded; if a provider is slow or rate limited, generation fails safely without saving an invalid result. Keep the rest of the app usable without AI credentials. Large all-time analytics requests may need date filters to stay within the function/query budget.

### Troubleshooting deployment

- **HTML instead of API JSON:** deploy from the repo root with the committed `vercel.json`; check `/api/...` is not captured by another catch-all rewrite.
- **503 from health:** verify `MONGODB_URI`, Atlas credentials/network access and environment scope, then redeploy. Never copy the URI into a Vite variable.
- **404 on browser refresh:** ensure the SPA rewrite and `frontend/dist` output directory are configured.
- **Function import/module failure:** use Node 22.x, install at the root from the lockfile and include both workspaces. TypeScript uses NodeNext with `.js` import specifiers resolved to the TypeScript source during bundling.
- **AI unavailable:** configure at least one complete provider key/model pair for that deployment; inspect the safe UI error for quota/model/timeout issues. Redeploy after production environment changes.
- **Local API proxy error:** restart both apps after changing `PORT`; make sure Express is running on that port and MongoDB is reachable. Old `VITE_API_URL` values have no effect.
- **CLI says project settings required:** link the intended project and run `vercel pull`; a plain frontend build can succeed without any Vercel link.

The repository is prepared for Vercel; actual cloud deployment and provider routing must be confirmed after importing/linking your project. No deployment success is claimed by a local frontend build alone.

### Serverless migration validation

A clean root `npm ci` completed with zero reported vulnerabilities. The production build and serverless entry import were checked without a database connection. The current Vercel configuration values were checked against the published configuration schema, and Vercel’s routing utility accepted the rewrites with a filesystem-first phase and API exclusion from SPA fallback. Built client assets were checked for MongoDB URI/Groq key patterns.

`vercel build` was attempted with CLI 68.9.0 and stopped with `project_settings_required`; `vercel dev` required credentials that were not available, and its login wait was cancelled. Consequently, a linked Vercel build, emulator and cloud deployment have **not** been verified. Link/import your intended single project, set the server-side variables, and run the deployment checks above. No Vercel project was created or deployed during this migration.

## AI Insights and Generate Schedule

The AI Recommendations page now has two independent tabs. **AI Insights** uses a compact prompt capped at three findings and six non-repetitive actions, with short titles and separate evidence/action text. It saves deterministic analysis totals, recorded-data findings, usable inventory snapshots and cooking comparisons. Comparable historical preparation is normalised to the same expected attendance as the recommendation; the existing consumption-plus-buffer formula is unchanged. Missing history produces no invented cooking estimates or waste findings.

**Generate Schedule** works without generating insights first. Supply optional expected students and **Additional instructions**, or use a clickable example. A new proposal considers the active menu, up to 30 days of calculated evidence, safe stock, expiry dates and relevant prior advice. **Regenerate Schedule** passes the saved proposal ID so the backend retrieves and validates the previous timetable, includes it as the revision baseline, keeps the active menu in context and treats the latest preferences as current. Uncheck the revision option to start again from the active menu.

The full seven-day timetable is the main output. Changed cells, original meal values, generation time, instructions used, unmet preferences and qualitative purchase suggestions are shown. Modified/unchanged counts come from backend comparisons of all 28 slots; dish order, casing and incidental spaces do not count as changes. AI explanations are accepted only for genuine matching changes, and at most six significant explanations are generated. If the active menu changes later, the UI can compare against either its saved generation snapshot or the current active menu; saved summary counts always refer to the generation snapshot.

**Apply Schedule** requires confirmation and updates only the existing active `WeeklyMenu`. It refreshes menu consumers and leaves historical waste snapshots unchanged. Failed generation/regeneration leaves the last successful proposal and typed instructions visible; no invalid output is saved. Numerical suggestions remain backend calculations, and generated actions/menus still require operator judgement. Purchase quantities and exact recipe sufficiency are not asserted.

Persistence stays in the **Recommendation** collection: additive `generationType` (`insights`/`schedule`), analysis/stock/quantity snapshots, active-menu snapshot, real change list/counts, unmet constraints and optional `previousScheduleId`, alongside the original timestamps, model and inputs. Legacy records without a generation type remain readable/applicable as insights; schedules and insights have separate latest-result queries. No data migration, deletion, additional collection, environment variable or deployment project is required. Existing endpoints and the Vercel/Node.js configuration remain in place. Both AI workflows reuse the shared provider service described above, with Groq primary, Gemini fallback and one 30-second deadline.

Testing commands remain `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` and `npm run test:e2e`. Backend schedule tests use isolated MongoDB and mocked Groq responses. `tests/recommendations.spec.ts` uses explicitly synthetic HTTP fixtures to check UI revisions, preserved results after failure, confirmation, legacy rendering, comparisons and mobile behaviour; the existing browser tests exercise real local CRUD on a separate demo database. Live Groq checks for this enhancement use synthetic inputs only; production data is neither read nor modified by those checks.

Enhancement verification: **89 backend tests and 13 browser checks passed**, together with type checking, ESLint, production builds and a cold import of the existing serverless entry without a database connection. Live Groq checks validated insights, schedule output and revision prompts using synthetic inputs. A complete local API run generated and saved a seven-day schedule from 120 synthetic records in 1.8 seconds and retrieved the same saved result. No new production deployment or push was performed.

### Gemini fallback verification

For this enhancement, **127 backend tests and all 13 existing browser tests passed**, including mocked provider failures, safety, deadline/abort handling, official SDK serialization/retry configuration, actual provider/model persistence, single-record creation, revision fallback and preservation of previous results. Type checking, lint, production builds and a cold import of `api/index.ts` without database/provider configuration passed. Browser checks used an isolated local MongoDB seeded with synthetic records. One live Groq request generated and validated a complete seven-day synthetic schedule. Gemini live verification remains pending because no Gemini key is configured locally; its stable model's structured-output support was verified against official documentation. No production records were accessed for these checks, and nothing was pushed or deployed.
