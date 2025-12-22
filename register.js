require('dotenv').config();

const { REST, Routes } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const commands = [];
const foldersPath = path.join(__dirname, 'commands');
const commandFolders = fs.readdirSync(foldersPath);

for (const folder of commandFolders) {
  const commandsPath = path.join(foldersPath, folder);
  const commandFiles = fs.readdirSync(commandsPath).filter((file) => file.endsWith('.js'));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    if ('data' in command && 'execute' in command) {
      commands.push(command.data.toJSON());
    } else {
      console.log(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
    }
  }
}

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const runtimeMode = (process.env.RUNTIME_MODE || 'dry').toLowerCase();

if (runtimeMode === 'dry') {
  console.log('[REGISTER] RUNTIME_MODE=dry - skipping Discord slash command registration.');
  process.exit(0);
}

if (!DISCORD_TOKEN) {
  console.error('Missing DISCORD_TOKEN environment variable. Populate it in your .env file.');
  process.exit(1);
}

if (!DISCORD_CLIENT_ID) {
  console.error('Missing DISCORD_CLIENT_ID environment variable. Populate it in your .env file.');
  process.exit(1);
}

const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
  try {
    console.log(`Started refreshing ${commands.length} application (/) commands.`);

    await rest.put(Routes.applicationCommands(DISCORD_CLIENT_ID), { body: commands });

    console.log(`Successfully reloaded ${commands.length} application (/) commands.`);

    const existingCommands = await rest.get(Routes.applicationCommands(DISCORD_CLIENT_ID));

    for (const command of existingCommands) {
      if (!commands.some((c) => c.name === command.name)) {
        console.log(`Deleting command ${command.name}`);
        await rest.delete(Routes.applicationCommand(DISCORD_CLIENT_ID, command.id));
      }
    }
  } catch (error) {
    console.error(error);
  }
})();
