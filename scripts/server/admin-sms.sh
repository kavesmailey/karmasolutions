#!/bin/bash
# Sends SMS messages from the database queue. Runs every minute from /etc/cron.d/karma-admin-sms.
#  1. Admin alert: when suppliers wait for review (the database decides when it is due).
#  2. Supplier messages: received / approved / revision / rejected / inactive (only when KAVENEGAR_VENDOR_SMS=1).

ENV=/home/kave/app/.env.production
LOG=/home/kave/admin-sms.log

exec 9>/var/lock/karma-admin-sms.lock
flock -n 9 || exit 0

get() { grep "^$1=" "$ENV" | head -1 | cut -d= -f2- | tr -d '\r" '; }
KEY=$(get KAVENEGAR_API_KEY)
[ -n "$KEY" ] || exit 0

DB="docker exec -i supabase-db psql -U postgres -d postgres -tA"

# Sends one template message. Prints the numeric status from Kavenegar (200 = sent), or 0 if no answer.
send() {
  local receptor=$1 token=$2 template=$3 resp status
  resp=$(curl -s -m 15 "https://api.kavenegar.com/v1/$KEY/verify/lookup.json" \
    --data-urlencode "receptor=$receptor" --data-urlencode "token=$token" --data-urlencode "template=$template")
  status=$(echo "$resp" | tr -d '\n' | grep -oE '"status"[[:space:]]*:[[:space:]]*[0-9]+' | head -1 | tr -dc '0-9')
  echo "$(date -u +%FT%TZ) $receptor $template token=$token status=${status:-none}" >> "$LOG"
  echo "${status:-0}"
}

# 1. Admin alert
ADMIN_TEMPLATE=$(get KAVENEGAR_ADMIN_TEMPLATE)
PHONES=$(get ADMIN_ALERT_PHONES)
if [ -n "$ADMIN_TEMPLATE" ] && [ -n "$PHONES" ]; then
  N=$($DB -c "select public.admin_sms_due()" </dev/null 2>>"$LOG")
  case "$N" in
    ''|*[!0-9]*) N=0 ;;
  esac
  if [ "$N" -gt 0 ]; then
    SENT=0
    for P in ${PHONES//,/ }; do
      [ "$(send "$P" "$N" "$ADMIN_TEMPLATE")" = 200 ] && SENT=1
    done
    if [ "$SENT" = 1 ]; then
      $DB -c "select public.admin_sms_mark_sent()" </dev/null >/dev/null 2>>"$LOG"
    fi
  fi
fi

# 2. Supplier messages
if [ "$(get KAVENEGAR_VENDOR_SMS)" = 1 ]; then
  ROWS=$($DB -F'|' -c "select * from public.sms_outbox_next()" </dev/null 2>>"$LOG")
  while IFS='|' read -r ID PHONE KIND TOKEN; do
    [ -n "$ID" ] || continue
    case "$KIND" in
      received) T=$(get KAVENEGAR_TPL_RECEIVED); T=${T:-vendorreceived} ;;
      approved) T=$(get KAVENEGAR_TPL_APPROVED); T=${T:-vendorapproved} ;;
      revision) T=$(get KAVENEGAR_TPL_REVISION); T=${T:-vendorrevision} ;;
      rejected) T=$(get KAVENEGAR_TPL_REJECTED); T=${T:-vendorrejected} ;;
      inactive) T=$(get KAVENEGAR_TPL_INACTIVE); T=${T:-vendorinactive} ;;
      *) T= ;;
    esac
    if [[ ! $ID =~ ^[0-9]+$ ]]; then
      continue
    fi
    if [[ ! $PHONE =~ ^09[0-9]{9}$ ]] || [[ ! $TOKEN =~ ^VND[0-9]+$ ]] || [ -z "$T" ]; then
      $DB -c "select public.sms_outbox_done($ID, false, 'invalid row')" </dev/null >/dev/null 2>>"$LOG"
      continue
    fi
    S=$(send "$PHONE" "$TOKEN" "$T")
    if [ "$S" = 200 ]; then
      $DB -c "select public.sms_outbox_done($ID, true)" </dev/null >/dev/null 2>>"$LOG"
    else
      $DB -c "select public.sms_outbox_done($ID, false, 'kavenegar status $S')" </dev/null >/dev/null 2>>"$LOG"
    fi
  done <<< "$ROWS"
fi
