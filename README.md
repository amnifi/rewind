# Rewind

Reminders, called revisions in the app: due times, repeats, categories, push
notifications, an in-app assistant and an MCP server. Rewind is the reminders
half of Notes, with its own database. A
reminder can link to a note or doc kept in Notes.

## Getting started

```bash
pnpm services:up   # Postgres on 5436, Dragonfly on 6381
pnpm db:migrate    # applies the single baseline migration, drizzle/0000_*.sql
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
[.env.example](.env.example) expects.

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
5. Notes: register `https://rewind.example.com/api/auth/callback/notes` as a
   redirect URI on Rewind's client in Notes, then set `NOTES_URL`,
   `NOTES_CLIENT_ID` and `NOTES_CLIENT_SECRET`.
6. Secrets: generate `BETTER_AUTH_SECRET`, `SECRETS_ENCRYPTION_KEY`,
   `POSTGRES_PASSWORD`, `DRAGONFLY_PASSWORD` and `DRIZZLE_GATEWAY_MASTERPASS`
   (see the comments in `.env.production.example`), and set `BETTER_AUTH_URL`,
   `STORAGE_S3_BUCKET` and the admin account.

### Import from Notes

A one-time, re-runnable copy of every Notes user, their organizations and
reminders into Rewind (`scripts/import-from-notes.ts`). Run it in a
maintenance window: nobody edits reminders in Notes from the dry run until
Rewind opens.

1. Keep Rewind's sign-up closed (`app_settings.signup_enabled` false); the
   import refuses to run otherwise.
2. If the seeded Rewind admin has the same email as the Notes admin but holds
   no reminders, delete that user in Rewind (the import refuses an email that
   exists under another id), then drop `ADMIN_PASSWORD` so the seed does not
   recreate it.
3. On Notes' database create a read-only role `rewind_import` (CONNECT, USAGE
   on `public`, SELECT on all tables) and temporarily put `notes-postgres`
   on a Docker network Rewind can reach.
4. In the `rewind-web` container terminal set `NOTES_DATABASE_URL` (the
   read-only role), `NOTES_SECRETS_ENCRYPTION_KEY`, `NOTES_STORAGE_S3_BUCKET`,
   `NOTES_STORAGE_S3_ACCESS_KEY_ID` and `NOTES_STORAGE_S3_SECRET_ACCESS_KEY`
   (optional `NOTES_STORAGE_S3_ENDPOINT` / `_REGION`, defaulting to Rewind's
   `STORAGE_S3_*`).
5. Dry run, read the counts, then apply:

   ```sh
   ./node_modules/.bin/tsx scripts/import-from-notes.ts --dry-run
   ./node_modules/.bin/tsx scripts/import-from-notes.ts --apply
   ```

   Exit 0 is done, 2 is refused (reasons printed), 1 is any other error. A
   re-run inserts nothing and reports every row as skipped; on a first import
   every table except `app_settings` should show skipped 0, so stop and
   investigate if the script warns about skipped rows. `--apply` also
   copies avatar objects between the buckets; a missing source object sets
   that user's image to null and is listed.
6. Reopen sign-up, then undo the access: drop the `rewind_import` role and
   detach `notes-postgres` from the shared network.

## Verified accounts

Only verified people can use the app. Verification is Better Auth's
`emailVerified`: sign-up emails a link (set `SMTP_HOST`; without it the link is
logged to the server console), Google accounts arrive verified, and admins can
verify or unverify anyone from **Admin > Users** (unverifying signs them out
everywhere and stops their MCP and agent access). Users an admin creates, and
the seeded admin (`pnpm db:seed`), start verified. Migrations run
automatically on deploy (`rewind-migrate` in `docker-compose.prod.yml`), or
locally with `pnpm db:migrate`.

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
