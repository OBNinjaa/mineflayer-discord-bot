const fs = require('node:fs');
const path = require('node:path');

function readLocalSettings() {
	const settingsPath = path.join(__dirname, 'settings.json');

	if (!fs.existsSync(settingsPath)) {
		return {};
	}

	return JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
}

function getValue(envName, fallback) {
	return process.env[envName] ?? fallback;
}

function getBoolean(envName, fallback) {
	const value = process.env[envName];
	if (value === undefined) {
		return fallback;
	}

	if (value.toLowerCase() === 'true') {
		return true;
	}

	if (value.toLowerCase() === 'false') {
		return false;
	}

	throw new Error(`${envName} must be "true" or "false".`);
}

function getNumber(envName, fallback) {
	const value = process.env[envName];
	if (value === undefined) {
		return fallback;
	}

	const number = Number(value);
	if (!Number.isFinite(number) || number <= 0) {
		throw new Error(`${envName} must be a positive number.`);
	}

	return number;
}

const localSettings = readLocalSettings();
const managerValue = getValue('MINECRAFT_MANAGERS', localSettings.managers || []);

module.exports = {
	username: getValue('MINECRAFT_USERNAME', localSettings.username || 'ColdEmpire'),
	host: getValue('MINECRAFT_HOST', localSettings.host || 'jonarchy.com'),
	port: getNumber('MINECRAFT_PORT', localSettings.port || 25565),
	version: getValue('MINECRAFT_VERSION', localSettings.version),
	auth: getValue('MINECRAFT_AUTH', localSettings.auth || 'offline'),
	minecraftPassword: getValue('MINECRAFT_PASSWORD', localSettings.minecraftPassword),
	token: getValue('DISCORD_TOKEN', getValue('DISCORD_BOT_TOKEN', localSettings.token)),
	clientId: getValue('DISCORD_CLIENT_ID', localSettings.clientId),
	managers: Array.isArray(managerValue) ? managerValue : managerValue.split(',').map((name) => name.trim()).filter(Boolean),
	prefix: getValue('COMMAND_PREFIX', localSettings.prefix || '$'),
	webhook: getValue('DISCORD_WEBHOOK_URL', localSettings.webhook),
	can_send_messages: getBoolean('CAN_SEND_MESSAGES', localSettings.can_send_messages ?? true),
	can_run_commands: getBoolean('CAN_RUN_COMMANDS', localSettings.can_run_commands ?? true),
	show_coordinates: getBoolean('SHOW_COORDINATES', localSettings.show_coordinates ?? true),
	announcementMessage: getValue('ANNOUNCEMENT_MESSAGE', localSettings.announcementMessage || 'Join ColdEmpire dsc.gg/coldempire'),
	announcementInterval: getNumber('ANNOUNCEMENT_INTERVAL_MS', localSettings.announcementInterval || 3 * 60 * 1000),
};
