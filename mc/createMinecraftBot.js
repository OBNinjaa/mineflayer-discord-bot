const mineflayer = require('mineflayer');
const { Titles } = require('prismarine-auth');

function createMinecraftBot({ config, account, callbacks = {} }) {
	if (!config) {
		throw new Error('Bot config is required.');
	}
	if (!account) {
		throw new Error('Account details are required.');
	}

	const bot = mineflayer.createBot({
		host: config.host,
		port: config.port,
		version: config.version,
		username: account.name,
		auth: 'microsoft',
		profilesFolder: account.authDir,
		authTitle: Titles.MinecraftJava,
		deviceType: 'Win32',
		flow: 'live',
		onMsaCode: (code) => {
			console.log(`[ACCOUNT] ${account.name} requires device login. Visit ${code.verification_uri} and enter code ${code.user_code}`);
		},
	});

	const disposables = [];

	const onSpawn = () => {
		if (callbacks.onOnline) {
			callbacks.onOnline(bot);
		}
	};

	bot.once('spawn', onSpawn);
	disposables.push(['spawn', onSpawn]);

	const onEnd = (reason) => {
		if (callbacks.onEnd) {
			callbacks.onEnd(reason);
		}
	};
	bot.on('end', onEnd);
	disposables.push(['end', onEnd]);

	const onKicked = (reason) => {
		if (callbacks.onKicked) {
			callbacks.onKicked(reason);
		}
	};
	bot.on('kicked', onKicked);
	disposables.push(['kicked', onKicked]);

	const onError = (error) => {
		if (callbacks.onError) {
			callbacks.onError(error);
		}
	};
	bot.on('error', onError);
	disposables.push(['error', onError]);

	if (callbacks.onChat) {
		const onChat = (username, message) => callbacks.onChat(username, message);
		bot.on('chat', onChat);
		disposables.push(['chat', onChat]);
	}

	function dispose() {
		for (const [event, handler] of disposables) {
			bot.removeListener(event, handler);
		}
		disposables.length = 0;
	}

	return { bot, dispose };
}

module.exports = {
	createMinecraftBot,
};
