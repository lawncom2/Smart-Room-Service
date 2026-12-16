import { useMemo, useState } from "react";
import {
  useListHotelOrders,
  getListHotelOrdersQueryKey,
  useListTrainingSessions,
  getListTrainingSessionsQueryKey,
  type HotelOrder,
} from "@workspace/api-client-react";
import { Search, ClipboardList, FilterX, Layers } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, ErrorState, ListSkeleton, EmptyState, DemoTag } from "@/components/hotel-ui";
import { OrderDetailDialog, OrderStatusTrio } from "@/components/order-detail";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, won, dt, ORDER_TYPE, APPROVAL, PAYMENT, FULFILL, METHOD } from "@/lib/hotel";
import { matchesTextSearch } from "@/lib/search";

function F({ value, onChange, map, label, id }: { value: string; onChange: (v: string) => void; map: Record<string, string>; label: string; id: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-11 w-full sm:w-40" data-testid={`select-${id}`}><SelectValue placeholder={label} /></SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">{label}: 전체</SelectItem>
        {Object.entries(map).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function Body() {
  const ctx = useHotel();
  const user = ctx.data?.user;
  const [sessionFilter, setSessionFilter] = useState("ACTIVE");
  const sessionsQuery = useListTrainingSessions({
    query: { enabled: !!user, refetchInterval: 5000, queryKey: getListTrainingSessionsQueryKey() },
  });
  const orderParams =
    sessionFilter === "ALL" ? { sessionId: 0 } : sessionFilter === "ACTIVE" ? undefined : { sessionId: Number(sessionFilter) };
  const orders = useListHotelOrders(orderParams, {
    query: { enabled: !!user, refetchInterval: 5000, queryKey: getListHotelOrdersQueryKey(orderParams) },
  });
  const [q, setQ] = useState("");
  const [type, setType] = useState("ALL");
  const [ap, setAp] = useState("ALL");
  const [pay, setPay] = useState("ALL");
  const [ful, setFul] = useState("ALL");
  const [sel, setSel] = useState<HotelOrder | null>(null);

  const list = useMemo(() => (orders.data ?? []).filter((o) => {
    if (!matchesTextSearch(q, [o.roomNumber, o.orderNumber, ...o.items.map(i => i.name), o.assignedTo, o.trainingSessionLabel])) return false;
    if (type !== "ALL" && o.orderType !== type) return false;
    if (ap !== "ALL" && o.approvalStatus !== ap) return false;
    if (pay !== "ALL" && o.paymentStatus !== pay) return false;
    if (ful !== "ALL" && o.fulfillmentStatus !== ful) return false;
    return true;
  }), [orders.data, q, type, ap, pay, ful]);
  const selected = sel ? (orders.data ?? []).find((o) => o.id === sel.id) ?? sel : null;
  const reset = () => { setQ(""); setType("ALL"); setAp("ALL"); setPay("ALL"); setFul("ALL"); setSessionFilter("ACTIVE"); };

  return (
    <>
      <PageHeader
        eyebrow="ORDERS"
        title="주문 관리"
        desc="승인·결제·처리 상태가 분리되어 있습니다. 행을 눌러 상세 확인 및 처리하세요. 완료된 기록은 회차별로 보존되며 삭제되지 않습니다."
        actions={
          <Select value={sessionFilter} onValueChange={setSessionFilter}>
            <SelectTrigger className="h-11 w-56 bg-card" data-testid="select-orders-session">
              <div className="flex items-center gap-1.5 truncate">
                <Layers className="h-4 w-4 shrink-0 text-[#8a6a35]" />
                <SelectValue placeholder="실습 회차" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ACTIVE">
                현재 회차{ctx.data?.activeSession ? ` (${ctx.data.activeSession.name})` : ""}
              </SelectItem>
              <SelectItem value="ALL">전체 회차</SelectItem>
              {(sessionsQuery.data?.sessions ?? []).map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name} {s.status === "ACTIVE" ? "(진행 중)" : "(종료)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <div className="mb-4 flex flex-col gap-2 rounded-2xl border bg-card p-3 lg:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="객실번호 · 주문번호 · 상품명 · 담당자 검색" className="h-11 pl-9" data-testid="input-search-orders" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <F id="type" value={type} onChange={setType} map={ORDER_TYPE} label="유형" />
          <F id="approval" value={ap} onChange={setAp} map={APPROVAL} label="승인" />
          <F id="payment" value={pay} onChange={setPay} map={PAYMENT} label="결제" />
          <F id="fulfillment" value={ful} onChange={setFul} map={FULFILL} label="처리" />
          <Button variant="ghost" className="h-11" onClick={reset} data-testid="button-reset-filters"><FilterX className="mr-1 h-4 w-4" />초기화</Button>
        </div>
      </div>
      {orders.isLoading && <ListSkeleton rows={8} />}
      {orders.isError && <ErrorState error={orders.error} onRetry={() => orders.refetch()} />}
      {orders.data && list.length === 0 && <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="조건에 맞는 주문이 없습니다" desc="필터를 초기화하거나 고객 화면에서 실습 주문을 넣어 보세요." />}
      {list.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-[#142B45] text-left text-xs text-[#F8F6F0]">
              <tr>{["주문번호", "객실", "신청 시간", "유형", "신청 내용", "금액", "결제 수단", "승인 / 결제 / 처리", "담당 직원"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id} onClick={() => setSel(o)} className="cursor-pointer border-b last:border-0 hover:bg-[#C9A66B]/6" data-testid={`row-order-${o.id}`}>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs">{o.orderNumber}</div>
                    {sessionFilter !== "ACTIVE" && o.trainingSessionLabel && (
                      <div className="mt-0.5 text-[11px] text-[#8a6a35]">{o.trainingSessionLabel}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-display text-base font-bold text-[#142B45]">{o.roomNumber}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{dt(o.createdAt)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{ORDER_TYPE[o.orderType] ?? o.orderType}</td>
                  <td className="max-w-[220px] truncate px-4 py-3">{o.items.map((i) => `${i.name}x${i.quantity}`).join(", ")}{o.memo && <span className="text-muted-foreground"> · {o.memo}</span>}</td>
                  <td className="px-4 py-3 tabular font-semibold whitespace-nowrap">{won(o.totalAmount)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{o.paymentMethod ? <span className="flex items-center gap-1">{METHOD[o.paymentMethod] ?? o.paymentMethod}<DemoTag /></span> : "-"}</td>
                  <td className="px-4 py-3"><OrderStatusTrio o={o} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">{o.assignedTo ?? <span className="text-muted-foreground">미배정</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">총 {list.length}건 표시 · 금액은 모두 교육용 모의 금액입니다.</p>
      <OrderDetailDialog order={selected} isAdmin={user?.role === "ADMIN"} onClose={() => setSel(null)} />
    </>
  );
}

export default function Orders() {
  useTitle("주문 관리", "주문 필터·검색, 승인·결제·처리 워크플로");
  return <StaffShell><Body /></StaffShell>;
}
