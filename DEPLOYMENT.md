# MAPIVU VPS deployment

This configuration is for one MAPIVU application container on one VPS. It uses
the existing Traefik `web` network and `lets` ACME resolver. Do not start it
until the production domain, credentials, backups, and administrator bootstrap
have been reviewed.

## Before the first deploy

1. Confirm that both `@` and `www` A records resolve to `179.67.211.81`.
   Preserve unrelated MX and TXT records. Remove an AAAA record unless IPv6
   is configured on the VPS and Traefik.
2. Push the reviewed repository and pull it into `/srv/projects/mapivu`.
   Do not copy the local SQLite database, uploads, test accounts, or
   `.env.local` into production.
3. In the project directory, create a private `.env.production` from
   `deployment.example.env`. The canonical hostname is `www.mapivu.com`;
   `mapivu.com` redirects to it over HTTPS. Generate a unique
   production `BETTER_AUTH_SECRET`, for example with `openssl rand -hex 48`.
   Set `GOOGLE_MAP_TILES_API_KEY` to a separate key restricted to Map Tiles API
   and the VPS IP. Set `GOOGLE_PLACES_API_KEY` to a key restricted to Places
   API (New), Geocoding API, and the VPS IP. Remove the obsolete
   `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` line. Keep the file mode at `600`.
   Set a Google Cloud daily quota for Map Tiles API to limit spending.
4. Create `/srv/projects/mapivu/data` on the VPS's local disk, owned by UID
   and GID 1000 (the image's `node` user), with mode `750`. This bind mount
   holds both `mapviu.sqlite` and `uploads/`. Do not use a network filesystem
   for SQLite WAL mode.
5. Establish automated off-server backups of both the SQLite database and the
   entire uploads directory. The `backup:snapshot` command uses SQLite's
   online backup mechanism and verifies the database copy. Transfer that copy
   together with `data/uploads/` to encrypted storage outside the VPS, then
   test a restore before opening registration. A local snapshot alone is not
   a backup against VPS loss.
6. Prepare a production administrator account with the one-time interactive
   `bootstrap:admin` command below. The existing `seed:admin` and
   `seed:test-accounts` commands are local-only and must not run in production.

## Deploy after the prerequisites

Run these commands from `/srv/projects/mapivu`:

```bash
docker compose --env-file .env.production -f compose.prod.yaml config --quiet
docker compose --env-file .env.production -f compose.prod.yaml build
docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps --label traefik.enable=false mapivu sh -c 'npm run db:migrate && npm run bootstrap:admin'
docker compose --env-file .env.production -f compose.prod.yaml up -d
docker compose --env-file .env.production -f compose.prod.yaml ps
```

Run the bootstrap command from an interactive terminal on the VPS. Enter the
admin email when prompted, then store the generated password in a password
manager. The command refuses to run when an administrator already exists.
The one-off bootstrap container is not routed by Traefik. The app container
also applies database migrations before starting Next.js.
The full parcel map, parcel data, and Google tile proxy require sign-in.
Client share links remain public until their own expiry and show only the
authorized property pin and selected parcel on Esri imagery.
Traefik routes the configured hostname over HTTPS to container port 3000.
No app port is published directly on the VPS.

## Verify before public use

1. Confirm both hostnames resolve to the VPS, `https://www.mapivu.com/sign-in`
   has a valid certificate and loads in Arabic and English, and
   `https://mapivu.com/` redirects to `https://www.mapivu.com/`.
2. Sign in with a non-test production account and verify broker approval and
   access. Check Google satellite tiles and search with the production keys.
3. Upload a listing photo, a private document, and a broker profile photo.
   Confirm they display or download only to authorized users.
4. Restart the app container and confirm the same files and listings remain.
   Verify a client share link still displays its authorized image.
5. Confirm the off-server backup contains the database and uploaded files, and
   perform a restore test in an isolated environment.

Both Google keys are server-side environment variables. Never put either key
or the authentication secret in a build argument or `NEXT_PUBLIC_` variable.

## Backup snapshot

From `/srv/projects/mapivu`, create a unique local staging snapshot:

```bash
docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps --label traefik.enable=false mapivu npm run backup:snapshot -- /data/backup-staging/$(date -u +%Y%m%dT%H%M%SZ).sqlite
```

The host sees the snapshot under `data/backup-staging/`. The off-server job
must transfer a verified snapshot and `data/uploads/` in the same backup run.
Keep the staging copy until the remote backup succeeds. Restore to an isolated
directory and check the database integrity, an uploaded image, and a private
document before considering backups operational. Do not copy the live SQLite
file or its WAL files directly while the application is running.

## Temporary VPS-only backups

For private testing, `scripts/backup-local.sh` snapshots SQLite online and
archives uploads daily under `/srv/backups/mapivu`. Each completed backup has
`database.sqlite`, `uploads.tar.gz`, and `SHA256SUMS`. The job keeps 14 days
of completed backups; the directory is root-only and is outside the app's bind
mount. Install the systemd units from `deployment/` and run the service once
to verify it before enabling the timer. Check `systemctl status
mapivu-local-backup.timer` and `journalctl -u mapivu-local-backup.service`.

This is not off-server protection. VPS loss, disk failure, or root compromise
could destroy both the app and these copies. Add encrypted off-server backups
and test a full restore before inviting external users.
