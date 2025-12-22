const { buildErrorEmbed } = require('../discord/embeds/errorEmbed.js');
const { normalizeError } = require('./normalizeError.js');

module.exports = function wrapCommand(handler) {
	return async function wrappedCommand(interaction) {
		try {
			await handler(interaction);
		} catch (error) {
			const normalized = normalizeError(error);
			console.error(`Error in ${interaction.commandName}:`, normalized.message);
			const embed = buildErrorEmbed(normalized.code, normalized.message);
			if (interaction.replied || interaction.deferred) {
				await interaction.followUp({
					embeds: [embed],
					ephemeral: true,
				});
			} else {
				await interaction.reply({
					embeds: [embed],
					ephemeral: true,
				});
			}
		}
	};
};
