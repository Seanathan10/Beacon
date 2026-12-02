# Beacon

Beacon is a sustainable travel and local-discovery app, started as a hackathon project: a map where
people drop pins for local places, plus an AI trip planner that ranks transport options by carbon
footprint and writes an itinerary.

> The sections from **Inspiration** to **What we learned** are the original hackathon write-up, kept
> for context. Their technical details were corrected on 2026-12-01 to match the code.

## Quick start

Requirements: **pnpm 9** and a Node version with unflagged `node:sqlite` (**22.13+**; developed on
Node 24). The `sqlite3` CLI is used once to build the dev database.

```bash
pnpm install

# 1. Build the dev database (REQUIRED on a fresh clone — the server crashes without it).
#    This runs create.sql, which DROPs and recreates every table: never run it on a DB you want to keep.
cd Backend/database && sh create.sh && cd ../..

# 2. Configure
#    Backend/.env       SECRET=<any long random string>   (only required variable)
#                       optional: GEMINI_API_KEY, GEMINI_MODEL, AMADEUS_CLIENT_ID, AMADEUS_CLIENT_SECRET, GOOGLE_MAPS_API_KEY,
#                       CORS_EXTRA_ORIGINS (comma-separated; needed if Vite runs on a port other than 5173)
cp Frontend/.env.example Frontend/.env.local   # then fill in the Mapbox + LocationIQ tokens

# 3. Run both services (backend :3000, frontend :5173)
pnpm dev
```

- The seeded accounts in `data.sql` have plaintext "passwords" and **cannot log in** — register a new
  account in the UI.
- Without the optional API keys the app still runs; map, pins, posts and social features work, while
  the trip planner's flights / transit / hotels / itinerary stages need their respective keys
  (geocoding falls back to OpenStreetMap Nominatim).
- In dev the frontend calls the API through Vite's proxy (`/api` → `localhost:3000`), so
  `VITE_API_BASE` stays empty. Production builds fall back to `https://api.beaconapp.live`.

### Commands

| Where | Command | What it does |
|-------|---------|--------------|
| root | `pnpm dev` / `pnpm build` / `pnpm start` | run both services / build the frontend / start the backend |
| `Backend/` | `pnpm test` (`test:watch`, `test:coverage`, `test:logs`) | Jest suite (25 files, 504 tests, in-memory SQLite) |
| `Backend/` | `pnpm typecheck` · `pnpm lint` | `tsc --noEmit` · ESLint |
| `Frontend/` | `pnpm test` | Vitest (13 tests) |
| `Frontend/` | `pnpm typecheck` · `pnpm lint` · `pnpm build` · `pnpm preview` | type-check · ESLint · production build · preview it |

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, lint and tests for both packages, plus the frontend build, on pushes to `main` and on pull requests.

## Repository layout

```
Backend/      Express 5 + TypeScript + node:sqlite API   (routes → repositories → SQLite, services for external APIs)
Frontend/     React 19 + Vite 7 + Tailwind 4 + Mapbox GL SPA, plus api/upload.ts (a Vercel function)
GeoData/      a list of 100 California "hidden gems" and the Nominatim script that looks up their coordinates
migration/    pre-refactor architecture snapshot and the remediation plan (with a status table)
architecture.md   Mermaid diagrams of the current system
```

Image uploads (`Frontend/api/upload.ts`) are a Vercel serverless function, so they only work when the
frontend is served by Vercel (or `vercel dev`), not under plain `pnpm dev`.

## Things to know

- **Gemini model**: `Backend/services/ai.ts` defaults to `gemini-3.5-flash`; set `GEMINI_MODEL` to override.
  `gemini-2.0-flash` has been retired (the API returns 404), so expect to update this name again someday.
- **Flights** come from Amadeus's *test* environment, and city → airport mapping is a hard-coded table.
- **`/api/upload` has no authentication or file validation** (see `architecture.md`).
- `Frontend/src/pages/Login.tsx` and `Registration.tsx` are unrouted dead code; login happens in `AuthModal`.

---

