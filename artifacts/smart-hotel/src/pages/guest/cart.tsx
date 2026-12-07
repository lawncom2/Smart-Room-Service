import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useListServices, useSubmitHotelOrder, getListHotelOrdersQueryKey } from "@workspace/api-client-react";
import { Minus, Plus, ShoppingBag, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { GuestShell, useCart, type CartLine } from "@/components/guest-shell";
import { EmptyState } from "@/components/hotel-ui";
import { useTitle, won, errMsg, useHotel, submissionKey, finishSubmission } from "@/lib/hotel";

export default function GuestCart() {
  useTitle("장바구니", "주문 전 수량과 요청사항 확인");
  return <GuestShell>{() => <Inner />}</GuestShell>;
}

function Inner() {
  const ctx = useHotel();
  const cart = useCart();
  const catalog = useListServices({ query: { refetchInterval: 5000 } });
  const submit = useSubmitHotelOrder();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [memo, setMemo] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const groups = (["FOOD", "AMENITY"] as const).map((t) => [t, cart.lines.filter((l) => l.serviceType === t)] as const).filter(([, l]) => l.length > 0);
  const unavailable = catalog.data ? cart.lines.filter(l => !catalog.data.some(s => s.id === l.serviceId && s.isActive && s.isAvailable && s.serviceType === l.serviceType)) : [];
  useEffect(() => {
    if (busy || !catalog.data) return;
    for (const line of cart.lines) {
      const live = catalog.data.find(s => s.id === line.serviceId && s.serviceType === line.serviceType);
      if (live && (live.price !== line.price || live.name !== line.name))
        cart.set({ ...line, price: live.price, name: live.name }, line.quantity);
    }
  }, [catalog.data, cart.lines, busy]);

  const send = async () => {
    if (sending.current || !ctx.data?.guest) return;
    if (unavailable.length || !catalog.data || catalog.isError) { setErr("현재 메뉴 정보를 확인하고 품절·비활성 항목을 제거해 주세요."); return; }
    sending.current = true; setBusy(true);
    setErr(null);
    let accepted = 0;
    try {
      for (const [t, lines] of groups) {
        const payload = { orderType: t, memo: memo.trim() || undefined, items: lines.map((l) => ({ serviceId: l.serviceId, quantity: l.quantity })) };
        const scope = `cart:${ctx.data.guest.id}:${t}`;
        await submit.mutateAsync({ data: { ...payload, idempotencyKey: submissionKey(scope, payload) } });
        cart.removeType(t);
        finishSubmission(scope);
        accepted++;
      }
      toast({ title: "주문이 접수되었습니다", description: "프런트에 즉시 전달되었습니다." });
      await qc.invalidateQueries({ queryKey: getListHotelOrdersQueryKey() });
      navigate("/guest/orders");
    } catch (e) {
      setErr(`${accepted ? `${accepted}건은 접수되었습니다. 남은 항목만 다시 접수해 주세요. ` : ""}${errMsg(e)}`);
      await qc.invalidateQueries({ queryKey: getListHotelOrdersQueryKey() });
    } finally { sending.current = false; setBusy(false); }
  };

  if (cart.count === 0) return <div className="p-5"><EmptyState icon={<ShoppingBag className="h-6 w-6" />} title="장바구니가 비어 있습니다" desc="음식·음료 또는 객실 비품을 담아 주세요." action={<Link href="/guest/services" className="inline-flex h-12 items-center rounded-xl bg-[#142B45] px-6 text-sm font-semibold text-[#F8F6F0]" data-testid="link-browse">서비스 보기</Link>} /></div>;

  return (
    <fieldset disabled={busy} className="rise space-y-4 px-4 pt-5" aria-busy={busy}>
      <h1 className="font-display text-2xl font-bold text-[#142B45]">장바구니</h1>
      {unavailable.length > 0 && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">현재 주문할 수 없는 항목: {unavailable.map(l => l.name).join(", ")}. 수량을 0으로 변경해 제거해 주세요.</p>}
      {catalog.isError && <p role="alert" className="text-sm text-red-700">메뉴 정보 갱신에 실패했습니다. <button className="underline" onClick={() => catalog.refetch()}>다시 확인</button></p>}
      {groups.map(([t, lines]) => (
        <div key={t} className="rounded-2xl border bg-card">
          <div className="border-b px-4 py-2.5 text-xs font-bold tracking-wider text-[#8a6a35]">{t === "FOOD" ? "음식·음료 주문" : "비품·서비스 요청"}</div>
          {lines.map((l: CartLine) => (
            <div key={l.serviceId} className="flex items-center gap-3 border-b px-4 py-3 last:border-0" data-testid={`row-cart-${l.serviceId}`}>
              <div className="flex-1"><div className="font-semibold">{l.name}</div><div className="text-sm text-muted-foreground">{l.price === 0 ? "무료" : won(l.price)}</div></div>
              <div className="flex items-center rounded-xl border">
                <button className="grid h-11 w-10 place-items-center" onClick={() => cart.set(l, l.quantity - 1)} aria-label="감소" data-testid={`button-cart-dec-${l.serviceId}`}><Minus className="h-4 w-4" /></button>
                <span className="w-6 text-center tabular font-bold">{l.quantity}</span>
                <button className="grid h-11 w-10 place-items-center" onClick={() => cart.set(l, l.quantity + 1)} aria-label="증가" data-testid={`button-cart-inc-${l.serviceId}`}><Plus className="h-4 w-4" /></button>
              </div>
              <div className="w-20 text-right tabular font-semibold">{won(l.price * l.quantity)}</div>
            </div>
          ))}
        </div>
      ))}
      <Textarea value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="주문 요청사항 (예: 얼음 많이, 문 앞에 두세요)" className="min-h-20 text-base" maxLength={1000} data-testid="input-cart-memo" />
      <div className="rounded-2xl bg-[#142B45] p-5 text-[#F8F6F0]">
        <div className="flex items-center justify-between"><span>예상 합계</span><span className="tabular font-display text-2xl font-bold" data-testid="text-cart-total">{won(cart.total)}</span></div>
        <p className="mt-1 text-xs text-[#F8F6F0]/65">최종 금액은 서버의 현재 가격 기준으로 계산됩니다. 유료 주문은 접수 후 결제 단계가 진행됩니다. (교육용 모의 결제)</p>
      </div>
      {err && <div className="rounded-xl bg-[#DC2626]/8 px-4 py-3 text-sm text-[#b91c1c]" data-testid="text-cart-error">{err}</div>}
      {err && <Link href="/guest/orders" className="block py-2 text-sm underline">접수된 신청 내역 확인</Link>}
      <Button className="h-14 w-full text-base" onClick={send} disabled={busy || unavailable.length > 0 || !catalog.data || catalog.isError} data-testid="button-submit-order">{busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Send className="mr-2 h-5 w-5" />}주문 접수하기</Button>
    </fieldset>
  );
}
