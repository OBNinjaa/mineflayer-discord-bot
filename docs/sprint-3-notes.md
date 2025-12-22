# Sprint 3 — Bot Orchestration Notes

## State Machine (per bot)
- `stopped` → `starting` → `connecting` → `online` → `afk`
- Any runtime failure (`end`, `kicked`, `error`) transitions to `reconnecting`.
- Reconnect logic applies exponential backoff with jitter; after repeated failures it enters `cooldown` before trying again.
- Explicit `/bot stop` forces `stopped` regardless of prior state.

## Persistence Strategy
- `core/state/StateStore` owns `data/runtime/state.json` (atomic writes) and optional JSONL event logs.
- Persisted fields per bot:
  - `desired`: `running | stopped`
  - `state`: latest runtime state
  - `lastSeen`, `lastError`, `lastDisconnectReason`
  - `reconnect`: `{ attemptCount, nextDelaySec, cooldownUntil }`
  - `session`: `{ connectedAt, lastChatAt }`
- Secrets (Discord tokens, Microsoft caches) never touch the runtime state file.

## Reconnect/Backoff Policy
- Base delay = config `reconnect.minSeconds` (default 5); delay doubles each attempt up to `reconnect.maxSeconds` (cap 300 unless configured higher).
- Random jitter ±25% to avoid thundering herds.
- Track failures within a rolling 10-minute window; on ≥10 failures push bot into `cooldown` for 10 minutes before trying again.

## DRY_RUN Semantics
- When `RUNTIME_MODE=dry`, BotManager simulates transitions, schedules fake reconnects, and persists state, but never instantiates Mineflayer.
- Command handlers still operate (start/stop/status) and logs are prefixed with `[DRY_RUN]`.

## Dev Harness
- `scripts/dev_harness.js` forces dry-run mode, spins up BotManager, and exercises a start/stop cycle against the first configured bot.
- `npm run test:dry` runs the harness, ensuring orchestration changes can be smoke-tested without Discord or Minecraft access.
