#!/usr/bin/env node
require('dotenv').config();

process.env.RUNTIME_MODE = 'dry';

const { AccountStore } = require('../core/accounts/AccountStore.js');
const { BotStore } = require('../core/bots/BotStore.js');
const { StateStore } = require('../core/state/StateStore.js');
const { BotManager } = require('../core/bots/BotManager.js');

async function main() {
	const accountStore = new AccountStore();
	accountStore.load();

	const botStore = new BotStore({ accountStore });
	botStore.load();

	const stateStore = new StateStore();

	const botManager = new BotManager({
		runtimeMode: 'dry',
		accountStore,
		botStore,
		stateStore,
		webhookClient: null,
		exposeCoordinates: false,
	});

	await botManager.recoverBots();

	const bots = botStore.list();
	if (bots.length === 0) {
		console.log('[HARNESS] No bots defined. Use /bot create before running this test.');
		return;
	}

	const target = bots[0].id;
	console.log(`[HARNESS] Starting dry-run test for bot ${target}`);
	await botManager.startBot(target);
	await delay(500);
	await botManager.stopBot(target);
	console.log('[HARNESS] Dry-run test completed.');
}

function delay(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
	console.error('[HARNESS] Failed:', error);
	process.exitCode = 1;
});
