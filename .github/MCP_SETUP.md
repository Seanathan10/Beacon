# Playwright MCP server

The repo configures a **Playwright MCP server** so an AI coding agent can drive a real browser against the
running app (navigate, click, type, take screenshots, read the console / network). It is an *agent tool*;
the repository contains no Playwright test files, and CI does not run browser tests.

## Config files

| File | Used by | Server |
|------|---------|--------|
| `.mcp.json` (repo root) | Claude Code and other MCP clients that read `.mcp.json` | `npx -y @playwright/mcp@latest` |
| `.github/copilot-mcp-config.json` | GitHub Copilot | `npx -y @playwright/mcp@latest` |

Both run Microsoft's `@playwright/mcp` package with its defaults. (Until 2026-12-01 the Copilot file named
`@modelcontextprotocol/server-playwright`, which does not exist on npm, so that config could not start; it
also set a `BROWSER=chromium` env var that `@playwright/mcp` does not read. The browser is chosen with
`--browser` / `PLAYWRIGHT_MCP_BROWSER`, whose documented values are `chrome`, `firefox`, `webkit`, `msedge`.)

`playwright` is also a devDependency of the root and `Frontend` packages, but nothing in the repo imports it.

## Using it

1. Start the app: `pnpm dev` (frontend `http://localhost:5173`, backend `:3000`). On a fresh clone build the
   database first — see the root `README.md`.
2. Ask the agent to open `http://localhost:5173` and exercise a flow, e.g. register, drop a pin, open the
   trip planner. Seeded accounts in `data.sql` can't log in, so the agent has to register a new one.
3. The server is fetched with `npx` on first use and drives a browser on your machine, so page data stays
   local. You need a browser it can launch; pick one with `--browser` if the default doesn't work.

Image upload (`/api/upload`) is a Vercel function and will not work against `pnpm dev`.

To verify a client sees the server, use that client's MCP listing command (for Copilot CLI: `/mcp`).
