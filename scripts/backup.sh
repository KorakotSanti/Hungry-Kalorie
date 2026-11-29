#!/bin/sh
# Dumps the database to ./backups/hungrykalorie-YYYY-MM-DD.sql.gz and keeps the last 30.
# Run from the project folder. Schedule daily with cron, e.g.:
#   15 3 * * * cd /path/to/hungry-kalorie && ./scripts/backup.sh >> backups/backup.log 2>&1
set -e
mkdir -p backups
docker compose exec -T db pg_dump -U hungrykalorie hungrykalorie | gzip > "backups/hungrykalorie-$(date +%F).sql.gz"
ls -1t backups/hungrykalorie-*.sql.gz | tail -n +31 | xargs -r rm --
echo "$(date) backup ok"
