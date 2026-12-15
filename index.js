require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  REST,
  Routes,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder
} = require('discord.js');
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
const SELECTION_FILE = path.join(__dirname, 'selection.json');
const BROADCAST_STATE_FILE = path.join(__dirname, 'broadcast-state.json');

let config = {};
try {
  if (fs.existsSync(CONFIG_FILE)) {
    config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  }
} catch (err) {
  console.error('Error reading config.json:', err.message);
}

const OWNER_ID = process.env.OWNER_ID || config.ownerId || '';
const BOT_NAME = config.botName || 'DM Bot';
const SUPPORT_INVITE = 'https://discord.gg/6sQSeEvJy2';
const LOG_CONFIG_FILE = path.join(__dirname, 'log-config.json');

let logChannelId = '';
let logChannelAdminId = '';
let lastLogPermissionWarning = 0;

function loadLogConfig() {
  try {
    if (!fs.existsSync(LOG_CONFIG_FILE)) return { logChannelId: '', logChannelAdminId: '' };
    const data = fs.readFileSync(LOG_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(data);
    return {
      logChannelId: parsed.logChannelId || '',
      logChannelAdminId: parsed.logChannelAdminId || ''
    };
  } catch (err) {
    console.error('Error reading log-config.json:', err.message);
    return { logChannelId: '', logChannelAdminId: '' };
  }
}

function saveLogConfig(channelId, adminId) {
  try {
    fs.writeFileSync(LOG_CONFIG_FILE, JSON.stringify({
      logChannelId: channelId,
      logChannelAdminId: adminId
    }, null, 2));
    return true;
  } catch (err) {
    console.error('Error writing log-config.json:', err.message);
    return false;
  }
}

const logConfig = loadLogConfig();
logChannelId = logConfig.logChannelId;
logChannelAdminId = logConfig.logChannelAdminId;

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

function loadSelection() {
  try {
    if (!fs.existsSync(SELECTION_FILE)) return {};
    const data = fs.readFileSync(SELECTION_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    return {};
  }
}

function saveSelection(selection) {
  try {
    fs.writeFileSync(SELECTION_FILE, JSON.stringify(selection, null, 2));
    return true;
  } catch (err) {
    console.error('Error writing selection.json:', err.message);
    return false;
  }
}

function removeUserFromSelections(userId) {
  const selection = loadSelection();
  let changed = false;

  for (const [selectorId, selectedIds] of Object.entries(selection)) {
    if (!Array.isArray(selectedIds)) continue;
    const filteredIds = selectedIds.filter((id) => id !== userId);
    if (filteredIds.length !== selectedIds.length) {
      selection[selectorId] = filteredIds;
      changed = true;
    }
  }

  if (changed) saveSelection(selection);
  if (broadcastState.targetUsers.includes(userId)) {
    broadcastState.targetUsers = broadcastState.targetUsers.filter((id) => id !== userId);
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
    const memberRoles = member.roles.cache.map((r) => r.id);
    if (ALLOWED_ROLES.some((roleId) => memberRoles.includes(roleId))) return true;
  }
  return false;
}

let broadcastState = {
  active: false,
  message: '',
  targetUsers: [],
  stopRequested: false,
  ownerId: ''
};

function saveBroadcastState(nextIndex = 0, lastUserId = '') {
  try {
    fs.writeFileSync(
      BROADCAST_STATE_FILE,
      JSON.stringify({
        active: broadcastState.active,
        message: broadcastState.message,
        targetUsers: broadcastState.targetUsers,
        ownerId: broadcastState.ownerId,
        nextIndex,
        lastUserId,
        updatedAt: new Date().toISOString()
      }, null, 2)
    );
  } catch (err) {
    console.error('Failed to save broadcast state:', err.message);
  }
}

function loadBroadcastState() {
  try {
    if (!fs.existsSync(BROADCAST_STATE_FILE)) return null;
    const state = JSON.parse(fs.readFileSync(BROADCAST_STATE_FILE, 'utf8'));
    if (!state.active || typeof state.message !== 'string' || !Array.isArray(state.targetUsers)) {
      return null;
    }
    return state;
  } catch (err) {
    console.error('Failed to load broadcast state:', err.message);
    return null;
  }
}

function clearBroadcastState() {
  try {
    if (fs.existsSync(BROADCAST_STATE_FILE)) fs.unlinkSync(BROADCAST_STATE_FILE);
  } catch (err) {
    console.error('Failed to clear broadcast state:', err.message);
  }
}

async function findMutualGuild(userId) {
  for (const guild of client.guilds.cache.values()) {
    try {
      if (guild.members.cache.has(userId)) return guild;
      const member = await guild.members.fetch(userId).catch(() => null);
      if (member) return guild;
    } catch (err) {
      console.error(`Member lookup failed in guild ${guild.id}:`, err.message);
    }
  }
  return null;
}

// Track how many times each user has been messaged
let messageCounts = {};

function getMessageCount(userId) {
  return messageCounts[userId] || 0;
}

function incrementMessageCount(userId) {
  messageCounts[userId] = (messageCounts[userId] || 0) + 1;
  return messageCounts[userId];
}

async function notifyOwner(message) {
  if (!OWNER_ID) return;
  try {
    const owner = await client.users.fetch(OWNER_ID);
    await owner.send(message);
  } catch (err) {
    console.error('Failed to notify bot owner by DM:', err.message);
  }
}

async function notifyLogAdmin(message) {
  if (!logChannelAdminId) return;
  try {
    const admin = await client.users.fetch(logChannelAdminId);
    await admin.send(message);
  } catch (err) {
    console.error('Failed to notify log channel admin by DM:', err.message);
  }
}

async function notifyLogAdminEmbed(embed) {
  if (!logChannelAdminId) return;
  try {
    const admin = await client.users.fetch(logChannelAdminId);
    await admin.send({ embeds: [embed] });
  } catch (err) {
    console.error('Failed to send permission embed to log channel admin:', err.message);
  }
}

function createLogPermissionEmbed(channel) {
  const botPermissions = channel.permissionsFor(client.user);
  const permissions = [
    { name: 'View Channel', allowed: !!botPermissions && botPermissions.has('ViewChannel') },
    { name: 'Send Messages', allowed: !!botPermissions && botPermissions.has('SendMessages') },
    { name: 'Embed Links', allowed: !!botPermissions && botPermissions.has('EmbedLinks') }
  ];
  const missingPermissions = permissions.filter((permission) => !permission.allowed);

  return new EmbedBuilder()
    .setColor(missingPermissions.length === 0 ? 0x00ff00 : 0xff0000)
    .setTitle('🔐 DM Bot Channel Permissions')
    .setDescription(
      `Please update the bot permissions in <#${channel.id}>.\n` +
      `I need the missing permissions below to send DM and broadcast logs in this channel.`
    )
    .addFields(
      permissions.map((permission) => ({
        name: permission.name,
        value: permission.allowed ? '✅ Permission granted' : '❌ Permission missing',
        inline: true
      }))
    )
    .setFooter({ text: 'DM Bot • Log Channel Permission Status' })
    .setTimestamp();
}

async function notifyMissingLogPermissions(channel) {
  const now = Date.now();
  if (now - lastLogPermissionWarning <= 5 * 60 * 1000) return;
  lastLogPermissionWarning = now;

  await notifyLogAdminEmbed(createLogPermissionEmbed(channel));
}

async function requestUserToOpenDM(userId) {
  if (!logChannelId) return;
  try {
    const logChannel = await client.channels.fetch(logChannelId);
    if (!logChannel || !logChannel.isTextBased()) return;
    const botPermissions = logChannel.permissionsFor(client.user);
    if (!botPermissions ||
        !botPermissions.has('ViewChannel') ||
        !botPermissions.has('SendMessages')) return;
    await logChannel.send({
      content: `<@${userId}> **Please open your Direct Messages (DM) and allow DMs from server members.**`
    });
  } catch (err) {
    console.error(`Failed to mention user ${userId} for DM access:`, err.message);
  }
}

async function sendLogToChannel(embed) {
  if (!logChannelId) return;
  try {
    const logChannel = await client.channels.fetch(logChannelId);
    if (logChannel && logChannel.isTextBased()) {
      const botPermissions = logChannel.permissionsFor(client.user);
      const missingPermissions = [];
      if (!botPermissions || !botPermissions.has('ViewChannel')) missingPermissions.push('View Channel');
      if (!botPermissions || !botPermissions.has('SendMessages')) missingPermissions.push('Send Messages');
      if (!botPermissions || !botPermissions.has('EmbedLinks')) missingPermissions.push('Embed Links');
      if (missingPermissions.length > 0) {
        await notifyMissingLogPermissions(logChannel);
        return;
      }
      await logChannel.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('Failed to send log to channel:', err.message);
    try {
      const failedChannel = await client.channels.fetch(logChannelId);
      if (failedChannel) {
        await notifyLogAdminEmbed(createLogPermissionEmbed(failedChannel));
      }
    } catch (channelErr) {
      console.error('Unable to build log permission embed:', channelErr.message);
    }
  }
}

const slashCommands = [
  { name: 'help', description: 'Show all available commands' },
  { name: 'support', description: 'Get support server link' },
  {
    name: 'setlogchannel',
    description: 'Set the channel where DM and broadcast logs are sent',
    options: [
      { type: 7, name: 'channel', description: 'Text channel for bot logs', required: true }
    ]
  },
  {
    name: 'adduser',
    description: 'Add a user to the authorized list',
    options: [
      { type: 6, name: 'user', description: 'The user to add', required: true }
    ]
  },
  {
    name: 'removeuser',
    description: 'Remove a user from the authorized list',
    options: [
      { type: 6, name: 'user', description: 'The user to remove', required: true }
    ]
  },
  { name: 'listusers', description: 'List all authorized users' },
  {
    name: 'selectusers',
    description: 'Open a dropdown menu to select users to message'
  },
  {
    name: 'dm',
    description: 'Send a direct message to a user',
    options: [
      { type: 6, name: 'user', description: 'User to send DM to', required: true },
      { type: 3, name: 'message', description: 'Message content', required: true }
    ]
  },
  {
    name: 'broadcast',
    description: 'Start continuous broadcast to selected/all users until /stop',
    options: [
      { type: 3, name: 'message', description: 'Message to broadcast repeatedly', required: true }
    ]
  },
  { name: 'stop', description: 'Stop the running broadcast loop' }
];

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User]
});

