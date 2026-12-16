import { useMemo, useState } from "react";
import {
  useListHotelAudit,
  getListHotelAuditQueryKey,
  useListTrainingSessions,
  getListTrainingSessionsQueryKey,
} from "@workspace/api-client-react";
import { Search, ScrollText, ArrowRight, Layers } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, ErrorState, ListSkeleton, EmptyState, Pill } from "@/components/hotel-ui";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, dt } from "@/lib/hotel";

function Body() {
  const ctx = useHotel();
  const [sessionFilter, setSessionFilter] = useState("ALL");
  const sessionsQuery = useListTrainingSessions({
    query: { enabled: !!ctx.data?.user, refetchInterval: 5000, queryKey: getListTrainingSessionsQueryKey() },
  });
  const auditParams = sessionFilter === "ALL" ? undefined : { sessionId: Number(sessionFilter) };
  const audit = useListHotelAudit(auditParams, {
    query: { enabled: !!ctx.data?.user, refetchInterval: 5000, queryKey: getListHotelAuditQueryKey(auditParams) },
  });
  const [q, setQ] = useState("");
  const list = useMemo(() => (audit.data ?? []).filter((a) => {
    const s = q.trim().toLowerCase();
    return !s || [a.actor, a.action, a.target, a.reason, a.oldValue, a.newValue, a.trainingSessionLabel ?? ""].some((x) => x.toLowerCase().includes(s));
  }), [audit.data, q]);

  return (
    <>
      <PageHeader
        eyebrow="AUDIT TRAIL"
        title="관리자 처리 이력"
        desc="담당자, 변경 시간, 이전 값, 변경 값, 사유가 회차별로 서버에 보존됩니다. 이력은 수정·삭제할 수 없습니다."
        actions={
          <Select value={sessionFilter} onValueChange={setSessionFilter}>
            <SelectTrigger className="h-11 w-56 bg-card" data-testid="select-audit-session">
              <div className="flex items-center gap-1.5 truncate">
                <Layers className="h-4 w-4 shrink-0 text-[#8a6a35]" />
                <SelectValue placeholder="실습 회차" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">전체 회차 이력</SelectItem>
              {(sessionsQuery.data?.sessions ?? []).map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name} {s.status === "ACTIVE" ? "(진행 중)" : "(종료)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <div className="relative mb-4 max-w-md"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="h-11 pl-9" placeholder="담당자·작업·대상·사유 검색" value={q} onChange={(e) => setQ(e.target.value)} data-testid="input-search-audit" /></div>
      {audit.isLoading && <ListSkeleton rows={8} />}
      {audit.isError && <ErrorState error={audit.error} onRetry={() => audit.refetch()} />}
      {audit.data && list.length === 0 && <EmptyState icon={<ScrollText className="h-6 w-6" />} title="기록이 없습니다" />}
      <ol className="relative space-y-3 border-l-2 border-[#C9A66B]/40 pl-6">
        {list.map((a) => (
          <li key={a.id} className="relative rounded-2xl border bg-card p-4" data-testid={`row-audit-${a.id}`}>
            <span className="absolute -left-[33px] top-5 h-3.5 w-3.5 rounded-full border-2 border-[#F8F6F0] bg-[#142B45]" />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {a.trainingSessionLabel && <Pill tone="gold" label={a.trainingSessionLabel} />}
              <span className="font-bold text-[#142B45]">{a.action}</span>
              <span className="text-muted-foreground">{a.target}</span>
              <span className="ml-auto text-xs text-muted-foreground">{dt(a.createdAt, { year: "numeric", second: "2-digit" })} · {a.actor}</span>
            </div>
            {(a.oldValue || a.newValue) && (
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="max-w-full break-all rounded bg-[#DC2626]/6 px-2 py-1 text-[#7f1d1d]">{a.oldValue || "(없음)"}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="max-w-full break-all rounded bg-[#15803D]/8 px-2 py-1 text-[#14532d]">{a.newValue || "(없음)"}</span>
              </div>
            )}
            {a.reason && <div className="mt-2 text-sm"><span className="text-muted-foreground">사유 </span>{a.reason}</div>}
          </li>
        ))}
      </ol>
    </>
  );
}

export default function AuditAdmin() {
  useTitle("관리자 처리 이력", "상태 변경, 설정 변경 이력과 사유");
  return <StaffShell adminOnly><Body /></StaffShell>;
}
