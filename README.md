# 🤡 Clown Counter Bot

A Persian/English Telegram group bot for playful clown voting, group statistics, custom GIF/sticker triggers, and lightweight group moderation.

> [!NOTE]
> Scores and labels are for entertainment only. Do not use the bot to harass, shame, or target group members.

## Features

- Reply-based `/clown` and `/unclown` votes, plus text and emoji triggers (`🤡`, `clown`, `دلقک`, `😇`, `unclown`, `angel`, `ستون`, and `آدم عاقل`).
- Per-group, per-voter cooldowns. Repeated positive cooldown attempts can temporarily restrict a member in a supergroup when the bot has the required moderation permission.
- `/stats` and `/state`: paginated group leaderboard, including negative net scores and period totals.
- `/mystats`: a member's current-period positive, negative, and net score.
- `/clowngifs` and `/clownstickers`: send configured media.
- `/trigger` and `/triggers`: configure, preview, remove, or clear custom GIFs and stickers. Up to three items per media type and action.
- `/setcooldown` (0–60 minutes) and `/resetstats` (starts a new statistics period without deleting historical votes).
- Interactive bilingual `/help` and `/language` panels.
- Basic-group to supergroup migration that carries votes, settings, cooldowns, and media across.
- A global `/admin` panel for groups, known users, and scores.
- Telegram Serverless JavaScript handlers, SQLite-backed storage, update deduplication, and Rich Messages.

## Commands

| Command | Where | Purpose |
| --- | --- | --- |
| `/start` | Private chat | Start the bot |
| `/help` | Private or group | Open the interactive help |
| `/language` | Private chat | Choose Persian or English |
| `/clown` | Group, as a reply | Add a point to the replied member |
| `/unclown` | Group, as a reply | Remove a point from the replied member |
| `/stats`, `/state` | Group | Show statistics and leaderboard |
| `/mystats` | Group | Show your own or the replied member's statistics |
| `/clowngifs` | Group | Send configured clown GIFs |
| `/clownstickers` | Group | Send configured clown stickers |
| `/trigger` | Group admin, as a reply | Configure a GIF, animation, or sticker |
| `/triggers` | Group admin | List, remove, or clear configured media |
| `/setcooldown <minutes>` | Group admin | Set cooldown from 0 to 60 minutes |
| `/resetstats` | Group admin | Start a new statistics period |
| `/admin` | Private, global admin only | Open global bot administration |

Voting requires a reply to a member message. Self-votes, bot targets, and messages without a sender are rejected.

## Administration

Set `GLOBAL_ADMIN_IDS` to comma-separated numeric Telegram user IDs.

Global admins can open the private `/admin` panel and also have permission to use group administration commands. Telegram group owners and administrators retain their native group permissions. There is one administrator allowlist; no separate group-admin ID list is used.

The global admin panel shows:

- Total groups recorded and groups currently marked active.
- Known group-user records and total votes.
- Each group's status, last recorded activity, known users, and vote count.
- A paginated per-group user list with positive, negative, and net scores.

**Telegram does not provide bots with a complete roster of silent group members.** The panel lists users observed through messages, votes, or membership updates delivered to the bot. It does not claim to show every person in a group.

## Architecture

- **Runtime:** Telegram Serverless (plain JavaScript modules under `tgcloud/`).
- **Runtime database:** Telegram Serverless built-in SQLite database.
- **External backups:** Turso/libSQL. Backup snapshots are encrypted with AES-GCM before leaving Telegram Serverless, stored in chunks, read back, authenticated, and verified with SHA-256.
- **CI/CD:** GitHub Actions with Node.js 24.
- **Runtime dependencies:** Telegram SDK and JavaScript built-ins only. The CLI is a development dependency, not a runtime dependency.

Telegram IDs are stored as text wherever they are not native update sequence numbers, preserving their full precision. The database uses no foreign keys.

### Backup behavior

Before a production schema migration and again before publishing updated handlers, CI:

1. Exports all known application tables from Telegram's database.
2. Encrypts the snapshot with AES-GCM. The encryption key stays in Telegram Serverless KV.
3. Uploads the encrypted snapshot to Turso in chunks.
4. Reads the uploaded chunks back, authenticates/decrypts them, and checks the plaintext SHA-256.
5. Marks the backup complete only after verification.

