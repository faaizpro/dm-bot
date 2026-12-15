require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const fs = require('fs');
const path = require('path');

// ---------- CONFIG ----------
const TOKEN = process.env.DISCORD_TOKEN;
const OWNER_ID = process.env.OWNER_ID;
const PREFIX = process.env.PREFIX || '!';
const DM_DELAY_MS = parseInt(process.env.DM_DELAY_MS) || 5000;
const USERS_FILE = path.join(__dirname, 'users.json');

// ---------- HELPERS ----------
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Error reading users.json:', err.message);
    return [];
  }
}

function saveUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    return true;
  } catch (err) {
    console.error('Error writing users.json:', err.message);
    return false;
  }
}

function isOwner(userId) {
  return OWNER_ID && userId === OWNER_ID;
}

// ---------- CLIENT ----------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User],
});

client.once(Events.ClientReady, (c) => {
  console.log(`✅ Logged in as ${c.user.tag} (${c.user.id})`);
  console.log(`📋 Authorized users: ${loadUsers().length}`);
  console.log(`⏱️  DM delay: ${DM_DELAY_MS}ms`);
});

client.on(Events.RateLimit, (rateLimitData) => {
  console.warn(
    `⚠️  Rate limit hit: ${rateLimitData.path}. Timeout: ${rateLimitData.timeout}ms`
  );
});

client.on(Events.Error, (error) => {
  console.error('Discord client error:', error);
});


