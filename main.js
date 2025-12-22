require('dotenv').config();

const { Client, GatewayIntentBits, Events, Collection, MessageFlags, WebhookClient } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const wrapCommand = require('./utils/wrapCommand.js');
const { loadSettings } = require('./utils/loadSettings.js');
const { AccountStore } = require('./core/accounts/AccountStore.js');
const { BotStore } = require('./core/bots/BotStore.js');
const { BotManager } = require('./core/bots/BotManager.js');
const { StateStore } = require('./core/state/StateStore.js');

let settings;
try {
	settings = loadSettings();
} catch (error) {
	console.error('[CONFIG]', error.message);
	process.exit(1);
}

let runtimeMode;
try {
	runtimeMode = parseRuntimeMode(process.env.RUNTIME_MODE);
} catch (error) {
	console.error('[CONFIG]', error.message);
	process.exit(1);
}
const isDryRun = runtimeMode !== 'live';

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || null;
const ADMIN_USER_IDS = parseIdList(process.env.ADMIN_USER_IDS);
const ADMIN_ROLE_IDS = parseIdList(process.env.ADMIN_ROLE_IDS);

if (!isDryRun && !DISCORD_TOKEN) {
	console.error('[CONFIG] Missing DISCORD_TOKEN environment variable. Set it in your .env file or run in dry mode.');
	process.exit(1);
}

if (!isDryRun && ADMIN_USER_IDS.length === 0 && ADMIN_ROLE_IDS.length === 0) {
	console.error('[CONFIG] Provide at least one ADMIN_USER_IDS or ADMIN_ROLE_IDS environment variable before running in live mode.');
	process.exit(1);
}

if (isDryRun && ADMIN_USER_IDS.length === 0 && ADMIN_ROLE_IDS.length === 0) {
	console.warn('[CONFIG] No admin IDs configured. Commands will reject all Discord interactions if you switch to live mode.');
}

const webhookClient = DISCORD_WEBHOOK_URL ? new WebhookClient({ url: DISCORD_WEBHOOK_URL }) : null;

const accountStore = new AccountStore();
accountStore.load();

const botStore = new BotStore({ accountStore });
botStore.load();

const stateStore = new StateStore();

const botManager = new BotManager({
	runtimeMode,
	accountStore,
	botStore,
	stateStore,
	webhookClient,
	exposeCoordinates: settings.exposeCoordinates,
});

const runtime = {
	mode: runtimeMode,
	isDryRun,
	settings,
	accountStore,
	botStore,
	stateStore,
	botManager,
	webhookClient,
	commands: new Collection(),
};

console.log(`[RUNTIME] Mode: ${runtimeMode.toUpperCase()}`);
console.log(`[CONFIG] Loaded ${accountStore.list().length} accounts and ${botStore.list().length} bot definitions.`);
console.log(`[STATE] Loaded runtime state for ${Object.keys(stateStore.getState().bots || {}).length} bots.`);

loadCommandHandlers(runtime);

botManager
	.recoverBots()
	.catch((error) => {
		console.error('[STATE] Failed to recover bots:', error.message);
	});

if (isDryRun) {
	console.log('[RUNTIME] DRY_RUN active. Discord and Minecraft connections are disabled.');
	console.log('[RUNTIME] Command handlers are available via runtime.commands for manual invocation.');
	// Keep the process alive for observability until manually stopped.
	setInterval(() => {}, 60 * 1000);
} else {
	startDiscord(runtime);
}

function loadCommandHandlers(runtimeContext) {
	const commandsPath = path.join(__dirname, 'commands');
	const folders = fs.readdirSync(commandsPath);

	for (const folder of folders) {
		const folderPath = path.join(commandsPath, folder);
		const commandFiles = fs.readdirSync(folderPath).filter((file) => file.endsWith('.js'));

		for (const file of commandFiles) {
			const filePath = path.join(folderPath, file);
			// eslint-disable-next-line global-require, import/no-dynamic-require
			const command = require(filePath);
			if ('data' in command && 'execute' in command) {
				const handler = wrapCommand(async (interaction) => {
					await command.execute(interaction, runtimeContext);
				});
				runtimeContext.commands.set(command.data.name, {
					data: command.data,
					execute: handler,
					raw: command.execute,
				});
			} else {
				console.log(`[WARNING] The command at ${filePath} is missing "data" or "execute".`);
			}
		}
	}
}

function startDiscord(runtimeContext) {
	const discordClient = new Client({
		intents: [GatewayIntentBits.Guilds],
	});

	runtimeContext.discordClient = discordClient;

	discordClient.once(Events.ClientReady, () => {
		console.log(`[DISCORD] Ready as ${discordClient.user.username}`);
		discordClient.user.setPresence({
			activities: [{ name: 'Minecraft', type: 0 }],
			status: 'online',
		});
	});

	discordClient.commands = runtimeContext.commands;

	discordClient.on(Events.InteractionCreate, async (interaction) => {
		if (!interaction.isChatInputCommand()) return;

		if (!isAuthorized(interaction)) {
			await interaction.reply({
				content: 'Unauthorized: you do not have permission to control the bot.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		const command = discordClient.commands.get(interaction.commandName);

		if (!command) {
			console.error(`[DISCORD] No command matching ${interaction.commandName} was found.`);
			return;
		}

		await command.execute(interaction);
	});

	discordClient
		.login(DISCORD_TOKEN)
		.catch((error) => {
			console.error('[DISCORD] Failed to log in:', error.message);
			process.exit(1);
		});
}

function parseRuntimeMode(value) {
	const mode = (value || 'dry').toLowerCase();
	if (mode !== 'dry' && mode !== 'live') {
		throw new Error(`Unsupported RUNTIME_MODE "${value}". Use "dry" or "live".`);
	}
	return mode;
}

function parseIdList(value) {
	if (!value) return [];
	return value
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
}

function isAuthorized(interaction) {
	if (ADMIN_USER_IDS.includes(interaction.user.id)) {
		return true;
	}

	const roleCache = interaction.member?.roles?.cache;
	if (roleCache && ADMIN_ROLE_IDS.some((roleId) => roleCache.has(roleId))) {
		return true;
	}

	return false;
}
