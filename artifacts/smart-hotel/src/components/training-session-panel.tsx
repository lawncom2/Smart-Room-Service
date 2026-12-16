import { useState } from "react";
import { Link } from "wouter";
import {
  useListTrainingSessions,
  getListTrainingSessionsQueryKey,
  useStartTrainingSession,
  type StartTrainingSessionInputPendingOrderPolicy,
  type StartTrainingSessionInputScenario,
} from "@workspace/api-client-react";
import {
  Layers,
  Play,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Panel, Pill, DemoTag, ErrorState } from "@/components/hotel-ui";
import { useHotel, useInvalidateAll, errMsg, dt, won } from "@/lib/hotel";
import { cn } from "@/lib/utils";

const POLICIES: {
  value: StartTrainingSessionInputPendingOrderPolicy;
  title: string;
  desc: string;
  recommended?: boolean;
}[] = [
  {
    value: "CANCEL_ALL",
    title: "미처리 요청 일괄 정리 (취소 · 결제확인 건 모의 환불)",
    desc: "미결제·승인대기 요청은 취소하고, 결제 확인된 미완료 요청은 교육용 모의 환불로 마감합니다. 기존 완료 기록은 보존됩니다.",
    recommended: true,
  },
  {
    value: "COMPLETE_PAID_CANCEL_UNPAID",
    title: "결제확인·무료 요청은 완료 처리, 나머지는 취소",
    desc: "승인·결제가 끝난 진행 중 요청은 완료 상태로 기록하고, 미결제·승인대기 요청만 취소합니다.",
  },
  {
    value: "BLOCK_IF_PENDING",
    title: "미처리 요청이 남아 있으면 새 회차 시작 차단",
    desc: "프런트 주문 관리에서 미처리 요청을 모두 직접 정리한 뒤에만 새 회차를 시작합니다.",
  },
];

const SCENARIOS: {
  value: StartTrainingSessionInputScenario;
  title: string;
  desc: string;
}[] = [
  {
    value: "STANDARD",
    title: "새 가상 투숙·서비스 시나리오 생성 (기본)",
    desc: "입실 객실·305호 데모(코드 3050)·다음 예약·교육용 가상 주문을 새 회차로 구성합니다.",
  },
  {
    value: "CLEAN",
    title: "빈 객실로 시작 (공실 초기화)",
    desc: "모든 활성 객실을 공실 상태로 두고 체크인부터 직접 실습합니다.",
  },
];

