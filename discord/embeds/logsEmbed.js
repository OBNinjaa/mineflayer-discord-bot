const { EmbedBuilder } = require('discord.js');
const { formatTimestamp } = require('../formatters/time.js');

function buildLogsEmbed({ botId, lines, dryRun = false }) {
	const embed = new EmbedBuilder()
		.setTitle(`Bot Logs — ${botId}`)
		.setColor(dryRun ? 0x95a5a6 : 0x34495e)
		.setDescription(formatLines(lines));

	const footerParts = [];
	if (dryRun) footerParts.push('DRY_RUN');
	if (lines.length) {
		footerParts.push(`Last entry ${formatTimestamp(lines[0].timestamp || Date.now())}`);
	}
	if (footerParts.length) {
		embed.setFooter({ text: footerParts.join(' • ') });
	}

	return embed;
}

function formatLines(lines) {
	if (!lines || lines.length === 0) {
		return '`No log entries available.`';
	}

		const formatted = lines
			.slice(0, 50)
			.map((entry) => {
				const timestamp = formatTimestamp(entry.timestamp || Date.now());
				const baseMessage = entry.message || entry.error || entry.state || entry.raw || '';
				const message = sanitize(baseMessage);
				return `[${timestamp}] ${message}`;
			})
		.join('\n');

	if (formatted.length > 3800) {
		return `\`\`\`\n${formatted.slice(0, 3800)}\n...\n\`\`\``;
	}

	return `\`\`\`\n${formatted}\n\`\`\``;
}

function sanitize(line) {
	if (!line) return '';
	const cleaned = line.replace(/(https?:\/\/[^\s]+)/g, '[redacted]').replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '');
	return cleaned.length > 300 ? `${cleaned.slice(0, 300)}…` : cleaned;
}

module.exports = {
	buildLogsEmbed,
};
