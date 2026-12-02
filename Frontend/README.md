# Beacon Frontend

The Beacon single-page app: React 19, Vite 7, TypeScript, Tailwind CSS 4, React Router 7 and Mapbox GL
(via `react-map-gl`). For setup of the whole project (including the database the backend needs) see the
root [`README.md`](../README.md); system diagrams are in [`../architecture.md`](../architecture.md).

## Prerequisites

- pnpm 9 and Node 20.19+ / 22.12+ (Vite 7's minimum; the backend needs 22.13+, so use the same Node for both)
- A Mapbox **public** access token and a LocationIQ token
- The backend running on `localhost:3000` for any API call to work

## Environment

Variables are read by Vite (`VITE_*` only). Every `.env*` file **except `.env.example` is gitignored** —
nothing with secrets is committed.

```bash
cp .env.example .env.local   # then fill in your tokens
```

| Variable | Used for |
|----------|----------|
| `VITE_MAPBOX_ACCESS_TOKEN` | map tiles/styles and the search bar (public token) |
| `VITE_LOCATIONIQ_TOKEN` | reverse-geocoding the address when a pin is dropped |
| `VITE_API_BASE` | backend base URL (see below) |

**Never put a secret (for example a Mapbox `sk.` token) in a `VITE_*` variable** — Vite inlines every
`VITE_*` variable the code references into the public bundle. No code reads `VITE_MAPBOX_SECRET_TOKEN`.

### Which backend does it call?

`constants.ts` exports `BASE_API_URL`:

1. If `VITE_API_BASE` is defined (even as an empty string) it is used as-is.
2. Otherwise `http://localhost:3000` in dev mode and `https://api.beaconapp.live` in a production build.

In dev, leave `VITE_API_BASE` empty: requests like `/api/pins` then go to the Vite dev server, whose
proxy (`vite.config.ts`) forwards `/api`, `/heartbeat` and `/metrics` to `localhost:3000`. The backend's
CORS allowlist is an exact list of origins (`localhost:3000`, `localhost:5173`, the `beaconapp.live`
hosts and `ch2026.vercel.app`) — there is no wildcard for Vercel preview URLs and no `localhost:4173`,
so mutating requests (`POST`/`PUT`/`PATCH`/`DELETE`) sent from a `pnpm preview` page are rejected by
the backend's Origin check with a 403.

## Scripts

```bash
pnpm dev         # Vite dev server on http://localhost:5173
pnpm build       # production build to dist/
pnpm preview     # serve dist/ locally (http://localhost:4173)
pnpm test        # Vitest + jsdom (7 tests: AuthContext and lib/api)
pnpm typecheck   # tsc --noEmit
pnpm lint        # ESLint (also lints the vendored public/s.js analytics file, which reports errors)
```

## Layout

```
Frontend/
├── api/upload.ts       Vercel serverless function: POST /api/upload → Vercel Blob (not part of the Vite app)
├── constants.ts        BASE_API_URL, Mapbox layer styles, colours
├── public/s.js         vendored Plausible tracker (loaded from index.html)
├── vercel.json         /metrics/* rewrite to the backend + SPA catch-all
└── src/
    ├── main.tsx        router (createBrowserRouter, lazy routes) — App.tsx is an empty stub
    ├── pages/          route-level components (Home, PostsPage, MyTrips, UserProfile, …)
    ├── components/     shared UI and feature panels (TripPlanner, DetailedPinModal, Sidebar, …)
    ├── services/       typed per-domain API wrappers (13 modules) — what components import
    ├── lib/            api.ts (fetch wrapper + ApiError), savedPins, trip adapters, cn()
    ├── context/        AuthContext (isLoggedIn / userEmail / userId, mirrored in localStorage)
    ├── hooks/          useKeyboardShortcuts
    ├── utils/          theme, analytics track(), LocationIQ geocoding
    └── types/
```

## Notes

- Uploads (`/api/upload`) are served by Vercel, not by Express, so image upload works only on a Vercel
  deployment (or `vercel dev`), not under plain `pnpm dev`.
- Auth is an httpOnly cookie set by the backend; the 1-hour session is not refreshed and there is no
  central 401 handler, so an expired session shows up as failing requests.
- `src/pages/Login.tsx` and `Registration.tsx` are unrouted dead code — login lives in `AuthModal`.
