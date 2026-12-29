#!/bin/bash
# Mirror of uploaded files. Only files that are not in the mirror yet are copied.
# Nothing is ever removed from the mirror. -X keeps Supabase's file metadata.
set -e
SRC=/home/kave/supabase-project/volumes/storage/
DEST=/home/kave/backups/files/
mkdir -p "$DEST"
new=$(sudo rsync -aX --ignore-existing --out-format='%i %n' "$SRC" "$DEST" | grep -c '^>f' || true)
echo "$(date) files backup: $new new"
