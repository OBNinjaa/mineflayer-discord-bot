const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data', 'runtime');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const EVENTS_FILE = path.join(DATA_DIR, 'events.log');

function ensureDir(dirPath) {
	if (!fs.existsSync(dirPath)) {
		fs.mkdirSync(dirPath, { recursive: true });
	}
}

function deepMerge(target, patch) {
	if (!patch || typeof patch !== 'object') return target;
	for (const [key, value] of Object.entries(patch)) {
		if (value && typeof value === 'object' && !Array.isArray(value)) {
			target[key] = deepMerge(target[key] ? { ...target[key] } : {}, value);
		} else {
			target[key] = value;
		}
	}
	return target;
}

class StateStore {
	constructor({ statePath = STATE_FILE, eventsPath = EVENTS_FILE, flushIntervalMs = 1000 } = {}) {
		this.statePath = statePath;
		this.eventsPath = eventsPath;
		this.flushIntervalMs = flushIntervalMs;
		this.state = { bots: {} };
		this.dirty = false;
		this.flushTimer = null;

		ensureDir(path.dirname(this.statePath));
		this.load();
	}

	load() {
		if (!fs.existsSync(this.statePath)) {
			this.state = { bots: {} };
			this.saveImmediate();
			return;
		}

		try {
			const raw = fs.readFileSync(this.statePath, 'utf8');
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== 'object' || typeof parsed.bots !== 'object') {
				throw new Error('Invalid state structure.');
			}
			this.state = parsed;
		} catch (error) {
			const backupPath = `${this.statePath}.${Date.now()}.bak`;
			fs.copyFileSync(this.statePath, backupPath);
			console.warn(`[STATE] Corrupted state file detected. Backed up to ${backupPath} and starting fresh.`);
			this.state = { bots: {} };
			this.saveImmediate();
		}
	}

	getState() {
		return this.state;
	}

	updateBot(botId, patch) {
		if (!botId) {
			throw new Error('botId is required when updating state.');
		}
		const current = this.state.bots[botId] || this.createDefaultBotState();
		const next = deepMerge({ ...current }, patch);
		this.state.bots[botId] = next;
		this.markDirty();
		this.appendEvent({
			type: 'bot_state',
			botId,
			state: next.state,
			desired: next.desired,
			message: next.lastMessage,
			error: next.lastError,
			reconnect: next.reconnect,
		});
		return next;
	}

	setBotState(botId, data) {
		this.state.bots[botId] = data;
		this.markDirty();
	}

	removeBot(botId) {
		if (this.state.bots[botId]) {
			delete this.state.bots[botId];
			this.markDirty();
		}
	}

	markDirty() {
		if (this.dirty) return;
		this.dirty = true;
		this.flushTimer = setTimeout(() => {
			this.flushTimer = null;
			this.saveImmediate();
		}, this.flushIntervalMs);
	}

	saveImmediate() {
		if (this.flushTimer) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		this.dirty = false;
		const tmpPath = `${this.statePath}.tmp`;
		fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2));
		fs.renameSync(tmpPath, this.statePath);
	}

	appendEvent(event) {
		if (!event || typeof event !== 'object') return;
		const payload = {
			...event,
			timestamp: event.timestamp || new Date().toISOString(),
		};
		ensureDir(path.dirname(this.eventsPath));
		fs.appendFile(this.eventsPath, `${JSON.stringify(payload)}\n`, (err) => {
			if (err) {
				console.error('[STATE] Failed to append event log:', err.message);
			}
		});
	}

	createDefaultBotState() {
		return {
			desired: 'stopped',
			state: 'stopped',
			lastSeen: null,
			lastError: null,
			lastDisconnectReason: null,
			reconnect: {
				attemptCount: 0,
				nextDelaySec: null,
				cooldownUntil: null,
				failures: [],
			},
			session: {
				connectedAt: null,
				lastChatAt: null,
			},
		};
	}
}

module.exports = {
	StateStore,
};
