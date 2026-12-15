# Discord DM Bot (Node.js)

A Discord bot that sends direct messages only to authorized users, with a configurable delay between messages to avoid Discord rate limits and blocking.

## Features

- ✅ Store authorized user IDs in `users.json`
- ✅ Send DMs only to approved users
- ✅ Adjustable delay between each DM (prevents Discord from blocking the bot)
- ✅ Rate limit handling (429) and blocked-user handling (403)
- ✅ Permission-based commands (Bot Owner OR Administrator permission required)
- ✅ Broadcast confirmation before mass DM
- ✅ Support server link in every command response

## Commands (Admin / Owner Only)

| Command | Description | Required Permission |
|---------|-------------|---------------------|
| `!adduser <userId>` | Add a user to the authorized list | Administrator or Bot Owner |
| `!removeuser <userId>` | Remove a user from the authorized list | Administrator or Bot Owner |
| `!listusers` | List all authorized users | Administrator or Bot Owner |
| `!dm <userId> <message>` | Send a DM to a specific user | Administrator or Bot Owner |
| `!broadcast <message>` | Send a DM to all authorized users (with delay) | Administrator or Bot Owner |
| `!support` | Get support server link | Everyone |
| `!help` | Show help message | Everyone |

## 🔐 Permissions Details

### 🤖 Bot Permissions (Discord Server Settings)

After adding the bot to your server, grant the following permissions:

**Discord Server → Server Settings → Roles → @BotRole → Permissions:**

| Permission | Required? | Purpose |
|------------|-----------|---------|
| `Administrator` | ✅ Recommended | All permissions (easiest setup) |
| `Send Messages` | ✅ Yes | Bot can reply to commands |
| `Read Message History` | ✅ Yes | Bot can read old messages |
| `Use External Emojis` | ⚠️ Optional | For emoji reactions |
| `Add Reactions` | ⚠️ Optional | For broadcast confirmation reactions |

**Or simply:** Give the Bot role **Administrator** permission.

---

### 👤 User Permissions (Running Commands)

To run admin commands (`!adduser`, `!removeuser`, `!listusers`, `!dm`, `!broadcast`):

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

### 3. Configure `config.json`
Edit `config.json` for permission and support settings:

```json
{
  "supportServerInvite": "https://discord.gg/AKKF27MS6S",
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
| `supportServerInvite` | Your Discord support server invite link |
| `ownerId` | Your numeric Discord User ID (bot owner) |
| `requireAdminForCommands` | `true` = only Administrator users can run commands |
| `allowedRoles` | array of specific role IDs that can run commands |
| `bypassOwnerCheck` | `true` = skip owner check (not recommended) |

### 4. Add authorized users
Edit `users.json` or use the `!adduser <userId>` command in any server where the bot is present.

### 5. Run the bot
```bash
npm start
```

### 6. Windows EXE + Tray Icon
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
├── .env             # Bot token & config (create this)
├── users.json       # Authorized user IDs
└── README.md        # This file
```
