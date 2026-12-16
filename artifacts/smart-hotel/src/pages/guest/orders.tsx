import { useState } from "react";
import { Link } from "wouter";
import { useListHotelOrders, getListHotelOrdersQueryKey, useActOnOrder, type HotelOrder } from "@workspace/api-client-react";
import { ReceiptText, CreditCard, Ban, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { GuestShell } from "@/components/guest-shell";
import { EmptyState, ErrorState } from "@/components/hotel-ui";
import { OrderStatusTrio } from "@/components/order-detail";
import { useTitle, won, dt, ORDER_TYPE, METHOD, errMsg, useInvalidateAll } from "@/lib/hotel";

export function canPay(o: HotelOrder) {
  return o.totalAmount > 0 && ["APPROVED", "NOT_REQUIRED"].includes(o.approvalStatus) && ["UNPAID", "FAILED", "PAYMENT_PENDING"].includes(o.paymentStatus) && !["CANCELLED", "COMPLETED"].includes(o.fulfillmentStatus);
}

function guestHint(o: HotelOrder): string {
  if (o.approvalStatus === "EXPIRED") return "결제 기한이 만료되어 연장 신청이 자동 취소되었습니다. 필요하면 다시 신청해 주세요.";
  if (o.fulfillmentStatus === "CANCELLED") return "취소된 신청입니다.";
  if (o.approvalStatus === "REJECTED") return "프런트에서 신청을 거절했습니다. 자세한 사항은 프런트로 문의해 주세요.";
  if (o.approvalStatus === "PENDING") return "프런트에서 예약·청소 상황을 확인하고 있습니다.";
  if (o.paymentStatus === "PAYMENT_PENDING" && o.paymentMethod === "BANK") return "입금 확인을 기다리고 있습니다. 직원이 확인하면 자동으로 갱신됩니다.";
  if (o.paymentStatus === "PAYMENT_PENDING") return "결제 결과를 기다리고 있습니다.";
  if (o.paymentStatus === "FAILED") return "결제에 실패했습니다. 다시 시도할 수 있습니다.";
  if (o.paymentStatus === "UNPAID") return "결제를 진행해 주세요.";
  if (o.fulfillmentStatus === "PROCESSING") return "직원이 처리 중입니다.";
  if (o.fulfillmentStatus === "COMPLETED") return "처리가 완료되었습니다.";
  return "신청이 접수되었습니다.";
}

export default function GuestOrders() {
  useTitle("나의 신청 내역", "현재 투숙 중 신청한 서비스와 상태");
  return <GuestShell>{() => <Inner />}</GuestShell>;
}

function Inner() {
  const orders = useListHotelOrders(undefined, { query: { refetchInterval: 5000, queryKey: getListHotelOrdersQueryKey() } });
  const act = useActOnOrder();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [cancel, setCancel] = useState<HotelOrder | null>(null);

  const doCancel = async () => {
    if (!cancel) return;
    try { const r = await act.mutateAsync({ id: cancel.id, data: { action: "cancel", reason: "고객 직접 취소" } }); toast({ title: "신청이 취소되었습니다", description: r.message }); await invalidate(); }
    catch (e) { toast({ title: "취소할 수 없습니다", description: errMsg(e), variant: "destructive" }); }
    setCancel(null);
  };

  return (
    <div className="rise space-y-3 px-4 pt-5">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-[#142B45]">나의 신청 내역</h1>
        <span className="flex items-center gap-1 text-xs text-muted-foreground" data-testid="status-guest-polling">{orders.isError ? <span className="text-[#b91c1c]">갱신 실패 · 재시도 중</span> : <><RefreshCw className="h-3 w-3" />5초마다 갱신</>}</span>
      </div>
      {orders.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
      {orders.isError && <ErrorState error={orders.error} onRetry={() => orders.refetch()} />}
      {orders.data?.length === 0 && <EmptyState icon={<ReceiptText className="h-6 w-6" />} title="아직 신청 내역이 없습니다" desc="필요한 서비스를 신청해 보세요." action={<Link href="/guest/services" className="inline-flex h-12 items-center rounded-xl bg-[#142B45] px-6 text-sm font-semibold text-[#F8F6F0]" data-testid="link-to-services">서비스 보기</Link>} />}
      {(orders.data ?? []).map((o) => {
        const cancellable = !["COMPLETED", "CANCELLED"].includes(o.fulfillmentStatus) && !["PAID", "PAYMENT_PENDING", "REFUNDED"].includes(o.paymentStatus);
        return (
          <div key={o.id} className="rounded-2xl border bg-card p-4" data-testid={`card-guest-order-${o.id}`}>
            <div className="flex items-start justify-between gap-2">
              <div><div className="text-xs font-bold tracking-wider text-[#8a6a35]">{ORDER_TYPE[o.orderType] ?? o.orderType}</div><div className="mt-0.5 text-[15px] font-semibold">{o.items.map((i) => `${i.name} x${i.quantity}`).join(", ")}</div></div>
              <div className="tabular text-lg font-bold text-[#142B45]">{o.totalAmount === 0 ? "무료" : won(o.totalAmount)}</div>
            </div>
            {o.requestedCheckoutAt && <div className="mt-1 text-sm text-muted-foreground">{dt(o.originalCheckoutAt)} → <b className="text-foreground">{dt(o.requestedCheckoutAt)}</b></div>}
            <div className="mt-3"><OrderStatusTrio o={o} /></div>
            <p className="mt-2 text-sm text-muted-foreground">{guestHint(o)}{o.paymentMethod && ` · ${METHOD[o.paymentMethod] ?? o.paymentMethod}`}</p>
            <div className="mt-1 text-xs text-muted-foreground">{o.orderNumber} · {dt(o.createdAt)}</div>
            {(canPay(o) || cancellable) && (
              <div className="mt-3 flex gap-2">
                {canPay(o) && <Link href={`/guest/payment/${o.id}`} className="flex h-12 flex-1 items-center justify-center rounded-xl bg-[#C9A66B] text-[15px] font-bold text-[#142B45]" data-testid={`link-pay-${o.id}`}><CreditCard className="mr-1.5 h-4 w-4" />{o.paymentStatus === "PAYMENT_PENDING" ? "결제 상태 보기" : o.paymentStatus === "FAILED" ? "결제 다시 시도" : "결제하기"}</Link>}
                {cancellable && <Button variant="outline" className="h-12" onClick={() => setCancel(o)} data-testid={`button-cancel-${o.id}`}><Ban className="mr-1.5 h-4 w-4" />취소</Button>}
              </div>
            )}
          </div>
        );
      })}
      <AlertDialog open={!!cancel} onOpenChange={(v) => !v && setCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>신청을 취소할까요?</AlertDialogTitle><AlertDialogDescription>취소 후에는 다시 신청해야 합니다.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="h-12">돌아가기</AlertDialogCancel><AlertDialogAction className="h-12" onClick={doCancel} data-testid="button-confirm-cancel">{act.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}신청 취소</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
