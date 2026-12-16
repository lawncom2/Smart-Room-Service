import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useListServices, getListServicesQueryKey, useSubmitHotelOrder, getListHotelOrdersQueryKey, type GuestStay, type HotelSettings } from "@workspace/api-client-react";
import { Minus, Plus, Clock, Loader2, ShoppingBag, Search, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { GuestShell, useCart } from "@/components/guest-shell";
import { ErrorState } from "@/components/hotel-ui";
import { useTitle, won, dt, errMsg, submissionKey, finishSubmission } from "@/lib/hotel";
import { cn } from "@/lib/utils";
import { matchesTextSearch } from "@/lib/search";

type Tab = "extension" | "FOOD" | "AMENITY";

export default function GuestServices() {
  useTitle("서비스 선택", "시간 연장, 음식·음료, 객실 비품 요청");
  return <GuestShell>{(g, ctx) => <Inner g={g} s={ctx.settings} />}</GuestShell>;
}

function Inner({ g, s }: { g: GuestStay; s: HotelSettings }) {
  const search = useSearch();
  const initial = (new URLSearchParams(search).get("tab") as Tab | null) ?? "FOOD";
  const [tab, setTab] = useState<Tab>(["extension", "FOOD", "AMENITY"].includes(initial) ? initial : "FOOD");
  const tabs: [Tab, string][] = [["FOOD", "음식·음료"], ["AMENITY", "비품·요청"], ["extension", g.stayType === "DAY" ? "대실 연장" : "퇴실 연장"]];
  return (
    <div>
      <div className="sticky top-[60px] z-10 grid grid-cols-3 gap-1 border-b bg-background/95 p-2 backdrop-blur">
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("h-12 rounded-xl text-[15px] font-semibold", tab === k ? "bg-[#142B45] text-[#F8F6F0]" : "text-muted-foreground")} data-testid={`tab-guest-${k}`}>{l}</button>
        ))}
      </div>
      {tab === "extension" ? <Extension g={g} s={s} /> : <Catalog key={tab} type={tab} />}
    </div>
  );
}

