# AFK Discord Manager

An AFK-only Mineflayer deployment that is managed entirely through Discord slash commands. Sprint 3 layers on production-grade orchestration: state persistence, exponential reconnect/backoff with cooldowns, and fully simulated dry-run workflows so you can iterate locally without touching Discord or Minecraft.

## Highlights
- **Execution Modes** – `RUNTIME_MODE=dry` (default) loads all logic without touching Discord or Mineflayer. Switch to `RUNTIME_MODE=live` when deploying to your VDS.
- **Account & Bot Stores** – Minecraft accounts (device-code only) live in `data/accounts.json`, while AFK bot definitions live in `data/bots.json`. Both are managed through Discord commands.
- **Stateful BotManager** – Desired vs. runtime state for each bot is persisted to `data/runtime/state.json`, so restarts recover automatically. A reconnect/backoff policy with jitter, caps, and cooldowns prevents thrashing.
- **Device-Code Auth** – `/account login` uses `prismarine-auth` device flow, logging the URL + code but never asking for email/password.
- **Dry-Run + Harness** – With no Discord token or Minecraft connectivity the project still boots, logs intended actions, and now includes `npm run test:dry` to exercise BotManager transitions locally.

## Requirements
- Node.js **18.x or 20.x** (`node -v` beforehand).
- Discord application (bot token + application/client ID).
- Minecraft Java account authenticated through Microsoft (device-code flow only).

## Installation
```bash
git clone https://github.com/OBNinjaa/mineflayer-discord-bot.git afk-discord-manager
cd afk-discord-manager
npm install
```

Install the bundled Minecraft font if you want crisp embeds in `/information` and `/playerlist`: `assets/mineglyph-faithful.ttf`.

## Execution Modes & Environment

1. Copy `.env.example` → `.env`.
2. Fill out:
   ```
   RUNTIME_MODE=dry              # switch to live on the VDS
   DISCORD_TOKEN=your-bot-token  # required only in live mode
   DISCORD_CLIENT_ID=discord-application-id
   DISCORD_WEBHOOK_URL=optional-chat-relay-webhook
   ADMIN_USER_IDS=comma,separated,discord,user,ids
   ADMIN_ROLE_IDS=optional,discord,role,ids
   ```

Notes:
- `.env` stays untracked (see `.gitignore`).
- When `RUNTIME_MODE=dry`, the app skips Discord login and Mineflayer connections but still loads all logic. The process stays alive until you CTRL+C.
- Live mode refuses to boot unless at least one admin user or role ID is configured alongside `DISCORD_TOKEN`.
- `DISCORD_WEBHOOK_URL` controls Minecraft → Discord chat relay; omit it to disable.

## Global Settings (`settings.json`)

`settings.json` now defines global defaults rather than a hard-coded bot. Copy `settings.example.json`, keep it synced with [`config/settings.schema.json`](config/settings.schema.json), and set:

```json
{
  "minecraft": {
    "username": "Placeholder",
    "host": "ignored",
    "port": 25565,
    "version": "1.20.4",
    "auth": "microsoft"
  },
  "afk": {
    "mode": "chat",
    "intervalSeconds": 300,
    "message": "[AFK] Still online."
  },
  "exposeCoordinates": false
}
```

- `afk` becomes the default AFK template when creating bots via `/bot create`.
- `exposeCoordinates` governs whether `/near` and `/information` reveal positions for any running bot.

## Accounts & Device-Code Login

Accounts live in `data/accounts.json` and each holds:
- `name` – friendly identifier (also used as the cache namespace).
- `type` – currently always `microsoft`.
- `authDir` – where `prismarine-auth` stores refresh tokens (under `data/auth/<name>` by default).

Discord shortcuts:
- `/account add name:<label> login_now:true` – creates the account entry and immediately launches device-code login. In dry-run you’ll see `[DRY_RUN][ACCOUNT] Would request Microsoft device login…`.
- `/account list` – shows every stored account and its cache directory.
- `/account remove name:<label>` – deletes an account (only if no bot still references it).
- `/account login name:<label>` – rerun device-code flow later if needed.

Live-mode logs look like:
```
[ACCOUNT] Device code generated for account MainAFK
[ACCOUNT] Visit https://microsoft.com/link and enter code ABCD-EFGH
[ACCOUNT] Login successful for account MainAFK
```
Tokens stay inside `data/auth/...` and are never printed.

## Bots & BotManager

Bots are persisted in `data/bots.json` with fields:
- `id` – unique identifier (`afk-west-01`, etc.).
- `account` – name of the account to use.
- `host`, `port`, `version` – target server.
- `afk` – `{ mode: chat|rotate|look|jump|sneak|mixed|none, intervalSeconds, message }`.
- `reconnect` – `{ minSeconds, maxSeconds }` drives exponential backoff + jitter (capped and backed by cooldowns after repeated failures).

