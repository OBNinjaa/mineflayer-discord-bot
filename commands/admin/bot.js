const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const { buildBotStatusEmbeds } = require('../../discord/embeds/botStatusEmbed.js');
const { buildLogsEmbed } = require('../../discord/embeds/logsEmbed.js');

const EVENTS_PATH = path.join(__dirname, '../../data/runtime/events.log');
const COOLDOWN_MS = 3000;
const userCooldowns = new Map();

module.exports = {
	data: new SlashCommandBuilder()
		.setName('bot')
		.setDescription('Manage AFK bots')
		.addSubcommand((sub) =>
			sub
				.setName('create')
				.setDescription('Create a new AFK bot definition.')
				.addStringOption((option) => option.setName('id').setDescription('Unique bot id').setRequired(true))
				.addStringOption((option) => option.setName('account').setDescription('Account name to use').setRequired(true))
				.addStringOption((option) => option.setName('host').setDescription('Minecraft server host').setRequired(true))
				.addIntegerOption((option) => option.setName('port').setDescription('Server port').setRequired(true))
				.addStringOption((option) => option.setName('version').setDescription('Minecraft version').setRequired(true))
				.addStringOption((option) =>
					option
						.setName('afk_mode')
						.setDescription('AFK behavior')
						.addChoices(
							{ name: 'chat', value: 'chat' },
							{ name: 'rotate', value: 'rotate' },
							{ name: 'look', value: 'look' },
							{ name: 'jump', value: 'jump' },
							{ name: 'sneak', value: 'sneak' },
							{ name: 'mixed', value: 'mixed' },
							{ name: 'none', value: 'none' },
						),
				)
				.addIntegerOption((option) =>
					option.setName('afk_interval').setDescription('AFK interval in seconds (min 5)').setMinValue(5).setRequired(false),
				)
				.addStringOption((option) => option.setName('afk_message').setDescription('Message to send when AFK mode=chat').setRequired(false))
				.addIntegerOption((option) =>
					option.setName('reconnect_min').setDescription('Min reconnect delay seconds').setRequired(false).setMinValue(1),
				)
				.addIntegerOption((option) =>
					option.setName('reconnect_max').setDescription('Max reconnect delay seconds').setRequired(false).setMinValue(1),
				),
		)
		.addSubcommand((sub) => sub.setName('start').setDescription('Start a bot').addStringOption((option) => option.setName('id').setRequired(true)))
		.addSubcommand((sub) => sub.setName('stop').setDescription('Stop a bot').addStringOption((option) => option.setName('id').setRequired(true)))
		.addSubcommand((sub) => sub.setName('restart').setDescription('Restart a bot').addStringOption((option) => option.setName('id').setRequired(true)))
		.addSubcommand((sub) =>
			sub.setName('status').setDescription('Show status for all bots or a single bot.').addStringOption((option) => option.setName('id')),
		)
		.addSubcommand((sub) =>
			sub
				.setName('logs')
				.setDescription('Tail recent bot events.')
				.addStringOption((option) => option.setName('id').setDescription('Bot id').setRequired(true))
				.addIntegerOption((option) =>
					option.setName('lines').setDescription('Number of log lines (default 20, max 50)').setRequired(false).setMinValue(1).setMaxValue(50),
				),
		),

	async execute(interaction, runtime) {
		if (!enforceCooldown(interaction.user.id)) {
			await interaction.reply({
				content: 'Please wait a moment before issuing another bot command.',
				flags: MessageFlags.Ephemeral,
			});
			return;
		}

		const subcommand = interaction.options.getSubcommand();
		try {
			switch (subcommand) {
				case 'create':
					await handleCreate(interaction, runtime);
					break;
				case 'start':
					await handleStart(interaction, runtime);
					break;
				case 'stop':
					await handleStop(interaction, runtime);
					break;
				case 'restart':
					await handleRestart(interaction, runtime);
					break;
				case 'status':
					await handleStatus(interaction, runtime);
					break;
				case 'logs':
					await handleLogs(interaction, runtime);
					break;
				default:
					await interaction.reply({ content: 'Unknown subcommand.', flags: MessageFlags.Ephemeral });
			}
		} catch (error) {
			console.error('[BOT CMD]', error);
			if (interaction.replied || interaction.deferred) {
				await interaction.followUp({ content: `Bot command failed: ${error.message}`, flags: MessageFlags.Ephemeral });
			} else {
				await interaction.reply({ content: `Bot command failed: ${error.message}`, flags: MessageFlags.Ephemeral });
			}
		}
	},
};

