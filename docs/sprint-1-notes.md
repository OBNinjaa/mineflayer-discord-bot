# Sprint 1 — Inventory & Cleanup Targets

## Entry Points & Configuration
- `main.js` owns both the Mineflayer bot lifecycle and the Discord client. It loads `mineflayer-pathfinder`, `@nxg-org/mineflayer-custom-pvp`, the in-game `commander.js`, and every slash command under `commands/**`.
- `register.js` registers Discord slash commands but currently expects `clientId` + `token` inside `settings.json`.
- `settings.json` (ignored, but required at runtime) holds both Minecraft host/auth data and Discord secrets (`token`, `webhook`), manager lists, and in-game command toggles (`prefix`, `can_run_commands`, etc.).

## Features Outside AFK Scope
- Discord `/pathfinder` command (`commands/automation/pathfinder.js`) uses `mineflayer-pathfinder` to move the bot; needs removal.
- `modules/` directory exposes Minecraft chat commands (`guard`, `kit` delivery, `near`, `say`, `silent`) and is wired in through `commander.js` + `bot.on('chat', ...)`.
- PvP/guarding relies on `@nxg-org/mineflayer-custom-pvp` plus additional chat modules.
- Delivery/storage automation (`modules/kit.js`) depends on `data/storage.json` and chest interaction.
- README highlights PvP/pathfinding/in-game commands + instructs users to paste tokens/webhooks into JSON.

## Planned Actions
- Remove `mineflayer-pathfinder`, `@nxg-org/mineflayer-custom-pvp`, `commands/automation/pathfinder.js`, and `modules/**` along with the chat listener in `main.js`.
- Simplify runtime config to AFK-only settings (host/port/version/auth/username + AFK options) and keep secrets strictly in env vars.
- Introduce `.env` + `.env.example`, load via `dotenv`, and fail fast if `DISCORD_TOKEN` missing. Move webhook + admin allowlists to env as well.
- Add Discord-side authorization helper before command execution and update README accordingly.
