# Beacon — Copilot Instructions

Beacon is a sustainable travel and local-discovery app: a map where users drop pins for local places
(with photos, tags, likes, comments, bookmarks), plus an AI trip planner that compares flight / train /
drive options by carbon footprint and generates a Gemini itinerary. pnpm monorepo with two packages.

- **Frontend/** — React 19, Vite 7, TypeScript, Tailwind CSS 4, React Router 7, Mapbox GL (`react-map-gl`)
- **Backend/** — Express 5, TypeScript run with `tsx`, built-in `node:sqlite` (`DatabaseSync`), JWT + bcrypt,
  Google GenAI SDK
- Needs pnpm 9 and Node 22.13+ (unflagged `node:sqlite`).

First-time setup, env vars and the database bootstrap (`Backend/database/create.sh`, required on a fresh
clone) are in the root `README.md`. Diagrams are in `architecture.md`.

## Commands

```bash
pnpm dev                      # root: backend :3000 + frontend :5173 in parallel
pnpm build                    # root: production build of the frontend
pnpm start                    # root: start the backend

cd Backend
pnpm test                     # Jest (scripts/run-jest.mjs adds --experimental-vm-modules)
pnpm test -- auth.test.ts     # a single file (extra args go straight to Jest)
pnpm test:logs                # show console output (TEST_LOGS=1)
pnpm typecheck && pnpm lint

cd Frontend
pnpm test                     # Vitest (jsdom)
pnpm typecheck && pnpm lint   # lint also scans the vendored public/s.js and reports errors there
```

## Architecture and conventions

**Backend layering:** `routes/` (HTTP: parse, validate, respond) → `repositories/` (all SQL, one per
aggregate) → `database/db.ts` (`query()`, `transaction()`, `updateById()`). `services/` holds the external
API clients (Gemini, Amadeus, Google Routes/Places) plus `challenges` and `notifications`.
`utils/` has pure helpers (carbon math, `sanitize`, `visibility`, `ownership`, `pagination`).

- **No raw SQL in routes or services** — add a repository function. Use `?` placeholders.
- **Every new route needs an entry in `Backend/openapi.yml`**: `express-openapi-validator` rejects
  unspecced paths before your handler runs. Register routes in `Backend/index.ts`; keep static
  sub-paths (e.g. `/api/pins/trending`) above param routes (`/api/pins/:id`).
- **Auth:** an httpOnly `accessToken` cookie (SameSite=strict, 1 h), with `Authorization: Bearer <jwt>`
  as a fallback. `auth.check` rejects anonymous callers, `auth.optional` just populates `req.user`.
  Nearly every `/api/*` route uses `auth.check`.
- **Authorisation:** compare the resource owner with `req.user.id` via `isOwner()` from
  `utils/ownership.ts`; keep the 404-vs-403 decision in the handler.
- **Input:** strip HTML with `stripHtml()` and check URLs with `isValidUrl()` (`utils/sanitize.ts`);
  profile visibility goes through `utils/visibility.ts` (`visibilityFilter()` in SQL). There is no
  DOMPurify — the frontend renders markdown with `rehype-sanitize`.
- **Responses:** JSON. Creates return 201. Error bodies are `{ message }` in most modules and
  `{ error }` in `pins`, `pinStatus`, `search`, `share` and `trip` (the global error handler sends
  both); deletes return 200 with a message in some modules and 204 in `bookmarks` — follow the module
  you are editing. 429s carry `Retry-After`.
- **Rate limits** (in-memory, `Backend/index.ts`): auth 10/15 min, trip planning 20/min, writes 120/min,
  share 100/min.
- **Outbound HTTP** from the backend should use `utils/fetchWithTimeout.ts`.

**Frontend layering:** `pages/` and `components/` call `services/*` (13 typed modules), which call
`lib/api.ts` (base URL, `credentials: "include"`, JSON, `ApiError`). Don't add bare `fetch()` calls. Read
auth state with `useAuth()` from `context/AuthContext` (it mirrors `isLoggedIn` / `userEmail` / `userId`
into localStorage; the JWT itself is only in the cookie). The `@` import alias maps to `src/`; the
backend uses relative imports. Modals are controlled by parent state. Routes live in `src/main.tsx`
(`App.tsx` is an empty stub).

**TypeScript:** ESM everywhere, `strict: true` in both packages.

## Testing

- Backend: Jest + ts-jest (ESM), supertest. `tests/setup.ts` loads `database/create.sql` and **drops and
  recreates every table before each test** in an in-memory DB, so tests start clean and run against the
  production schema. Helpers in `tests/helpers/testApp.ts`: `createTestApp()`, `createTestUser()`
  (returns `{ token, userId, email }`), `createTestPin()`, `createTestComment()`, `createTestPost()`.
  Console output is suppressed unless `TEST_LOGS=1`. `trip.test.ts` mocks the external services.
- Frontend: Vitest + Testing Library; only `AuthContext`, `lib/api`, `lib/trip` and the `NotFound` page are covered (13 tests).

```typescript
import request from 'supertest';
import { createTestApp, createTestUser } from './helpers/testApp';

let app: any;
beforeAll(async () => { app = await createTestApp(); });

it('creates a pin', async () => {
  const { token } = await createTestUser();
  const res = await request(app)
    .post('/api/pins')
    .set('Authorization', `Bearer ${token}`)
    .send({ latitude: 37.77, longitude: -122.42, title: 'Cafe' });
  expect(res.status).toBe(201);
});
```

## Known limitations

- The in-memory rate limiter and token denylist reset on restart and assume a single backend instance.
- The Gemini model comes from the `GEMINI_MODEL` env var (default `gemini-3.5-flash`, `Backend/services/ai.ts`).
  `gemini-2.0-flash` was retired and returns 404; Google keeps retiring names, so expect to bump it again.
- `Frontend/api/upload.ts` (Vercel function) has no auth or file validation and doesn't run under `pnpm dev`.
- CI (`.github/workflows/ci.yml`) runs typecheck, lint and tests for both packages and the frontend build. There are no Playwright tests (the MCP server below is only an agent tool).

## Playwright MCP

The repo configures a Playwright MCP server so an agent can drive a browser against the running app.
See `.github/MCP_SETUP.md`.
