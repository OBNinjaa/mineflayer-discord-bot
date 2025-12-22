const { createMinecraftBot } = require('../../mc/createMinecraftBot.js');
const { startAfkLoop } = require('../../mc/afk/afkLoop.js');
const { normalizeError } = require('../../utils/normalizeError.js');

const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const FAILURE_THRESHOLD = 10;
const COOLDOWN_DURATION_MS = 10 * 60 * 1000;

class BotManager {
	constructor({ runtimeMode = 'dry', botStore, accountStore, stateStore, webhookClient = null, exposeCoordinates = false }) {
		if (!botStore || !accountStore || !stateStore) {
			throw new Error('BotManager requires botStore, accountStore, and stateStore.');
		}

		this.runtimeMode = runtimeMode;
		this.isDryRun = runtimeMode !== 'live';
		this.botStore = botStore;
		this.accountStore = accountStore;
		this.stateStore = stateStore;
		this.webhookClient = webhookClient;
		this.defaultExposeCoordinates = exposeCoordinates;

		this.controllers = new Map();
		this.bootstrapControllers();
	}

	bootstrapControllers() {
		const configs = this.botStore.list();
		const seen = new Set();
		const stateSnapshot = this.stateStore.getState().bots || {};

		for (const config of configs) {
			const savedState = stateSnapshot[config.id] || this.stateStore.updateBot(config.id, {});
			const controller = this.createController(config, savedState);
			this.controllers.set(config.id, controller);
			seen.add(config.id);
		}

		for (const storedId of Object.keys(stateSnapshot)) {
			if (!seen.has(storedId)) {
				this.stateStore.removeBot(storedId);
			}
		}
	}

	createController(config, savedState = {}) {
		return {
			id: config.id,
			config,
			account: null,
			instance: null,
			dispose: null,
			afkStop: null,
			reconnectTimer: null,
			cooldownTimer: null,
			simulationTimers: [],
			messageHistory: new Map(),
			state: savedState.state || 'stopped',
			desired: savedState.desired || 'stopped',
			lastStateChange: savedState.lastStateChange || null,
			lastError: savedState.lastError || null,
			lastMessage: savedState.lastMessage || null,
			pendingReconnect: false,
			options: {
				exposeCoordinates: this.defaultExposeCoordinates,
			},
		};
	}

	createBot(config) {
		const created = this.botStore.createBot(config);
		const stateEntry = this.stateStore.updateBot(created.id, { desired: 'stopped', state: 'stopped' });
		const controller = this.createController(created, stateEntry);
		this.controllers.set(created.id, controller);
		return created;
	}

	removeBot(id) {
		const controller = this.controllers.get(id);
		if (controller && (controller.instance || controller.simulationTimers.length > 0)) {
			throw new Error(`Bot "${id}" is running. Stop it before removing.`);
		}
		this.botStore.removeBot(id);
		this.controllers.delete(id);
		this.stateStore.removeBot(id);
	}

	async startBot(id, options = {}) {
		const { resume = false } = options;
		const controller = this.ensureController(id);
		if (!resume) {
			this.stateStore.updateBot(id, { desired: 'running' });
			controller.desired = 'running';
		} else if (controller.desired !== 'running') {
			controller.desired = 'running';
		}

		controller.pendingReconnect = false;
		this.cancelReconnect(controller);

		if (this.isDryRun) {
			if (!resume && controller.state !== 'stopped') {
				return this.composeStatus(controller);
			}
			this.simulateStart(controller);
			return this.composeStatus(controller);
		}

		if (controller.instance) {
			return this.composeStatus(controller);
		}

		const account = this.accountStore.getAccount(controller.config.account);
		if (!account) {
			throw new Error(`Account "${controller.config.account}" not found.`);
		}

		this.transitionState(controller, 'starting', { lastError: null, lastMessage: `[BOT] Starting ${id}` });

		try {
			const connection = createMinecraftBot({
				config: controller.config,
				account,
				callbacks: {
					onOnline: () => this.handleBotOnline(controller),
					onEnd: (reason) => this.handleBotEnd(controller, reason),
					onKicked: (reason) => this.handleBotKicked(controller, reason),
					onError: (error) => this.handleBotError(controller, error),
					onChat: (username, message) => this.forwardChat(controller, username, message),
				},
			});

			controller.account = account;
			controller.instance = connection.bot;
			controller.dispose = connection.dispose;
			controller.messageHistory = new Map();
			controller.instance.config = {
				exposeCoordinates: Boolean(controller.options.exposeCoordinates),
			};

			this.transitionState(controller, 'connecting');
		} catch (error) {
			console.error(`[BOT] Failed to start ${id}: ${error.message}`);
			this.transitionState(controller, 'error', { lastError: error.message });
			throw error;
		}

		return this.composeStatus(controller);
	}

