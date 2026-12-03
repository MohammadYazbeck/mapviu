# MAPIVU VPS deployment

This configuration is for one MAPIVU application container on one VPS. It uses
the existing Traefik `web` network and `lets` ACME resolver. Do not start it
until the production domain, credentials, backups, and administrator bootstrap
have been reviewed.

## Before the first deploy

1. In the domain's authoritative DNS, replace the Namecheap parking records:
   set both `@` and `www` A records to `179.67.211.81`. Currently `@` points
   to `192.64.119.173` and `www` is a CNAME to
   `parkingpage.namecheap.com`. Preserve unrelated MX and TXT records.
   Remove an AAAA record unless IPv6 is configured on the VPS and Traefik.
2. Push the reviewed repository to a private Git remote and clone it into
   `/srv/projects/mapivu`. Do not copy the local SQLite database, uploads,
   test accounts, or `.env.local` into production.
3. In the project directory, create a private `.env.production` from
   `deployment.example.env`. The canonical hostname is `www.mapivu.com`;
   `mapivu.com` redirects to it over HTTPS. Generate a unique
   production `BETTER_AUTH_SECRET`, for example with `openssl rand -hex 48`.
   Set the Google browser and server API keys with restrictions for the
   production domain and VPS IP respectively. Keep the file mode at `600`.
4. Create `/srv/projects/mapivu/data` on the VPS's local disk, owned by UID
   and GID 1000 (the image's `node` user), with mode `750`. This bind mount
   holds both `mapviu.sqlite` and `uploads/`. Do not use a network filesystem
   for SQLite WAL mode.
5. Establish automated off-server backups of both the SQLite database and the
   entire uploads directory. Back up the live database using SQLite's online
   backup mechanism, and test a restore before opening registration.
6. Prepare a production administrator account. The existing `seed:admin` and
   `seed:test-accounts` commands are local-only and must not run in production.

## Deploy after the prerequisites

Run these commands from `/srv/projects/mapivu`:

```bash
docker compose --env-file .env.production -f compose.prod.yaml config --quiet
docker compose --env-file .env.production -f compose.prod.yaml up -d --build
docker compose --env-file .env.production -f compose.prod.yaml ps
```

The container applies database migrations before starting Next.js. Traefik
routes the configured hostname over HTTPS to container port 3000. No app port
is published directly on the VPS.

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

The Google browser key is embedded during `docker build` because it is a
`NEXT_PUBLIC_` variable. Changing it requires rebuilding the image. Never put
the server-only Places key or authentication secret in a build argument.
