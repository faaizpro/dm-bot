# Discord DM Bot (Node.js)

A Discord bot that sends direct messages only to authorized users, with a configurable delay between messages to avoid Discord rate limits and blocking.

## Features

- ✅ Store authorized user IDs in `users.json`
- ✅ Send DMs only to approved users
- ✅ Adjustable delay between each DM (prevents Discord from blocking the bot)
- ✅ Rate limit handling (429) and blocked-user handling (403)
- ✅ Permission-based slash commands (Bot Owner, Administrator, or allowed-role access)
- ✅ Broadcast confirmation before mass DM
- ✅ Support server link in every command response

## Slash Commands

| Command | Description | Required Permission |
|---------|-------------|---------------------|
| `/adduser <user>` | Add a user to the authorized list | Bot Owner or allowed administrator/role |
| `/removeuser <user>` | Remove a user from the authorized list | Bot Owner or allowed administrator/role |
| `/listusers` | List all authorized users | Bot Owner or allowed administrator/role |
| `/selectusers` | Open the user selector for messaging | Bot Owner or allowed administrator/role |
| `/dm <user> <message>` | Send a DM to a specific user | Bot Owner or allowed administrator/role |
| `/broadcast <message>` | Repeatedly broadcast to authorized users until stopped | Bot Owner or allowed administrator/role |
| `/stop` | Stop the running broadcast loop | Bot Owner or allowed administrator/role |
| `/setlogchannel <channel>` | Set the channel that receives DM and broadcast logs | Bot Owner or allowed administrator/role |
| `/support` | Get the support server link | Everyone |
| `/help` | Show all available commands | Everyone |

## 🔐 Permissions Details

### 🤖 Bot Installation Permissions

In **Discord Developer Portal → OAuth2 → URL Generator**, select these scopes:

- `bot`
- `applications.commands`

Then add the bot using the generated URL. The bot role currently needs only these permissions:

| Permission | Required | Purpose |
|------------|----------|---------|
| `Add Reactions` | ✅ Yes | Allows reaction features used by the bot |
| `Read Message History` | ✅ Yes | Allows the bot to read existing message history |
| `Send Messages` | ✅ Yes | Allows slash-command replies and log embeds |
| `Use External Emojis` | ✅ Yes | Allows emojis outside the bot's server |
| `Use Slash Commands` | ✅ Yes | Allows the bot to register and respond to slash commands |

Do not give `Administrator` unless specifically required. These permissions allow the bot to operate, but it can send a DM only to a user who shares a server with the bot and has DMs enabled.

### 🔌 Discord Developer Portal Intents

In **Discord Developer Portal → your application → Bot → Privileged Gateway Intents**:

| Intent | Required for this bot? |
|--------|------------------------|
| `Server Members Intent` | ✅ Yes; the bot verifies authorized users are members of a mutual server |
| `Message Content Intent` | ❌ Not required for slash commands. This bot currently uses slash commands and does not read prefix-message content. |
| `Presence Intent` | ❌ No |

The bot code requests `Guilds`, `Guild Messages`, `Direct Messages`, and `Message Content` gateway access. `Guild Messages` and `Direct Messages` are standard intents. If you later add prefix commands or message-content reading, enable `Message Content Intent` in the portal and keep it in the code.

---

### 👤 User Permissions (Running Commands)

To run admin commands (`/adduser`, `/removeuser`, `/listusers`, `/selectusers`, `/dm`, `/broadcast`, `/stop`, `/setlogchannel`):

**Option 1: Bot Owner**
- Your Discord User ID must be in `"ownerId"` in `config.json`
- Owner can always run all commands

**Option 2: Administrator Permission**
- User's Discord role must have `Administrator` permission
- `config.json` must have `"requireAdminForCommands": true`

**Option 3: Specific Allowed Roles**
- Add role IDs to `"allowedRoles"` array in `config.json`
- Users with those roles can also run commands

---

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure `.env`
Copy your bot token and user ID into `.env`:

```env
DISCORD_TOKEN=your_bot_token_here
OWNER_ID=your_discord_user_id_here
PREFIX=!
DM_DELAY_MS=5000
```