	async stopBot(id) {
		const controller = this.ensureController(id);
		this.stateStore.updateBot(id, { desired: 'stopped' });
		controller.desired = 'stopped';

		if (this.isDryRun) {
			this.simulateStop(controller);
			return this.composeStatus(controller);
		}

		this.cancelReconnect(controller);

		if (!controller.instance) {
			this.transitionState(controller, 'stopped', { lastMessage: 'Stopped by operator.' });
			this.resetReconnectState(controller);
			return this.composeStatus(controller);
		}

		const activeInstance = controller.instance;
		this.cleanupInstance(controller);
		if (activeInstance) {
			activeInstance.quit('Stopped via command.');
		}
		this.transitionState(controller, 'stopped', { lastMessage: 'Stopped by operator.' });
		this.resetReconnectState(controller);

		return this.composeStatus(controller);
	}

	async restartBot(id) {
		await this.stopBot(id);
		return this.startBot(id);
	}

	startAll() {
		return Promise.all(this.botStore.list().map((bot) => this.startBot(bot.id)));
	}

	stopAll() {
		return Promise.all(this.botStore.list().map((bot) => this.stopBot(bot.id)));
	}

	applyDesiredState() {
		for (const controller of this.controllers.values()) {
			if (controller.desired === 'running') {
				if (this.isDryRun) {
					if (controller.state === 'stopped') {
						this.simulateStart(controller);
					}
					continue;
				}
				if (!controller.instance) {
					this.startBot(controller.id);
				}
			} else if (controller.desired === 'stopped') {
				if (this.isDryRun && controller.state !== 'stopped') {
					this.simulateStop(controller);
				} else if (controller.instance) {
					this.stopBot(controller.id);
				}
			}
		}
	}

	async recoverBots() {
		const statuses = this.getStatuses();
		const desiredRunning = statuses.filter((status) => status.desired === 'running');
		const desiredStopped = statuses.length - desiredRunning.length;

		console.log(`[STATE] Restored ${statuses.length} bots; ${desiredRunning.length} desired running; ${desiredStopped} desired stopped.`);

		if (desiredRunning.length === 0) {
			return;
		}

		if (this.isDryRun) {
			for (const status of desiredRunning) {
				const controller = this.ensureController(status.id);
				this.simulateStart(controller);
			}
			return;
		}

		for (const status of desiredRunning) {
			try {
				// eslint-disable-next-line no-await-in-loop
				await this.startBot(status.id, { resume: true });
			} catch (error) {
				console.error(`[BOT] Failed to resume ${status.id}: ${error.message}`);
			}
		}
	}

	getStatus(id) {
		const controller = this.ensureController(id);
		return this.composeStatus(controller);
	}

	getStatuses() {
		return this.botStore.list().map((config) => {
			const controller = this.controllers.get(config.id) || this.createController(config);
			return this.composeStatus(controller);
		});
	}

	getPrimaryBot() {
		for (const controller of this.controllers.values()) {
			if (controller.instance && (controller.state === 'afk' || controller.state === 'online')) {
				return controller;
			}
		}
		return null;
	}

	ensureController(id) {
		const config = this.botStore.getBot(id);
		if (!config) {
			throw new Error(`Bot "${id}" not found.`);
		}
		let controller = this.controllers.get(id);
		if (!controller) {
			const savedState = this.stateStore.getState().bots[id] || {};
			controller = this.createController(config, savedState);
			this.controllers.set(id, controller);
		} else {
			controller.config = config;
		}
		return controller;
	}

	handleBotOnline(controller) {
		const now = new Date().toISOString();
		this.transitionState(controller, 'online', {
			lastSeen: now,
			session: {
				connectedAt: now,
				lastChatAt: null,
			},
		});

		if (controller.afkStop) {
			controller.afkStop();
			controller.afkStop = null;
		}

		controller.afkStop = startAfkLoop(controller.instance, controller.config.afk || {});
		this.transitionState(controller, 'afk', { lastMessage: `[BOT] ${controller.id} is idling.` });
	}

	handleBotEnd(controller, reason) {
		if (controller.pendingReconnect) {
			return;
		}
		const message = reason ? `Disconnected: ${String(reason)}` : 'Disconnected.';
		this.cleanupInstance(controller);
		if (controller.desired === 'running') {
			this.scheduleReconnect(controller, message);
		} else {
			this.transitionState(controller, 'stopped', { lastMessage: message, lastDisconnectReason: message });
		}
	}

	handleBotKicked(controller, reason) {
		if (controller.pendingReconnect) {
			return;
		}
		const message = `[BOT] ${controller.id} kicked: ${truncateReason(reason)}`;
		console.warn(message);
		this.cleanupInstance(controller);
		if (controller.desired === 'running') {
			this.scheduleReconnect(controller, message);
		} else {
			this.transitionState(controller, 'stopped', { lastMessage: message, lastDisconnectReason: message });
		}
	}