// ---------- MESSAGE HANDLER ----------
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();

  // ------------------ !adduser ------------------
  if (command === 'adduser') {
    if (!isOwner(message.author.id)) {
      return message.reply('❌ Only the bot owner can use this command.');
    }
    const userId = args[0];
    if (!userId || !/^\d{17,19}$/.test(userId)) {
      return message.reply('❌ Please provide a valid Discord user ID.\nUsage: `!adduser <userId>`');
    }

    const users = loadUsers();
    if (users.includes(userId)) {
      return message.reply(`⚠️ User <@${userId}> is already in the authorized list.`);
    }

    users.push(userId);
    if (saveUsers(users)) {
      message.reply(`✅ Added <@${userId}> (${userId}) to authorized users.`);
    } else {
      message.reply('❌ Failed to save user.');
    }
    return;
  }

  // ------------------ !removeuser ------------------
  if (command === 'removeuser') {
    if (!isOwner(message.author.id)) {
      return message.reply('❌ Only the bot owner can use this command.');
    }
    const userId = args[0];
    if (!userId) {
      return message.reply('❌ Please provide a user ID.\nUsage: `!removeuser <userId>`');
    }

    const users = loadUsers();
    const index = users.indexOf(userId);
    if (index === -1) {
      return message.reply(`⚠️ User <@${userId}> is not in the authorized list.`);
    }

    users.splice(index, 1);
    if (saveUsers(users)) {
      message.reply(`✅ Removed <@${userId}> (${userId}) from authorized users.`);
    } else {
      message.reply('❌ Failed to save user list.');
    }
    return;
  }

  // ------------------ !listusers ------------------
  if (command === 'listusers') {
    const users = loadUsers();
    if (users.length === 0) {
      return message.reply('📭 No authorized users found.');
    }

    const list = users.map((uid, i) => `${i + 1}. <@${uid}> (\`${uid}\`)`).join('\n');
    message.reply(`📋 **Authorized Users** (${users.length})\n\n${list}`);
    return;
  }

  // ------------------ !dm ------------------
  if (command === 'dm') {
    if (!isOwner(message.author.id)) {
      return message.reply('❌ Only the bot owner can use this command.');
    }
    const userId = args[0];
    if (!userId) {
      return message.reply('❌ Please provide a user ID.\nUsage: `!dm <userId> <message>`');
    }

    const dmMessage = args.slice(1).join(' ');
    if (!dmMessage) {
      return message.reply('❌ Please provide a message to send.');
    }

    try {
      const user = await client.users.fetch(userId);
      await user.send(dmMessage);
      message.reply(`✅ DM sent to <@${userId}>.`);
    } catch (err) {
      console.error('DM error:', err);
      if (err.code === 403) {
        message.reply(`❌ Cannot send DM to <@${userId}>. They may have DMs disabled or blocked the bot.`);
      } else if (err.code === 429) {
        message.reply(`❌ Rate limited by Discord. Please wait and try again.`);
      } else {
        message.reply(`❌ Failed to send DM: ${err.message}`);
      }
    }
    return;
  }

  // ------------------ !broadcast ------------------
  if (command === 'broadcast') {
    if (!isOwner(message.author.id)) {
      return message.reply('❌ Only the bot owner can use this command.');
    }

    const broadcastMessage = args.join(' ');
    if (!broadcastMessage) {
      return message.reply('❌ Please provide a message to broadcast.\nUsage: `!broadcast <message>`');
    }

    const users = loadUsers();
    if (users.length === 0) {
      return message.reply('📭 No authorized users to send messages to.');
    }

    const confirm = await message.reply(
      `⚠️ This will send a DM to ${users.length} user(s) with ${DM_DELAY_MS}ms delay between each.\n` +
      `This may take a while. React with ✅ to start or ❌ to cancel.`
    );

    await confirm.react('✅');
    await confirm.react('❌');

    const filter = (reaction, user) =>
      user.id === message.author.id &&
      (reaction.emoji.name === '✅' || reaction.emoji.name === '❌');

    try {
      const collected = await confirm.awaitReactions({ filter, max: 1, time: 30000, errors: ['time'] });
      const reaction = collected.first();

      if (reaction.emoji.name === '❌') {
        return confirm.edit('❌ Broadcast cancelled.');
      }
    } catch (err) {
      return confirm.edit('⏰ Broadcast cancelled (no response within 30 seconds).');
    }

    let success = 0;
    let failed = 0;
    const results = [];

    const statusMsg = await message.reply(`📤 Starting broadcast to ${users.length} users...`);

    for (let i = 0; i < users.length; i++) {
      const userId = users[i];

      try {
        const user = await client.users.fetch(userId);
        await user.send(broadcastMessage);
        success++;
        results.push(`✅ <@${userId}>`);
      } catch (err) {
        failed++;
        if (err.code === 403) {
          results.push(`❌ <@${userId}> (DMs disabled/blocked)`);
        } else if (err.code === 429) {
          results.push(`⚠️ <@${userId}> (Rate limited)`);
          await sleep(DM_DELAY_MS * 2);
        } else {
          results.push(`❌ <@${userId}> (${err.message})`);
        }
      }

      if ((i + 1) % 5 === 0 || i === users.length - 1) {
        try {
          await statusMsg.edit(
            `📤 Broadcast progress: ${i + 1}/${users.length}\n` +
            `✅ Success: ${success} | ❌ Failed: ${failed}`
          );
        } catch (_) {}
      }

      if (i < users.length - 1) {
        await sleep(DM_DELAY_MS);
      }
    }

    const summary = [
      `📊 **Broadcast Complete**`,
      `✅ Successful: ${success}`,
      `❌ Failed: ${failed}`,
      `👥 Total: ${users.length}`,
      '',
      'Details:',
      ...results.slice(0, 20),
      results.length > 20 ? `...and ${results.length - 20} more` : '',
    ].join('\n');

    await statusMsg.edit(summary);
    return;
  }

  // ------------------ !help ------------------
  if (command === 'help') {
    const helpText = `
🤖 **DM Bot Commands**

\`!adduser <userId>\` - Add a user to authorized list (Owner only)
\`!removeuser <userId>\` - Remove a user from authorized list (Owner only)
\`!listusers\` - List all authorized users (Owner only)
\`!dm <userId> <message>\` - Send DM to a specific user (Owner only)
\`!broadcast <message>\` - Send DM to all authorized users with delay (Owner only)
\`!help\` - Show this message

⚠️ **Safety:** Only bot owner (\`OWNER_ID\` in .env) can use admin commands.
Messages are sent with a delay to avoid Discord rate limits.
    `;
    return message.reply(helpText);
  }
});

// ---------- LOGIN ----------
if (!TOKEN || TOKEN === 'YOUR_BOT_TOKEN_HERE') {
  console.error('❌ Please set your DISCORD_TOKEN in the .env file!');
  process.exit(1);
}

client.login(TOKEN).catch((err) => {
  console.error('❌ Failed to login:', err.message);
  process.exit(1);
});

