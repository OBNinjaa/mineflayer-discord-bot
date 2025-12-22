function getActiveBot(runtime) {
	if (!runtime || !runtime.botManager) {
		throw new Error('Bot manager is not available.');
	}
	const controller = runtime.botManager.getPrimaryBot();
	if (!controller || !controller.instance) {
		const error = new Error('No AFK bots are currently online.');
		error.code = 'NO_ACTIVE_BOT';
		throw error;
	}
	return {
		controller,
		bot: controller.instance,
	};
}

module.exports = {
	getActiveBot,
};
