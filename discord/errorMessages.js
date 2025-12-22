const DEFAULT_MESSAGES = {
	shortTitle: 'Unexpected error',
	explanation: 'The bot encountered an unexpected error.',
	nextAction: 'I will retry shortly.',
};

const ERROR_MAP = {
	AUTH_FAILED: {
		shortTitle: 'Authentication failed',
		explanation: 'Microsoft authentication failed. The cached device code may be expired.',
		nextAction: 'Re-run /account login for this bot and try again.',
	},
	SERVER_OFFLINE: {
		shortTitle: 'Server unreachable',
		explanation: 'The target Minecraft server did not respond.',
		nextAction: 'I will retry with backoff. Verify the server is online.',
	},
	KICKED: {
		shortTitle: 'Disconnected by server',
		explanation: 'The server kicked the bot.',
		nextAction: 'I will respect the reconnect policy and try again.',
	},
	NETWORK_ERROR: {
		shortTitle: 'Network error',
		explanation: 'A network issue prevented the bot from staying connected.',
		nextAction: 'Automatic reconnect will continue with exponential backoff.',
	},
	RATE_LIMIT: {
		shortTitle: 'Rate limited',
		explanation: 'Too many reconnect attempts were detected.',
		nextAction: 'Cooldown is active before the next retry.',
	},
};

function getErrorMessage(code) {
	if (!code) return DEFAULT_MESSAGES;
	return ERROR_MAP[code] || DEFAULT_MESSAGES;
}

module.exports = {
	getErrorMessage,
};