- `DISCORD_TOKEN`: Get from [Discord Developer Portal](https://discord.com/developers/applications)
- `OWNER_ID`: Your Discord user ID (enable Developer Mode in Discord → Right-click your name → Copy User ID)
- `DM_DELAY_MS`: Delay between messages in milliseconds. **Recommended: 3000–10000** (3–10 seconds). Higher = safer.
- `/support` returns `https://discord.gg/6sQSeEvJy2`.

### 3. Configure `config.json`
Edit `config.json` for permission and support settings:

```json
{
  "ownerId": "YOUR_NUMERIC_DISCORD_USER_ID",
  "botName": "DM Bot",
  "permissions": {
    "requireAdminForCommands": true,
    "allowedRoles": [],
    "bypassOwnerCheck": false
  }
}
```

| Setting | Description |
|---------|-------------|
| `ownerId` | Your numeric Discord User ID (bot owner) |
| `requireAdminForCommands` | `true` = only Administrator users can run commands |
| `allowedRoles` | array of specific role IDs that can run commands |
| `bypassOwnerCheck` | `true` = skip owner check (not recommended) |

### 4. Add authorized users
Edit `users.json` or use `/adduser <user>` in any server where the bot is present.

### 5. Assign the log channel
Run this slash command as the bot owner or a configured admin/allowed role:

```text
/setlogchannel <channel>
```

Select a text channel in the same Discord server. Successful individual DMs and broadcast DM sends are sent as embed logs to that channel. The channel is saved in `log-config.json`.

If no log channel is assigned, DM and broadcast log embeds are not sent.

When a broadcast DM fails because DMs are unavailable or closed, the bot mentions the affected user in the assigned server log channel and asks them to open their Direct Messages and allow DMs from server members.

If the bot does not have `View Channel`, `Send Messages`, or `Embed Links` in the assigned log channel, it sends this request by DM to the admin who assigned the channel:

`Please give the DM bot View Channel, Send Messages, and Embed Links permissions in this channel. Then I will be able to send DM and broadcast logs.`

The bot owner configured by `"ownerId"` in `config.json` or `OWNER_ID` in `.env` is also notified. Permission warnings are limited to once every 5 minutes to avoid repeated DMs.

### 6. Run the bot
```bash
npm start
```

`npm start` now runs the auto-updater watcher. It checks GitHub every 60 seconds and automatically performs `git pull --ff-only` when a new `main` commit is available, runs `npm install --omit=dev`, and restarts the bot.

Local runtime files (`.env`, `config.json`, `users.json`, `log-config.json`, and `selection.json`) are backed up before the update and restored afterward. Source changes should be committed and pushed to GitHub to become available for auto-update.

### 7. Windows EXE + Tray Icon
- `dm-bot.exe` — Run directly (without tray icon)
- `run-tray.bat` — Run with tray icon in taskbar (Right-click → Start/Stop/Restart bot)

---

## ⚠️ Important Safety Notes

- **Discord DM limits:** Bots are heavily rate-limited when sending DMs. Do not set `DM_DELAY_MS` too low. Use at least 3000ms (3 seconds), ideally 5000–10000ms.
- **User privacy:** Users can disable DMs from server members or block the bot. In those cases, the bot will log a 403 error and skip that user.
- **Only send to users who expect your messages.** Unsolicited DMs can lead to your bot being reported and disabled by Discord.
- **Bot must share a server** with the user (or the user must have DMs enabled) for the bot to send a DM.
- **Permission security:** Only give Administrator permission to trusted users. Admin commands can add/remove users and send mass DMs.

---

## File Structure

```
dm-bot/
├── dm-bot.exe       # Built bot executable
├── run-tray.bat     # Tray launcher (taskbar icon)
├── tray.ps1         # Tray icon script
├── index.js         # Main bot file
├── package.json     # Dependencies
├── config.json      # Bot config, support link, permissions
├── log-config.json  # Assigned Discord log channel ID and assigning admin ID
├── .env             # Bot token & config (create this)
├── users.json       # Authorized user IDs
└── README.md        # This file
```


