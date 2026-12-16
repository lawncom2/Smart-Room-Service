import { useEffect, useState, type ReactNode } from "react";
import { useActOnOrder, type HotelOrder, type OrderActionAction } from "@workspace/api-client-react";
import { Check, X, Landmark, PlayCircle, CircleCheckBig, Ban, Undo2, FlaskConical, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Pill, DemoTag } from "@/components/hotel-ui";
import { APPROVAL, PAYMENT, FULFILL, ORDER_TYPE, METHOD, dt, won, errMsg, useInvalidateAll } from "@/lib/hotel";

const LABEL: Record<OrderActionAction, string> = {
  approve: "승인", reject: "거절", pay: "결제", simulate_success: "모의 결제 성공 처리", simulate_failure: "모의 결제 실패 처리",
  confirm_bank: "입금 확인", process: "처리 시작", complete: "처리 완료", cancel: "신청 취소", refund: "환불",
};

export function OrderStatusTrio({ o }: { o: HotelOrder }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Pill code={o.approvalStatus} label={APPROVAL[o.approvalStatus] ?? o.approvalStatus} testId={`status-approval-${o.id}`} />
      <Pill code={o.paymentStatus} label={PAYMENT[o.paymentStatus] ?? o.paymentStatus} testId={`status-payment-${o.id}`} />
      <Pill code={o.fulfillmentStatus} label={FULFILL[o.fulfillmentStatus] ?? o.fulfillmentStatus} testId={`status-fulfillment-${o.id}`} />
    </div>
  );
}