async function handleCreate(interaction, runtime) {
	const payload = {
		id: interaction.options.getString('id', true),
		account: interaction.options.getString('account', true),
		host: interaction.options.getString('host', true),
		port: interaction.options.getInteger('port', true),
		version: interaction.options.getString('version', true),
		afk: {
			mode: interaction.options.getString('afk_mode') || runtime.settings.afk.mode,
			intervalSeconds: interaction.options.getInteger('afk_interval') ?? runtime.settings.afk.intervalSeconds,
			message: interaction.options.getString('afk_message') || runtime.settings.afk.message,
		},
		reconnect: {
			minSeconds: interaction.options.getInteger('reconnect_min') ?? 5,
			maxSeconds: interaction.options.getInteger('reconnect_max') ?? 30,
		},
	};

	runtime.botManager.createBot(payload);
	const embed = new EmbedBuilder()
		.setTitle(`${runtime.isDryRun ? '[DRY_RUN] ' : ''}Created bot ${payload.id}`)
		.setColor(0x1abc9c)
		.addFields(
			{ name: 'Account', value: payload.account, inline: true },
			{ name: 'Server', value: `${payload.host}:${payload.port}`, inline: true },
			{ name: 'AFK', value: `${payload.afk.mode} / ${payload.afk.intervalSeconds}s`, inline: true },
		);
	await interaction.reply({
		embeds: [embed],
		flags: MessageFlags.Ephemeral,
	});
}

async function handleStart(interaction, runtime) {
	const id = interaction.options.getString('id', true);
	const status = await runtime.botManager.startBot(id);
	const embed = buildActionEmbed({
		action: 'Start',
		status,
		dryRun: runtime.isDryRun,
	});
	await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

async function handleStop(interaction, runtime) {
	const id = interaction.options.getString('id', true);
	const status = await runtime.botManager.stopBot(id);
	const embed = buildActionEmbed({
		action: 'Stop',
		status,
		dryRun: runtime.isDryRun,
	});
	await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

async function handleRestart(interaction, runtime) {
	const id = interaction.options.getString('id', true);
	const status = await runtime.botManager.restartBot(id);
	const embed = buildActionEmbed({
		action: 'Restart',
		status,
		dryRun: runtime.isDryRun,
	});
	await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

async function handleStatus(interaction, runtime) {
	const id = interaction.options.getString('id');
	const statuses = id ? [runtime.botManager.getStatus(id)] : runtime.botManager.getStatuses();

	if (statuses.length === 0) {
		await interaction.reply({ content: 'No bots defined yet. Use `/bot create` to add one.', flags: MessageFlags.Ephemeral });
		return;
	}

	const embeds = buildBotStatusEmbeds({ bots: statuses, dryRun: runtime.isDryRun });
	const chunks = chunkEmbeds(embeds, 10);

	for (let i = 0; i < chunks.length; i += 1) {
		if (i === 0) {
			// eslint-disable-next-line no-await-in-loop
			await interaction.reply({ embeds: chunks[i], flags: MessageFlags.Ephemeral });
		} else {
			// eslint-disable-next-line no-await-in-loop
			await interaction.followUp({ embeds: chunks[i], flags: MessageFlags.Ephemeral });
		}
	}
}

async function handleLogs(interaction, runtime) {
	const id = interaction.options.getString('id', true);
	const requestedLines = interaction.options.getInteger('lines') ?? 20;
	const limit = Math.min(Math.max(requestedLines, 1), 50);

	let lines;
	if (runtime.isDryRun) {
		lines = [
			{
				timestamp: new Date().toISOString(),
				message: `[DRY_RUN] Would tail the last ${limit} events for bot ${id}.`,
			},
		];
	} else {
		lines = await readEventLog(id, limit);
	}

	const embed = buildLogsEmbed({ botId: id, lines, dryRun: runtime.isDryRun });
	await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

function buildActionEmbed({ action, status, dryRun }) {
	const embed = new EmbedBuilder()
		.setTitle(`${dryRun ? '[DRY_RUN] ' : ''}${action} bot ${status.id}`)
		.setColor(resolveActionColor(status.state))
		.addFields(
			{ name: 'Desired', value: status.desired || 'unknown', inline: true },
			{ name: 'Runtime', value: status.state || 'unknown', inline: true },
			{ name: 'Server', value: `${status.host}:${status.port}`, inline: true },
		);
	if (status.lastMessage) {
		embed.addFields({ name: 'Info', value: status.lastMessage });
	}
	return embed;
}

function resolveActionColor(state) {
	switch ((state || '').toLowerCase()) {
		case 'afk':
		case 'online':
			return 0x2ecc71;
		case 'connecting':
		case 'reconnecting':
			return 0xf1c40f;
		case 'cooldown':
			return 0xe67e22;
		case 'error':
			return 0xe74c3c;
		default:
			return 0x95a5a6;
	}
}

function chunkEmbeds(embeds, size) {
	const chunks = [];
	for (let i = 0; i < embeds.length; i += size) {
		chunks.push(embeds.slice(i, i + size));
	}
	return chunks;
}

function enforceCooldown(userId) {
	const now = Date.now();
	const expiresAt = userCooldowns.get(userId) || 0;
	if (now < expiresAt) {
		return false;
	}
	userCooldowns.set(userId, now + COOLDOWN_MS);
	return true;
}

async function readEventLog(botId, limit) {
	try {
		const raw = await fs.promises.readFile(EVENTS_PATH, 'utf8');
		const entries = raw
			.trim()
			.split('\n')
			.map((line) => {
				try {
					return JSON.parse(line);
				} catch {
					return null;
				}
			})
			.filter((entry) => entry && (!botId || entry.botId === botId));
		return entries.slice(-limit).reverse();
	} catch (error) {
		return [
			{
				timestamp: new Date().toISOString(),
				message: `No event log available for ${botId}.`,
			},
		];
	}
}