# Inspiration
Over the last decades, corporations have grown to encompass almost all of our lives. We'll get in our carbon dioxide-spewing vehicle, drive to a national gas station megachain to fill our cars full of gas, then drive to a corporate-owned national chain store to buy clothes, followed by a trip to a national megachain of restaurants for food, all while spending hours in traffic. When thinking of places to visit or where to go, these corporate megachains are often the first places we think of planning trips. Yet, looking around, we often see many cool new places popping up around cities every day that get overshadowed by these companies. These include locally sourced farmer's markets, quaint mom-and-pop shops, or trendy cafés touting fancy drinks such as matcha lattes. The simplicity of sharing or finding local attractions would allow users to easily find trendy or local popup spots near where they live, without needing the use of a car.

# What it does
Upon logging in, the user is greeted with a world map that has pins on it. Each pin represents a cool local point of interest, such as a small business or attraction. The user can click on the pin to see a picture of the location, read a description, and read other users' comments. The user can also comment on the pin themselves, leave a like on the pin, or bookmark it to view later. The user can also click on a location on the map, and place a pin in that spot, assigning it a name, uploading an image, and writing a description. This pin is then visible to all other users. On the map, the more likes a pin has, the larger its circle will be. When you zoom out on the map, the user is able to see a heatmap showing where popular hotspots are.

In addition, the user is able to plan trips to another city or country. They are able to input two destinations, and an AI assistant will help the user plan their trip by suggesting low-carbon methods of transportation, as well as create an itinerary for each day of their trip. It also provides insights as to how much more green the trip is compared to traditional transportation.

Since the hackathon it has also gained: user profiles with follow / followers and privacy settings, bookmark
folders and public collections, comment reactions, trending and "similar pins", map filters, search history,
a community posts feed (`/explore`), notifications, saved and shareable trips (`/my-trips`, `/shared/:id`),
and a sustainability dashboard with carbon stats, eco-challenges and a leaderboard.

# How we built it
We used a combination of tech that we were familiar with, as well as some new technologies that we challenged ourselves with learning. Our stack is TypeScript throughout: React + Vite on the frontend and Express on Node with the built-in `node:sqlite` driver on the backend. The map is Mapbox GL (via `react-map-gl`), with Mapbox search for place lookup and LocationIQ for reverse-geocoding a dropped pin's address. Trip planning combines Amadeus (flights), Google Routes (transit and driving), Google Places (eco-friendly hotels), Google/OpenStreetMap geocoding, and Google Gemini for the itinerary and follow-up questions.

# Challenges we ran into
While our group was familiar with most of the technologies we used for the project, we tread new ground by using new technologies we didn't have experience with, such as Mapbox. It took some time for us to get up to speed, especially since we were facing a lot of CORS issues with our backend and APIs early on. Furthermore, due to the fast paced environment of us working on overlapping code, we ran into a lot of merge conflicts, which slowed us down a lot and frustrated us. None of us had prior experience with Amadeus or Google Maps, so we had a lot of trouble with getting flight tracking, carbon emission counting, and metro pathing to work until we got used to the APIs.

# Accomplishments that we're proud of
One thing we were proud of accomplishing was the bells and whistles of our map, along with the interactivity and responsiveness of the navigation. As the user pans around the map, the sidebar refreshes to list the pins nearest the map's center, closest first. Furthermore, when they zoom out, the user can see a heatmap of which general areas have a lot of attractions, signified through a heatmap overlay on the map that fades out as you zoom in and hands off to the individual pins. We learned how to use the Haversine formula to calculate the distance between two coordinates on a globe, which was really interesting and motivated us to learn more.

# What we learned
We learned how to use Mapbox, server-side Sqlite, and travel planning APIs. Before this hackathon, none of us had prior experience with navigation or flight tracking, and we learned a huge amount along the way. We're all proud of what we built and look forward to expanding on it the future.

# What's next for Beacon
Users can already share an itinerary (a public, read-only snapshot link) and ask the AI follow-up questions about a trip. Still to do: inviting others to collaborate on an itinerary, and letting the AI suggest new places to visit next.
