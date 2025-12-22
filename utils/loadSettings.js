const fs = require('node:fs');
const path = require('node:path');

const SETTINGS_PATH = path.join(__dirname, '..', 'settings.json');
const VALID_AFK_MODES = new Set(['chat', 'rotate', 'none']);

function loadSettings(filePath = SETTINGS_PATH) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error('Missing settings.json. Copy settings.example.json and update it for your server.');
    }
    throw error;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`settings.json is not valid JSON: ${error.message}`);
  }

  if (typeof parsed.minecraft !== 'object' || parsed.minecraft === null) {
    throw new Error('settings.json must include a "minecraft" object.');
  }

  const requiredFields = ['username', 'host', 'port', 'version', 'auth'];
  for (const field of requiredFields) {
    if (parsed.minecraft[field] === undefined || parsed.minecraft[field] === null || parsed.minecraft[field] === '') {
      throw new Error(`The minecraft.${field} field is required.`);
    }
  }

  const auth = parsed.minecraft.auth;
  if (auth !== 'microsoft' && auth !== 'offline') {
    throw new Error('minecraft.auth must be either "microsoft" or "offline".');
  }

  const port = Number(parsed.minecraft.port);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('minecraft.port must be a valid TCP port number.');
  }

  const afk = normalizeAfkConfig(parsed.afk);

  return {
    minecraft: {
      username: String(parsed.minecraft.username),
      host: String(parsed.minecraft.host),
      port,
      version: String(parsed.minecraft.version),
      auth,
    },
    afk,
    exposeCoordinates: Boolean(parsed.exposeCoordinates),
  };
}

function normalizeAfkConfig(afk) {
  const defaults = {
    mode: 'chat',
    intervalSeconds: 300,
    message: '[AFK] Still online.',
  };

  if (!afk || typeof afk !== 'object') {
    return defaults;
  }

  const mode = typeof afk.mode === 'string' ? afk.mode.toLowerCase() : defaults.mode;
  if (!VALID_AFK_MODES.has(mode)) {
    throw new Error(`afk.mode must be one of: ${Array.from(VALID_AFK_MODES).join(', ')}`);
  }

  const intervalSeconds = Number(afk.intervalSeconds ?? defaults.intervalSeconds);
  if (!Number.isFinite(intervalSeconds) || intervalSeconds < 5) {
    throw new Error('afk.intervalSeconds must be a number greater than or equal to 5.');
  }

  const message = afk.message ? String(afk.message) : defaults.message;

  return {
    mode,
    intervalSeconds,
    message,
  };
}

module.exports = {
  loadSettings,
};