function Catalog({ type }: { type: "FOOD" | "AMENITY" }) {
  const services = useListServices({ query: { queryKey: getListServicesQueryKey(), refetchInterval: 5000 } });
  const cart = useCart();
  const [cat, setCat] = useState("전체");
  const [q, setQ] = useState("");
  const list = useMemo(() => (services.data ?? []).filter((x) => x.isActive && x.serviceType === type), [services.data, type]);
  const cats = ["전체", ...new Set(list.map((x) => x.category))];
  const shown = list.filter((x) => (cat === "전체" || x.category === cat) && matchesTextSearch(q, [x.name, x.description]));

  return (
    <>
      <div className={cn("rise px-4 pt-4", cart.count > 0 && "pb-24")}>
        <div className="relative"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색" className="h-12 pl-10 text-base" data-testid="input-guest-search" /></div>
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {cats.map((c) => <button key={c} onClick={() => setCat(c)} className={cn("h-10 shrink-0 rounded-full border px-4 text-sm font-medium", cat === c ? "border-[#C9A66B] bg-[#C9A66B]/15 text-[#142B45]" : "bg-card")} data-testid={`button-cat-${c}`}>{c}</button>)}
        </div>
        {services.isLoading && <div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>}
        {services.isError && <div className="mt-4"><ErrorState error={services.error} onRetry={() => services.refetch()} /></div>}
        <div className="mt-4 space-y-3">
          {shown.map((x) => {
            const n = cart.qty(x.id);
            const line = { serviceId: x.id, name: x.name, price: x.price, serviceType: type };
            return (
              <div key={x.id} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-4", !x.isAvailable && "opacity-60")} data-testid={`card-service-${x.id}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="text-[17px] font-bold text-[#142B45]">{x.name}</span>{!x.isAvailable && <span className="rounded bg-[#DC2626]/10 px-1.5 py-0.5 text-xs font-bold text-[#b91c1c]">품절</span>}</div>
                  <div className="text-sm text-muted-foreground">{x.description}</div>
                  <div className="mt-1 tabular font-semibold text-[#8a6a35]">{x.price === 0 ? "무료" : won(x.price)}</div>
                </div>
                {x.isAvailable && (n === 0 ? (
                  <Button className="h-12 px-5" onClick={() => cart.set(line, 1)} data-testid={`button-add-${x.id}`}>담기</Button>
                ) : (
                  <div className="flex items-center rounded-xl border">
                    <button className="grid h-12 w-11 place-items-center" onClick={() => cart.set(line, n - 1)} aria-label="수량 감소" data-testid={`button-dec-${x.id}`}><Minus className="h-4 w-4" /></button>
                    <span className="w-7 text-center tabular font-bold" data-testid={`text-qty-${x.id}`}>{n}</span>
                    <button className="grid h-12 w-11 place-items-center" onClick={() => cart.set(line, n + 1)} aria-label="수량 증가" data-testid={`button-inc-${x.id}`}><Plus className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            );
          })}
          {services.data && shown.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">표시할 서비스가 없습니다.</p>}
        </div>
      </div>
      {cart.count > 0 && (
        <Link href="/guest/cart" className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex h-14 w-[calc(100%-2rem)] max-w-[416px] -translate-x-1/2 items-center justify-between rounded-2xl bg-[#142B45] px-5 text-[#F8F6F0] shadow-lg" data-testid="link-go-cart">
          <span className="flex items-center gap-2 font-semibold"><ShoppingBag className="h-5 w-5 text-[#C9A66B]" />장바구니 {cart.count}개</span><span className="tabular font-bold">{won(cart.total)} 예상</span>
        </Link>
      )}
    </>
  );
}

function Extension({ g, s }: { g: GuestStay; s: HotelSettings }) {
  const isDay = g.stayType === "DAY";
  const rate = isDay ? s.dayRate : s.nightRate;
  const [hours, setHours] = useState(1);
  const [memo, setMemo] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const sending = useRef(false);
  useEffect(() => { setHours(h => Math.min(h, s.maxExtensionHours)); }, [s.maxExtensionHours]);
  const submit = useSubmitHotelOrder();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const requested = new Date(new Date(g.checkoutAt).getTime() + hours * 3600_000).toISOString();
  const options = [1, 2, 3].filter((h) => h <= s.maxExtensionHours);

  const go = async () => {
    if (sending.current) return;
    sending.current = true;
    setErr(null);
    try {
      const payload = { orderType: isDay ? "DAY_EXTENSION" as const : "NIGHT_EXTENSION" as const, hours, memo: memo.trim() || undefined };
      const scope = `extension:${g.id}:${g.checkoutAt}`;
      const r = await submit.mutateAsync({ data: { ...payload, idempotencyKey: submissionKey(scope, payload) } });
      finishSubmission(scope);
      toast({ title: "연장 신청 접수", description: r.message });
      await qc.invalidateQueries({ queryKey: getListHotelOrdersQueryKey() });
      navigate("/guest/orders");
    } catch (e) { setErr(errMsg(e)); } finally { sending.current = false; }
  };

  return (
    <div className="rise space-y-4 px-4 pt-5">
      <div className="rounded-2xl bg-[#142B45] p-5 text-[#F8F6F0]">
        <div className="text-xs tracking-[0.2em] text-[#C9A66B]">{isDay ? "대실 시간 연장" : "숙박 퇴실시간 연장"}</div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div><div className="text-[#F8F6F0]/60">객실번호</div><div className="text-lg font-bold">{g.roomNumber}호</div></div>
          <div><div className="text-[#F8F6F0]/60">{isDay ? "현재 종료 예정" : "기존 퇴실 예정"}</div><div className="text-lg font-bold">{dt(g.checkoutAt)}</div></div>
          <div><div className="text-[#F8F6F0]/60">연장 가능 단위</div><div className="font-semibold">1시간 (최대 {s.maxExtensionHours}시간)</div></div>
          <div><div className="text-[#F8F6F0]/60">시간당 요금</div><div className="font-semibold">{won(rate)}</div></div>
        </div>
      </div>
      <div>
        <div className="mb-2 text-sm font-semibold text-[#142B45]">연장 희망 시간</div>
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((h) => (
            <button key={h} disabled={!options.includes(h)} onClick={() => setHours(h)} className={cn("h-16 rounded-2xl border text-lg font-bold disabled:opacity-35", hours === h ? "border-[#C9A66B] bg-[#C9A66B]/15 text-[#142B45] ring-2 ring-[#C9A66B]" : "bg-card")} data-testid={`button-hours-${h}`}>{h}시간</button>
          ))}
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-4">
        <div className="flex justify-between py-1 text-[15px]"><span className="text-muted-foreground">변경 희망 {isDay ? "종료" : "퇴실"}시간</span><b data-testid="text-requested-checkout">{dt(requested)}</b></div>
        <div className="flex justify-between py-1 text-[15px]"><span className="text-muted-foreground">예상 추가 요금</span><b className="tabular text-xl text-[#142B45]" data-testid="text-extension-estimate">{won(rate * hours)}</b></div>
        <p className="mt-1 text-xs text-muted-foreground">최종 금액은 서버에서 계산됩니다. 교육용 모의 금액입니다.</p>
      </div>
      <Textarea value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="요청사항 (선택)" className="min-h-20 text-base" maxLength={1000} data-testid="input-extension-memo" />
      <div className="flex gap-2 rounded-xl bg-[#C9A66B]/10 p-3 text-sm"><Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6a35]" />신청 즉시 확정되지 않습니다. 프런트에서 다음 예약과 청소시간을 확인한 뒤 승인하면 결제 안내가 표시됩니다.</div>
      {err && <div className="rounded-xl bg-[#DC2626]/8 px-4 py-3 text-sm text-[#b91c1c]" data-testid="text-extension-error">{err}</div>}
      <Button className="h-14 w-full text-base" onClick={go} disabled={submit.isPending} data-testid="button-submit-extension">{submit.isPending ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Clock className="mr-2 h-5 w-5" />}{hours}시간 연장 신청</Button>
    </div>
  );
}
