const mineflayer = require('mineflayer');
const commander = require('./commander.js');
const pathfinder = require('mineflayer-pathfinder').pathfinder;
const Movements = require('mineflayer-pathfinder').Movements;
const customPVP = require('@nxg-org/mineflayer-custom-pvp').default;
const { Client, GatewayIntentBits, Events, Collection, MessageFlags, WebhookClient } = require('discord.js');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const wrapCommand = require('./utils/wrapCommand.js');

let bot;
let registrationAttempted = false;

const {
  username,
  host,
  version,
  auth,
  token,
  managers,
  prefix,
  webhook,
  can_send_messages,
  can_run_commands,
  show_coordinates,
  minecraftPassword,
  announcementMessage,
  announcementInterval,
} = require('./config.js');

if (!token) {
  throw new Error('Set DISCORD_TOKEN before starting the bot.');
}

function initialize() {
  bot = mineflayer.createBot({
    username,
    host,
    version,
    auth,
  });

  bot.config = {
    is_busy: false,
    can_send_messages: can_send_messages,
    can_run_commands: can_run_commands,
    guarding: false,
    show_coordinates: show_coordinates,
    managers: managers || [],
    prefix: prefix || '$',
    webhook,
  };

  bot.sendWebhook = sendWebhook;
  bot.loadPlugin(customPVP);
  bot.loadPlugin(pathfinder);

  function sendWebhook(message, sender) {
    const webhook = new WebhookClient({
      url: bot.config.webhook,
    });

    webhook.send({
      content: message,
      username: sender || 'Invalid Name',
      avatarURL: `https://mineskin.eu/armor/bust/${sender || bot.username}/100.png`,
    });
  }

  let comms = null;
  let announcementTimer;
  let authTimers = [];

  let loginAttempted = false;
  let authFlowStarted = false;

  function sendLogin() {
    if (!minecraftPassword || loginAttempted) return;

    loginAttempted = true;
    bot.chat(`/login ${minecraftPassword}`);
    console.log('Sent Minecraft /login command.');
  }

  function sendRegistration() {
    if (registrationAttempted) {
      sendLogin();
      return;
    }

    registrationAttempted = true;
    bot.chat(`/register ${minecraftPassword} ${minecraftPassword}`);
    console.log('Sent Minecraft /register command once.');
    authTimers.push(setTimeout(sendLogin, 3000));
  }

  bot.on('messagestr', (message) => {
    if (!minecraftPassword) return;

    const text = message.toLowerCase().replace(/§[0-9a-fk-or]/gi, '');
    const asksToRegister = /\/register\b|(?:please\s+)?register\s+(?:first|with|using)|to\s+register/.test(text);
    const asksToLogin = /\/login\b|(?:please\s+)?log\s*in\s+(?:with|using)|login\s+(?:first|with|using)|to\s+log\s*in/.test(text);

    if (/\b(register|registered|login|logged|password|auth|incorrect|success|already)\b/.test(text)) {
      const safeMessage = text.replaceAll(minecraftPassword.toLowerCase(), '[redacted]').slice(0, 300);
      console.log(`Minecraft auth response: ${safeMessage}`);
    }

    if (asksToRegister) {
      authFlowStarted = true;
      sendRegistration();
      return;
    }

    if (asksToLogin) {
      authFlowStarted = true;
      console.log('Lobby requested login.');
      sendLogin();
      return;
    }

    if (!authFlowStarted) {
      authFlowStarted = true;
      console.log('Received lobby message; starting Minecraft authentication.');
      if (registrationAttempted) {
        sendLogin();
      } else {
        sendRegistration();
      }
    }
  });

  bot.once('spawn', () => {
    console.log(
      'Minecraft ready: \x1b[38;5;208m' + bot.username + '\x1b[0m' + ' | In game prefix: \x1b[38;5;208m' + (bot.config.prefix || '$') + '\x1b[0m',
    );

    const defaultMove = new Movements(bot);
    defaultMove.allowFreeMotion = true;
    defaultMove.allowParkour = true;
    defaultMove.allow1by1towers = false;
    bot.pathfinder.setMovements(defaultMove);

    const originalChat = bot.chat.bind(bot);

    bot.chat = function (message) {
      if (message.startsWith('/')) {
        return originalChat(message);
      }

      if (!this.config.can_send_messages) {
        console.log(`(\x1b[38;5;208msilent mode\x1b[0m) ${message}`);
        return;
      }

      return originalChat(message);
    };

    comms = commander(bot);
    comms.set();

    if (!minecraftPassword) {
      console.warn('MINECRAFT_PASSWORD is not set; skipping server login and registration commands.');
    }

    announcementTimer = setInterval(() => {
      bot.chat(announcementMessage);
    }, announcementInterval);
  });

  const messageSenders = new Map();

  bot.on('chat', (username, message) => {
    if (comms) {
      comms.run(username, message);
    }

    const now = Date.now();
    if (!messageSenders.has(username)) {
      messageSenders.set(username, []);
    }

    const timestamps = messageSenders.get(username);

    while (timestamps.length > 0 && now - timestamps[0] > 10 * 1000) {
      timestamps.shift();
    }

    timestamps.push(now);

    if (timestamps.length > 5) {
      return;
    }

    bot.sendWebhook(message, username);
  });

  bot.on('error', (err) => {
    console.log(err.message);
  });

  bot.on('end', () => {
    clearInterval(announcementTimer);
    authTimers.forEach(clearTimeout);
    console.log(`\x1b[38;5;208m${bot.username || 'Player'} \x1b[0mhas been disconnected, restarting...`);
    setTimeout(() => {
      initialize();
    }, 5000);
  });
}

initialize();

const healthServer = http.createServer((request, response) => {
  if (request.url === '/health') {
    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('ok');
    return;
  }

  response.writeHead(404);
  response.end();
});

healthServer.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => {
  console.log(`Health server listening on port ${healthServer.address().port}`);
});

const discordClient = new Client({
  intents: [GatewayIntentBits.Guilds],
});

discordClient.once('clientReady', () => {
  console.log('Discord ready: \x1b[38;5;208m' + discordClient.user.username + '\x1b[0m');

  discordClient.user.setPresence({
    activities: [
      {
        name: `Minecraft`,
        type: 0,
      },
    ],
    status: 'online',
  });
});

discordClient.commands = new Collection();
const foldersPath = path.join(__dirname, 'commands');
const commandFolders = fs.readdirSync(foldersPath);

for (const folder of commandFolders) {
  const commandsPath = path.join(foldersPath, folder);
  const commandFiles = fs.readdirSync(commandsPath).filter((file) => file.endsWith('.js'));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);

    if ('data' in command && 'execute' in command) {
      const wrappedExecute = wrapCommand(command.execute, command.options || {});
      discordClient.commands.set(command.data.name, {
        data: command.data,
        execute: wrappedExecute,
      });
    } else {
      console.log(`[WARNING] The command at ${filePath} is missing "data" or "execute".`);
    }
  }
}

discordClient.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = discordClient.commands.get(interaction.commandName);

  if (!command) {
    console.error(`No command matching ${interaction.commandName} was found.`);
    return;
  }

  await command.execute(interaction, bot);
});

discordClient.login(token);
