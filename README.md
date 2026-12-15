# Discord DM Bot (Node.js)

A Discord bot that sends direct messages only to authorized users, with a configurable delay between messages to avoid Discord rate limits and blocking.

## Features

- ✅ Store authorized user IDs in `users.json`
- ✅ Send DMs only to approved users
- ✅ Adjustable delay between each DM (prevents Discord from blocking the bot)
- ✅ Rate limit handling (429) and blocked-user handling (403)
- ✅ **Permission-based commands** (Bot Owner OR Administrator permission required)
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

Add bot को अपने server में add करने के बाद, नीचे दी गई permissions दें:

**Discord Server → Server Settings → Roles → @BotRole → Permissions:**

| Permission | Required? | Purpose |
|------------|-----------|---------|
| `Administrator` | ✅ Recommended | All permissions (easiest setup) |
| `Send Messages` | ✅ Yes | Bot commands reply कर सके |
| `Read Message History` | ✅ Yes | Bot पुराने messages पढ़ सके |
| `Use External Emojis` | ⚠️ Optional | Emoji reactions के लिए |
| `Add Reactions` | ⚠️ Optional | Broadcast confirm reactions के लिए |

**या फिर सरल तरीका:** Bot role को **Administrator** permission दे दें।

---

### 👤 User Permissions (Commands चलाने के लिए)

Admin commands (`!adduser`, `!removeuser`, `!listusers`, `!dm`, `!broadcast`) चलाने के लिए:

**विकल्प 1: Bot Owner**
- आपकी Discord User ID `config.json` में `"ownerId"` में होनी चाहिए
- Owner हमेशा सभी commands चला सकता है

**विकल्प 2: Administrator Permission**
- User के Discord role में `Administrator` permission होनी चाहिए
- `config.json` में `"requireAdminForCommands": true` होना चाहिए

**विकल्प 3: Specific Allowed Roles**
- `config.json` में `"allowedRoles"` में role IDs add करें
- उन roles वाले users भी commands चला सकेंगे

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
| `supportServerInvite` | आपका Discord support server invite link |
| `ownerId` | आपका numeric Discord User ID (bot owner) |
| `requireAdminForCommands` | `true` = केवल Administrator वाले users commands चला सकेंगे |
| `allowedRoles` | specific role IDs की array जो commands चला सकते हैं |
| `bypassOwnerCheck` | `true` = owner check skip होगा (सुरक्षित नहीं है) |

### 4. Add authorized users
Edit `users.json` or use the `!adduser <userId>` command in any server where the bot is present.

### 5. Run the bot
```bash
npm start
```

### 6. Windows EXE + Tray Icon
- `dm-bot.exe` — सीधे चलाएं (बिना tray icon)
- `run-tray.bat` — taskbar में tray icon के साथ चलाएं (Right-click → Start/Stop/Restart bot)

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

