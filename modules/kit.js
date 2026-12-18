const mineflayer = require('mineflayer');
const { Vec3 } = require('vec3');
const { GoalNear } = require('mineflayer-pathfinder').goals;
const fs = require('fs');
const path = require('path');

/**
 * @param {mineflayer.Bot} bot
 */
module.exports = function (bot) {
  return {
    name: 'kit',
    busy: true,
    cooldown: 20,
    /**
     * @param {mineflayer.Bot} bot
     * @param {string} sender
     * @param {string[]} args
     */
    async execute(bot, sender, args) {
      let SHOP_CLOSED = false;

      if (SHOP_CLOSED) {
        bot.chat('The shop is currently closed. Please try again later.');
        return;
      }

      const storagePath = path.resolve(__dirname, '../data/storage.json');
      const storageData = JSON.parse(fs.readFileSync(storagePath, 'utf8'));

      if (!Array.isArray(storageData) || storageData.length === 0) {
        console.error('No storage positions found in storage.json');
        return;
      }

      bot.config.is_busy = true;
      let waitingForDeath = false;

      const randomIndex = Math.floor(Math.random() * storageData.length);
      const randomChest = storageData[randomIndex];
      const chestPos = new Vec3(randomChest.x, randomChest.y, randomChest.z);

      try {
        await bot.pathfinder.goto(new GoalNear(chestPos.x, chestPos.y, chestPos.z, 1));

        const chestBlock = bot.blockAt(chestPos);
        if (!chestBlock) {
          throw new Error(`Chest not found at ${chestPos}`);
        }

        const chest = await bot.openContainer(chestBlock);

        try {
          const boxTypes = [
            'shulker_box',
            'white_shulker_box',
            'light_gray_shulker_box',
            'gray_shulker_box',
            'black_shulker_box',
            'brown_shulker_box',
            'red_shulker_box',
            'orange_shulker_box',
            'yellow_shulker_box',
            'lime_shulker_box',
            'green_shulker_box',
            'cyan_shulker_box',
            'blue_shulker_box',
            'purple_shulker_box',
            'magenta_shulker_box',
            'pink_shulker_box',
          ];

          const shulkerBoxes = chest.containerItems().filter((item) => boxTypes.includes(item.name));

          if (shulkerBoxes.length === 0) {
            console.error('No more shulkers found in storage.');
            bot.chat('I am out of stock please wait for a refill.');
            SHOP_CLOSED = true;
            console.log('\x1b[38;5;208mThe shop has been closed.\x1b[0m');
            return;
          }

          console.log(`Found ${shulkerBoxes.length} shulker boxes in chest at ${chestPos}`);
          await chest.withdraw(shulkerBoxes[0].type, null, 1);
        } finally {
          chest.close();
        }

        bot.once('forcedMove', () => {
          bot.chat('/kill');
        });

        bot.once('death', function onDeath() {
          bot.config.is_busy = false;
        });
        waitingForDeath = true;
        bot.chat(`/tpa ${sender}`);
      } catch (err) {
        console.error(`Error reaching or interacting with chest at ${chestPos}:`, err);
        bot.chat('I could not reach or access the storage area. Please try again later.');
      } finally {
        if (!waitingForDeath) {
          bot.config.is_busy = false;
        }
      }
    },
  };
};
