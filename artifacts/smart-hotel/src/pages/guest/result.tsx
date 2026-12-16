import { Link, useSearch } from "wouter";
import { useListHotelOrders, getListHotelOrdersQueryKey } from "@workspace/api-client-react";
import { CheckCircle2, XCircle, Hourglass, ReceiptText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { GuestShell } from "@/components/guest-shell";
import { DemoTag, ErrorState } from "@/components/hotel-ui";
import { OrderStatusTrio } from "@/components/order-detail";
import { canPay } from "@/pages/guest/orders";
import { useTitle, won, METHOD, PAYMENT } from "@/lib/hotel";

export default function GuestPaymentResult() {
  useTitle("결제 결과", "서버에 기록된 결제 상태 확인");
  return <GuestShell>{() => <Inner />}</GuestShell>;
}

function Inner() {
  const id = Number(new URLSearchParams(useSearch()).get("orderId"));
  const orders = useListHotelOrders(undefined, { query: { refetchInterval: 5000, queryKey: getListHotelOrdersQueryKey() } });
  const o = orders.data?.find((x) => x.id === id);
  if (orders.isLoading) return <div className="p-4"><Skeleton className="h-72 rounded-2xl" /></div>;
  if (orders.isError) return <div className="p-4"><ErrorState error={orders.error} onRetry={() => orders.refetch()} /></div>;
  if (!o) return <div className="p-6 text-center text-sm">결제 정보를 찾을 수 없습니다. <Link href="/guest/orders" className="underline" data-testid="link-orders">신청 내역</Link></div>;

  const ok = o.paymentStatus === "PAID";
  const fail = ["FAILED", "CANCELLED"].includes(o.paymentStatus);
  const Icon = ok ? CheckCircle2 : fail ? XCircle : Hourglass;
  const color = ok ? "text-[#15803D]" : fail ? "text-[#DC2626]" : "text-[#D97706]";
  const title = ok ? "결제가 확인되었습니다" : fail ? "결제가 완료되지 않았습니다" : "결제 확인 대기 중";

  return (
    <div className="rise px-5 pt-10 text-center">
      <Icon className={`mx-auto h-16 w-16 ${color}`} />
      <h1 className="mt-4 font-display text-2xl font-bold text-[#142B45]" data-testid="text-result-title">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">서버 기준 상태: <b>{PAYMENT[o.paymentStatus] ?? o.paymentStatus}</b> · 5초마다 갱신</p>
      <div className="mt-6 rounded-2xl border bg-card p-5 text-left">
        <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">{o.orderNumber}</span><DemoTag /></div>
        <div className="mt-2 tabular font-display text-3xl font-bold text-[#142B45]">{won(o.totalAmount)}</div>
        <div className="mt-1 text-sm text-muted-foreground">{o.paymentMethod ? METHOD[o.paymentMethod] ?? o.paymentMethod : "-"} · {o.paymentMode} (실제 결제 아님)</div>
        <div className="mt-3"><OrderStatusTrio o={o} /></div>
        {ok && <p className="mt-3 text-sm">프런트에서 처리 후 완료됩니다. {o.orderType.includes("EXTENSION") && "연장은 처리 완료 시 퇴실 예정시간에 반영됩니다."}</p>}
      </div>
      <div className="mt-5 grid gap-2">
        {fail && canPay(o) && <Link href={`/guest/payment/${o.id}`} className="flex h-14 items-center justify-center rounded-xl bg-[#C9A66B] font-bold text-[#142B45]" data-testid="link-retry-payment">결제 다시 시도</Link>}
        <Link href="/guest/orders" className="flex h-14 items-center justify-center gap-1.5 rounded-xl bg-[#142B45] font-semibold text-[#F8F6F0]" data-testid="link-my-orders"><ReceiptText className="h-4 w-4" />신청 내역으로</Link>
      </div>
    </div>
  );
}
