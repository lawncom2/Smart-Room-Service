import { useEffect, useState } from "react";
import {
  useGetHotelDashboard,
  getGetHotelDashboardQueryKey,
  useListTrainingSessions,
  getListTrainingSessionsQueryKey,
  type MetricPoint,
} from "@workspace/api-client-react";
import { Download, Info, Layers } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, PieChart, Pie, Cell, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, Panel, ErrorState, DemoTag } from "@/components/hotel-ui";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, won, downloadCsv, ORDER_TYPE, METHOD } from "@/lib/hotel";

const COLORS = ["#142B45", "#C9A66B", "#15803D", "#D97706", "#5E7FA3", "#8a6a35"];
const axis = { fontSize: 12, fill: "#5b6573" };
const tip = { contentStyle: { borderRadius: 12, border: "1px solid #e5dccb", background: "#FDFCF8", fontSize: 13 } };
const fmtWon = (v: number) => `${(v / 10000).toFixed(v >= 100000 ? 0 : 1)}만`;

function initialSessionSelection(): string {
  const param = new URLSearchParams(window.location.search).get("sessionId");
  if (param === "0") return "ALL";
  if (param && /^\d+$/.test(param)) return param;
  return "ACTIVE";
}

function Body() {
  const ctx = useHotel();
  const user = ctx.data?.user;
  const [selected, setSelected] = useState<string>(initialSessionSelection);

  const sessionsQuery = useListTrainingSessions({
    query: { enabled: !!user, refetchInterval: 5000, queryKey: getListTrainingSessionsQueryKey() },
  });

  useEffect(() => {
    const sessions = sessionsQuery.data?.sessions;
    if (!sessions || selected === "ACTIVE" || selected === "ALL") return;
    if (!sessions.some((s) => String(s.id) === selected)) {
      setSelected("ACTIVE");
    }
  }, [sessionsQuery.data, selected]);

  const queryParams =
    selected === "ALL" ? { sessionId: 0 } : selected === "ACTIVE" ? undefined : { sessionId: Number(selected) };

  const dash = useGetHotelDashboard(queryParams, {
    query: { enabled: !!user, refetchInterval: 5000, queryKey: getGetHotelDashboardQueryKey(queryParams) },
  });
  const d = dash.data;
  const typeAmt = (k: string) => d?.byType.find((t) => t.label === k)?.amount ?? 0;
  const relabel = (arr: MetricPoint[], map: Record<string, string>) => arr.map((p) => ({ ...p, label: map[p.label] ?? p.label }));

  const csv = () => {
    if (!d) return;
    const rows: (string | number)[][] = [["구분", "항목", "금액(원, 교육용)", "건수"]];
    rows.push(
      ["회차", d.sessionLabel, "", ""],
      ["요약", "금일 주문 금액", d.todayAmount, ""],
      ["요약", "주간 주문 금액", d.weekAmount, ""],
      ["요약", "월간 주문 금액", d.monthAmount, ""],
      ["요약", "실제 매출", d.actualRevenue, ""],
      ["요약", "승인율(%)", d.approvalRate, ""],
      ["요약", "평균 처리시간(분)", d.averageMinutes, ""],
      ["취소·환불", "누적 취소 신청", d.cancelledAmount, d.cancelledCount],
      ["취소·환불", "누적 모의 환불", d.refundedAmount, d.refundedCount],
    );
    const add = (name: string, arr: MetricPoint[], map?: Record<string, string>) =>
      arr.forEach((p) => rows.push([name, map?.[p.label] ?? p.label, p.amount, p.count]));
    add("일별", d.daily);
    add("유형별", d.byType, ORDER_TYPE);
    add("객실별", d.byRoom);
    add("결제수단별", d.byMethod, METHOD);
    add("인기 서비스", d.popular);
    add("시간대별", d.hourly);
    downloadCsv(`smart-hotel-statistics-${d.sessionId ?? "all"}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const summary = d
    ? [
        ["금일 주문 금액", won(d.todayAmount)],
        ["주간 주문 금액", won(d.weekAmount)],
        ["월간 주문 금액", won(d.monthAmount)],
        ["대실 연장 금액", won(typeAmt("DAY_EXTENSION"))],
        ["숙박 연장 금액", won(typeAmt("NIGHT_EXTENSION"))],
        ["음식 주문 금액", won(typeAmt("FOOD"))],
        ["승인율", `${d.approvalRate.toFixed(1)}%`],
        ["평균 처리시간", `${d.averageMinutes.toFixed(1)}분`],
        ["실제 영업 매출", won(d.actualRevenue)],
      ]
    : [];

  return (
    <>
      <PageHeader
        eyebrow="STATISTICS"
        title="매출 및 운영 통계"
        desc="회차별 결제 확인 거래 기준 집계이며 취소·환불은 별도 반영됩니다. 모의 결제 금액은 실제 영업 매출로 집계하지 않습니다."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="h-11 w-56 bg-card" data-testid="select-stats-session">
                <div className="flex items-center gap-1.5 truncate">
                  <Layers className="h-4 w-4 shrink-0 text-[#8a6a35]" />
                  <SelectValue placeholder="실습 회차 선택" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ACTIVE">
                  현재 회차{ctx.data?.activeSession ? ` (${ctx.data.activeSession.name})` : ""}
                </SelectItem>
                <SelectItem value="ALL">전체 회차 누적</SelectItem>
                {(sessionsQuery.data?.sessions ?? []).map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name} {s.status === "ACTIVE" ? "(진행 중)" : "(종료)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button className="h-11" onClick={csv} disabled={!d} data-testid="button-download-csv">
              <Download className="mr-1.5 h-4 w-4" />
              CSV 다운로드
            </Button>
          </div>
        }
      />
      <div className="mb-5 flex items-start gap-2 rounded-xl border border-[#C9A66B]/50 bg-[#C9A66B]/8 px-4 py-3 text-sm" data-testid="banner-stats-session">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6a35]" />
        <span>
          조회 범위: <b>{d?.sessionLabel ?? ctx.data?.activeSession?.name ?? "현재 회차"}</b> · 모든 금액은 <b>교육용 모의 금액</b>입니다. 실제 매출은 항상 0원으로 표시됩니다.
        </span>
      </div>
      {dash.isError && <ErrorState error={dash.error} onRetry={() => dash.refetch()} />}
      {dash.isLoading && (
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      )}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-9">
            {summary.map(([k, v], i) => (
              <div key={k} className={i === 8 ? "rounded-2xl bg-[#142B45] p-4 text-[#F8F6F0]" : "rounded-2xl border bg-card p-4"} data-testid={`stat-${i}`}>
                <div className="flex items-center justify-between text-xs opacity-80">
                  {k}
                  {i < 6 && <DemoTag />}
                </div>
                <div className="mt-2 tabular text-lg font-bold">{v}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <Panel title="취소·환불 별도 집계">
              <div className="space-y-3 text-sm" data-testid="statistics-adjustments">
                <div className="flex justify-between">
                  <span>취소 신청 (거절·만료 포함)</span>
                  <b>
                    {d.cancelledCount}건 · {won(d.cancelledAmount)}
                  </b>
                </div>
                <div className="flex justify-between">
                  <span>모의 환불 완료</span>
                  <b>
                    {d.refundedCount}건 · {won(d.refundedAmount)}
                  </b>
                </div>
                <p className="text-xs text-muted-foreground">
                  취소·환불 건은 결제 확인 금액에서 제외됩니다. 취소 신청 금액은 실제 환불액이 아닙니다. 실제 금전 거래는 발생하지 않습니다.
                </p>
              </div>
            </Panel>
            <Panel title="일별 주문 금액">
              <div className="h-64">
                <ResponsiveContainer>
                  <LineChart data={d.daily}>
                    <CartesianGrid stroke="#eee7d9" vertical={false} />
                    <XAxis dataKey="label" tick={axis} />
                    <YAxis tick={axis} tickFormatter={fmtWon} width={44} />
                    <Tooltip {...tip} formatter={(v: number) => won(v)} />
                    <Line type="monotone" dataKey="amount" name="금액" stroke="#142B45" strokeWidth={2.5} dot={{ r: 3, fill: "#C9A66B" }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="시간대별 신청 건수">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={d.hourly}>
                    <CartesianGrid stroke="#eee7d9" vertical={false} />
                    <XAxis dataKey="label" tick={axis} />
                    <YAxis tick={axis} allowDecimals={false} width={30} />
                    <Tooltip {...tip} />
                    <Bar dataKey="count" name="건수" fill="#C9A66B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="서비스 유형별 금액">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={relabel(d.byType, ORDER_TYPE)} layout="vertical">
                    <CartesianGrid stroke="#eee7d9" horizontal={false} />
                    <XAxis type="number" tick={axis} tickFormatter={fmtWon} />
                    <YAxis type="category" dataKey="label" tick={axis} width={90} />
                    <Tooltip {...tip} formatter={(v: number) => won(v)} />
                    <Bar dataKey="amount" name="금액" fill="#142B45" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="결제수단별 주문 비중">
              <div className="h-64">
                {d.byMethod.length === 0 ? (
                  <div className="grid h-full place-items-center text-sm text-muted-foreground">결제 데이터 없음</div>
                ) : (
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={relabel(d.byMethod, METHOD)} dataKey="count" nameKey="label" innerRadius={55} outerRadius={90} paddingAngle={2}>
                        {d.byMethod.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip {...tip} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Panel>
            <Panel title="객실별 주문 금액">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={d.byRoom}>
                    <CartesianGrid stroke="#eee7d9" vertical={false} />
                    <XAxis dataKey="label" tick={axis} />
                    <YAxis tick={axis} tickFormatter={fmtWon} width={44} />
                    <Tooltip {...tip} formatter={(v: number) => won(v)} />
                    <Bar dataKey="amount" name="금액" fill="#5E7FA3" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="서비스별 인기 순위">
              <ol className="space-y-2">
                {d.popular.length === 0 && <li className="text-sm text-muted-foreground">데이터 없음</li>}
                {d.popular.slice(0, 8).map((p, i) => {
                  const max = Math.max(...d.popular.map((x) => x.count), 1);
                  return (
                    <li key={p.label} className="flex items-center gap-3 text-sm">
                      <span className="w-6 font-display text-lg font-bold text-[#C9A66B]">{i + 1}</span>
                      <div className="flex-1">
                        <div className="flex justify-between">
                          <span className="font-medium">{p.label}</span>
                          <span className="tabular text-muted-foreground">
                            {p.count}건 · {won(p.amount)}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-muted">
                          <div className="h-1.5 rounded-full bg-[#142B45]" style={{ width: `${(p.count / max) * 100}%` }} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}

export default function Statistics() {
  useTitle("매출 통계", "교육용 회차별 주문 금액, 유형·객실·결제수단별 통계와 CSV 다운로드");
  return (
    <StaffShell adminOnly>
      <Body />
    </StaffShell>
  );
}
