const DEFAULT_REGISTER_DELAY_MS = 1000;
const DEFAULT_LOGIN_DELAY_MS = 3000;

module.exports = function createAutoAuth({
  password,
  registerDelayMs = DEFAULT_REGISTER_DELAY_MS,
  loginDelayMs = DEFAULT_LOGIN_DELAY_MS,
  logger = console,
}) {
  let registrationAttempted = false;

  return function attachAutoAuth(bot) {
    let loginAttempted = false;
    let authFlowStarted = false;
    let timers = [];

    function clearTimers() {
      timers.forEach(clearTimeout);
      timers = [];
    }

    function sendLogin() {
      if (!password || loginAttempted) return;

      loginAttempted = true;
      bot.chat(`/login ${password}`);
      logger.log('Auto-auth sent Minecraft /login command.');
    }

    function sendRegistration() {
      if (registrationAttempted) {
        sendLogin();
        return;
      }

      registrationAttempted = true;
      bot.chat(`/register ${password} ${password}`);
      logger.log('Auto-auth sent Minecraft /register command once.');
      timers.push(setTimeout(sendLogin, loginDelayMs));
    }

    function handleMessage(message) {
      if (!password) return;

      const text = message.toLowerCase().replace(/§[0-9a-fk-or]/gi, '');
      const asksToRegister = /\/register\b|(?:please\s+)?register\s+(?:first|with|using)|to\s+register/.test(text);
      const asksToLogin = /\/login\b|(?:please\s+)?log\s*in\s+(?:with|using)|login\s+(?:first|with|using)|to\s+log\s*in/.test(text);

      if (/\b(register|registered|login|logged|password|auth|incorrect|success|already)\b/.test(text)) {
        const safeMessage = text.replaceAll(password.toLowerCase(), '[redacted]').slice(0, 300);
        logger.log(`Minecraft auth response: ${safeMessage}`);
      }

      if (asksToRegister) {
        authFlowStarted = true;
        clearTimers();
        sendRegistration();
        return;
      }

      if (asksToLogin) {
        authFlowStarted = true;
        logger.log('Minecraft lobby requested login.');
        clearTimers();
        sendLogin();
      }
    }

    function handleLogin() {
      if (!password || authFlowStarted) return;

      authFlowStarted = true;
      logger.log('Minecraft protocol login complete; starting auto-auth.');
      timers.push(setTimeout(sendRegistration, registerDelayMs));
    }

    if (!password) {
      logger.warn('MINECRAFT_PASSWORD is not set; automatic Minecraft auth is disabled.');
    }

    bot.on('login', handleLogin);
    bot.on('messagestr', handleMessage);
    bot.once('end', clearTimers);

    return clearTimers;
  };
};
