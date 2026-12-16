import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useListHotelOrders, getListHotelOrdersQueryKey, useActOnOrder, type HotelSettings, type OrderActionMethod } from "@workspace/api-client-react";
import { Landmark, Wallet, CreditCard, Loader2, ShieldCheck, ArrowLeft, Link2Off, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GuestShell } from "@/components/guest-shell";
import { DemoTag, ErrorState, Pill } from "@/components/hotel-ui";
import { OrderStatusTrio } from "@/components/order-detail";
import { useTitle, won, dt, METHOD, errMsg, useInvalidateAll } from "@/lib/hotel";
import { canPay } from "@/pages/guest/orders";
import { cn } from "@/lib/utils";

const ICON: Record<string, typeof Wallet> = { BANK: Landmark, NAVER: Wallet, KAKAO: Wallet, CARD: CreditCard };

export default function GuestPayment() {
  useTitle("결제", "교육용 모의 결제 - 실제 금전 거래 없음");
  return <GuestShell>{(_, ctx) => <Inner s={ctx.settings} tossConnected={ctx.tossConnected} />}</GuestShell>;
}

function Inner({ s, tossConnected }: { s: HotelSettings; tossConnected: boolean }) {
  const { orderId } = useParams<{ orderId: string }>();
  const id = Number(orderId);
  const orders = useListHotelOrders(undefined, { query: { refetchInterval: 5000, queryKey: getListHotelOrdersQueryKey() } });
  const act = useActOnOrder();
  const invalidate = useInvalidateAll();
  const [, navigate] = useLocation();
  const [method, setMethod] = useState<OrderActionMethod | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const o = orders.data?.find((x) => x.id === id);

  if (orders.isLoading) return <div className="space-y-3 p-4"><Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>;
  if (orders.isError) return <div className="p-4"><ErrorState error={orders.error} onRetry={() => orders.refetch()} /></div>;
  if (!o) return <div className="p-6 text-center text-sm text-muted-foreground">주문을 찾을 수 없습니다. <Link href="/guest/orders" className="underline" data-testid="link-back-orders">신청 내역</Link></div>;

  const run = async (action: "pay" | "simulate_success" | "simulate_failure", m?: OrderActionMethod) => {
    setErr(null); setBusy(action);
    try {
      await act.mutateAsync({ id: o.id, data: { action, method: m } });
      await invalidate();
      if (action !== "pay" || m === "BANK") navigate(`/guest/payment/result?orderId=${o.id}`);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(null); }
  };

  const pending = o.paymentStatus === "PAYMENT_PENDING";
  const selectable = canPay(o) && !pending;
  const current = (o.paymentMethod ?? method) as OrderActionMethod | null;

  return (
    <div className="rise space-y-4 px-4 pt-5">
      <Link href="/guest/orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground" data-testid="link-back"><ArrowLeft className="h-4 w-4" />신청 내역</Link>
      <div className="rounded-2xl border-2 border-[#C9A66B] bg-[#C9A66B]/10 p-4">
        <div className="flex items-center gap-2 font-bold text-[#142B45]"><ShieldCheck className="h-5 w-5 text-[#8a6a35]" />교육용 모의 결제 <DemoTag /></div>
        <p className="mt-1 text-sm">실제 금전 거래가 발생하지 않습니다. 카드번호 등 결제 정보를 입력하지 마세요.</p>
      </div>
      <div className="rounded-2xl bg-[#142B45] p-5 text-[#F8F6F0]">
        <div className="text-xs text-[#C9A66B]">{o.orderNumber}</div>
        <div className="mt-1 text-sm text-[#F8F6F0]/80">{o.items.map((i) => `${i.name} x${i.quantity}`).join(", ")}</div>
        <div className="mt-3 tabular font-display text-3xl font-bold" data-testid="text-pay-amount">{won(o.totalAmount)}</div>
        {o.paymentDeadline && <div className="mt-1 text-xs text-[#F8F6F0]/70">결제 기한 {dt(o.paymentDeadline)} · 기한이 지나면 임시 확보가 해제됩니다.</div>}
        <div className="mt-3"><OrderStatusTrio o={o} /></div>
      </div>

      {selectable && (
        <>
          <div className="text-sm font-semibold text-[#142B45]">결제수단 선택</div>
          <div className="grid grid-cols-2 gap-2">
            {(["BANK", "NAVER", "KAKAO", "CARD"] as OrderActionMethod[]).map((m) => {
              const on = s.enabledMethods.includes(m);
              const Icon = ICON[m];
              return (
                <button key={m} disabled={!on} onClick={() => setMethod(m)} className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border bg-card text-[15px] font-semibold disabled:opacity-40", method === m && "border-[#142B45] ring-2 ring-[#142B45]")} data-testid={`button-method-${m}`}>
                  <Icon className="h-5 w-5 text-[#8a6a35]" />{METHOD[m]}<span className="text-[11px] font-normal text-muted-foreground">{!on ? "사용 안 함" : m === "BANK" ? "직원 입금 확인" : "모의 결제"}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between rounded-xl border border-dashed px-4 py-2.5 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><Link2Off className="h-3.5 w-3.5" />토스페이먼츠·카카오페이 외부 테스트 결제</span><Pill tone="neutral" label={tossConnected ? "연동됨" : "미연동"} /></div>
          {method === "BANK" && <BankGuide guide={s.bankGuide} amount={o.totalAmount} orderNumber={o.orderNumber} />}
          {err && <div className="rounded-xl bg-[#DC2626]/8 px-4 py-3 text-sm text-[#b91c1c]" data-testid="text-pay-error">{err}</div>}
          <Button className="h-14 w-full text-base" disabled={!method || !!busy} onClick={() => method && run("pay", method)} data-testid="button-pay">
            {busy === "pay" && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}{method ? `${METHOD[method]}(으)로 ${method === "BANK" ? "입금 안내 받기" : "모의 결제 진행"}` : "결제수단을 선택하세요"}
          </Button>
        </>
      )}

      {pending && current === "BANK" && (
        <>
          <BankGuide guide={s.bankGuide} amount={o.totalAmount} orderNumber={o.orderNumber} />
          <div className="rounded-2xl border bg-card p-4 text-sm"><Loader2 className="mr-1.5 inline h-4 w-4 animate-spin text-[#8a6a35]" />프런트 직원의 입금 확인을 기다리고 있습니다. "입금했다"는 표시만으로는 결제가 완료되지 않습니다.</div>
          <Link href={`/guest/payment/result?orderId=${o.id}`} className="flex h-12 items-center justify-center rounded-xl border text-sm font-semibold" data-testid="link-result">결제 상태 확인</Link>
        </>
      )}

      {pending && current && current !== "BANK" && (
        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between"><div className="font-bold text-[#142B45]">{METHOD[current]} 모의 결제창</div><DemoTag /></div>
          <p className="mt-1 text-sm text-muted-foreground">실제 결제사 화면이 아닌 교육용 시뮬레이터입니다. 결과를 선택하면 서버가 상태를 기록합니다.</p>
          {err && <div className="mt-3 rounded-xl bg-[#DC2626]/8 px-4 py-3 text-sm text-[#b91c1c]">{err}</div>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button className="h-14 bg-[#15803D] text-base hover:bg-[#15803D]/90" disabled={!!busy} onClick={() => run("simulate_success")} data-testid="button-simulate-success">{busy === "simulate_success" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-5 w-5" />}결제 성공</Button>
            <Button variant="outline" className="h-14 border-[#DC2626]/40 text-base text-[#b91c1c]" disabled={!!busy} onClick={() => run("simulate_failure")} data-testid="button-simulate-failure">{busy === "simulate_failure" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <XCircle className="mr-1.5 h-5 w-5" />}결제 실패</Button>
          </div>
        </div>
      )}

      {!selectable && !pending && (
        <div className="rounded-2xl border bg-card p-5 text-center text-sm">
          현재 결제할 수 없는 상태입니다.
          <Link href={`/guest/payment/result?orderId=${o.id}`} className="mt-3 flex h-12 items-center justify-center rounded-xl bg-[#142B45] font-semibold text-[#F8F6F0]" data-testid="link-view-result">결제 결과 보기</Link>
        </div>
      )}
    </div>
  );
}

function BankGuide({ guide, amount, orderNumber }: { guide: string; amount: number; orderNumber: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 text-sm" data-testid="panel-bank-guide">
      <div className="mb-2 flex items-center gap-2 font-bold text-[#142B45]"><Landmark className="h-4 w-4 text-[#8a6a35]" />계좌입금 안내 <DemoTag /></div>
      <dl className="space-y-1.5">
        <div className="flex justify-between"><dt className="text-muted-foreground">입금 금액</dt><dd className="tabular font-bold">{won(amount)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">입금자명 (주문번호)</dt><dd className="font-mono font-bold">{orderNumber}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">은행 / 계좌</dt><dd>교육용 가상계좌</dd></div>
      </dl>
      {guide && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-muted p-3 text-[13px]">{guide}</p>}
      <p className="mt-2 text-xs text-muted-foreground">실제 계좌가 아닙니다. 프런트 직원이 가상 입금 내역을 확인하면 결제가 확인됩니다.</p>
    </div>
  );
}