export function OrderDetailDialog({ order, isAdmin, onClose }: { order: HotelOrder | null; isAdmin: boolean; onClose: () => void }) {
  const act = useActOnOrder();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<OrderActionAction | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setReason(""); setErr(null); }, [order?.id]);

  if (!order) return null;
  const o = order;
  const done = ["COMPLETED", "CANCELLED"].includes(o.fulfillmentStatus);
  const actions: { a: OrderActionAction; icon: typeof Check; variant: "default" | "outline" | "destructive"; needsReason?: boolean }[] = [];
  if (!done && o.approvalStatus === "PENDING") {
    actions.push({ a: "approve", icon: Check, variant: "default" }, { a: "reject", icon: X, variant: "destructive", needsReason: true });
  }
  if (!done && o.paymentStatus === "PAYMENT_PENDING" && o.paymentMethod === "BANK") actions.push({ a: "confirm_bank", icon: Landmark, variant: "default" });
  if (!done && o.paymentStatus === "PAYMENT_PENDING" && o.paymentMethod && o.paymentMethod !== "BANK") {
    actions.push({ a: "simulate_success", icon: FlaskConical, variant: "default" }, { a: "simulate_failure", icon: FlaskConical, variant: "outline" });
  }
  if (o.fulfillmentStatus === "REQUESTED" && ["PAID", "NOT_REQUIRED"].includes(o.paymentStatus) && o.approvalStatus !== "PENDING" && o.approvalStatus !== "REJECTED")
    actions.push({ a: "process", icon: PlayCircle, variant: "default" });
  if (o.fulfillmentStatus === "PROCESSING" && ["PAID", "NOT_REQUIRED"].includes(o.paymentStatus)) actions.push({ a: "complete", icon: CircleCheckBig, variant: "default" });
  if (!done && o.paymentStatus !== "PAID") actions.push({ a: "cancel", icon: Ban, variant: "outline", needsReason: true });
  if (isAdmin && o.paymentStatus === "PAID" && !(o.orderType.includes("EXTENSION") && o.fulfillmentStatus === "COMPLETED")) actions.push({ a: "refund", icon: Undo2, variant: "destructive", needsReason: true });

  const run = async (a: OrderActionAction, needsReason?: boolean) => {
    setErr(null);
    if (needsReason && !reason.trim()) { setErr(`${LABEL[a]} 사유를 입력해 주세요.`); return; }
    setBusy(a);
    try {
      const r = await act.mutateAsync({ id: o.id, data: { action: a, reason: reason.trim() || undefined } });
      toast({ title: `${LABEL[a]} 완료`, description: r.message });
      setReason("");
      await invalidate();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
      await invalidate();
    } finally { setBusy(null); }
  };

  return (
    <Dialog open={!!order} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <div className="text-xs font-semibold tracking-[0.2em] text-[#8a6a35]">{ORDER_TYPE[o.orderType] ?? o.orderType}</div>
          <DialogTitle className="font-display text-2xl text-[#142B45]" data-testid="text-order-number">{o.roomNumber}호 · {o.orderNumber}</DialogTitle>
          <DialogDescription>신청 {dt(o.createdAt)} · 최근 변경 {dt(o.updatedAt)}</DialogDescription>
        </DialogHeader>
        <OrderStatusTrio o={o} />
        <div className="grid gap-3 rounded-xl bg-muted/60 p-4 text-sm sm:grid-cols-2">
          <Info k="결제 수단" v={o.paymentMethod ? METHOD[o.paymentMethod] ?? o.paymentMethod : "-"} />
          <Info k="결제 모드" v={<span className="flex items-center gap-1.5">{o.paymentMode} <DemoTag /></span>} />
          <Info k="담당 직원" v={o.assignedTo ?? "미배정"} />
          <Info k="결제 기한" v={dt(o.paymentDeadline)} />
          {o.originalCheckoutAt && <Info k="기존 퇴실 예정" v={dt(o.originalCheckoutAt)} />}
          {o.requestedCheckoutAt && <Info k="변경 희망 퇴실" v={dt(o.requestedCheckoutAt)} />}
        </div>
        <div className="rounded-xl border">
          {o.items.map((it, i) => (
            <div key={i} className="flex items-center justify-between border-b px-4 py-2.5 text-sm last:border-0">
              <span>{it.name} <span className="text-muted-foreground">x {it.quantity} · {won(it.unitPrice)}</span></span>
              <span className="tabular font-semibold">{won(it.subtotal)}</span>
            </div>
          ))}
          <div className="flex items-center justify-between bg-[#142B45] px-4 py-3 text-[#F8F6F0] rounded-b-xl">
            <span className="text-sm">합계 <span className="text-xs text-[#C9A66B]">(교육용 금액)</span></span>
            <span className="tabular text-lg font-bold" data-testid="text-order-total">{won(o.totalAmount)}</span>
          </div>
        </div>
        {o.memo && <div className="rounded-xl border-l-4 border-[#C9A66B] bg-[#C9A66B]/8 px-4 py-3 text-sm"><b>고객 요청사항</b><div className="mt-1 whitespace-pre-wrap">{o.memo}</div></div>}
        {o.paymentMethod === "BANK" && o.paymentStatus === "PAYMENT_PENDING" && (
          <div className="rounded-xl border border-dashed border-[#142B45]/30 p-4 text-sm">
            <div className="font-semibold text-[#142B45]">가상 입금 내역 (교육용)</div>
            <div className="mt-1 text-muted-foreground">입금자명 <b className="text-foreground">{o.orderNumber}</b> · 금액 <b className="text-foreground">{won(o.totalAmount)}</b> · 실습 은행 가상계좌</div>
            <div className="mt-1 text-xs text-muted-foreground">고객의 "입금했어요" 표시만으로는 결제 완료되지 않습니다. 내역 확인 후 입금 확인을 눌러 주세요.</div>
          </div>
        )}
        {err && <div className="rounded-lg bg-[#DC2626]/8 px-3 py-2 text-sm text-[#b91c1c]" data-testid="text-action-error">{err}</div>}
        {actions.length > 0 ? (
          <div className="space-y-3">
            <div>
              <Label htmlFor="reason">처리 사유 (거절·취소·환불 시 필수, 이력에 기록)</Label>
              <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 다음 예약 15:00 입실로 연장 불가" className="mt-1.5" data-testid="input-action-reason" />
            </div>
            <div className="flex flex-wrap gap-2">
              {actions.map(({ a, icon: Icon, variant, needsReason }) => (
                <Button key={a} variant={variant} className="h-12 min-w-28" disabled={!!busy} onClick={() => run(a, needsReason)} data-testid={`button-action-${a}`}>
                  {busy === a ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Icon className="mr-1.5 h-4 w-4" />}{LABEL[a]}
                </Button>
              ))}
            </div>
            {o.approvalStatus === "PENDING" && o.orderType.includes("EXTENSION") && <p className="text-xs text-muted-foreground">승인 시 해당 시간대 객실이 15분간 임시 확보되며, 결제 기한 내 미결제 시 자동 해제됩니다.</p>}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">이 주문에 가능한 처리 작업이 없습니다. 완료·취소된 기록은 삭제할 수 없습니다.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Info({ k, v }: { k: string; v: ReactNode }) {
  return <div><div className="text-xs text-muted-foreground">{k}</div><div className="font-medium">{v}</div></div>;
}
