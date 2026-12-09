#!/usr/bin/env bash
set -Eeuo pipefail

umask 077
project=/srv/projects/mapivu
data="$project/data"
backup_root=/srv/backups/mapivu
mkdir -p "$backup_root"
chmod 700 "$backup_root"

exec 9>"$backup_root/.lock"
flock -n 9 || { echo "A MAPIVU backup is already running." >&2; exit 1; }

stamp=$(date -u +%Y%m%dT%H%M%SZ)
staged_db="$data/backup-staging/$stamp.sqlite"
partial="$backup_root/.partial-$stamp"
destination="$backup_root/$stamp"
if [ -e "$destination" ]; then
  echo "Backup already exists for $stamp." >&2
  exit 1
fi
mkdir -m 700 "$partial"

cleanup() {
  rm -f -- "$staged_db"
  if [ -d "$partial" ]; then rm -rf -- "$partial"; fi
}
trap cleanup EXIT

cd "$project"
docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps \
  --label traefik.enable=false mapivu npm run backup:snapshot -- "/data/backup-staging/$stamp.sqlite"
cp -- "$staged_db" "$partial/database.sqlite"

if [ -d "$data/uploads" ]; then
  tar -C "$data" -czf "$partial/uploads.tar.gz" uploads
else
  tar -czf "$partial/uploads.tar.gz" -T /dev/null
fi

python3 - "$partial/database.sqlite" <<'PY'
import sqlite3
import sys

connection = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
try:
    result = connection.execute("PRAGMA integrity_check").fetchone()[0]
    if result != "ok":
        raise SystemExit(f"Backup failed SQLite integrity check: {result}")
finally:
    connection.close()
PY
tar -tzf "$partial/uploads.tar.gz" >/dev/null
(cd "$partial" && sha256sum database.sqlite uploads.tar.gz > SHA256SUMS)
mv -- "$partial" "$destination"

find "$backup_root" -mindepth 1 -maxdepth 1 -type d \
  -regextype posix-extended -regex "$backup_root/[0-9]{8}T[0-9]{6}Z" \
  -mtime +13 -exec rm -rf -- {} +

printf 'Verified local backup: %s\n' "$destination"
