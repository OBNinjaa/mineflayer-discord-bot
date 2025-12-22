/**
 * Finds a player entity by username and returns position/distance info.
 * @param {import('mineflayer').Bot} bot
 * @param {string} targetUsername
 */
function findPlayer(bot, targetUsername) {
  let targetEntity = null;

  for (const id in bot.entities) {
    const entity = bot.entities[id];
    if (entity.username === targetUsername) {
      targetEntity = entity;
      break;
    }
  }

  if (!targetEntity) return null;

  const { x, y, z } = targetEntity.position;
  const exposeCoordinates = Boolean(bot.config?.exposeCoordinates);

  return {
    username: targetEntity.username,
    coordinates: exposeCoordinates
      ? {
          x: Math.floor(x),
          y: Math.floor(y),
          z: Math.floor(z),
        }
      : null,
    distance: exposeCoordinates ? Number(bot.entity.position.distanceTo(targetEntity.position).toFixed(0)) : null,
  };
}

module.exports = findPlayer;
