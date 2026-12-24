# Self-hosted WOLF deployment

This workflow deploys a separate MASTER YOUSEF WOLF Worker into the Cloudflare account configured by the repository owner. It does not use the maintainer's account ID, KV namespace, Durable Object namespace, or production Worker.

## Required GitHub configuration

In GitHub, open **Settings → Environments → production** (create the environment if it does not exist). You can also use a repository-level Actions secret.

- Add secret `CLOUDFLARE_API_TOKEN`.
- When starting the workflow, enter the 32-character Cloudflare Account ID in the `cloudflare_account_id` input.

The workflow explicitly uses the `production` environment so an existing environment-scoped Cloudflare token can be used. The entered account ID must belong to the same account as that token; it is not a secret.

The token must be scoped to the selected account and have:
- Account / D1 / Read
- Account / D1 / Edit
- Account / Workers Scripts / Edit

The workflow checks the token with `/user/tokens/verify`, then checks D1 access and Workers Scripts access on the entered account before it creates or changes any resource. If a check fails, the log shows the HTTP status, the Cloudflare API message and the missing permission. The token value is never printed. The old wrong account ID `90b167a62cd32cbadc577515649e328d` is rejected.

Do not paste tokens into source code, issues, pull requests, or chat. Use a token created for this account only.

## Run

1. Open **Actions → Deploy MASTER YOUSEF WOLF to your own Cloudflare account**.
2. Select the repository's default branch.
3. Set `confirm_deploy` to `yes` and run the workflow.
4. Read the workflow summary/log for the generated `workers.dev` URL.

The workflow creates or reuses a D1 database named `master-yousef-wolf` in the selected account, applies `migrations/wolf` and confirms that the `users` and `settings` tables exist, creates a temporary account-specific Wrangler config, deploys the independent Worker named `master-yousef-wolf-selfhosted` from `wolf-self-hosted-worker.js`, and checks the live root, `/panel`, `/api/session`, manifest, icon and service worker. If more than one D1 database has the name `master-yousef-wolf`, the workflow stops instead of guessing.

## Admin password

The migration `migrations/wolf/0002_admin_password.sql` sets the permanent default admin password to `ADMIN_tanel9990` (stored as a SHA-256 hash in `settings.panel_password`). The setup screen is skipped after this migration. The login page and dashboard use the MASTER YOUSEF WOLF dark-gold theme from `branding/wolf-self-hosted-theme.js`, injected by `wolf-self-hosted-worker.js`.

## Important boundaries

- The Worker name is `master-yousef-wolf-selfhosted`, not `master-yousef-wolf`, so it never replaces an existing production Worker or its Durable Objects (`LiveCounter`).
- This workflow uses the independent WOLF runtime and its D1 schema. It does not import the older production panel's KV users or Durable Object state.
- It does not change `wrangler.toml`, the existing production Worker, or the existing production KV namespace.
- The deployment check verifies public page availability and visible identity only. It does **not** certify administrator login, signup, subscriptions, QR generation, traffic accounting, or V2RayNG connectivity. Those need separate live tests.
- The GitHub secret must be configured by each repository owner. No maintainer credential is shared.
- Re-running the workflow reuses the named D1 database; it does not delete it.
- A custom domain, Telegram bot, and optional session Durable Object are not configured by this initial installer.
