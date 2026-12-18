const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const createAutoAuth = require('./autoAuth.js');

function createBot() {
  const bot = new EventEmitter();
  bot.commands = [];
  bot.chat = (command) => bot.commands.push(command);
  return bot;
}

function createLogger() {
  const messages = [];
  return {
    messages,
    log: (message) => messages.push(message),
    warn: (message) => messages.push(message),
  };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('starts register then login after protocol login', async () => {
  const bot = createBot();
  const attachAutoAuth = createAutoAuth({ password: 'secret', registerDelayMs: 0, loginDelayMs: 0, logger: createLogger() });

  attachAutoAuth(bot);
  bot.emit('login');
  await wait(10);

  assert.deepEqual(bot.commands, ['/register secret secret', '/login secret']);
});

test('uses a login prompt directly without registering', () => {
  const bot = createBot();
  const attachAutoAuth = createAutoAuth({ password: 'secret', logger: createLogger() });

  attachAutoAuth(bot);
  bot.emit('messagestr', 'Please use /login to continue');

  assert.deepEqual(bot.commands, ['/login secret']);
});

test('redacts the configured password from auth response logs', () => {
  const bot = createBot();
  const logger = createLogger();
  const attachAutoAuth = createAutoAuth({ password: 'secret', logger });

  attachAutoAuth(bot);
  bot.emit('messagestr', 'Incorrect password: secret');

  assert.ok(logger.messages.some((message) => message.includes('[redacted]')));
  assert.ok(logger.messages.every((message) => !message.includes('secret')));
});

test('attempts registration only once across reconnects', async () => {
  const logger = createLogger();
  const attachAutoAuth = createAutoAuth({ password: 'secret', loginDelayMs: 0, logger });
  const firstBot = createBot();
  const secondBot = createBot();

  attachAutoAuth(firstBot);
  firstBot.emit('messagestr', 'Please use /register to continue');
  await wait(10);

  attachAutoAuth(secondBot);
  secondBot.emit('messagestr', 'Please use /register to continue');

  assert.deepEqual(firstBot.commands, ['/register secret secret', '/login secret']);
  assert.deepEqual(secondBot.commands, ['/login secret']);
});
