# Rewind

Rewind helps you schedule revisions, organize them by category and get push
notifications. It includes an in-app assistant and an MCP server.

## Getting started

```bash
pnpm services:up   # Postgres on 5436, Dragonfly on 6381
pnpm db:migrate    # applies pending migrations in drizzle/
pnpm dev:all       # the app and the backup worker
```

Database, user and password are all `rewind` locally; see
[.env.example](.env.example). Open <http://localhost:3000>.

For something to look at, `pnpm db:seed:demo` adds demo categories, revisions
and cycle history to the `ADMIN_EMAIL` account (or `-- you@example.com`). See
[scripts/seed-demo.ts](scripts/seed-demo.ts) for `--reset`, `--reset-cycle` and
`--tz=`. Local development only.

## Coder workspace

Where Docker is not available, such as a Coder workspace, use `pnpm dev:coder`.
It runs the app and the backup worker in one terminal with the same restart on
source edits, against a Postgres and Dragonfly that are already running — the
workspace template starts them on 5436 and 6381, the ports
[.env.example](.env.example) expects. Before starting either process,
`pnpm dev:coder` initializes an empty local database and checks that signup
settings are readable. For an existing database, review pending migrations
and run `pnpm db:migrate` when needed.

To run this app beside another one in the same workspace, give it a free port
and point the auth URLs at it:

```bash
pnpm dev:coder -p 3001   # with BETTER_AUTH_URL=http://localhost:3001 in .env.local
```

## Deploy

[docker-compose.prod.yml](docker-compose.prod.yml) runs the whole stack from one
published image, `ghcr.io/amnifi/rewind`. The image holds no settings; your
address and everything else come from `.env`:

```bash
cp .env.production.example .env   # then fill it in; the comments explain each value
docker compose -f docker-compose.prod.yml up -d
```

Set `IMAGE_TAG` in `.env` to pin a version, or to `beta` for the next one. Add
`--build` to build the image from this repository instead, which other
processors than amd64 need.

The app listens on `127.0.0.1:3000`; put a reverse proxy with HTTPS in front of
it. Sign-in limits are counted per caller address, taken from the proxy's
`X-Forwarded-For`; behind Cloudflare, or more than one proxy, set
`CLIENT_IP_HEADER` or `TRUSTED_PROXIES` as
[.env.production.example](.env.production.example) describes. The app connects
to Postgres as `rewind_app`, a role that can only read and write rows. AI and
web search addresses people enter themselves must be public; list internal
ones, such as an Ollama server, in `INTERNAL_HOSTS`.

A Drizzle Gateway database console listens on `127.0.0.1:4983`. It has full
access to the database, so don't expose it to the internet.

One-time setup, before the first deploy:

1. Generate VAPID keys once and keep them: `pnpm dlx web-push generate-vapid-keys`.
   Changing them invalidates every device's push subscription.
2. Google: add the redirect URI `https://rewind.example.com/api/auth/callback/google`
   to the OAuth client, and `https://rewind.example.com/api/backup/google/callback`
   for Drive backups. Enable the Google Drive API in its project.
3. Cloudflare Turnstile: add `rewind.example.com` to the widget's domains.
4. Email: publish SPF, DKIM and DMARC records for the `EMAIL_FROM` domain.
5. Secrets: generate `BETTER_AUTH_SECRET`, `SECRETS_ENCRYPTION_KEY`,
   `POSTGRES_PASSWORD`, `DRAGONFLY_PASSWORD` and `DRIZZLE_GATEWAY_MASTERPASS`
   (see the comments in `.env.production.example`), and set `BETTER_AUTH_URL`,
   `STORAGE_S3_BUCKET` and the admin account.

## Upgrading from Notes sign-in

Before deploying, configure SMTP and set `BETTER_AUTH_URL` to the public Rewind
origin. Take a database backup and stop older app and worker versions before
migration `0005` removes the external note and document IDs and titles.
Revision text and Cycle data stay in place.

People who previously used Notes can choose **Set or reset your password** on
the login page and enter their existing email address, even with sign-up
closed. Each link works once for 30 minutes. Saving a password ends existing
sessions. Production requires SMTP for recovery. In development without SMTP,
the link appears in the server console.

## Verified accounts

