import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  useGetHotelDashboard, getGetHotelDashboardQueryKey, useListHotelOrders, getListHotelOrdersQueryKey,
  useListRooms, getListRoomsQueryKey, type HotelOrder,
} from "@workspace/api-client-react";
import { BedDouble, DoorOpen, Inbox, Hourglass, Wallet, Cog, CircleCheckBig, Coins, ArrowRight, Clock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, Panel, ErrorState, Pill, DemoTag, EmptyState } from "@/components/hotel-ui";
import { OrderDetailDialog, OrderStatusTrio } from "@/components/order-detail";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, won, hm, dt, ORDER_TYPE, ROOM_STATUS, STAY_TYPE } from "@/lib/hotel";
import { cn } from "@/lib/utils";

function Body() {
  const ctx = useHotel();
  const user = ctx.data?.user;
  const q = { enabled: !!user, refetchInterval: 5000 };
  const dash = useGetHotelDashboard(undefined, { query: { ...q, queryKey: getGetHotelDashboardQueryKey() } });
  const orders = useListHotelOrders(undefined, { query: { ...q, queryKey: getListHotelOrdersQueryKey() } });
  const rooms = useListRooms({ query: { ...q, queryKey: getListRoomsQueryKey() } });
  const [sel, setSel] = useState<HotelOrder | null>(null);
  const selected = sel ? (orders.data ?? []).find((o) => o.id === sel.id) ?? sel : null;

  const lanes = useMemo(() => {
    const list = orders.data ?? [];
    return {
      approval: list.filter((o) => o.approvalStatus === "PENDING"),
      payment: list.filter((o) => ["PAYMENT_PENDING", "UNPAID", "FAILED"].includes(o.paymentStatus) && o.approvalStatus !== "PENDING" && !["CANCELLED", "COMPLETED"].includes(o.fulfillmentStatus)),
      processing: list.filter((o) => o.fulfillmentStatus === "PROCESSING" || (o.fulfillmentStatus === "REQUESTED" && ["PAID", "NOT_REQUIRED"].includes(o.paymentStatus) && o.approvalStatus !== "PENDING")),
      done: list.filter((o) => o.fulfillmentStatus === "COMPLETED").slice(0, 8),
    };
  }, [orders.data]);

  const d = dash.data;
  const kpis = d ? [
    { k: "전체 객실", v: d.totalRooms, icon: BedDouble },
    { k: "이용 중 객실", v: d.occupiedRooms, icon: DoorOpen },
    { k: "신규 신청", v: d.newOrders, icon: Inbox, hot: d.newOrders > 0 },
    { k: "승인 대기", v: d.pendingApproval, icon: Hourglass, hot: d.pendingApproval > 0 },
    { k: "결제 대기", v: d.pendingPayment, icon: Wallet },
    { k: "처리 진행", v: d.processing, icon: Cog },
    { k: "처리 완료", v: d.completed, icon: CircleCheckBig },
  ] : [];

  return (
    <>
      <PageHeader eyebrow="FRONT DESK OVERVIEW" title="프런트 통합관리" desc={`${ctx.data?.activeSession ? `${ctx.data.activeSession.name} · ` : ""}${dt(new Date().toISOString(), { year: "numeric", month: "long", day: "numeric", weekday: "long", hour: undefined, minute: undefined })} · 5초마다 서버 데이터를 다시 조회합니다.`} />
      {dash.isError && <div className="mb-6"><ErrorState error={dash.error} onRetry={() => dash.refetch()} /></div>}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {dash.isLoading && Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
          {kpis.map(({ k, v, icon: Icon, hot }) => (
            <div key={k} className={cn("rounded-2xl border bg-card p-4", hot && "border-[#C9A66B] bg-[#C9A66B]/8")} data-testid={`kpi-${k}`}>
              <Icon className={cn("h-5 w-5", hot ? "text-[#8a6a35]" : "text-[#142B45]/60")} />
              <div className="mt-3 tabular text-3xl font-bold text-[#142B45]">{v}</div>
              <div className="text-xs font-medium text-muted-foreground">{k}</div>
            </div>
          ))}
        </div>
        <div className="relative overflow-hidden rounded-2xl bg-[#142B45] p-5 text-[#F8F6F0]">
          <div className="flex items-center justify-between"><span className="text-xs tracking-[0.2em] text-[#C9A66B]">금일 서비스 주문 금액</span><DemoTag /></div>
          {d ? <div className="mt-3 tabular font-display text-3xl font-bold" data-testid="text-today-amount">{won(d.todayAmount)}</div> : <Skeleton className="mt-3 h-9 w-40 bg-white/10" />}
          <div className="mt-1 text-xs text-[#F8F6F0]/70">교육용 금액 · 실제 매출 아님</div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-xs">
            <div><div className="text-[#F8F6F0]/60">실제 매출</div><div className="tabular text-base font-semibold">{won(d?.actualRevenue ?? 0)}</div></div>
            <div><div className="text-[#F8F6F0]/60">승인율</div><div className="tabular text-base font-semibold">{d ? `${d.approvalRate.toFixed(1)}%` : "-"}</div></div>
          </div>
          <Coins className="absolute -bottom-4 -right-4 h-24 w-24 text-[#C9A66B]/10" />
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-4">
        <Lane title="승인 대기" tone="warning" list={lanes.approval} loading={orders.isLoading} onOpen={setSel} />
        <Lane title="결제 대기" tone="gold" list={lanes.payment} loading={orders.isLoading} onOpen={setSel} />
        <Lane title="처리 중 / 처리 가능" tone="navy" list={lanes.processing} loading={orders.isLoading} onOpen={setSel} />
        <Lane title="최근 완료" tone="success" list={lanes.done} loading={orders.isLoading} onOpen={setSel} />
      </div>
      {orders.isError && <div className="mt-4"><ErrorState error={orders.error} onRetry={() => orders.refetch()} /></div>}

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="객실별 이용 현황" action={<Link href="/front/rooms" className="flex items-center gap-1 text-sm font-medium text-[#8a6a35]" data-testid="link-rooms">객실 관리<ArrowRight className="h-4 w-4" /></Link>}>
          {rooms.isLoading && <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>}
          {rooms.isError && <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
            {(rooms.data ?? []).filter((r) => r.isActive).map((r) => (
              <div key={r.id} className={cn("rounded-xl border p-3", r.status === "OCCUPIED" && "border-[#142B45]/30 bg-[#142B45]/5", r.status === "CHECKOUT_SOON" && "border-[#D97706]/40 bg-[#D97706]/5")} data-testid={`card-room-${r.id}`}>
                <div className="flex items-center justify-between"><span className="font-display text-lg font-bold text-[#142B45]">{r.number}</span>{r.activeOrders > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#C9A66B] px-1 text-[11px] font-bold text-[#142B45]">{r.activeOrders}</span>}</div>
                <Pill code={r.status} label={ROOM_STATUS[r.status]} className="mt-1" />
                {r.stay && <div className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground"><Clock className="h-3 w-3" />{STAY_TYPE[r.stay.stayType]} ~{hm(r.stay.checkoutAt)}</div>}
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="최근 거래 이력" action={<Link href="/front/orders" className="flex items-center gap-1 text-sm font-medium text-[#8a6a35]" data-testid="link-orders">전체 주문<ArrowRight className="h-4 w-4" /></Link>}>
          <div className="divide-y">
            {(orders.data ?? []).slice(0, 8).map((o) => (
              <button key={o.id} onClick={() => setSel(o)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-muted/40" data-testid={`row-recent-${o.id}`}>
                <div className="w-12 font-display font-bold text-[#142B45]">{o.roomNumber}</div>
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{ORDER_TYPE[o.orderType] ?? o.orderType} · {o.items.map((i) => i.name).join(", ")}</div><div className="text-xs text-muted-foreground">{dt(o.createdAt)}</div></div>
                <div className="tabular text-sm font-semibold">{won(o.totalAmount)}</div>
              </button>
            ))}
            {orders.data?.length === 0 && <div className="py-8 text-center text-sm text-muted-foreground">아직 거래가 없습니다.</div>}
          </div>
        </Panel>
      </div>
      <OrderDetailDialog order={selected} isAdmin={user?.role === "ADMIN"} onClose={() => setSel(null)} />
    </>
  );
}

function Lane({ title, tone, list, loading, onOpen }: { title: string; tone: "warning" | "gold" | "navy" | "success"; list: HotelOrder[]; loading: boolean; onOpen: (o: HotelOrder) => void }) {
  const bar = { warning: "bg-[#D97706]", gold: "bg-[#C9A66B]", navy: "bg-[#142B45]", success: "bg-[#15803D]" }[tone];
  return (
    <div className="flex flex-col rounded-2xl border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-3"><span className={cn("h-2.5 w-2.5 rounded-full", bar)} /><span className="text-sm font-bold text-[#142B45]">{title}</span><span className="ml-auto tabular text-sm text-muted-foreground">{list.length}</span></div>
      <div className="max-h-[380px] flex-1 space-y-2 overflow-y-auto p-3">
        {loading && <Skeleton className="h-20" />}
        {!loading && list.length === 0 && <EmptyState icon={<Inbox className="h-6 w-6" />} title="비어 있음" />}
        {list.map((o) => (
          <button key={o.id} onClick={() => onOpen(o)} className="w-full rounded-xl border bg-background p-3 text-left transition hover:border-[#C9A66B]" data-testid={`card-order-${o.id}`}>
            <div className="flex items-center justify-between"><span className="font-display font-bold text-[#142B45]">{o.roomNumber}호</span><span className="tabular text-sm font-semibold">{won(o.totalAmount)}</span></div>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">{ORDER_TYPE[o.orderType] ?? o.orderType} · {hm(o.createdAt)}</div>
            <div className="mt-2"><OrderStatusTrio o={o} /></div>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  useTitle("프런트 통합관리", "객실 현황, 신규 신청, 승인·결제·처리 대기를 한 화면에서");
  return <StaffShell><Body /></StaffShell>;
}
