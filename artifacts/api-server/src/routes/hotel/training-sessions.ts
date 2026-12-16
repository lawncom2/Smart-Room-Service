import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import type { PoolClient } from "pg";
import {
  ListTrainingSessionsResponse,
  StartTrainingSessionBody,
  StartTrainingSessionResponse,
} from "@workspace/api-zod";
import { audit, ensure, expireHolds, staff, transaction } from "../../lib/hotel/core";
import { seedTrainingScenario } from "../../lib/hotel/seed";

const router: IRouter = Router();

async function fetchSessionSummaries(c: Pick<PoolClient, "query"> = pool, onlyId?: number) {
  const { rows } = await c.query(
    `SELECT ts.id, ts.round_number "roundNumber", ts.name, ts.status,
        ts.started_at "startedAt", ts.ended_at "endedAt", ts.note,
        u.name "startedByName",
        (SELECT count(*)::int FROM stays s WHERE s.training_session_id=ts.id) "staysCount",
        (SELECT count(*)::int FROM orders o WHERE o.training_session_id=ts.id) "ordersCount",
        (SELECT count(*)::int FROM orders o WHERE o.training_session_id=ts.id AND o.fulfillment_status='COMPLETED') "completedOrdersCount",
        (SELECT COALESCE(sum(o.total_amount),0)::int FROM orders o WHERE o.training_session_id=ts.id AND o.payment_status='PAID') "paidAmount",
        (SELECT count(*)::int FROM audit_logs a WHERE a.training_session_id=ts.id) "auditCount"
     FROM training_sessions ts
     LEFT JOIN users u ON u.id=ts.started_by
     WHERE ts.hotel_id=1 AND ($1::integer IS NULL OR ts.id=$1)
     ORDER BY ts.round_number DESC`,
    [onlyId ?? null],
  );
  return rows.map((r) => ({
    id: r.id as number,
    roundNumber: r.roundNumber as number,
    name: r.name as string,
    status: r.status as "ACTIVE" | "ENDED",
    startedAt: (r.startedAt as Date).toISOString(),
    endedAt: r.endedAt ? (r.endedAt as Date).toISOString() : null,
    startedByName: (r.startedByName as string | null) ?? null,
    note: (r.note as string) ?? "",
    staysCount: r.staysCount as number,
    ordersCount: r.ordersCount as number,
    completedOrdersCount: r.completedOrdersCount as number,
    paidAmount: r.paidAmount as number,
    auditCount: r.auditCount as number,
  }));
}

router.get("/training-sessions", async (req, res): Promise<void> => {
  await staff(req);
  await expireHolds();
  const [sessions, op] = await Promise.all([
    fetchSessionSummaries(),
    pool.query(`
      SELECT
        (SELECT count(*)::int FROM stays WHERE hotel_id=1 AND status='ACTIVE') "activeStaysCount",
        (SELECT count(*)::int FROM guest_sessions g JOIN stays s ON s.id=g.stay_id
          WHERE s.hotel_id=1 AND s.status='ACTIVE' AND g.revoked_at IS NULL AND g.expires_at>now()) "activeGuestSessionsCount",
        (SELECT count(*)::int FROM orders WHERE hotel_id=1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED') AND payment_status<>'PAID') "pendingUnpaidCount",
        (SELECT count(*)::int FROM orders WHERE hotel_id=1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED') AND payment_status='PAID') "pendingPaidCount"
    `),
  ]);
  const active = sessions.find((s) => s.status === "ACTIVE");
  res.json(
    ListTrainingSessionsResponse.parse({
      activeSessionId: active?.id ?? null,
      sessions,
      currentOperational: op.rows[0],
    }),
  );
});