client.once(Events.ClientReady, async (c) => {
  console.log(`âœ… Logged in as ${c.user.tag} (${c.user.id})`);
  console.log(`ðŸ“‹ Authorized users: ${loadUsers().length}`);
  console.log(`â±ï¸  DM delay: ${DM_DELAY_MS}ms`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(c.user.id), { body: slashCommands });
    console.log('âœ… Slash commands registered successfully');
  } catch (err) {
    console.error('âŒ Failed to register slash commands:', err.message);
  }

  setTimeout(() => {
    const savedState = loadBroadcastState();
    if (!savedState) return;

    const authorizedUsers = [...new Set(loadUsers())];
    const targetUsers = savedState.targetUsers.filter((userId) => authorizedUsers.includes(userId));
    if (targetUsers.length === 0) {
      clearBroadcastState();
      return;
    }

    broadcastState = {
      active: true,
      message: savedState.message,
      targetUsers,
      stopRequested: false,
      ownerId: savedState.ownerId || c.user.id
    };

    const originalIndex = Number.isInteger(savedState.nextIndex) ? savedState.nextIndex : 0;
    const resumeIndex = targetUsers.findIndex((userId) =>
      userId === savedState.targetUsers[originalIndex]
    );
    console.log(
      `🔄 Resuming broadcast after restart. Last attempted user: ${savedState.lastUserId || 'unknown'}`
    );
    runBroadcastLoop(resumeIndex >= 0 ? resumeIndex : 0);
  }, 3000);
});

