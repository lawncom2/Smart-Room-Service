import { Link } from "wouter";
import { useListHotelOrders, getListHotelOrdersQueryKey } from "@workspace/api-client-react";
import { Clock, MoonStar, UtensilsCrossed, Package, Phone, ReceiptText, ChevronRight } from "lucide-react";
import { GuestShell } from "@/components/guest-shell";
import { useTitle, won, dt, FULFILL } from "@/lib/hotel";
import { cn } from "@/lib/utils";

export default function GuestHome() {
  useTitle("객실 서비스 홈", "객실에서 시간 연장, 음식 주문, 비품 요청");
  return (
    <GuestShell>
      {(g, ctx) => <Inner roomNumber={g.roomNumber} stayType={g.stayType} checkoutAt={g.checkoutAt} phone={ctx.settings.phone} dayRate={ctx.settings.dayRate} nightRate={ctx.settings.nightRate} />}
    </GuestShell>
  );
}

function Inner({ roomNumber, stayType, checkoutAt, phone, dayRate, nightRate }: { roomNumber: string; stayType: "DAY" | "NIGHT"; checkoutAt: string; phone: string; dayRate: number; nightRate: number }) {
  const orders = useListHotelOrders(undefined, { query: { refetchInterval: 5000, queryKey: getListHotelOrdersQueryKey() } });
  const active = (orders.data ?? []).filter((o) => !["COMPLETED", "CANCELLED"].includes(o.fulfillmentStatus));
  const tiles = [
    stayType === "DAY"
      ? { href: "/guest/services?tab=extension", icon: Clock, title: "대실 시간 연장", desc: `시간당 ${won(dayRate)} · 프런트 승인 후 확정`, feature: true }
      : { href: "/guest/services?tab=extension", icon: MoonStar, title: "숙박 퇴실시간 연장", desc: `시간당 ${won(nightRate)} · 프런트 승인 후 확정`, feature: true },
    { href: "/guest/services?tab=FOOD", icon: UtensilsCrossed, title: "음식 및 음료 주문", desc: "간편식 · 식사류 · 음료" },
    { href: "/guest/services?tab=AMENITY", icon: Package, title: "객실 비품 요청", desc: "수건 · 생수 · 청소 · 점검" },
    { href: "/guest/orders", icon: ReceiptText, title: "나의 신청 내역", desc: active.length ? `진행 중 ${active.length}건` : "신청 상태 확인" },
  ];
  return (
    <div className="rise">
      <section className="relative overflow-hidden bg-[#142B45] px-6 pb-10 pt-6 text-[#F8F6F0]">
        <img src={`${import.meta.env.BASE_URL}images/service.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />
        <div className="relative">
          <h1 className="font-display text-[28px] font-semibold leading-snug" data-testid="text-welcome">{roomNumber}호 고객님,<br />환영합니다.</h1>
          <p className="mt-2 text-[15px] text-[#F8F6F0]/80">필요하신 서비스를 선택해 주세요.</p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#C9A66B]/50 px-4 py-2 text-sm"><Clock className="h-4 w-4 text-[#C9A66B]" />퇴실 예정 {dt(checkoutAt)}</div>
        </div>
      </section>
      <div className="-mt-5 space-y-3 px-4">
        {tiles.map(({ href, icon: Icon, title, desc, feature }) => (
          <Link key={title} href={href} className={cn("flex min-h-[84px] items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm transition active:scale-[0.99]", feature && "border-[#C9A66B]")} data-testid={`link-tile-${title}`}>
            <div className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-2xl", feature ? "bg-[#C9A66B] text-[#142B45]" : "bg-[#142B45]/6 text-[#142B45]")}><Icon className="h-6 w-6" /></div>
            <div className="min-w-0 flex-1"><div className="text-[17px] font-bold text-[#142B45]">{title}</div><div className="text-sm text-muted-foreground">{desc}</div></div>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
        ))}
        <a href={`tel:${phone}`} className="flex min-h-[72px] items-center gap-4 rounded-2xl border border-dashed bg-card/60 p-4" data-testid="link-call-front">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#15803D]/10 text-[#15803D]"><Phone className="h-5 w-5" /></div>
          <div className="flex-1"><div className="font-bold text-[#142B45]">프런트 문의</div><div className="text-sm text-muted-foreground">{phone || "연락처 미등록"}</div></div>
        </a>
        {active.length > 0 && (
          <div className="rounded-2xl bg-[#C9A66B]/10 p-4">
            <div className="mb-2 text-xs font-bold tracking-wider text-[#8a6a35]">진행 중인 요청</div>
            {active.slice(0, 3).map((o) => (
              <Link key={o.id} href="/guest/orders" className="flex justify-between py-1.5 text-sm" data-testid={`link-active-${o.id}`}><span className="truncate">{o.items.map((i) => i.name).join(", ")}</span><span className="shrink-0 font-semibold text-[#142B45]">{FULFILL[o.fulfillmentStatus]}</span></Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
