const { EmbedBuilder } = require('discord.js');
const { formatRelative, formatDuration, formatTimestamp } = require('../formatters/time.js');
const { getErrorMessage } = require('../errorMessages.js');

function buildBotStatusEmbeds({ bots, dryRun = false }) {
	if (!Array.isArray(bots) || bots.length === 0) {
		throw new Error('No bot statuses provided.');
	}
	return bots.map((status) => createEmbed(status, dryRun));
}

function createEmbed(status, dryRun) {
	const embed = new EmbedBuilder()
		.setTitle(`AFK Bot Status — ${status.id}`)
		.setColor(resolveColor(status.state, dryRun))
		.addFields([
			{
				name: 'Desired State',
				value: formatDesired(status.desired, dryRun),
				inline: true,
			},
			{
				name: 'Runtime State',
				value: formatState(status.state, status.lastMessage),
				inline: true,
			},
			{
				name: 'Server',
				value: `${status.host}:${status.port} (${status.version})`,
				inline: false,
			},
			{
				name: 'AFK',
				value: formatAfk(status.afk),
				inline: true,
			},
			{
				name: 'Reconnect',
				value: formatReconnect(status.reconnect),
				inline: true,
			},
			{
				name: 'Last Seen',
				value: formatRelative(status.session?.connectedAt),
				inline: true,
			},
		]);

	const errorCode = deriveErrorCode(status);
	if (status.lastError || errorCode) {
		const friendly = getErrorMessage(errorCode);
		let value = `${friendly.explanation}\n${friendly.nextAction}`;
		if (status.lastError) {
			value += `\n\nDetails: ${status.lastError}`;
		}
		embed.addFields({
			name: friendly.shortTitle,
			value,
			inline: false,
		});
	} else if (status.lastDisconnectReason) {
		embed.addFields({
			name: 'Last Disconnect',
			value: status.lastDisconnectReason,
			inline: false,
		});
	}

	const footerParts = [];
	if (dryRun) footerParts.push('DRY_RUN');
	if (status.session?.connectedAt) {
		footerParts.push(`Connected ${formatTimestamp(status.session.connectedAt)}`);
	}
	if (footerParts.length) {
		embed.setFooter({ text: footerParts.join(' • ') });
	}

	return embed;
}

function resolveColor(state, dryRun) {
	if (dryRun) return 0x95a5a6;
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

function formatDesired(desired, dryRun) {
	const prefix = dryRun ? '[DRY_RUN] ' : '';
	return `${prefix}${desired || 'unknown'}`;
}

function formatState(state, message) {
	const base = state || 'unknown';
	if (!message) return base;
	return `${base} — ${message}`;
}

function formatAfk(afk) {
	if (!afk) return 'N/A';
	const interval = formatDuration(afk.intervalSeconds);
	return `${afk.mode || 'chat'} / ${interval}`;
}

function formatReconnect(reconnect) {
	if (!reconnect) return 'N/A';
	const parts = [];
	if (reconnect.attemptCount) {
		parts.push(`Attempts: ${reconnect.attemptCount}`);
	}
	if (reconnect.nextDelaySec) {
		parts.push(`Next: ${formatDuration(reconnect.nextDelaySec)}`);
	}
	if (reconnect.cooldownUntil) {
		parts.push(`Cooldown: ${formatTimestamp(reconnect.cooldownUntil)}`);
	}
	if (!parts.length) {
		return 'Idle';
	}
	return parts.join('\n');
}

function deriveErrorCode(status) {
	const state = (status.state || '').toLowerCase();
	const message = (status.lastMessage || status.lastError || '').toLowerCase();

	if (state === 'cooldown') return 'RATE_LIMIT';
	if (message.includes('auth')) return 'AUTH_FAILED';
	if (message.includes('kicked')) return 'KICKED';
	if (message.includes('refused') || message.includes('host') || message.includes('offline')) return 'SERVER_OFFLINE';
	if (message.includes('network') || message.includes('timeout')) return 'NETWORK_ERROR';

	return null;
}

module.exports = {
	buildBotStatusEmbeds,
};
