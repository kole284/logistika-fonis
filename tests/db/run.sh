#!/usr/bin/env bash
# Pušta migracije na PRIVREMENU lokalnu bazu (Postgres 16) i proverava:
# 1) da migracije prolaze, 2) da testovi prolaze, 3) da se public i auth šema NISU promenile.
# Upotreba: tests/db/run.sh <psql konekcija na praznu bazu>, npr. "-h /tmp -p 55432 -U postgres"
set -euo pipefail
CONN="$1"
DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$DIR/../.."
DB="logistika_test_$$"

psql $CONN -q -d postgres -c "create database $DB" >/dev/null
trap 'psql $CONN -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT

psql $CONN -q -d "$DB" -v ON_ERROR_STOP=1 -f "$DIR/supabase-stub.sql" >/dev/null
before="$(pg_dump $CONN -d "$DB" --schema=public --schema=auth | grep -v -E "^\\\\(un)?restrict ")"

for f in "$ROOT"/docs/migrations/*.sql; do
  psql $CONN -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" >/dev/null
  echo "migracija OK: $(basename "$f")"
done

after="$(pg_dump $CONN -d "$DB" --schema=public --schema=auth | grep -v -E "^\\\\(un)?restrict ")"
if [ "$before" != "$after" ]; then
  echo "GREŠKA: migracije su promenile public ili auth šemu"
  diff <(echo "$before") <(echo "$after") || true
  exit 1
fi
echo "public i auth šema: nepromenjene"

for t in "$DIR"/0*_test.sql; do
  psql $CONN -q -d "$DB" -v ON_ERROR_STOP=1 -o /dev/null -f "$t" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
done
