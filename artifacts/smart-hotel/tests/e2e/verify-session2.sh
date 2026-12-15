#!/usr/bin/env bash
# Read-only verification for the stay-lifecycle follow-up run (room id 19 = ECTMP1).
# Requires DATABASE_URL in the environment. Prints no usage codes, QR tokens, or cookie values.
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL}"
q() { psql "$DATABASE_URL" -At -c "$1"; }

echo "## orders 49/50"
q "select id, order_number, order_type, approval_status, payment_status, total_amount from orders where id in (49,50) order by id;"

echo "## cart order items (50)"
q "select oi.service_name_snapshot, oi.unit_price, oi.quantity, oi.subtotal from order_items oi join orders o on o.id=oi.order_id where o.order_number='SH-MXCWUO2U-2332' order by oi.id;"

echo "## stay 15 (room 19)"
q "select id, status, expected_checkout_at, actual_checkout_at from stays where id=15;"

echo "## room 19 (no secret columns)"
q "select id, room_number, room_status, is_active from rooms where id=19;"

echo "## audit (recorded session window, UTC)"
q "select id, action, created_at from audit_logs where created_at >= '2026-12-07T06:40:00Z' and created_at < '2026-12-07T06:54:00Z' order by id;"

echo "## screenshot byte-identity (optional, local test capture files)"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
D="$ROOT/attached_assets/testing_screenshot"
if [[ -d "$D" ]]; then
  for image in 22j47r pcfjwt hroyc3 lg89il jsgx30 agub6v; do
    [[ ! -f "$D/$image.jpg" ]] || sha256sum "$D/$image.jpg"
  done
else
  echo "Local screenshots are not included in the merged source; see the report for evidence limitations."
fi
