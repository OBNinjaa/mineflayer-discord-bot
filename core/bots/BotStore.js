const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const BOTS_PATH = path.join(DATA_DIR, 'bots.json');
const VALID_AFK_MODES = new Set(['chat', 'rotate', 'none']);

function ensureDir(dirPath) {
	if (!fs.existsSync(dirPath)) {
		fs.mkdirSync(dirPath, { recursive: true });
	}
}

class BotStore {
	constructor({ accountStore, filePath = BOTS_PATH }) {
		if (!accountStore) {
			throw new Error('BotStore requires an AccountStore instance.');
		}
		this.accountStore = accountStore;
		this.filePath = filePath;
		this.bots = [];
		ensureDir(path.dirname(filePath));
	}

	load() {
		if (!fs.existsSync(this.filePath)) {
			this.bots = [];
			this.save();
			return;
		}

		const raw = fs.readFileSync(this.filePath, 'utf8');
		try {
			const parsed = JSON.parse(raw);
			if (!Array.isArray(parsed)) {
				throw new Error('bots.json must contain an array.');
			}
			this.bots = parsed.map((bot) => this.normalizeBot(bot));
		} catch (error) {
			throw new Error(`Unable to parse bots.json: ${error.message}`);
		}
	}

	save() {
		const payload = JSON.stringify(this.bots, null, 2);
		fs.writeFileSync(this.filePath, payload);
	}

	list() {
		return [...this.bots];
	}

	getBot(id) {
		if (!id) return null;
		const normalized = this.normalizeId(id);
		return this.bots.find((bot) => this.normalizeId(bot.id) === normalized) || null;
	}

	createBot(botConfig) {
		const normalized = this.normalizeId(botConfig?.id);
		if (!normalized) {
			throw new Error('Bot id is required.');
		}

		if (this.getBot(botConfig.id)) {
			throw new Error(`Bot "${botConfig.id}" already exists.`);
		}

		const accountName = botConfig.account;
		const account = this.accountStore.getAccount(accountName);
		if (!account) {
			throw new Error(`Account "${accountName}" does not exist.`);
		}

		const host = this.requireString(botConfig.host, 'host');
		const version = this.requireString(botConfig.version, 'version');
		const port = this.normalizePort(botConfig.port);

		const afk = this.normalizeAfkConfig(botConfig.afk || {});
		const reconnect = this.normalizeReconnect(botConfig.reconnect || {});

		const bot = {
			id: botConfig.id.trim(),
			account: account.name,
			host,
			version,
			port,
			afk,
			reconnect,
		};

		this.bots.push(bot);
		this.save();
		return bot;
	}

	removeBot(id) {
		const normalized = this.normalizeId(id);
		const index = this.bots.findIndex((bot) => this.normalizeId(bot.id) === normalized);
		if (index === -1) {
			throw new Error(`Bot "${id}" does not exist.`);
		}
		const [removed] = this.bots.splice(index, 1);
		this.save();
		return removed;
	}

	normalizeBot(bot) {
		if (!bot || typeof bot !== 'object') {
			throw new Error('Invalid bot entry found in bots.json.');
		}

		const requiredFields = ['id', 'account', 'host', 'version', 'port'];
		for (const field of requiredFields) {
			if (!bot[field]) {
				throw new Error(`Bot entry missing "${field}".`);
			}
		}

		return {
			id: bot.id.trim(),
			account: bot.account.trim(),
			host: String(bot.host),
			version: String(bot.version),
			port: this.normalizePort(bot.port),
			afk: this.normalizeAfkConfig(bot.afk || {}),
			reconnect: this.normalizeReconnect(bot.reconnect || {}),
		};
	}

	normalizeAfkConfig(afk) {
		const mode = typeof afk.mode === 'string' ? afk.mode.toLowerCase() : 'chat';
		if (!VALID_AFK_MODES.has(mode)) {
			throw new Error(`afk.mode must be one of: ${Array.from(VALID_AFK_MODES).join(', ')}`);
		}

		const interval = Number.isFinite(afk.intervalSeconds) ? Number(afk.intervalSeconds) : 300;
		if (interval < 5) {
			throw new Error('afk.intervalSeconds must be at least 5 seconds.');
		}

		const message = typeof afk.message === 'string' && afk.message.trim().length > 0 ? afk.message : '[AFK] Still online.';

		return {
			mode,
			intervalSeconds: interval,
			message,
		};
	}

	normalizeReconnect(reconnect) {
		const minSeconds = Number.isFinite(reconnect.minSeconds) ? Number(reconnect.minSeconds) : 5;
		const maxSeconds = Number.isFinite(reconnect.maxSeconds) ? Number(reconnect.maxSeconds) : 30;

		if (minSeconds <= 0 || maxSeconds <= 0) {
			throw new Error('Reconnect windows must be positive numbers.');
		}

		if (minSeconds > maxSeconds) {
			throw new Error('reconnect.minSeconds cannot be greater than reconnect.maxSeconds.');
		}

		return {
			minSeconds,
			maxSeconds,
		};
	}

	normalizePort(port) {
		const value = Number(port);
		if (!Number.isInteger(value) || value <= 0 || value > 65535) {
			throw new Error('Port must be a valid TCP port number.');
		}
		return value;
	}

	requireString(value, field) {
		if (!value || typeof value !== 'string') {
			throw new Error(`Field "${field}" is required.`);
		}
		return value.trim();
	}

	normalizeId(value) {
		 if (!value) return '';
		 return String(value).trim().toLowerCase();
	}
}

module.exports = {
	BotStore,
	VALID_AFK_MODES,
};
