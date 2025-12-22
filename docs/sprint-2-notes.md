# Sprint 2 — Account Onboarding & Bot Orchestration

## Execution Modes
- Added `RUNTIME_MODE` (`dry` by default). Dry-run skips Discord/mineflayer connections, logs intended actions, and keeps the process alive for local testing.
- Live mode enforces `DISCORD_TOKEN` + admin allow list before starting anything.
- Command handlers are always loaded (even in dry mode) so they can be invoked manually or via tests.

## Account Domain
- `core/accounts/AccountStore.js` persists Microsoft accounts to `data/accounts.json`. Each entry includes `name`, `type`, and the `authDir` used by `prismarine-auth`.
- Device-code login lives in `core/accounts/microsoftAuth.js`. It logs the verification URL/code, waits for confirmation, and never prints tokens. Dry-run simulates the flow with `[DRY_RUN]` logs.
- Auth caches live under `data/auth/<account>` and stay ignored by git.

## Bot Domain & Manager
- `core/bots/BotStore.js` stores AFK bot configs (`id`, `account`, server settings, AFK/reconnect policies) in `data/bots.json` with schema validation.
- `core/bots/BotManager.js` orchestrates runtime state: create/start/stop/restart/status. It reuses the sprint‑1 AFK loop + webhook relay, now per bot.
- Multiple bots can be tracked; `/information`/`/inventory`/`/near` automatically target the first online controller.
- Dry-run mode short-circuits `start/stop` with descriptive logs; live mode uses `mineflayer` + the cached device tokens.

## Discord Control Plane
- `/account` subcommands: `add`, `list`, `remove`, `login`. Optional `login_now` on add streamlines onboarding.
- `/bot` subcommands: `create`, `start`, `stop`, `restart`, `status`. Defaults are sourced from `settings.json` (`afk` template + coordinate exposure).
- Unauthorized interactions are rejected before execution, reusing the Sprint‑1 authorization helper.

## Persistence & Recovery
- On boot the runtime logs how many accounts/bots were loaded and does not auto-start bots yet (leaving that for Sprint 3).
- Existing runtime data is kept under `data/` (still ignored by git). README plus this note document the new layout.

## Documentation & Testing
- README now covers execution modes, device-code flow, the account/bot lifecycle, and how to operate the system in dry/live modes.
- `docs/sprint-1-notes.md` (audit) + `docs/sprint-2-notes.md` (this file) track sprint-level decisions for future contributors.
