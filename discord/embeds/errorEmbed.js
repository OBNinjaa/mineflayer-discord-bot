const { EmbedBuilder } = require('discord.js');
const { getErrorMessage } = require('../../discord/errorMessages.js');

function buildErrorEmbed(errorCode, details) {
	const friendly = getErrorMessage(errorCode);
	const embed = new EmbedBuilder().setTitle(friendly.shortTitle).setColor(0xe74c3c).setDescription(friendly.explanation);

	if (friendly.nextAction) {
		embed.addFields({
			name: 'Next action',
			value: friendly.nextAction,
		});
	}

	if (details) {
		embed.addFields({
			name: 'Details',
			value: typeof details === 'string' ? details : JSON.stringify(details, null, 2),
		});
	}

	return embed;
}

module.exports = {
	buildErrorEmbed,
};
