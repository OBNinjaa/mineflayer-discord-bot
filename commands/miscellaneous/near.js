const { SlashCommandBuilder } = require('discord.js');
const findPlayer = require('../../utils/findPlayer');
const { getActiveBot } = require('../../utils/getActiveBot');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('near')
    .setDescription('Get the position of nearby players.')
    .addStringOption((option) => option.setName('player').setDescription('The player to locate').setRequired(true)),

  async execute(interaction, runtime) {
    let bot;
    try {
      bot = getActiveBot(runtime).bot;
    } catch (error) {
      if (error.code === 'NO_ACTIVE_BOT') {
        await interaction.reply({ content: 'No AFK bots are currently online.', ephemeral: true });
        return;
      }
      throw error;
    }

    const target = interaction.options.getString('player');
    const info = findPlayer(bot, target);

    if (info) {
      if (info.coordinates) {
        return interaction.reply({
          content: `${info.username} located at (${info.coordinates.x}, ${info.coordinates.y}, ${info.coordinates.z}). They are ${info.distance} blocks away.`,
        });
      }
      return interaction.reply({
        content: `${info.username} is nearby, but coordinate sharing is disabled.`,
        ephemeral: true,
      });
    }
    return interaction.reply({
      content: `${target} is not in my view distance.`,
    });
  },
};