	handleBotError(controller, error) {
		const normalized = normalizeError(error);
		console.error(`[BOT] ${controller.id} error: ${normalized.message}`);
		this.cleanupInstance(controller);
		if (controller.desired === 'running') {
			this.scheduleReconnect(controller, normalized.message);
		} else {
			this.transitionState(controller, 'error', { lastError: normalized.message });
		}
	}

	cancelReconnect(controller) {
		if (controller.reconnectTimer) {
			clearTimeout(controller.reconnectTimer);
			controller.reconnectTimer = null;
		}
		if (controller.cooldownTimer) {
			clearTimeout(controller.cooldownTimer);
			controller.cooldownTimer = null;
		}
	}

	resetReconnectState(controller) {
		controller.pendingReconnect = false;
		this.cancelReconnect(controller);
		this.stateStore.updateBot(controller.id, {
			reconnect: {
				attemptCount: 0,
				nextDelaySec: null,
				cooldownUntil: null,
				failures: [],
			},
		});
	}

	scheduleReconnect(controller, reason = 'Disconnected') {
		if (controller.pendingReconnect) {
			return;
		}

		if (controller.desired !== 'running') {
			controller.pendingReconnect = false;
			this.transitionState(controller, 'stopped', { lastDisconnectReason: reason, lastMessage: reason });
			return;
		}

		controller.pendingReconnect = true;
		this.cancelReconnect(controller);

		const now = Date.now();
		const stateEntry = this.stateStore.getState().bots[controller.id] || {};
		const reconnectState = stateEntry.reconnect || {};

		let cooldownUntil = reconnectState.cooldownUntil ? Date.parse(reconnectState.cooldownUntil) : null;
		if (cooldownUntil && Number.isNaN(cooldownUntil)) {
			cooldownUntil = null;
		}

		if (cooldownUntil && now >= cooldownUntil) {
			cooldownUntil = null;
			reconnectState.attemptCount = 0;
		}

		const rawFailures = reconnectState.failures || [];
		const recentFailures = rawFailures
			.map((ts) => (typeof ts === 'number' ? ts : Date.parse(ts)))
			.filter((ts) => Number.isFinite(ts) && now - ts < FAILURE_WINDOW_MS);
		recentFailures.push(now);

		let attemptCount = (reconnectState.attemptCount || 0) + 1;

		if (!cooldownUntil && recentFailures.length >= FAILURE_THRESHOLD) {
			cooldownUntil = now + COOLDOWN_DURATION_MS;
			attemptCount = 0;
			recentFailures.length = 0;
			const cooldownSeconds = Math.ceil((cooldownUntil - now) / 1000);
			this.transitionState(controller, 'cooldown', {
				lastMessage: `[RECONNECT] ${controller.id} cooling down for ${cooldownSeconds}s`,
				lastDisconnectReason: reason,
				reconnect: {
					attemptCount,
					nextDelaySec: null,
					cooldownUntil: new Date(cooldownUntil).toISOString(),
					failures: [],
				},
			});

			controller.cooldownTimer = setTimeout(() => {
				controller.cooldownTimer = null;
				controller.pendingReconnect = false;
				this.scheduleReconnect(controller, reason);
			}, cooldownUntil - now);
			return;
		}

		if (cooldownUntil) {
			const cooldownSeconds = Math.ceil((cooldownUntil - now) / 1000);
			this.transitionState(controller, 'cooldown', {
				lastMessage: `[RECONNECT] ${controller.id} waiting for cooldown (${cooldownSeconds}s)`,
				lastDisconnectReason: reason,
				reconnect: {
					attemptCount,
					nextDelaySec: null,
					cooldownUntil: new Date(cooldownUntil).toISOString(),
					failures: recentFailures.map((ts) => new Date(ts).toISOString()),
				},
			});
			controller.cooldownTimer = setTimeout(() => {
				controller.cooldownTimer = null;
				controller.pendingReconnect = false;
				this.scheduleReconnect(controller, reason);
			}, cooldownUntil - now);
			return;
		}

		const delaySec = this.calculateDelaySeconds(controller, attemptCount);
		const jitterFactor = 0.75 + Math.random() * 0.5;
		const delayMs = Math.round(delaySec * jitterFactor * 1000);
		const nextDelaySec = Math.round(delayMs / 1000);

		this.transitionState(controller, 'reconnecting', {
			lastMessage: `[RECONNECT] ${controller.id} retrying in ${nextDelaySec}s`,
			lastDisconnectReason: reason,
			reconnect: {
				attemptCount,
				nextDelaySec,
				cooldownUntil: null,
				failures: recentFailures.map((ts) => new Date(ts).toISOString()),
			},
		});

		controller.reconnectTimer = setTimeout(() => {
			controller.reconnectTimer = null;
			controller.pendingReconnect = false;
			if (this.isDryRun) {
				this.simulateStart(controller);
			} else {
				this.startBot(controller.id, { resume: true });
			}
		}, delayMs);
	}