Discord control plane:
- `/bot create id:<id> account:<account> host:<host> port:<port> version:<1.xx> [afk_* options]`
- `/bot start id:<id>`
- `/bot stop id:<id>`
- `/bot restart id:<id>`
- `/bot status [id]`
- `/bot logs id:<id> [lines]`

`BotManager` tracks runtime state (`starting → connecting → online → afk`, plus `reconnecting`, `cooldown`, `error`) and inherits the AFK loop + chat relay from Sprint 1. Reconnect attempts use exponential backoff with ±25 % jitter; after 10 failures in 10 minutes the bot cools down for 10 minutes before retrying. In dry mode the entire state machine is simulated with `[DRY_RUN]` logs—no sockets are opened.

Existing slash commands (`/information`, `/inventory`, `/near`, `/playerlist`) now target whichever AFK bot is currently online. If none are running you’ll get an ephemeral warning instead of a crash.

## Discord UX (Sprint 4)

- `/bot status` responds with embed-based dashboards per bot. Colors convey state (green = afk/online, yellow = connecting/reconnecting, orange = cooldown, red = error, gray = stopped/dry-run). Each embed surfaces desired vs runtime state, AFK mode, reconnect attempts/next delay/cooldown timers, and the latest message/error with a friendly explanation of what happens next.
- `/bot logs` tails `data/runtime/events.log` (20 lines by default, max 50) and displays sanitized entries in a code block so you can inspect recent transitions or failures without SSH access.
- Bot actions (create/start/stop/restart/logs/status) are admin-only, ephemeral, rate-limited (3 s per user), and clearly labelled with `[DRY_RUN]` whenever the runtime is in dry mode.
- Command and status errors reuse the same human-readable mapping (auth failure, server offline, kicked, network, cooldown) so operators immediately know why a bot failed and how the orchestrator will respond.

## Runtime State & Recovery

- `data/runtime/state.json` mirrors live state per bot: desired mode, current state, reconnect metadata (attempt count, next delay, cooldown), timestamps, and the latest disconnect/error messages. The file is written atomically and backed up automatically if corruption is detected.
- `data/runtime/events.log` records JSONL state transition entries. `/bot logs` uses this file for safe log tailing.
- On boot, BotManager reads `state.json`, logs a summary (`[STATE] Restored …`) and automatically restarts any bot whose desired state is `running`. In dry mode this produces simulated transitions; in live mode it reconnects to the actual server/device cache.

## Operating the System

1. **Dry run locally**
   ```bash
   npm start
   ```
   - Outputs runtime + config counts, loads command handlers, but never connects to Discord or Mineflayer.
   - Use this mode to build up your `accounts.json`/`bots.json` via Discord command handlers or by calling them in tests.
   - Run `npm run test:dry` at any time to execute a quick start/stop cycle (it forces `RUNTIME_MODE=dry` and targets the first bot definition).
2. **Register slash commands (only in live mode)**
   ```bash
   RUNTIME_MODE=live npm run register
   ```
   The script auto-skips registration when `RUNTIME_MODE=dry`.
3. **Deploy/live run**
   - Set `RUNTIME_MODE=live`.
   - Provide `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, and admin IDs in `.env`.
   - Start the service with a process manager on your VDS: `npm start`.

During live operation:
- Starting a bot triggers the existing device-code cache. If the cache is missing or expired, Mineflayer will emit another device-code prompt in the logs (no passwords).
- Disconnects route through `[RECONNECT]` logs that show the next delay; repeated failures push the bot into a 10-minute cooldown before it retries, which is also reflected in the Discord embeds/logs.
- Minecraft chat → Discord relay stays rate-limited and honors `[DRY_RUN]` when not live.

## Data & Security Notes
- `data/` remains ignored by git and now hosts:
  - `accounts.json`, `bots.json`
  - `auth/<account>/` device-code caches
  - `runtime/state.json` and transient logs used by the StateStore
- Never commit `.env`, `data/`, or Microsoft tokens.
- `docs/sprint-1-notes.md` documents the cleanup from Sprint 1; `docs/sprint-2-notes.md`, `docs/sprint-3-notes.md`, and `docs/sprint-4-notes.md` capture the newer sprint-level decisions.

## Scripts
- `npm start` – launches the runtime (dry by default).
- `npm run register` – registers slash commands when `RUNTIME_MODE=live`.
- `npm run lint` – ESLint hygiene.

Stay AFK, stay safe, and keep secrets in the environment. `docs/sprint-1-notes.md`, `docs/sprint-2-notes.md`, `docs/sprint-3-notes.md`, and `docs/sprint-4-notes.md` capture the sprint-by-sprint design decisions if you need a refresher mid-sprint.