export function TrainingSessionPanel() {
  const ctx = useHotel();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const overview = useListTrainingSessions({
    query: {
      enabled: !!ctx.data?.user,
      refetchInterval: 5000,
      queryKey: getListTrainingSessionsQueryKey(),
    },
  });
  const startMutation = useStartTrainingSession();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [policy, setPolicy] = useState<StartTrainingSessionInputPendingOrderPolicy>("CANCEL_ALL");
  const [scenario, setScenario] = useState<StartTrainingSessionInputScenario>("STANDARD");
  const [confirmed, setConfirmed] = useState(false);
  const [dialogErr, setDialogErr] = useState<string | null>(null);

  const data = overview.data;
  const activeSession = data?.sessions.find((s) => s.status === "ACTIVE") ?? null;
  const nextRound = (data?.sessions[0]?.roundNumber ?? 0) + 1;
  const op = data?.currentOperational;
  const pendingTotal = (op?.pendingUnpaidCount ?? 0) + (op?.pendingPaidCount ?? 0);

  const openDialog = () => {
    setName(`${nextRound}회차 실습`);
    setNote("");
    setPolicy("CANCEL_ALL");
    setScenario("STANDARD");
    setConfirmed(false);
    setDialogErr(null);
    setOpen(true);
  };

  const handleStart = async () => {
    if (!confirmed) return;
    setDialogErr(null);
    try {
      const res = await startMutation.mutateAsync({
        data: {
          name: name.trim() || `${nextRound}회차 실습`,
          note: note.trim(),
          pendingOrderPolicy: policy,
          scenario,
          confirmCloseActive: true,
        },
      });
      await invalidate();
      setOpen(false);
      toast({
        title: `${res.session.name} 시작 완료`,
        description: `종료 투숙 ${res.closedStaysCount}건 · 새 가상 투숙 ${res.createdStaysCount}건 · 새 가상 주문 ${res.createdOrdersCount}건`,
      });
    } catch (e) {
      const msg = errMsg(e);
      setDialogErr(msg);
      toast({ title: "새 실습 회차 시작 실패", description: msg, variant: "destructive" });
    }
  };

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#8a6a35]" />
          교육 실습 회차 관리
          <DemoTag />
        </span>
      }
      action={
        <Button
          type="button"
          className="h-10 bg-[#142B45] text-[#F8F6F0] hover:bg-[#1e3d61]"
          onClick={openDialog}
          disabled={overview.isLoading || !data}
          data-testid="button-open-new-session"
        >
          <Play className="mr-1.5 h-4 w-4" />
          새 실습 회차 시작
        </Button>
      }
    >
      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#15803D]/25 bg-[#15803D]/5 px-4 py-3 text-sm text-[#14532d]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
        <span>
          반복 교육 시 새 회차를 시작해도 <b>기존 완료 주문·모의 결제·감사 기록은 삭제되지 않고 회차별로 보존</b>됩니다. 실제 금전 거래는 계속 비활성화(DEMO) 상태로 유지됩니다.
        </span>
      </div>

      {overview.isLoading && <Skeleton className="h-36 w-full rounded-xl" />}
      {overview.isError && <ErrorState error={overview.error} onRetry={() => overview.refetch()} />}

      {data && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-[#C9A66B]/50 bg-[#C9A66B]/10 p-3.5 sm:col-span-2 lg:col-span-1">
              <div className="text-xs font-medium text-[#8a6a35]">현재 활성 회차</div>
              <div className="mt-1.5 font-display text-lg font-bold text-[#142B45]" data-testid="text-current-session-name">
                {activeSession?.name ?? "-"}
              </div>
              {activeSession && (
                <div className="mt-0.5 text-xs text-muted-foreground">시작: {dt(activeSession.startedAt)}</div>
              )}
            </div>
            <div className="rounded-xl border bg-background p-3.5">
              <div className="text-xs text-muted-foreground">이용 중인 객실 (종료 예정)</div>
              <div className="mt-1.5 tabular text-2xl font-bold text-[#142B45]" data-testid="text-op-stays">
                {op?.activeStaysCount ?? 0}건
              </div>
            </div>
            <div className="rounded-xl border bg-background p-3.5">
              <div className="text-xs text-muted-foreground">고객 접속 세션 (만료 예정)</div>
              <div className="mt-1.5 tabular text-2xl font-bold text-[#142B45]" data-testid="text-op-guest-sessions">
                {op?.activeGuestSessionsCount ?? 0}건
              </div>
            </div>
            <div className="rounded-xl border bg-background p-3.5">
              <div className="text-xs text-muted-foreground">미결제·승인대기 요청</div>
              <div className="mt-1.5 tabular text-2xl font-bold text-[#D97706]" data-testid="text-op-pending-unpaid">
                {op?.pendingUnpaidCount ?? 0}건
              </div>
            </div>
            <div className="rounded-xl border bg-background p-3.5">
              <div className="text-xs text-muted-foreground">결제확인 미완료 요청</div>
              <div className="mt-1.5 tabular text-2xl font-bold text-[#142B45]" data-testid="text-op-pending-paid">
                {op?.pendingPaidCount ?? 0}건
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#142B45]">회차별 기록 보존 현황 ({data.sessions.length}개 회차)</h3>
              <span className="text-xs text-muted-foreground">각 회차의 통계와 주문·감사 이력을 언제든 다시 조회할 수 있습니다.</span>
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">회차</th>
                    <th className="px-3.5 py-2.5 font-semibold">상태</th>
                    <th className="px-3.5 py-2.5 font-semibold">기간</th>
                    <th className="px-3.5 py-2.5 font-semibold">투숙</th>
                    <th className="px-3.5 py-2.5 font-semibold">주문 (완료)</th>
                    <th className="px-3.5 py-2.5 font-semibold">모의 결제 금액</th>
                    <th className="px-3.5 py-2.5 font-semibold">감사 이력</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">통계</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-muted/30" data-testid={`row-session-${s.roundNumber}`}>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-[#142B45]">{s.name}</div>
                        {s.note && <div className="max-w-[220px] truncate text-xs text-muted-foreground">{s.note}</div>}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Pill tone={s.status === "ACTIVE" ? "success" : "neutral"} label={s.status === "ACTIVE" ? "진행 중" : "종료됨"} />
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-xs text-muted-foreground">
                        {dt(s.startedAt)} ~ {s.endedAt ? dt(s.endedAt) : "현재"}
                      </td>
                      <td className="px-3.5 py-2.5 tabular">{s.staysCount}건</td>
                      <td className="px-3.5 py-2.5 tabular">
                        {s.ordersCount}건 <span className="text-muted-foreground">({s.completedOrdersCount})</span>
                      </td>
                      <td className="px-3.5 py-2.5 tabular font-semibold">{won(s.paidAmount)}</td>
                      <td className="px-3.5 py-2.5 tabular">{s.auditCount}건</td>
                      <td className="px-3.5 py-2.5 text-right">
                        <Link
                          href={`/admin/statistics?sessionId=${s.id}`}
                          className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-[#142B45] hover:bg-muted"
                          data-testid={`link-session-stats-${s.roundNumber}`}
                        >
                          <BarChart3 className="h-3.5 w-3.5 text-[#8a6a35]" />
                          통계 보기
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#142B45]">
              <Layers className="h-5 w-5 text-[#8a6a35]" />
              새 교육 실습 회차 시작
            </DialogTitle>
            <DialogDescription>
              기존 완료 주문·모의 결제·감사 이력은 삭제하지 않고 현재 회차({activeSession?.name})로 보존합니다.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="rounded-xl border border-[#D97706]/35 bg-[#D97706]/8 p-3.5 text-sm">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[#92400e]">
                <AlertTriangle className="h-4 w-4" />
                종료 및 정리 대상 확인
              </div>
              <ul className="space-y-1 text-xs text-[#78350f]">
                <li>• 이용 중인 객실 투숙 <b>{op?.activeStaysCount ?? 0}건</b>이 퇴실 마감되며 기존 이용 코드는 무효화됩니다.</li>
                <li>• 접속 중인 고객 세션 <b>{op?.activeGuestSessionsCount ?? 0}건</b>이 즉시 종료됩니다 (직원 로그인 유지).</li>
                <li>• 미처리 요청 <b>{pendingTotal}건</b> (미결제·대기 {op?.pendingUnpaidCount ?? 0}건, 결제확인 미완료 {op?.pendingPaidCount ?? 0}건)은 아래 방침으로 처리됩니다.</li>
              </ul>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-session-name">새 회차 이름</Label>
                <Input
                  id="new-session-name"
                  className="h-10"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={`${nextRound}회차 실습`}
                  data-testid="input-new-session-name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-session-note">실습 메모 / 사유 (선택)</Label>
                <Textarea
                  id="new-session-note"
                  rows={1}
                  className="min-h-10"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="예: 오후반 숙박업 경영자 실습"
                  data-testid="input-new-session-note"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>미처리 요청 처리 방침</Label>
              <div className="space-y-2">
                {POLICIES.map((p) => {
                  const active = policy === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setPolicy(p.value)}
                      data-testid={`button-policy-${p.value}`}
                      className={cn(
                        "w-full rounded-xl border p-3 text-left transition",
                        active ? "border-[#142B45] bg-[#142B45]/5" : "hover:bg-muted/40",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[#142B45]">
                        <span>{p.title}</span>
                        <div className="flex items-center gap-1.5">
                          {p.recommended && <Pill tone="gold" label="권장" />}
                          {active && <CheckCircle2 className="h-4 w-4 text-[#142B45]" />}
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{p.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>새 회차 가상 시나리오</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {SCENARIOS.map((sc) => {
                  const active = scenario === sc.value;
                  return (
                    <button
                      key={sc.value}
                      type="button"
                      onClick={() => setScenario(sc.value)}
                      data-testid={`button-scenario-${sc.value}`}
                      className={cn(
                        "rounded-xl border p-3 text-left transition",
                        active ? "border-[#142B45] bg-[#142B45]/5" : "hover:bg-muted/40",
                      )}
                    >
                      <div className="flex items-center justify-between text-sm font-semibold text-[#142B45]">
                        <span>{sc.title}</span>
                        {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#142B45]" />}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{sc.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border bg-muted/30 p-3 text-sm">
              <Checkbox
                checked={confirmed}
                onCheckedChange={(v) => setConfirmed(v === true)}
                className="mt-0.5"
                data-testid="checkbox-confirm-new-session"
              />
              <span>
                종료할 이용 세션({op?.activeStaysCount ?? 0}건)과 미처리 요청({pendingTotal}건)의 처리 방침을 확인했으며, 실제 거래 비활성(DEMO) 상태로 새 실습 회차를 시작합니다.
              </span>
            </label>

            {dialogErr && (
              <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 px-3.5 py-2.5 text-sm text-[#b91c1c]" data-testid="text-new-session-error">
                {dialogErr}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={startMutation.isPending}>
              취소
            </Button>
            <Button
              type="button"
              className="bg-[#142B45] text-[#F8F6F0] hover:bg-[#1e3d61]"
              onClick={handleStart}
              disabled={!confirmed || startMutation.isPending}
              data-testid="button-confirm-start-session"
            >
              {startMutation.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />}
              새 실습 회차 시작
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
