require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function showErrorPopup(title, message) {
  try {
    const psCommand = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('${message.replace(/'/g, "\\'")}', '${title.replace(/'/g, "\\'")}', 0, [System.Windows.Forms.MessageBoxIcon]::Error)`;
    execSync(`powershell -Command "${psCommand}"`, { windowsHide: false });
  } catch (e) {
    console.error('Popup failed:', e.message);
  }
}

const TOKEN = process.env.DISCORD_TOKEN;
const PREFIX = process.env.PREFIX || '!';
const DM_DELAY_MS = parseInt(process.env.DM_DELAY_MS) || 5000;
const USERS_FILE = path.join(__dirname, 'users.json');
const CONFIG_FILE = path.join(__dirname, 'config.json');

let config = {};
try {
  if (fs.existsSync(CONFIG_FILE)) {
    config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  }
} catch (err) {
  console.error('Error reading config.json:', err.message);
}

const SUPPORT_INVITE = 'https://discord.gg/AKKF27MS6S';
const OWNER_ID = process.env.OWNER_ID || config.ownerId || '';
const BOT_NAME = config.botName || 'DM Bot';
const PERM_CONFIG = config.permissions || {};
const REQUIRE_ADMIN = PERM_CONFIG.requireAdminForCommands !== false;
const ALLOWED_ROLES = PERM_CONFIG.allowedRoles || [];
const BYPASS_OWNER = PERM_CONFIG.bypassOwnerCheck === true;

if (!TOKEN || TOKEN === 'YOUR_BOT_TOKEN_HERE') {
  showErrorPopup(
    'Discord DM Bot - Error',
    'Bot Token not found!\n\nPlease edit .env file and set your DISCORD_TOKEN.\nGet it from: https://discord.com/developers/applications'
  );
  process.exit(1);
}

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

function hasPermission(member) {
  if (!member) return false;
  if (!BYPASS_OWNER && isOwner(member.id)) return true;
  if (REQUIRE_ADMIN) {
    if (member.permissions.has('Administrator')) return true;
  }
  if (ALLOWED_ROLES.length > 0) {
    const memberRoles = member.roles.cache.map(r => r.id);
    if (ALLOWED_ROLES.some(roleId => memberRoles.includes(roleId))) return true;
  }
  return false;
}

async function replySupport(message, content) {
  const supportText = `\n\n🔗 **Support Server:** ${SUPPORT_INVITE}`;
  return message.reply(content + supportText);
}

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
  console.log(`🔗 Support: ${SUPPORT_INVITE}`);
});

client.on(Events.RateLimit, (rateLimitData) => {
  console.warn(`⚠️  Rate limit hit: ${rateLimitData.path}. Timeout: ${rateLimitData.timeout}ms`);
});

client.on(Events.Error, (error) => {
  console.error('Discord client error:', error);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  showErrorPopup('Discord DM Bot - Crashed', 'An unexpected error occurred:\n' + err.message);
  process.exit(1);
});


client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();

  if (command === 'adduser') {
    if (!hasPermission(message.member)) {
      return replySupport(message, '❌ Only bot owner or users with Administrator permission can use this command.');
    }
    const userId = args[0];
    if (!userId || !/^\d{17,19}$/.test(userId)) {
      return replySupport(message, '❌ Please provide a valid Discord user ID.\nUsage: `!adduser <userId>`');
    }

    const users = loadUsers();
    if (users.includes(userId)) {
      return replySupport(message, `⚠️ User <@${userId}> is already in the authorized list.`);
    }

    users.push(userId);
    if (saveUsers(users)) {
      replySupport(message, `✅ Added <@${userId}> (${userId}) to authorized users.`);
    } else {
      replySupport(message, '❌ Failed to save user.');
    }
    return;
  }

  if (command === 'removeuser') {
    if (!hasPermission(message.member)) {
      return replySupport(message, '❌ Only bot owner or users with Administrator permission can use this command.');
    }
    const userId = args[0];
    if (!userId) {
      return replySupport(message, '❌ Please provide a user ID.\nUsage: `!removeuser <userId>`');
    }

    const users = loadUsers();
    const index = users.indexOf(userId);
    if (index === -1) {
      return replySupport(message, `⚠️ User <@${userId}> is not in the authorized list.`);
    }

    users.splice(index, 1);
    if (saveUsers(users)) {
      replySupport(message, `✅ Removed <@${userId}> (${userId}) from authorized users.`);
    } else {
      replySupport(message, '❌ Failed to save user list.');
    }
    return;
  }

  if (command === 'listusers') {
    const users = loadUsers();
    if (users.length === 0) {
      return replySupport(message, '📭 No authorized users found.');
    }

    const list = users.map((uid, i) => `${i + 1}. <@${uid}> (\`${uid}\`)`).join('\n');
    replySupport(message, `📋 **Authorized Users** (${users.length})\n\n${list}`);
    return;
  }

  if (command === 'dm') {
    if (!hasPermission(message.member)) {
      return replySupport(message, '❌ Only bot owner or users with Administrator permission can use this command.');
    }
    const userId = args[0];
    if (!userId) {
      return replySupport(message, '❌ Please provide a user ID.\nUsage: `!dm <userId> <message>`');
    }

    const dmMessage = args.slice(1).join(' ');
    if (!dmMessage) {
      return replySupport(message, '❌ Please provide a message to send.');
    }

    try {
      const user = await client.users.fetch(userId);
      await user.send(dmMessage);
      replySupport(message, `✅ DM sent to <@${userId}>.`);
    } catch (err) {
      console.error('DM error:', err);
      if (err.code === 403) {
        replySupport(message, `❌ Cannot send DM to <@${userId}>. They may have DMs disabled or blocked the bot.`);
      } else if (err.code === 429) {
        replySupport(message, '❌ Rate limited by Discord. Please wait and try again.');
      } else {
        replySupport(message, `❌ Failed to send DM: ${err.message}`);
      }
    }
    return;
  }

  if (command === 'broadcast') {
    if (!hasPermission(message.member)) {
      return replySupport(message, '❌ Only bot owner or users with Administrator permission can use this command.');
    }

    const broadcastMessage = args.join(' ');
    if (!broadcastMessage) {
      return replySupport(message, '❌ Please provide a message to broadcast.\nUsage: `!broadcast <message>`');
    }

    const users = loadUsers();
    if (users.length === 0) {
      return replySupport(message, '📭 No authorized users to send messages to.');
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

  if (command === 'help') {
    const helpText = `
🤖 **${BOT_NAME} Commands**

\`!adduser <userId>\` - Add a user to authorized list (Admin/Owner only)
\`!removeuser <userId>\` - Remove a user from authorized list (Admin/Owner only)
\`!listusers\` - List all authorized users (Admin/Owner only)
\`!dm <userId> <message>\` - Send DM to a specific user (Admin/Owner only)
\`!broadcast <message>\` - Send DM to all authorized users with delay (Admin/Owner only)
\`!support\` - Get support server link
\`!help\` - Show this message

⚠️ **Permissions:** Bot owner or users with Administrator permission can use admin commands.
Messages are sent with a delay to avoid Discord rate limits.
    `;
    return replySupport(message, helpText);
  }

  if (command === 'support') {
    return replySupport(message, `🔗 **Join our support server:** ${SUPPORT_INVITE}`);
  }
});

client.login(TOKEN).catch((err) => {
  console.error('❌ Failed to login:', err.message);
  showErrorPopup(
    'Discord DM Bot - Login Failed',
    'Failed to login to Discord:\n' + err.message + '\n\nPlease check your DISCORD_TOKEN in .env file.'
  );
  process.exit(1);
});
