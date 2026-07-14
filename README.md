# Social & Blog Intake Bot

A Slack-native intake bot that turns messy content requests into structured,
AI-drafted tickets — without leaving Slack.

> **Portfolio demo · fictional brand.** This repo showcases the technical build.
> All brand, product, personas, and performance data belong to **Northstar**, a
> made-up company. Everything under `src/hooklab/` and `src/personas.ts` is
> synthetic — swap it for your own to adapt the bot. No real credentials, people,
> or data are included.

`@socialbot` (or `/social`) → a modal → an AI draft is generated, the content
team is pinged in their channel, and the requester gets a confirmation DM. The
team sends a timeline back via a button; the requester is notified by Slack DM.
Everything happens in Slack — no database, no email. **The channel thread is the
record of each request.**

## Why it's interesting (the technical layer)

- **Long-running Slack Socket Mode service** (Bolt v4) — not a serverless
  webhook. Opens an outbound WebSocket, binds no inbound port, and exposes only a
  `/healthz` endpoint for container liveness probes.
- **Two AI drafting engines** behind one Anthropic client (`src/draft.ts`):
  - *Social* → a system prompt grounded in a brand social strategy + a corpus of
    top-performing posts + an inline "anti-slop" ruleset applied during generation
    (`src/hooklab/`). Uses prompt caching (`cache_control: ephemeral`) on the
    large system prompt.
  - *Blog* → a brand-voice + style-guide prompt (`src/brand.ts`).
  - *Both* → runs the two in parallel and merges the output.
- **Free-text audience → persona enrichment.** The requester types an audience in
  plain language; a small regex matcher (`src/personas.ts`) maps it to a known
  persona and enriches the prompt with that persona's needs/pains/angle.
- **Slack-thread-as-database.** No datastore. Request IDs are generated locally
  (`SOC-YYYYMMDD-XXXX`); the ticket card + full brief + AI draft + uploaded files
  all live in one channel thread, and status updates append to it.
- **File re-upload dance.** Files uploaded through a Slack modal are private to
  the app + uploader, so the bot downloads and re-uploads them into the thread
  where the whole team can open them (`reshareFiles` in `src/app.ts`).
- **Defensive posting.** Link unfurls suppressed everywhere; long free-text and
  AI output are chunked to respect Slack's 3000-char block limit.
- **Optional external log sink** (`src/logsink.ts`) — POSTs each request to a
  webhook you configure, as a no-op unless enabled.

## Architecture at a glance

```
Requester                 Bot (Socket Mode)                 Content team
────────                  ─────────────────                 ────────────
/social  ─────────────▶   open intake modal
or @mention               │
                          ▼
   submit form ───────▶   recap (AI)  +  draft (AI)   ── run in parallel
                          │
                          ├─▶ post ticket card ─────────▶  team channel
                          ├─▶ full brief + files + draft ─▶ in the thread  ◀── team reads
                          └─▶ "✅ recorded" DM ──────────▶  requester
                                                             │
                          team clicks "Send update"  ◀───────┘
                          │
                          └─▶ DM requester + reply in thread
```

See [`docs/process-flow.md`](docs/process-flow.md) for the full flow diagram.

## Project layout

| File | Responsibility |
| --- | --- |
| `src/app.ts` | Bolt app, Slack event/action/view handlers, the whole flow |
| `src/views.ts` | Block Kit builders (intake modal, ticket card, update modal) |
| `src/draft.ts` | Anthropic calls: request recap + social/blog draft generation |
| `src/brand.ts` | Blog brand-voice + style-guide system prompt |
| `src/personas.ts` | Free-text audience → persona matcher + prompt enrichment |
| `src/hooklab/` | Social engine: strategy JSON, top-post corpus, assembled prompt |
| `src/logsink.ts` | Optional webhook mirror of each request |
| `src/config.ts` | Env-var config with fail-fast validation |

## Run locally

```bash
npm install
cp .env.example .env   # fill in Slack tokens, Anthropic key, team channel + user IDs
npm run dev            # tsx watch
```

Then in Slack: `@socialbot` → "Start a request", or `/social`.

`npm run typecheck` runs `tsc --noEmit`.

## Slack app setup

Socket Mode app. Bot token scopes: `app_mentions:read`, `chat:write`, `commands`,
`users:read`, `im:write`, `files:read`, `files:write` (the last two let the bot
re-post modal file uploads into the request thread). App-level token scope:
`connections:write`. Event subscription: `app_mention`. Slash command: `/social`.
Install → `SLACK_BOT_TOKEN` (`xoxb-`) + `SLACK_APP_TOKEN` (`xapp-`). **Invite the
bot into the team channel** (`SOCIAL_TEAM_CHANNEL_ID`) or every post fails
`not_in_channel`.

## Deploy

It's a long-running Socket Mode service, so deploy it like any always-on
container (Fly, Render, Railway, ECS, a VM, or your own Kubernetes) — **not** on a
serverless/function platform. A `Dockerfile` is included; set the env vars from
`.env.example` as the platform's secrets. The health check is `GET /healthz`.

## Make it yours

1. Replace `src/brand.ts`, `src/personas.ts`, and `src/hooklab/*.json` with your
   own brand voice, ICP personas, social strategy, and (real) top-post corpus.
2. Update the modal copy in `src/views.ts` to match your team's process.
3. Point `LOG_WEBHOOK_URL` at wherever you want a durable record, if you want one
   beyond the Slack thread.

## Stack

Node 22 · TypeScript (ESM, run from source via `tsx`) · `@slack/bolt` v4 ·
`@anthropic-ai/sdk` · Claude Sonnet.
