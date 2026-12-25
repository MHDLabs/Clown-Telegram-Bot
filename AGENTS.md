# Ponytail — Clown Counter

Ponytail Full Mode. Read the complete flow, callers, current tests, and current Telegram Serverless docs before changing behavior.

## Smallest complete change
- Preserve every feature listed in README.md. Simplify implementation, not user-visible behavior.
- Runtime code is plain JavaScript under `tgcloud/`. Use only the Telegram SDK and JavaScript built-ins.
- Prefer the platform SDK over wrappers and dependencies. No npm package imports in deployed modules.
- Telegram handlers and tasks are flat; only `tgcloud/lib/` may have subdirectories.
- Keep Telegram IDs as text. Do not declare foreign keys.
- BotFather Privacy Mode is configured in BotFather, not through the Bot API.
- Keep migrations additive. Never rename or drop a column in automatic deployment.
- Keep the verified backup gate ahead of every code or schema deployment. If backup creation or remote SHA-256 verification fails, stop.
- Never expose tokens, message contents, or user identifiers in logs.
- New non-trivial logic, data writes, concurrency handling, and security checks need a focused test.
- Use Node.js 24 in GitHub Actions. Do not run project tests on the user's computer.
- Production deployment runs only from `main`; feature-branch pushes run checks only.
- Do not create a PR, merge, deploy the production bot, or change secrets unless the user separately asks.

## Report
Say what changed, what CI actually ran, what did not run, and the risks that remain.