router.post("/training-sessions", async (req, res): Promise<void> => {
  const user = await staff(req, true);
  const input = StartTrainingSessionBody.parse(req.body);
  ensure(
    input.confirmCloseActive === true,
    "종료할 이용 세션과 미처리 요청 처리 방침을 확인한 뒤 진행해 주세요.",
  );
  await expireHolds();

  const result = await transaction(async (c) => {
    await c.query("SELECT id FROM hotels WHERE id=1 FOR UPDATE");
    await c.query("SELECT id FROM rooms WHERE hotel_id=1 FOR UPDATE");

    const currentSession = (
      await c.query<{ id: number; round_number: number; name: string }>(
        `SELECT id, round_number, name FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' FOR UPDATE`,
      )
    ).rows[0];

    const pendingOrders = (
      await c.query<{
        id: number;
        order_number: string;
        training_session_id: number | null;
        approval_status: string;
        payment_status: string;
        fulfillment_status: string;
      }>(
        `SELECT id, order_number, training_session_id, approval_status, payment_status, fulfillment_status
         FROM orders WHERE hotel_id=1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED') FOR UPDATE`,
      )
    ).rows;

    if (input.pendingOrderPolicy === "BLOCK_IF_PENDING" && pendingOrders.length > 0) {
      ensure(
        false,
        `미처리 요청이 ${pendingOrders.length}건 남아 있습니다. 주문 관리에서 먼저 정리하거나 다른 처리 방침을 선택해 주세요.`,
        409,
      );
    }

    let cancelledOrdersCount = 0;
    let refundedOrdersCount = 0;
    let completedOrdersCount = 0;

    for (const o of pendingOrders) {
      const oldState = {
        approval: o.approval_status,
        payment: o.payment_status,
        fulfillment: o.fulfillment_status,
      };
      const orderSessionId = o.training_session_id ?? currentSession?.id ?? null;

      if (input.pendingOrderPolicy === "COMPLETE_PAID_CANCEL_UNPAID") {
        const canComplete =
          (o.payment_status === "PAID" || o.payment_status === "NOT_REQUIRED") &&
          ["APPROVED", "NOT_REQUIRED"].includes(o.approval_status);
        if (canComplete) {
          await c.query(
            `UPDATE orders SET fulfillment_status='COMPLETED', completed_at=now(), assigned_to=COALESCE(assigned_to,$2), updated_at=now() WHERE id=$1`,
            [o.id, user.id],
          );
          await c.query(
            `UPDATE extension_requests SET status='COMPLETED', hold_expires_at=NULL WHERE order_id=$1`,
            [o.id],
          );
          completedOrdersCount++;
          await audit(
            c,
            user.name,
            user.id,
            "회차 전환 완료 처리",
            `주문 ${o.order_number}`,
            oldState,
            { approval: o.approval_status, payment: o.payment_status, fulfillment: "COMPLETED" },
            "새 실습 회차 시작(결제확인·무료 요청 완료 처리 방침)",
            orderSessionId,
          );
        } else {
          const nextPayment = o.payment_status === "NOT_REQUIRED" ? "NOT_REQUIRED" : "CANCELLED";
          await c.query(
            `UPDATE orders SET fulfillment_status='CANCELLED', payment_status=$2, updated_at=now() WHERE id=$1`,
            [o.id, nextPayment],
          );
          await c.query(`UPDATE payments SET payment_status='CANCELLED' WHERE order_id=$1`, [o.id]);
          await c.query(
            `UPDATE extension_requests SET status='CANCELLED', hold_expires_at=NULL WHERE order_id=$1`,
            [o.id],
          );
          cancelledOrdersCount++;
          await audit(
            c,
            user.name,
            user.id,
            "회차 전환 신청 취소",
            `주문 ${o.order_number}`,
            oldState,
            { approval: o.approval_status, payment: nextPayment, fulfillment: "CANCELLED" },
            "새 실습 회차 시작(미결제·승인대기 요청 취소 방침)",
            orderSessionId,
          );
        }
      } else {
        // CANCEL_ALL: cancel unpaid/pending orders, mock-refund paid unfinished orders
        if (o.payment_status === "PAID") {
          await c.query(
            `UPDATE orders SET payment_status='REFUNDED', fulfillment_status='CANCELLED', updated_at=now() WHERE id=$1`,
            [o.id],
          );
          await c.query(`UPDATE payments SET payment_status='REFUNDED' WHERE order_id=$1`, [o.id]);
          await c.query(
            `UPDATE extension_requests SET status='CANCELLED', hold_expires_at=NULL WHERE order_id=$1`,
            [o.id],
          );
          refundedOrdersCount++;
          await audit(
            c,
            user.name,
            user.id,
            "회차 전환 모의 환불",
            `주문 ${o.order_number}`,
            oldState,
            { approval: o.approval_status, payment: "REFUNDED", fulfillment: "CANCELLED" },
            "새 실습 회차 시작(미처리 일괄 정리 방침 · 교육용 모의 환불)",
            orderSessionId,
          );
        } else {
          const nextPayment = o.payment_status === "NOT_REQUIRED" ? "NOT_REQUIRED" : "CANCELLED";
          await c.query(
            `UPDATE orders SET fulfillment_status='CANCELLED', payment_status=$2, updated_at=now() WHERE id=$1`,
            [o.id, nextPayment],
          );
          await c.query(`UPDATE payments SET payment_status='CANCELLED' WHERE order_id=$1`, [o.id]);
          await c.query(
            `UPDATE extension_requests SET status='CANCELLED', hold_expires_at=NULL WHERE order_id=$1`,
            [o.id],
          );
          cancelledOrdersCount++;
          await audit(
            c,
            user.name,
            user.id,
            "회차 전환 신청 취소",
            `주문 ${o.order_number}`,
            oldState,
            { approval: o.approval_status, payment: nextPayment, fulfillment: "CANCELLED" },
            "새 실습 회차 시작(미처리 일괄 정리 방침)",
            orderSessionId,
          );
        }
      }
    }

    const revoked = await c.query(
      `UPDATE guest_sessions SET revoked_at=now()
       WHERE stay_id IN (SELECT id FROM stays WHERE hotel_id=1 AND status='ACTIVE')
         AND revoked_at IS NULL
       RETURNING id`,
    );
    const closedStays = await c.query(
      `UPDATE stays SET status='CHECKED_OUT', actual_checkout_at=now(), access_code=''
       WHERE hotel_id=1 AND status='ACTIVE'
       RETURNING id`,
    );
    await c.query(
      `UPDATE reservations SET status='CANCELLED' WHERE hotel_id=1 AND status='CONFIRMED' AND reservation_end>now()`,
    );
    await c.query(`UPDATE notifications SET is_read=true WHERE hotel_id=1 AND NOT is_read`);

    if (currentSession) {
      await c.query(`UPDATE training_sessions SET status='ENDED', ended_at=now() WHERE id=$1`, [
        currentSession.id,
      ]);
      await audit(
        c,
        user.name,
        user.id,
        "실습 회차 종료",
        currentSession.name,
        { status: "ACTIVE" },
        {
          status: "ENDED",
          policy: input.pendingOrderPolicy,
          closedStaysCount: closedStays.rowCount ?? 0,
          revokedGuestSessionsCount: revoked.rowCount ?? 0,
          cancelledOrdersCount,
          refundedOrdersCount,
          completedOrdersCount,
        },
        input.note?.trim() || "새 실습 회차 시작에 따른 회차 마감 (기존 완료 기록 보존)",
        currentSession.id,
      );
    }

    const maxRound = (
      await c.query<{ max: number }>(`SELECT COALESCE(max(round_number),0)::int max FROM training_sessions WHERE hotel_id=1`)
    ).rows[0]!.max;
    const nextRound = maxRound + 1;
    const sessionName = input.name?.trim() || `${nextRound}회차 실습`;
    const sessionNote = input.note?.trim() || "";
    const scenario = input.scenario ?? "STANDARD";

    const newSession = (
      await c.query<{ id: number }>(
        `INSERT INTO training_sessions(hotel_id,round_number,name,status,started_by,note)
         VALUES(1,$1,$2,'ACTIVE',$3,$4) RETURNING id`,
        [nextRound, sessionName, user.id, sessionNote],
      )
    ).rows[0]!;

    let createdStaysCount = 0;
    let createdOrdersCount = 0;

    if (scenario === "STANDARD") {
      const staffRow = (
        await c.query<{ id: number }>(
          `SELECT id FROM users WHERE hotel_id=1 AND is_active ORDER BY CASE WHEN role='FRONT' THEN 0 ELSE 1 END, id LIMIT 1`,
        )
      ).rows[0];
      const seeded = await seedTrainingScenario(c, newSession.id, nextRound, staffRow?.id ?? user.id, {
        spreadDays: false,
      });
      createdStaysCount = seeded.createdStaysCount;
      createdOrdersCount = seeded.createdOrdersCount;
    } else {
      await c.query(`UPDATE rooms SET room_status='VACANT', updated_at=now() WHERE hotel_id=1 AND is_active`);
    }

    await audit(
      c,
      user.name,
      user.id,
      "새 실습 회차 시작",
      sessionName,
      { previousSessionId: currentSession?.id ?? null },
      {
        trainingSessionId: newSession.id,
        roundNumber: nextRound,
        scenario,
        paymentMode: "DEMO",
        createdStaysCount,
        createdOrdersCount,
      },
      sessionNote || "기존 기록을 보존한 채 새 교육 실습 회차를 시작했습니다.",
      newSession.id,
    );

    const [summary] = await fetchSessionSummaries(c, newSession.id);
    return {
      message: `${sessionName}을(를) 시작했습니다. 이전 회차의 완료 주문·결제·감사 기록은 그대로 보존됩니다.`,
      session: summary!,
      closedStaysCount: closedStays.rowCount ?? 0,
      revokedGuestSessionsCount: revoked.rowCount ?? 0,
      cancelledOrdersCount,
      refundedOrdersCount,
      completedOrdersCount,
      createdStaysCount,
      createdOrdersCount,
    };
  });

  res.json(StartTrainingSessionResponse.parse(result));
});

export default router;
