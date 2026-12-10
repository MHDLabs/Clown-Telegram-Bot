# 🤡 Clown Counter Bot

A Persian/English Telegram group bot for fun: clown voting, group statistics, custom media, and a few simple moderation settings.

> [!NOTE]
> This bot is made for entertainment only. Scores and playful labels are not real judgments or measures of anyone's worth. Do not use it to harass, shame, or target group members.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MHDLabs/clown-counter-bot-CFW)

## ✨ Features

- Add or remove clown votes with `/clown` and `/unclown`; reply to a member's message in a group.
- Text and emoji triggers, including 🤡 and 😇.
- Interactive Persian/English help with `/help` and language selection with `/language`.
- Paginated group statistics (20 entries per page) with `/stats`, including totals and the ranked leaderboard, and personal statistics with `/mystats`.
- Per-group custom GIFs and stickers configured for clown or unclown actions with `/trigger`.
- List, remove, or clear saved media with `/triggers`; clear-all also removes the preview messages sent by the bot.
- Configurable vote cooldown and statistics reset for group admins.
- Persian right-to-left messages and English translations.
- D1-backed Telegram update deduplication and a database readiness endpoint at `/ready`.

## 🤖 Commands

### General and group commands

- `/start`: Start the bot
- `/help`: Open the interactive guide
- `/language`: Choose Persian or English
- `/clown`: Increase the replied member's clown score
- `/unclown`: Decrease the replied member's clown score
- `/stats`: Show group statistics
- In groups, you can target the bot explicitly, for example `/stats@MHDLabs_clownbot`.
- `/mystats`: Show your stats; reply to a member to view theirs
- `/clowngifs`: Send all configured clown GIFs
- `/clownstickers`: Send all configured clown stickers
- `/trigger`: Configure a GIF, animation, or sticker with interactive action buttons
- `/triggers`: List, remove one, or clear all saved custom media
- Privacy information is available in the More section of `/help`. The source code is in this repository.

### Group-admin commands

- `/setcooldown <minutes>`: Set the vote cooldown, from 0 to 60 minutes
- `/trigger`: Reply to a GIF, animation, or sticker, then choose whether it adds or removes a clown point.
- `/triggers`: List saved media, remove individual entries, or clear all after confirmation. Up to three items per media type and action.
- `/resetstats`: Start the group statistics reset flow
  Reply to the target member's message when voting. To configure custom media, reply to the GIF or sticker with `/trigger`; after choosing an action, the first selector closes and a fresh status selector opens. All interactive panels have a close button.

### Bot administrators

By default, Telegram group administrators can manage the bot's group settings. IDs listed in `BOT_ADMIN_IDS` are additionally treated as group administrators for those settings (for example `/setcooldown`, `/trigger`, `/triggers`, and `/resetstats`), even when Telegram does not consider them group administrators. Authorization is enforced by the bot before any setting changes. These IDs do not grant Cloudflare or D1 access.

## 🚀 Deploy with the Cloudflare button

This creates an independent copy of the bot in your own accounts.

