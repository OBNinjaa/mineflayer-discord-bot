const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const { runDeviceCodeLogin } = require('../../core/accounts/microsoftAuth');

module.exports = {
	data: new SlashCommandBuilder()
		.setName('account')
		.setDescription('Manage Minecraft accounts')
		.addSubcommand((sub) =>
			sub
				.setName('add')
				.setDescription('Register a Microsoft account for AFK bots.')
				.addStringOption((option) => option.setName('name').setDescription('Friendly name for the account.').setRequired(true))
				.addBooleanOption((option) =>
					option.setName('login_now').setDescription('Trigger Microsoft device-code login immediately').setRequired(false),
				),
		)
		.addSubcommand((sub) =>
			sub
				.setName('remove')
				.setDescription('Remove an account (must not be in use).')
				.addStringOption((option) => option.setName('name').setDescription('Account name').setRequired(true)),
		)
		.addSubcommand((sub) => sub.setName('list').setDescription('List configured accounts.'))
		.addSubcommand((sub) =>
			sub
				.setName('login')
				.setDescription('Start the Microsoft device-code login flow.')
				.addStringOption((option) => option.setName('name').setDescription('Account name').setRequired(true)),
		),

	async execute(interaction, runtime) {
		const subcommand = interaction.options.getSubcommand();
		const store = runtime.accountStore;

		try {
			switch (subcommand) {
				case 'add':
					await handleAdd(interaction, runtime, store);
					break;
				case 'remove':
					await handleRemove(interaction, runtime, store);
					break;
				case 'list':
					await handleList(interaction, store);
					break;
				case 'login':
					await handleLogin(interaction, runtime, store);
					break;
				default:
					await interaction.reply({ content: 'Unknown subcommand.', flags: MessageFlags.Ephemeral });
			}
		} catch (error) {
			console.error('[ACCOUNT CMD]', error);
			if (interaction.replied || interaction.deferred) {
				await interaction.followUp({ content: `Account command failed: ${error.message}`, flags: MessageFlags.Ephemeral });
			} else {
				await interaction.reply({ content: `Account command failed: ${error.message}`, flags: MessageFlags.Ephemeral });
			}
		}
	},
};

async function handleAdd(interaction, runtime, store) {
	const name = interaction.options.getString('name', true);
	const loginNow = interaction.options.getBoolean('login_now') ?? false;
	const account = store.addAccount({ name });

	let content = `Account **${account.name}** added.\nAuth cache: \`${account.authDir}\``;

	if (loginNow) {
		await runDeviceCodeLogin(account, { runtimeMode: runtime.mode });
		content += '\nMicrosoft login flow started.';
	}

	await interaction.reply({
		content,
		flags: MessageFlags.Ephemeral,
	});
}

async function handleRemove(interaction, runtime, store) {
	const name = interaction.options.getString('name', true);
	const botsUsingAccount = runtime.botStore.list().filter((bot) => bot.account === name);

	if (botsUsingAccount.length > 0) {
		throw new Error(`Cannot remove account "${name}" while bots ${botsUsingAccount.map((bot) => bot.id).join(', ')} still reference it.`);
	}

	store.removeAccount(name);
	await interaction.reply({
		content: `Account **${name}** removed.`,
		flags: MessageFlags.Ephemeral,
	});
}

async function handleList(interaction, store) {
	const accounts = store.list();

	if (accounts.length === 0) {
		await interaction.reply({
			content: 'No accounts configured yet. Use `/account add` to register one.',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}

	const embed = new EmbedBuilder().setTitle('Configured Accounts').setColor(0xfc574c);
	for (const account of accounts) {
		embed.addFields({
			name: account.name,
			value: `Type: ${account.type}\nAuth cache: \`${account.authDir}\``,
			inline: false,
		});
	}

	await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

async function handleLogin(interaction, runtime, store) {
	const name = interaction.options.getString('name', true);
	const account = store.getAccount(name);
	if (!account) {
		throw new Error(`Account "${name}" not found.`);
	}
	await interaction.deferReply({ flags: MessageFlags.Ephemeral });
	await runDeviceCodeLogin(account, { runtimeMode: runtime.mode });
	await interaction.editReply({ content: `Login process completed for **${account.name}**.` });
}