	calculateDelaySeconds(controller, attemptCount) {
		const config = this.getReconnectConfig(controller);
		const exponential = config.minSeconds * Math.pow(2, Math.max(attemptCount - 1, 0));
		return Math.min(config.maxSeconds, exponential);
	}

	getReconnectConfig(controller) {
		const defaults = { minSeconds: 5, maxSeconds: 300 };
		const cfg = controller.config.reconnect || {};
		const minSeconds = Math.max(Number(cfg.minSeconds) || defaults.minSeconds, 1);
		const maxSeconds = Math.max(Number(cfg.maxSeconds) || defaults.maxSeconds, minSeconds);
		return { minSeconds, maxSeconds };
	}

	cleanupInstance(controller) {
		if (controller.afkStop) {
			controller.afkStop();
			controller.afkStop = null;
		}
		if (controller.dispose) {
			controller.dispose();
		}
		controller.instance = null;
		controller.dispose = null;
		controller.messageHistory = new Map();
	}

	simulateStart(controller) {
		this.clearSimulation(controller);
		this.transitionState(controller, 'starting', { lastMessage: `[DRY_RUN] Starting ${controller.id}` });

		const toConnecting = setTimeout(() => {
			this.transitionState(controller, 'connecting');
		}, 250);
		const toOnline = setTimeout(() => {
			this.transitionState(controller, 'online', {
				lastSeen: new Date().toISOString(),
			});
			this.transitionState(controller, 'afk', { lastMessage: `[DRY_RUN] ${controller.id} idling.` });
			this.resetReconnectState(controller);
		}, 750);

		controller.simulationTimers.push(toConnecting, toOnline);
	}

	simulateStop(controller) {
		this.clearSimulation(controller);
		this.transitionState(controller, 'stopped', { lastMessage: `[DRY_RUN] Stopped ${controller.id}` });
		this.resetReconnectState(controller);
	}

	clearSimulation(controller) {
		if (controller.simulationTimers.length > 0) {
			for (const timer of controller.simulationTimers) {
				clearTimeout(timer);
			}
			controller.simulationTimers = [];
		}
	}

	forwardChat(controller, username, message) {
		if (!this.webhookClient || !controller.instance || username === controller.instance.username) return;
		const history = controller.messageHistory || new Map();
		controller.messageHistory = history;
		const now = Date.now();
		const timestamps = history.get(username) || [];
		const filtered = timestamps.filter((ts) => now - ts < 10_000);
		if (filtered.length >= 5) {
			return;
		}
		filtered.push(now);
		history.set(username, filtered);

		this.webhookClient
			.send({
				content: message,
				username,
				avatarURL: `https://mineskin.eu/armor/bust/${encodeURIComponent(username)}/100.png`,
			})
			.catch((error) => {
				console.error(`[WEBHOOK] Unable to relay chat for bot ${controller.id}: ${error.message}`);
			});
	}

	transitionState(controller, state, patch = {}) {
		controller.state = state;
		controller.lastStateChange = Date.now();
		if (patch.lastMessage) {
			controller.lastMessage = patch.lastMessage;
		}
		if (patch.lastError) {
			controller.lastError = patch.lastError;
		}
		this.stateStore.updateBot(controller.id, {
			state,
			lastStateChange: controller.lastStateChange,
			...patch,
		});
	}

	composeStatus(controller) {
		const stateEntry = this.stateStore.getState().bots[controller.id] || {};
		const reconnectState = stateEntry.reconnect || {};
		return {
			id: controller.id,
			account: controller.config.account,
			host: controller.config.host,
			port: controller.config.port,
			version: controller.config.version,
			afk: controller.config.afk,
			reconnectConfig: controller.config.reconnect,
			reconnect: reconnectState,
			desired: stateEntry.desired || controller.desired,
			state: stateEntry.state || controller.state,
			lastStateChange: stateEntry.lastStateChange || controller.lastStateChange,
			lastMessage: stateEntry.lastMessage || controller.lastMessage || null,
			lastError: stateEntry.lastError || controller.lastError || null,
			lastDisconnectReason: stateEntry.lastDisconnectReason || null,
			session: stateEntry.session || null,
		};
	}
}

function truncateReason(reason) {
	if (!reason) return 'Unknown';
	const text = typeof reason === 'string' ? reason : JSON.stringify(reason);
	return text.length > 200 ? `${text.slice(0, 200)}…` : text;
}

module.exports = {
	BotManager,
};
