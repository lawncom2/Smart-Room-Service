import { pool } from "@workspace/db";
import type { PoolClient } from "pg";
import { expireHolds } from "./core";

export async function settings() {
  return (await pool.query("SELECT settings FROM hotels WHERE id=1")).rows[0].settings;
}

export async function roomList() {
  const { rows } = await pool.query(`
    SELECT r.id,r.room_number "number",r.room_type "type",r.room_status status,r.is_active "isActive",r.qr_token "qrToken",
      r.cleaning_minutes "cleaningMinutes",
      (SELECT min(reservation_start) FROM reservations WHERE room_id=r.id AND status='CONFIRMED' AND reservation_end>now()) "nextReservationAt",
      (SELECT count(*)::int FROM orders WHERE room_id=r.id AND fulfillment_status NOT IN ('COMPLETED','CANCELLED')
        AND (training_session_id IS NULL OR training_session_id=(SELECT id FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1))) "activeOrders",
      CASE WHEN s.id IS NULL THEN NULL ELSE json_build_object('id',s.id,'stayType',s.stay_type,'checkInAt',s.check_in_at,
        'checkoutAt',s.expected_checkout_at,'accessCode',s.access_code) END stay
    FROM rooms r LEFT JOIN stays s ON s.room_id=r.id AND s.status='ACTIVE' WHERE r.hotel_id=1 ORDER BY r.room_number`);
  return rows.map((r) => ({ ...r, nextReservationAt: r.nextReservationAt?.toISOString() ?? null }));
}

export async function serviceList(includeInactive = false) {
  return (
    await pool.query(
      `SELECT s.id,s.name,s.description,c.name category,s.service_type "serviceType",s.price,
        s.is_available "isAvailable",s.is_active "isActive" FROM services s JOIN service_categories c ON c.id=s.category_id
        WHERE s.hotel_id=1 AND ($1 OR s.is_active) ORDER BY s.id`,
      [includeInactive],
    )
  ).rows;
}

/**
 * List orders.
 * - If stayId is provided (guest view), returns orders for that stay only.
 * - Otherwise (staff view):
 *   - sessionId === undefined -> filters to the currently active training session
 *   - sessionId === 0         -> returns orders across ALL training sessions
 *   - sessionId > 0           -> filters to that specific training_session_id
 */
export async function orderList(stayId?: number, sessionId?: number) {
  await expireHolds();
  let filterSessionId: number | null = null;
  if (stayId === undefined) {
    if (sessionId === undefined) {
      const active = (await pool.query(`SELECT id FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1`)).rows[0];
      filterSessionId = active?.id ?? null;
    } else if (sessionId > 0) {
      filterSessionId = sessionId;
    }
  }
  const { rows } = await pool.query(
    `SELECT o.id,o.order_number "orderNumber",o.room_id "roomId",r.room_number "roomNumber",o.stay_id "stayId",
      o.training_session_id "trainingSessionId",
      CASE WHEN ts.id IS NULL THEN NULL ELSE ts.name END "trainingSessionLabel",
      o.order_type "orderType",o.total_amount "totalAmount",o.approval_status "approvalStatus",o.payment_status "paymentStatus",
      o.fulfillment_status "fulfillmentStatus",o.customer_memo memo,o.created_at "createdAt",o.updated_at "updatedAt",
      p.payment_method "paymentMethod",COALESCE(p.payment_mode,'DEMO') "paymentMode",
      e.original_checkout_at "originalCheckoutAt",e.requested_checkout_at "requestedCheckoutAt",o.payment_deadline "paymentDeadline",u.name "assignedTo",
      COALESCE((SELECT json_agg(json_build_object('name',i.service_name_snapshot,'unitPrice',i.unit_price,'quantity',i.quantity,'subtotal',i.subtotal) ORDER BY i.id)
        FROM order_items i WHERE i.order_id=o.id),'[]'::json) items
    FROM orders o
    JOIN rooms r ON r.id=o.room_id
    LEFT JOIN training_sessions ts ON ts.id=o.training_session_id
    LEFT JOIN payments p ON p.order_id=o.id
    LEFT JOIN extension_requests e ON e.order_id=o.id
    LEFT JOIN users u ON u.id=o.assigned_to
    WHERE o.hotel_id=1
      AND ($1::integer IS NULL OR o.stay_id=$1)
      AND ($2::integer IS NULL OR o.training_session_id=$2)
    ORDER BY o.created_at DESC,o.id DESC`,
    [stayId ?? null, filterSessionId],
  );
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    originalCheckoutAt: r.originalCheckoutAt?.toISOString() ?? null,
    requestedCheckoutAt: r.requestedCheckoutAt?.toISOString() ?? null,
    paymentDeadline: r.paymentDeadline?.toISOString() ?? null,
  }));
}

export async function checkExtension(c: PoolClient, roomId: number, requested: Date, excludeId = 0) {
  const { rows } = await c.query(
    `SELECT r.cleaning_minutes,
      (SELECT min(reservation_start) FROM reservations WHERE room_id=r.id AND status='CONFIRMED' AND reservation_end>now()) next,
      EXISTS(SELECT 1 FROM orders o JOIN extension_requests e ON e.order_id=o.id WHERE o.room_id=r.id AND o.id<>$2
        AND o.fulfillment_status NOT IN ('COMPLETED','CANCELLED') AND o.approval_status IN ('PENDING','APPROVED')) conflict
    FROM rooms r WHERE r.id=$1 FOR UPDATE`,
    [roomId, excludeId],
  );
  const r = rows[0];
  return !!r && !r.conflict && (!r.next || requested.getTime() + r.cleaning_minutes * 60000 <= new Date(r.next).getTime());
}