client.on(Events.RateLimit, (rateLimitData) => {
  console.warn(`âš ï¸  Rate limit hit: ${rateLimitData.path}. Timeout: ${rateLimitData.timeout}ms`);
});

client.on(Events.Error, (error) => {
  console.error('Discord client error:', error);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  showErrorPopup('Discord DM Bot - Crashed', 'An unexpected error occurred:\n' + err.message);
  process.exit(1);
});


client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isCommand()) {
      await handleSlashCommand(interaction);
    } else if (interaction.isStringSelectMenu()) {
      await handleSelectMenu(interaction);
    }
  } catch (err) {
    console.error('Interaction error:', err);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: '❌ An error occurred.', ephemeral: true });
    } else {
      await interaction.reply({ content: '❌ An error occurred.', ephemeral: true });
    }
  }
});

async function handleSlashCommand(interaction) {
  const { commandName, options, member, user } = interaction;
  const isInGuild = !!member;

  const adminCommands = [
    'adduser',
    'removeuser',
    'listusers',
    'selectusers',
    'dm',
    'broadcast',
    'stop',
    'setlogchannel'
  ];
  const isAdminCmd = adminCommands.includes(commandName);

  if (isAdminCmd) {
    const canUse = isInGuild ? hasPermission(member) : isOwner(user.id);
    if (!canUse) {
      return interaction.reply({
        content: '❌ You do not have permission to use this command (Bot Owner or Administrator required).',
        ephemeral: true
      });
    }
  }

  switch (commandName) {
    case 'help': {
      const embed = new EmbedBuilder()
        .setColor(0x0099ff)
        .setTitle('🤖 ' + BOT_NAME + ' — Slash Commands')
        .setDescription('Use these slash commands to control the bot:')
        .addFields(
          { name: '/help', value: 'Show this help message', inline: false },
          { name: '/support', value: 'Get support server link', inline: false },
          { name: '/adduser <user>', value: 'Add a user to the authorized list (Admin/Owner)', inline: false },
          { name: '/removeuser <user>', value: 'Remove a user from the authorized list (Admin/Owner)', inline: false },
          { name: '/listusers', value: 'List all authorized users', inline: false },
          { name: '/selectusers', value: 'Open dropdown to select users to message', inline: false },
          { name: '/dm <user> <message>', value: 'Send a DM to a specific user', inline: false },
          { name: '/broadcast <message>', value: 'Start continuous broadcast until /stop', inline: false },
          { name: '/stop', value: 'Stop the running broadcast loop', inline: false },
          { name: '/setlogchannel <channel>', value: 'Set the channel for DM and broadcast logs', inline: false }
        )
        .setFooter({ text: 'Only Bot Owner or Administrators can use admin commands.' });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    case 'support': {
      return interaction.reply({ content: '🔗 **Support Server:** ' + SUPPORT_INVITE, ephemeral: true });
    }

    case 'setlogchannel': {
      const channel = options.getChannel('channel');
      if (!channel || !channel.isTextBased()) {
        return interaction.reply({ content: '❌ Please select a text channel.', ephemeral: true });
      }

      if (channel.guildId !== interaction.guildId) {
        return interaction.reply({ content: '❌ The log channel must belong to this server.', ephemeral: true });
      }

      if (!saveLogConfig(channel.id, interaction.user.id)) {
        return interaction.reply({ content: '❌ Failed to save the log channel.', ephemeral: true });
      }

      logChannelId = channel.id;
      logChannelAdminId = interaction.user.id;

      const botPermissions = channel.permissionsFor(client.user);
      if (!botPermissions ||
          !botPermissions.has('ViewChannel') ||
          !botPermissions.has('SendMessages') ||
          !botPermissions.has('EmbedLinks')) {
        await notifyLogAdminEmbed(createLogPermissionEmbed(channel));
        await interaction.deferReply({ ephemeral: true });
        await interaction.deleteReply();
        return;
      }

      await sendLogToChannel(
        new EmbedBuilder()
          .setColor(0x0099ff)
          .setTitle('✅ DM Log Channel Updated')
          .addFields(
            { name: 'Log Channel', value: `<#${channel.id}>`, inline: true },
            { name: 'Assigned By', value: `<@${interaction.user.id}>`, inline: true }
          )
          .setTimestamp()
      );

      return interaction.reply({
        content: `✅ DM and broadcast logs will be sent to <#${channel.id}>.`,
        ephemeral: true
      });
    }

    case 'adduser': {
      const targetUser = options.getUser('user');
      if (!targetUser) return interaction.reply({ content: '❌ Invalid user.', ephemeral: true });
      const users = loadUsers();
      if (users.includes(targetUser.id)) {
        return interaction.reply({ content: '⚠️ <@' + targetUser.id + '> is already authorized.', ephemeral: true });
      }
      users.push(targetUser.id);
      if (saveUsers(users)) {
        return interaction.reply({ content: '✅ Added <@' + targetUser.id + '> to authorized users.', ephemeral: true });
      }
      return interaction.reply({ content: '❌ Failed to save user.', ephemeral: true });
    }

    case 'removeuser': {
      const targetUser = options.getUser('user');
      if (!targetUser) return interaction.reply({ content: '❌ Invalid user.', ephemeral: true });
      const users = loadUsers();
      const index = users.indexOf(targetUser.id);
      if (index === -1) {
        return interaction.reply({ content: '⚠️ <@' + targetUser.id + '> is not in the authorized list.', ephemeral: true });
      }
      users.splice(index, 1);
      if (saveUsers(users)) {
        removeUserFromSelections(targetUser.id);
        return interaction.reply({ content: '✅ Removed <@' + targetUser.id + '> from authorized users.', ephemeral: true });
      }
      return interaction.reply({ content: '❌ Failed to save user list.', ephemeral: true });
    }
    case 'listusers': {
      const users = loadUsers();
      if (users.length === 0) {
        return interaction.reply({ content: '📭 No authorized users found.', ephemeral: true });
      }
      const list = users.map((uid, i) => (i + 1) + '. <@' + uid + '> (`' + uid + '`)').join('\n');
      return interaction.reply({ content: '📋 **Authorized Users** (' + users.length + ')\n\n' + list, ephemeral: true });
    }

    case 'selectusers': {
      const users = loadUsers();
      if (users.length === 0) {
        return interaction.reply({ content: '📭 No authorized users available to select.', ephemeral: true });
      }

      // Fetch user objects to get their names
      const userObjects = await Promise.all(users.slice(0, 25).map((uid) =>
        client.users.fetch(uid).catch(() => ({ id: uid, username: 'Unknown' }))
      ));

      const menuOptions = userObjects.map((user) => ({
        label: '<@' + user.id + '> ' + user.username,
        value: user.id,
        description: 'User ID: ' + user.id
      }));

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_users_menu')
        .setPlaceholder('Select users to message...')
        .setMinValues(1)
        .setMaxValues(menuOptions.length)
        .addOptions(menuOptions);

      const row = new ActionRowBuilder().addComponents(selectMenu);

      return interaction.reply({
        content: '👥 **Select users** to message. You can pick multiple users from the dropdown below:',
        components: [row],
        ephemeral: true
      });
    }

    case 'dm': {
      const targetUser = options.getUser('user');
      const message = options.getString('message');
      if (!targetUser || !message) return interaction.reply({ content: '❌ Missing parameters.', ephemeral: true });
      if (!loadUsers().includes(targetUser.id)) {
        return interaction.reply({
          content: '❌ This user is not authorized. Use /adduser first.',
          ephemeral: true
        });
      }
      const mutualGuild = await findMutualGuild(targetUser.id);
      if (!mutualGuild) {
        return interaction.reply({
          content: `❌ <@${targetUser.id}> is not a member of any server where this bot is present.`,
          ephemeral: true
        });
      }

      try {
        await targetUser.send(message);
        const count = incrementMessageCount(targetUser.id);
        await sendLogToChannel(
          new EmbedBuilder()
            .setColor(0x00ff00)
            .setTitle('📤 DM Sent Log')
            .addFields(
              { name: 'User', value: '<@' + targetUser.id + '> (' + targetUser.id + ')', inline: true },
              { name: 'Message Count', value: count.toString(), inline: true },
              { name: 'Sent By', value: '<@' + interaction.user.id + '>', inline: true },
              { name: 'Message', value: message.length > 1000 ? message.substring(0, 1000) + '...' : message, inline: false }
            )
            .setTimestamp()
        );
        return interaction.reply({ content: '✅ DM sent to <@' + targetUser.id + '>.', ephemeral: true });
      } catch (err) {
        console.error('DM error:', err);
        if (err.code === 50007) {
          await requestUserToOpenDM(targetUser.id);
          await notifyOwner(
            `⚠️ Cannot send a DM to <@${targetUser.id}> (${targetUser.id}). The bot and user do not share a mutual server or the target cannot receive DMs.`
          );
          return interaction.reply({ content: '❌ Cannot send DM to <@' + targetUser.id + '>. You do not share any mutual server with the bot. Ask the user to join a server where this bot is present, or add the bot to a mutual server first.', ephemeral: true });
        }
        if (err.code === 403) {
          await requestUserToOpenDM(targetUser.id);
          await notifyOwner(
            `⚠️ Cannot send a DM to <@${targetUser.id}> (${targetUser.id}). The user has DMs disabled or blocked the bot.`
          );
          return interaction.reply({ content: '❌ Cannot send DM to <@' + targetUser.id + '>. They may have DMs disabled or blocked the bot.', ephemeral: true });
        }
        await notifyOwner(
          `⚠️ Failed to send a DM to <@${targetUser.id}> (${targetUser.id}). Error: ${err.message}`
        );
        return interaction.reply({ content: '❌ Failed to send DM: ' + err.message, ephemeral: true });
      }
    }

    case 'broadcast': {
      const message = options.getString('message');
      if (!message) return interaction.reply({ content: '❌ Please provide a message.', ephemeral: true });

      if (broadcastState.active) {
        return interaction.reply({
          content: '⚠️ A broadcast is already running. Use /stop to stop it first.',
          ephemeral: true
        });
      }

      const authorizedUsers = loadUsers();
      const uniqueAuthorizedUsers = [...new Set(authorizedUsers)];
      const targetUsers = uniqueAuthorizedUsers;

      if (targetUsers.length === 0) {
        return interaction.reply({ content: '📭 No users to send messages to.', ephemeral: true });
      }

      broadcastState = {
        active: true,
        message: message,
        targetUsers: targetUsers,
        stopRequested: false,
        ownerId: interaction.user.id
      };
      saveBroadcastState(0);

      await interaction.reply({
        content: '🔄 **Broadcast started!** Sending to ' + targetUsers.length + ' user(s) repeatedly every ' + (DM_DELAY_MS / 1000) + 's.\nUse /stop to stop the loop.',
        ephemeral: true
      });

      runBroadcastLoop();
      return;
    }

    case 'stop': {
      if (!broadcastState.active) {
        return interaction.reply({ content: 'ℹ️ No broadcast is currently running.', ephemeral: true });
      }
      broadcastState.stopRequested = true;
      clearBroadcastState();
      return interaction.reply({ content: '🛑 Stopping broadcast loop... It will finish the current round and stop.', ephemeral: true });
    }
  }
}
async function runBroadcastLoop(startIndex = 0) {
  while (broadcastState.active && !broadcastState.stopRequested) {
    const { message, targetUsers } = broadcastState;
    if (targetUsers.length === 0) {
      broadcastState.stopRequested = true;
      broadcastState.active = false;
      break;
    }
    let success = 0;
    let failed = 0;
    const failedUsers = [];

    for (let i = startIndex; i < targetUsers.length; i++) {
      if (broadcastState.stopRequested) break;
      const userId = targetUsers[i];
      const nextIndex = i + 1 < targetUsers.length ? i + 1 : 0;
      saveBroadcastState(nextIndex, userId);
      if (!loadUsers().includes(userId)) {
        removeUserFromSelections(userId);
        continue;
      }
      const mutualGuild = await findMutualGuild(userId);
      if (!mutualGuild) {
        failed++;
        failedUsers.push({ id: userId, reason: 'Not a member of any server where the bot is present' });
        await requestUserToOpenDM(userId);
        await sendLogToChannel(
          new EmbedBuilder()
            .setColor(0xff0000)
            .setTitle('❌ Broadcast DM Failed')
            .addFields(
              { name: 'User', value: `<@${userId}> (${userId})`, inline: true },
              { name: 'Reason', value: 'Not a member of any server where the bot is present', inline: false }
            )
            .setTimestamp()
        );
        continue;
      }
      try {
        const user = await client.users.fetch(userId);
        try {
          await user.send(message);
        } catch (err) {
          if (err.code === 429) {
            const retryAfter = err.retryAfter || DM_DELAY_MS;
            await sleep(retryAfter);
            await user.send(message);
          } else {
            throw err;
          }
        }
        const count = incrementMessageCount(userId);
        await sendLogToChannel(
          new EmbedBuilder()
            .setColor(0x0099ff)
            .setTitle('📤 Broadcast DM Log')
            .addFields(
              { name: 'User', value: '<@' + userId + '>', inline: true },
              { name: 'Message Count', value: count.toString(), inline: true },
              { name: 'Broadcast By', value: '<@' + broadcastState.ownerId + '>', inline: true },
              { name: 'Message', value: message.length > 1000 ? message.substring(0, 1000) + '...' : message, inline: false }
            )
            .setTimestamp()
        );
        success++;
      } catch (err) {
        if (err.code === 50007) {
          console.log('⚠️ Skipping <@' + userId + '>: no mutual server with bot.');
          failedUsers.push({ id: userId, reason: 'No mutual server or DMs unavailable' });
          await requestUserToOpenDM(userId);
          await sendLogToChannel(
            new EmbedBuilder()
              .setColor(0xff0000)
              .setTitle('❌ Broadcast DM Failed')
              .addFields(
                { name: 'User', value: `<@${userId}> (${userId})`, inline: true },
                { name: 'Reason', value: 'No mutual server with the bot or DMs unavailable', inline: false }
              )
              .setTimestamp()
          );
          await notifyOwner(
            `⚠️ Broadcast could not send DM to <@${userId}> (${userId}). The bot and user do not share a mutual server or the target cannot receive DMs.`
          );
        } else if (err.code === 403) {
          failed++;
          failedUsers.push({ id: userId, reason: 'DMs disabled or bot blocked' });
          console.log('⚠️ Skipping <@' + userId + '>: DMs disabled or bot blocked.');
          await requestUserToOpenDM(userId);
          await sendLogToChannel(
            new EmbedBuilder()
              .setColor(0xff0000)
              .setTitle('❌ Broadcast DM Failed')
              .addFields(
                { name: 'User', value: `<@${userId}> (${userId})`, inline: true },
                { name: 'Reason', value: 'User has DMs disabled or blocked the bot', inline: false }
              )
              .setTimestamp()
          );
          await notifyOwner(
            `⚠️ Broadcast could not send DM to <@${userId}> (${userId}). The user has DMs disabled or blocked the bot.`
          );
        } else if (err.code === 429) {
          failed++;
          failedUsers.push({ id: userId, reason: 'Rate limited' });
          await sendLogToChannel(
            new EmbedBuilder()
              .setColor(0xff9900)
              .setTitle('⚠️ Broadcast DM Rate Limited')
              .addFields(
                { name: 'User', value: `<@${userId}> (${userId})`, inline: true },
                { name: 'Reason', value: 'Discord temporarily rate-limited this DM', inline: false }
              )
              .setTimestamp()
          );
          await sleep(DM_DELAY_MS * 2);
        } else {
          failed++;
          failedUsers.push({ id: userId, reason: err.code ? `Discord error ${err.code}` : err.message });
          await sendLogToChannel(
            new EmbedBuilder()
              .setColor(0xff0000)
              .setTitle('❌ Broadcast DM Failed')
              .addFields(
                { name: 'User', value: `<@${userId}> (${userId})`, inline: true },
                { name: 'Reason', value: err.code ? `Discord error ${err.code}` : err.message, inline: false }
              )
              .setTimestamp()
          );
          console.error('DM error for <@' + userId + '>: ' + err.message);
        }
      }
      if (i < targetUsers.length - 1 && !broadcastState.stopRequested) {
        await sleep(DM_DELAY_MS);
      }
    }

    if (failedUsers.length > 0 && !broadcastState.stopRequested) {
      const failedList = failedUsers
        .map((failedUser) => `<@${failedUser.id}> — ${failedUser.reason}`)
        .join('\n')
        .substring(0, 1000);
      await sendLogToChannel(
        new EmbedBuilder()
          .setColor(0xff9900)
          .setTitle('📊 Broadcast Round Summary')
          .addFields(
            { name: 'Authorized Users', value: targetUsers.length.toString(), inline: true },
            { name: 'Successful', value: success.toString(), inline: true },
            { name: 'Failed', value: failedUsers.length.toString(), inline: true },
            { name: 'Failed Users', value: failedList, inline: false }
          )
          .setTimestamp()
      );
    }

    if (!broadcastState.stopRequested) {
      await sleep(DM_DELAY_MS);
    }
    startIndex = 0;
  }

  broadcastState.active = false;
  broadcastState.stopRequested = false;
  clearBroadcastState();
}

async function handleSelectMenu(interaction) {
  if (interaction.customId === 'select_users_menu') {
    const selectedValues = interaction.values;
    const selection = loadSelection();
    selection[interaction.user.id] = selectedValues;
    if (saveSelection(selection)) {
      return interaction.update({
        content: '✅ Selected ' + selectedValues.length + ' user(s). Use /broadcast <message> to message them repeatedly, or /dm <user> <message> for individual messages.',
        components: []
      });
    }
    return interaction.update({ content: '❌ Failed to save selection.', components: [] });
  }
}

client.login(TOKEN).catch((err) => {
  console.error('❌ Failed to login:', err.message);
  showErrorPopup(
    'Discord DM Bot - Login Failed',
    'Failed to login to Discord:\n' + err.message + '\n\nPlease check your DISCORD_TOKEN in .env file.'
  );
  process.exit(1);
});