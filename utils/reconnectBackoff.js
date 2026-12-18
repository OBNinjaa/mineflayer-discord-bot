module.exports = function createReconnectBackoff({
  initialDelayMs = 5000,
  maxDelayMs = 60000,
  stableConnectionMs = 60000,
} = {}) {
  let nextDelayMs = initialDelayMs;

  return function getNextDelay(connectionDurationMs = 0) {
    if (connectionDurationMs >= stableConnectionMs) {
      nextDelayMs = initialDelayMs;
    }

    const delay = nextDelayMs;
    nextDelayMs = Math.min(nextDelayMs * 2, maxDelayMs);
    return delay;
  };
};
