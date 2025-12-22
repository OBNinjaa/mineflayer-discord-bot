function startAfkLoop(bot, { mode = 'chat', intervalSeconds = 300, message = '[AFK] Still online.' } = {}) {
	const normalizedMode = (mode || 'chat').toLowerCase();
	const interval = Math.max(intervalSeconds, 5);
	let stopped = false;
	let timer = null;

	function scheduleNext() {
		if (stopped) return;
		const jitterFactor = 0.8 + Math.random() * 0.4;
		const delay = interval * jitterFactor * 1000;
		timer = setTimeout(() => {
			executeAction();
			scheduleNext();
		}, delay);
	}

	function executeAction() {
		if (stopped || !bot || !bot.entity) return;

		const action = pickAction(normalizedMode);
		switch (action) {
			case 'chat':
				if (message) {
					bot.chat(message);
				}
				break;
			case 'look':
			case 'rotate': {
				const yaw = Math.random() * Math.PI * 2;
				const pitch = (Math.random() - 0.5) * 0.4;
				bot.look(yaw, pitch, true);
				break;
			}
			case 'jump':
				bot.setControlState('jump', true);
				setTimeout(() => bot.setControlState('jump', false), 250);
				break;
			case 'sneak':
				bot.setControlState('sneak', true);
				setTimeout(() => bot.setControlState('sneak', false), 500);
				break;
			default:
				break;
		}
	}

	function pickAction(modeName) {
		if (modeName === 'mixed') {
			const modes = ['look', 'jump', 'sneak'];
			return modes[Math.floor(Math.random() * modes.length)];
		}
		return modeName;
	}

	function stop() {
		stopped = true;
		if (timer) {
			clearTimeout(timer);
			timer = null;
		}
		bot.setControlState('jump', false);
		bot.setControlState('sneak', false);
	}

	scheduleNext();

	return stop;
}

module.exports = {
	startAfkLoop,
};
