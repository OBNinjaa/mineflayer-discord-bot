# Mineflayer Discord Bot

Control your bot using Discord slash commands or in-game commands.

## Features

- **Discord Integration:** Control the bot using slash commands.
- **In-Game Commands:** Manage the bot directly from Minecraft using chat commands.
- **Modular Command System:** Easily extend the bot's functionality by adding new command modules.
- **Pathfinding & PvP:** Uses `mineflayer-pathfinder` and `@nxg-org/mineflayer-custom-pvp` for movement and combat.
- **Chat Relay:** Relays in-game chat to a Discord channel using a webhook.

## Getting Started

### Installation

1.  **Clone the repository:**

    ```bash
    git clone https://github.com/OBNinjaa/mineflayer-discord-bot.git
    cd mineflayer-discord-bot
    ```

2.  **Install dependencies:**

    ```bash
    npm install
    ```

3.  **Installing fonts**
    - Make sure to install the font at [data/mineglyph-faithful.ttf](data/mineglyph-faithful.ttf)

### Configuration

1.  Set the environment variables below in your shell or hosting provider, or copy `settings.example.json` to `settings.json` for local development. `settings.json` is ignored by Git so secrets aren't committed. `.env.example` lists the supported variables but is not loaded automatically. Render reads these values from the service's Environment settings.

   On Render, deploy this repository as a Blueprint using `render.yaml`. It runs as a web service on port `10000`; `/health` is used for health checks. Set the secret values when Render prompts for them.

   The default Minecraft settings connect `ColdEmpire` to `jonarchy.com` using offline authentication and Minecraft's default port (25565). Set `MINECRAFT_PASSWORD` (or `minecraftPassword` in local `settings.json`) to the server account password. The automatic auth module starts when the Minecraft connection is accepted, before waiting for a world spawn: it sends `/register <password> <password>` once per process, then `/login <password>`. A login prompt sends `/login` directly. Keep this secret out of source control.

   If Minecraft kicks or disconnects the bot, Render logs include the sanitized reason. Reconnect attempts use exponential backoff from 5 to 60 seconds and reset after a stable connection, preventing rapid reconnect loops while preserving recovery.

   Required Discord secrets: `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`. `DISCORD_WEBHOOK_URL` is optional; without it, Minecraft chat relay to Discord is disabled. Optional variables also include `MINECRAFT_VERSION` (Mineflayer auto-detects when omitted), `MINECRAFT_MANAGERS` (comma-separated names), and `COMMAND_PREFIX`.

   The Discord bot only uses slash commands and requires the standard `Guilds` intent. It does not need the privileged `Message Content` intent enabled in the Discord Developer Portal.

   By default, the bot sends `Join ColdEmpire dsc.gg/coldempire` every three minutes. Set `ANNOUNCEMENT_MESSAGE` or `ANNOUNCEMENT_INTERVAL_MS` to customize it.

### Running the Bot

1.  **Register Discord Commands:**
    Before the first run, you need to register the slash commands with Discord's API. Then refresh your Discord client in order to see the commands.

    ```bash
    npm run register
    ```

2.  **Start the Bot:**
    ```bash
    npm start
    ```

## Command System

### Discord Commands

- Discord slash commands are located in the `commands/` directory.
- Each subdirectory in `commands/` represents a command category.

### Minecraft Commands

- In-game commands are located in the `modules/` directory.
- These commands can be executed by `managers` in the Minecraft chat using the configured `prefix`.

### Delivery Command

- The bot has a [delivery command](modules/kit.js) used in mostly anarchy server.
- You can configure the chest positions in [data/storage](data/storage).
- You must make sure the bot has a bed near the chests so it can access them once it spawns.

  ```json
  [
    { "x": 6, "y": -60, "z": -6 },
    { "x": 5, "y": -60, "z": -6 },
    { "x": 4, "y": -60, "z": -6 },
    { "x": 3, "y": -60, "z": -6 },
    { "x": 2, "y": -60, "z": -6 }
  ]
  ```