A failed export, upload, authentication, or hash check stops deployment. The newest 20 completed snapshots are retained. The current implementation has a 12 MiB plaintext snapshot limit; larger snapshots intentionally block deployment rather than silently produce a partial backup. A streaming exporter is required before raising that limit.

The restore workflow is manual, requires the backup ID and the exact confirmation `RESTORE_BACKUP`, backs up the current database first, and verifies a new backup after restore. Restore is destructive and is not one atomic SQLite transaction; a runtime failure during a multi-batch restore could leave a partial restore. The pre-restore backup is the recovery point. Use it only deliberately.

## Initial setup

### 1. Enable Telegram Serverless

1. Open the bot in [@BotFather](https://t.me/BotFather).
2. Enable **Serverless** for the bot.
3. Copy the **Serverless CLI access token**. This is the `TGCLOUD_TOKEN`.

### 2. Create the external backup database

Create a Turso database and an authentication token in the Turso dashboard. Keep its database URL and token private.

### 3. Add GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions → Secrets** and add:

| Secret | Required | Purpose |
| --- | --- | --- |
| `TGCLOUD_TOKEN` | Yes | Telegram Serverless CLI access token |
| `TURSO_DATABASE_URL` | Yes | External Turso database URL |
| `TURSO_AUTH_TOKEN` | Yes | Turso database auth token |
| `GLOBAL_ADMIN_IDS` | Yes | Comma-separated global admin Telegram IDs |

Do not put tokens in repository files or commit them.

### 4. Configure the bot

Run **Actions → Configure Telegram Serverless Bot → Run workflow**.

This runs the configuration task against the chosen Telegram bot. It validates the global admin IDs, creates the Turso backup tables, creates the private AES-GCM backup key in Telegram KV if one does not exist, stores the configuration in KV, and registers the command menus. It does not change the Telegram webhook.

### 5. Enable automatic production deployment

In **Settings → Secrets and variables → Actions → Variables**, add:

`TELEGRAM_SERVERLESS_ENABLED=true`

Pushes to `main` run validation and tests, a verified backup before schema migration, schema synchronization, safe migration checks, a second verified backup, and full module deployment. The webhook is synchronized and verified in a separate dependent job. Rate-limit responses are retried up to five times while honoring Telegram's `retry after` interval.

Feature-branch pushes run validation and tests only. They do not deploy the production bot.

## GitHub Actions workflows

| Workflow | Trigger | Effect |
| --- | --- | --- |
| CI and Telegram Serverless Deploy | Push / pull request | Node 24 validation and tests; production deployment is main-only and requires the repository variable |
| Configure Telegram Serverless Bot | Manual | Stores global admin configuration, initializes Turso, and creates the backup key |
| Restore Telegram Serverless database backup | Manual + backup ID + typed confirmation | Backs up current data, restores the selected encrypted backup, then verifies a new backup |

## Privacy Mode and group membership

Telegram controls whether ordinary group messages reach the bot. To react to plain text, emoji, or arbitrary media messages, configure **Group Privacy** in BotFather as appropriate and make the bot a group administrator when needed. This cannot be switched by the Bot API or by the CI workflow.

The `chat_member` update handler records membership changes only when Telegram delivers those updates; the bot must have the appropriate administrator status. No chat message text is archived. The bot stores user/group identifiers, display names, votes, timestamps, group settings, media file IDs, language preferences, cooldown attempts, and update-deduplication records.

## Development and checks

The runtime code is plain JavaScript. Automated checks run in GitHub Actions with Node.js 24:

- `npm run build`: checks JavaScript syntax, runtime import boundaries, and the flat handler/task layout.
- `npm test`: runs focused Node.js tests.
- `npm run check`: runs both.

The user's local machine is not used by the project workflows. Do not run deployment or restore commands from an untrusted machine.

## License

MIT. See [LICENSE](LICENSE).

---

**Made with ☕ by [MHDLabs](https://github.com/MHDLabs)**

Keep it simple :)
