# Discord DM Bot (Node.js)

A Discord bot that sends direct messages only to authorized users, with a configurable delay between messages to avoid Discord rate limits and blocking.

## Features

- ✅ Store authorized user IDs in `users.json`
- ✅ Send DMs only to approved users
- ✅ Adjustable delay between each DM (prevents Discord from blocking the bot)
- ✅ Rate limit handling (429) and blocked-user handling (403)
- ✅ Owner-only commands (`!adduser`, `!removeuser`, `!listusers`, `!dm`, `!broadcast`)
- ✅ Broadcast confirmation before mass DM

## Commands (Owner Only)

| Command | Description |
|---------|-------------|
| `!adduser <userId>` | Add a user to the authorized list |
| `!removeuser <userId>` | Remove a user from the authorized list |
| `!listusers` | List all authorized users |
| `!dm <userId> <message>` | Send a DM to a specific user |
| `!broadcast <message>` | Send a DM to all authorized users (with delay) |
| `!help` | Show help message |

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure `.env`**
   Copy your bot token and user ID into `.env`:

   ```
   DISCORD_TOKEN=your_bot_token_here
   OWNER_ID=your_discord_user_id_here
   PREFIX=!
   DM_DELAY_MS=5000
   ```

   - `DISCORD_TOKEN`: Get from [Discord Developer Portal](https://discord.com/developers/applications)
   - `OWNER_ID`: Your Discord user ID (enable Developer Mode in Discord → Right-click your name → Copy User ID)
   - `DM_DELAY_MS`: Delay between messages in milliseconds. **Recommended: 3000–10000** (3–10 seconds). Higher = safer.

3. **Add authorized users**
   Edit `users.json` or use the `!adduser <userId>` command in any server where the bot is present.

4. **Run the bot**
   ```bash
   npm start
   ```

## ⚠️ Important Safety Notes

- **Discord DM limits:** Bots are heavily rate-limited when sending DMs. Do not set `DM_DELAY_MS` too low. Use at least 3000ms (3 seconds), ideally 5000–10000ms.
- **User privacy:** Users can disable DMs from server members or block the bot. In those cases, the bot will log a 403 error and skip that user.
- **Only send to users who expect your messages.** Unsolicited DMs can lead to your bot being reported and disabled by Discord.
- **Bot must share a server** with the user (or the user must have DMs enabled) for the bot to send a DM.

## File Structure

```
dm-bot/
├── index.js       # Main bot file
├── package.json   # Dependencies
├── .env           # Bot token & config (create this)
├── users.json     # Authorized user IDs
└── README.md      # This file
```