1. Click **Deploy to Cloudflare** above.
2. Sign in to Cloudflare and follow the deployment flow.
3. Create the repository in your own GitHub account and review the Worker and D1 configuration.
4. Create a Telegram bot with [@BotFather](https://t.me/BotFather) and copy its token.
5. In a terminal, from your own cloned repository, install dependencies and authenticate Wrangler:

   ```sh
   pnpm install
   pnpm exec wrangler login
   pnpm exec wrangler secret put BOT_TOKEN
   ```

Set `BOT_USERNAME` in `wrangler.jsonc` to the exact username returned by BotFather, without the @ prefix. A mismatch prevents targeted commands such as `/stats@YourBot` from being recognized. The upstream repository's automated deployment resolves this value from Telegram automatically.

6. Once the Worker URL is available, register the Telegram webhook and command menus:

   ```sh
   WORKER_URL=https://<worker>.<subdomain>.workers.dev BOT_TOKEN=<your-token> pnpm set:webhook
   ```

If the deployment flow asks for a D1 database ID, create a D1 database in your Cloudflare account and set its ID in `wrangler.jsonc` for the `DB` binding. Each installation must use its own Worker, database, and bot token.

## 🛠 Manual deployment from a terminal

### Requirements

- A Cloudflare account with Workers and D1 access
- A GitHub account for your own copy (optional, but useful for the Deploy button and CI)
- A Telegram bot created through [@BotFather](https://t.me/BotFather)
- Node.js 22 or newer with Corepack

### 1. Clone the repository

```sh
git clone https://github.com/MHDLabs/clown-counter-bot-CFW.git
cd clown-counter-bot-CFW

corepack enable
pnpm install
pnpm exec wrangler login
```

### 2. Create the D1 database

```sh
pnpm exec wrangler d1 create clown-counter-db
```

Copy the returned `database_id` into `wrangler.jsonc`, replacing the placeholder under `d1_databases`. Keep the binding name as `DB` and the database name as `clown-counter-db`.

### 3. Optional: configure bot admins

By default, Telegram group administrators can manage the bot's group settings. To allow specific Telegram user IDs as well, set `BOT_ADMIN_IDS` in the `vars` section of `wrangler.jsonc`, using comma-separated numeric IDs:

```jsonc
"vars": {
  "BOT_ADMIN_IDS": "123456789,987654321",
  "BOT_USERNAME": "YourBotUsername",
  "BOT_READ_ALL_GROUP_MESSAGES": ""
}
```

This list of IDs is treated as group administrators for the bot's group settings, but does not grant Cloudflare or D1 access. Set `BOT_USERNAME` to the actual Telegram bot username without @. Leave `BOT_READ_ALL_GROUP_MESSAGES` empty to preserve the current Telegram setting, set it to `true` to disable Privacy Mode and receive ordinary group messages, or set it to `false` to enable Privacy Mode. Disabling Privacy Mode lets the bot receive ordinary group messages; do so only with the group's knowledge. Only include trusted IDs, and do not put personal IDs in the public template.

### 4. Add the bot token and deploy

```sh
pnpm exec wrangler secret put BOT_TOKEN
pnpm deploy
```

Before deployment, set `BOT_USERNAME` in `wrangler.jsonc` to the exact username shown by BotFather. The upstream repository's CI resolves it from Telegram automatically; manual installations must set it themselves.

The `pnpm deploy` script applies pending D1 migrations and then deploys the Worker.

### 5. Register the Telegram webhook

Use the Worker URL printed by Wrangler:

```sh
WORKER_URL=https://<worker>.<subdomain>.workers.dev BOT_TOKEN=<your-token> pnpm set:webhook
```

This script registers the webhook at `/telegram` and configures Telegram command menus. Set `BOT_READ_ALL_GROUP_MESSAGES` in `wrangler.jsonc` to `true` to disable Telegram Privacy Mode and receive ordinary group messages, `false` to enable Privacy Mode, or leave it empty to preserve the current Telegram setting. Disabling Privacy Mode lets the bot receive more group messages, so enable it only with the group's knowledge. Pass the same value to `pnpm set:webhook` when registering the webhook.

The `/health` endpoint reports Worker liveness; `/ready` also checks that D1 is reachable.

## 💻 Local development

Copy the example environment file:

```sh
cp .dev.vars.example .dev.vars
```

Add your bot token to `.dev.vars`:

```env
BOT_TOKEN=your-telegram-bot-token
```

Then run:

```sh
pnpm install
pnpm db:migrate:local
pnpm dev
```

Run the project checks with:

```sh
pnpm check
pnpm test
pnpm db:validate
pnpm test:d1
pnpm build
```

Database migrations live in `drizzle/`. Use `pnpm db:migrate:prod` to apply pending production migrations. It does not delete or recreate the database.

## 🧱 Architecture

- One Cloudflare Worker using Telegram webhooks and grammY's `cloudflare-mod` adapter
- One Cloudflare D1 database as the source of persistent data
- Drizzle ORM with SQLite/D1
- TypeScript, Fluent, Wrangler, and pnpm
- GitHub Actions for validation and deployment of the upstream repository

Telegram user and group identifiers are stored as text to preserve their full numeric precision. When Telegram upgrades a basic group to a supergroup, the bot migrates votes, settings, media, and cooldown state to the new chat ID. Vote cooldown enforcement uses a conditional SQLite operation. The current architecture does not require KV or Durable Objects.

## 🔐 Security

- Store the bot token as a Worker Secret named `BOT_TOKEN`.
- Never commit `.dev.vars`, `.env`, Telegram tokens, or Cloudflare credentials.
- Webhook requests are verified with a secret derived from the bot token.
- Every installation should use its own resources and secrets.
- The `/health` endpoint only reports whether the Worker is responding.

## 📄 License

This project is released under the [MIT License](LICENSE). See the `LICENSE` file for the full text.

---

**Made with ☕ by [MHDLabs](https://github.com/MHDLabs)**

Keep it simple :)