Only verified people can use the app. Verification is Better Auth's
`emailVerified`: sign-up emails a link (set `SMTP_HOST`; without it the link is
logged to the server console), Google accounts arrive verified, and admins can
verify or unverify anyone from **Admin > Users** (unverifying signs them out
everywhere and stops their MCP and agent access). Users an admin creates, and
the seeded admin (`pnpm db:seed`), start verified. Migrations run
automatically on deploy (`rewind-migrate` in `docker-compose.prod.yml`), or
locally with `pnpm db:migrate`.

## Configure the in-app assistant

In **Settings → AI**, enter an OpenAI, Claude or OpenRouter key, or choose
**Add OpenAI-compatible provider** for each additional service. Give each
connection a name, API key and API root (for example, `https://example.com/v1`).
Use **Load models** or enter a model ID manually. Select a text model that
supports streaming and tool calling, optionally choose a vision model, then save.
Chats containing images anywhere in their history use the vision model when
configured. Otherwise they use the text model. A manual selection in the chat
picker overrides both defaults. If a selected key fails, check that connection
in Settings. The assistant will never retry with a different provider.

Add up to eight custom connections. The picker loads each provider separately,
with three concurrent requests per server process. Discovery results are cached
for five minutes. **Load models** refreshes a connection. If an endpoint omits
image capabilities, you can still enter a vision model ID manually.

OpenAI and compatible connections use `POST /chat/completions` with bearer
authentication. Discovery uses `GET /models`. Responses-only models are
unsupported. Admins can configure shared connections in **Admin → Server AI**.
The free-only option limits shared access to free OpenRouter models.

## Connect AI clients

Everything the in-app assistant can do (reminders, categories, trash,
spaces, backups, and web search when it's set up) is also available to
outside agents, through the same server functions and access checks
(`src/lib/workspace-tools.ts`).

- **MCP:** point an MCP client at `<BETTER_AUTH_URL>/api/mcp`. It signs in
  with OAuth (Client ID Metadata Documents, MCP 2026-07-28) and asks for
  `mcp:read`; writes step up to `mcp:write`. Every tool takes an optional
  `space` (see `list_spaces`).
- **API keys:** a client that can't run the OAuth flow sends a personal key
  from Settings > Account in the `x-api-key` header instead. A read-only key
  gets `mcp:read` alone, so write tools refuse it. Keys reach the MCP tools
  only, never the account endpoints.
- **Agent Auth:** agents discover `/.well-known/agent-configuration`, register
  with their own key and ask for capabilities (the same tools). The user
  approves on `/device/capabilities` with the code the agent shows.

Apps and agents are listed, and can be disconnected, in Settings > Account >
Apps and agents; keys sit under API keys on the same page. Apply the `agent_*` tables with `pnpm db:migrate`.

## Releases

Every pull request runs [CI](.github/workflows/ci.yml). Merging one runs the
[Release](.github/workflows/release.yml) workflow, unless only documentation
changed:

| Branch | Release | Image tags |
| --- | --- | --- |
| `main` | `vX.Y.Z`, production | `X.Y.Z`, `latest` |
| `development` | `vX.Y.Z-beta.N`, a pre-release | `X.Y.Z-beta.N`, `beta` |

It runs the checks, pushes `ghcr.io/<owner>/rewind`, tags the commit and, when
deploying is on, calls the host's deploy webhook. A `feat:` commit raises the
minor version, anything else the patch. Once a version has betas, the next
release from `main` finishes that version. For a major version, run the
workflow by hand and choose it.

Images are signed with the workflow and branch that built them. To check that
one is a production release before running it:

```sh
gh attestation verify oci://ghcr.io/amnifi/rewind:latest --repo amnifi/rewind \
  --signer-workflow amnifi/rewind/.github/workflows/release.yml --source-ref refs/heads/main
```

The image is for linux/amd64 and holds no settings. Deploying is off unless you
set these in the repository settings:

| Name | Kind | Value |
| --- | --- | --- |
| `DEPLOY`, `DEPLOY_BETA` | variables | `true` to deploy after a release, or after a beta |
| `DEPLOY_WEBHOOK_URL` | secret of the `production` and `beta` environments | the webhook to call |

## Security

See [SECURITY.md](SECURITY.md) to report a vulnerability. Third-party source in
this repository is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

Copyright (C) 2026 Venkadachalam Kaliyappan. Licensed under the
[GNU Affero General Public License v3.0 only](LICENSE). If you run a modified
version for other people over a network, you must offer them its source.
Third-party source keeps its own licence.

The licence does not cover the Amnifi name and logos: use your own for a
modified version you distribute or host.
