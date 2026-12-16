import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { GetHotelDashboardQueryParams, GetHotelDashboardResponse } from "@workspace/api-zod";
import { activeTrainingSession, ensure, staff } from "../../lib/hotel/core";
import { orderList, roomList } from "../../lib/hotel/queries";

type Point = { label: string; amount: number; count: number };
type AggregateOrder = {
  totalAmount: number;
  paymentStatus: string;
  orderType: string;
  roomNumber: string;
  paymentMethod: string | null;
  createdAt: string;
  items: { name: string; quantity: number; subtotal: number }[];
};

const router: IRouter = Router();
const dateKey = (d: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

function group(orders: AggregateOrder[], getLabel: (o: AggregateOrder) => string): Point[] {
  const result = new Map<string, Point>();
  for (const o of orders) {
    const label = getLabel(o),
      p = result.get(label) ?? { label, amount: 0, count: 0 };
    p.count++;
    p.amount += o.totalAmount;
    result.set(label, p);
  }
  return [...result.values()].sort((a, b) => b.amount - a.amount);
}

router.get("/dashboard", async (req, res): Promise<void> => {
  await staff(req);
  const query = GetHotelDashboardQueryParams.parse(req.query);

  let targetSessionId: number | null = null;
  let sessionLabel = "전체 회차 누적";

  if (query.sessionId === 0) {
    targetSessionId = null;
    sessionLabel = "전체 회차 누적";
  } else if (query.sessionId && query.sessionId > 0) {
    const found = (
      await pool.query<{ id: number; name: string }>(
        `SELECT id, name FROM training_sessions WHERE id=$1 AND hotel_id=1`,
        [query.sessionId],
      )
    ).rows[0];
    ensure(found, "선택한 실습 회차를 찾을 수 없습니다.", 404);
    targetSessionId = found.id;
    sessionLabel = found.name;
  } else {
    const active = await activeTrainingSession();
    targetSessionId = active?.id ?? null;
    sessionLabel = active?.name ?? "전체 회차 누적";
  }

  const [orders, rooms, paymentTimes, completionTimes] = await Promise.all([
    orderList(undefined, targetSessionId === null ? 0 : targetSessionId),
    roomList(),
    pool.query(
      `SELECT p.order_id, p.confirmed_at
       FROM payments p JOIN orders o ON o.id=p.order_id
       WHERE o.hotel_id=1 AND p.payment_status='PAID' AND p.confirmed_at IS NOT NULL
         AND ($1::integer IS NULL OR o.training_session_id=$1)`,
      [targetSessionId],
    ),
    pool.query(
      `SELECT COALESCE(round(avg(extract(epoch FROM (completed_at-created_at))/60)),0)::float minutes
       FROM orders WHERE hotel_id=1 AND fulfillment_status='COMPLETED' AND completed_at IS NOT NULL
         AND ($1::integer IS NULL OR training_session_id=$1)`,
      [targetSessionId],
    ),
  ]);

  const active = orders.filter((o) => !["CANCELLED", "COMPLETED"].includes(o.fulfillmentStatus));
  const paid = orders.filter((o) => o.paymentStatus === "PAID");
  const confirmed = new Map<number, Date>(paymentTimes.rows.map((p) => [p.order_id, p.confirmed_at]));
  const paymentDay = (o: { id: number; createdAt: string }) => dateKey(confirmed.get(o.id) ?? new Date(o.createdAt));
  const today = dateKey(new Date());
  const month = today.slice(0, 7);
  const weekStart = dateKey(new Date(Date.now() - 6 * 86400000));
  const sum = (items: AggregateOrder[]) => items.reduce((a, o) => a + o.totalAmount, 0);

  const daily: Point[] = Array.from({ length: 7 }, (_, i) => {
    const key = dateKey(new Date(Date.now() - (6 - i) * 86400000));
    const entries = paid.filter((o) => paymentDay(o) === key);
    return { label: key.slice(5).replace("-", "/"), amount: sum(entries), count: entries.length };
  });

  const decision = orders.filter((o) => ["APPROVED", "REJECTED"].includes(o.approvalStatus));
  const done = orders.filter((o) => o.fulfillmentStatus === "COMPLETED");
  const cancelled = orders.filter((o) => o.fulfillmentStatus === "CANCELLED" && o.paymentStatus !== "REFUNDED");
  const refunded = orders.filter((o) => o.paymentStatus === "REFUNDED");

  const popular = new Map<string, Point>();
  for (const o of paid) {
    for (const i of o.items) {
      const p = popular.get(i.name) ?? { label: i.name, amount: 0, count: 0 };
      p.count += i.quantity;
      p.amount += i.subtotal;
      popular.set(i.name, p);
    }
  }

  const hours = new Map<string, Point>();
  for (let i = 0; i < 24; i++) {
    hours.set(String(i).padStart(2, "0"), { label: `${String(i).padStart(2, "0")}시`, amount: 0, count: 0 });
  }
  for (const o of orders) {
    const h = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", hourCycle: "h23" }).format(
      new Date(o.createdAt),
    );
    const p = hours.get(h)!;
    p.count++;
    if (o.paymentStatus === "PAID") p.amount += o.totalAmount;
  }

  res.json(
    GetHotelDashboardResponse.parse({
      sessionId: targetSessionId,
      sessionLabel,
      totalRooms: rooms.filter((r) => r.isActive).length,
      occupiedRooms: rooms.filter((r) => r.stay && r.isActive).length,
      newOrders: active.filter((o) => o.fulfillmentStatus === "REQUESTED").length,
      pendingApproval: active.filter((o) => o.approvalStatus === "PENDING").length,
      pendingPayment: active.filter(
        (o) =>
          ["UNPAID", "PAYMENT_PENDING", "FAILED"].includes(o.paymentStatus) &&
          ["APPROVED", "NOT_REQUIRED"].includes(o.approvalStatus),
      ).length,
      processing: active.filter((o) => o.fulfillmentStatus === "PROCESSING").length,
      completed: done.length,
      todayAmount: sum(paid.filter((o) => paymentDay(o) === today)),
      weekAmount: sum(paid.filter((o) => paymentDay(o) >= weekStart && paymentDay(o) <= today)),
      monthAmount: sum(paid.filter((o) => paymentDay(o).startsWith(month))),
      actualRevenue: 0,
      approvalRate: decision.length
        ? Math.round((decision.filter((o) => o.approvalStatus === "APPROVED").length / decision.length) * 100)
        : 0,
      averageMinutes: completionTimes.rows[0]?.minutes ?? 0,
      cancelledCount: cancelled.length,
      cancelledAmount: sum(cancelled),
      refundedCount: refunded.length,
      refundedAmount: sum(refunded),
      daily,
      byType: group(paid, (o) => o.orderType),
      byRoom: group(paid, (o) => `${o.roomNumber}호`),
      byMethod: group(paid, (o) => o.paymentMethod ?? "OTHER"),
      popular: [...popular.values()].sort((a, b) => b.count - a.count),
      hourly: [...hours.values()],
    }),
  );
});

export default router;
