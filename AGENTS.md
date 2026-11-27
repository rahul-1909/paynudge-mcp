# PayNudge — Agent Rules

## Product

**PayNudge** — invoicing + payment follow-up for Indian freelancers and small agencies.  
Customers connect their **own Claude (or ChatGPT)** to our app via a remote MCP server.  
Claude does all thinking/writing; our app **stores, serves, edits, tracks and reminds**.

---

## Hard Constraints

1. **NO AI inside the app.** No OpenAI / Anthropic / Gemini SDKs, no AI API keys, no LLM calls anywhere. Only the MCP server (which exposes tools to an external client) is allowed.
2. **Must be live on the internet (Vercel)** with a public HTTPS MCP endpoint.
3. **Must be editable by a human** in a web dashboard.
4. **Keep scope small.** One thing working well beats many half-working.

---

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router, TypeScript) |
| Styling | Tailwind CSS |
| Database / Auth | Supabase (Postgres + Auth) |
| MCP | `@modelcontextprotocol/sdk` — Streamable HTTP, **stateless mode** (`/api/mcp/[token]`, Vercel serverless compatible) |
| Email | Resend (optional) |
| Scheduled jobs | Vercel Cron |
| Hosting | Vercel |

---

## Workflow Rules

- After **every task**, update `PROGRESS.md` (done / in progress / next / known bugs / env vars needed).
- Commit with **clear, descriptive messages**.
- **Never hardcode secrets.** Use `.env.local` locally; keep `.env.example` updated with all required keys (values redacted).
- Explain what you did in **5 lines max** after each task.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
