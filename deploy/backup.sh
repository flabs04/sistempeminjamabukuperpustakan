#!/bin/sh
# Backs up the database and uploads, then proves the dump can be read.
# Run it daily from the project folder on the server, for example with cron:
#   15 2 * * * cd /srv/perpustakaan && ./deploy/backup.sh /srv/backup >> /var/log/perpus-backup.log 2>&1
# Copy the folder off this server as well: a backup on the same disk dies with it.
set -eu

dir=${1:?usage: deploy/backup.sh <folder> [days to keep]}
keep=${2:-30}
stamp=$(date +%Y%m%d-%H%M%S)
umask 077
mkdir -p "$dir"

docker compose exec -T postgres pg_dump -U perpus -d perpus --format=custom > "$dir/db-$stamp.dump.part"
docker compose exec -T postgres pg_restore --list < "$dir/db-$stamp.dump.part" > /dev/null
mv "$dir/db-$stamp.dump.part" "$dir/db-$stamp.dump"

docker compose exec -T web tar -C /app/storage -czf - . > "$dir/files-$stamp.tar.gz.part"
gzip -t "$dir/files-$stamp.tar.gz.part"
mv "$dir/files-$stamp.tar.gz.part" "$dir/files-$stamp.tar.gz"

# Only after both succeeded, so a failing backup never deletes the good ones.
find "$dir" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'files-*.tar.gz' \) -mtime "+$keep" -delete
echo "Backup $stamp done."
