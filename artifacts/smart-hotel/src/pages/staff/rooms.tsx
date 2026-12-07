import { useState, type ReactNode } from "react";
import { useListRooms, getListRoomsQueryKey, useSaveRoom, type Room, type RoomInput, type RoomInputStatus, type RoomInputStayType } from "@workspace/api-client-react";
import { Plus, Pencil, LogIn, LogOut, BedDouble, Clock, CalendarClock, Sparkles, KeyRound, Loader2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, ErrorState, Pill, EmptyState } from "@/components/hotel-ui";
import { StaffShell } from "@/components/staff-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { useHotel, useTitle, dt, ROOM_STATUS, STAY_TYPE, errMsg, toLocalInput, fromLocalInput, useInvalidateAll } from "@/lib/hotel";
import { cn } from "@/lib/utils";

function extensionInfo(r: Room, max: number): { ok: boolean; text: string } {
  if (!r.stay) return { ok: false, text: "이용 중 아님" };
  if (!r.nextReservationAt) return { ok: true, text: `최대 ${max}시간 연장 가능` };
  const free = (new Date(r.nextReservationAt).getTime() - new Date(r.stay.checkoutAt).getTime()) / 60000 - r.cleaningMinutes;
  const h = Math.min(max, Math.floor(free / 60));
  return h >= 1 ? { ok: true, text: `최대 ${h}시간 연장 가능 (예약·청소 고려)` } : { ok: false, text: "다음 예약으로 연장 불가" };
}

function Body() {
  const ctx = useHotel();
  const user = ctx.data?.user;
  const isAdmin = user?.role === "ADMIN";
  const maxExt = ctx.data?.settings.maxExtensionHours ?? 3;
  const rooms = useListRooms({ query: { enabled: !!user, refetchInterval: 5000, queryKey: getListRoomsQueryKey() } });
  const save = useSaveRoom();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();

  const [edit, setEdit] = useState<Partial<Room> & { isNew?: boolean } | null>(null);
  const [checkin, setCheckin] = useState<Room | null>(null);
  const [checkout, setCheckout] = useState<Room | null>(null);
  const [code, setCode] = useState<{ room: string; code: string } | null>(null);
  const [stayType, setStayType] = useState<RoomInputStayType>("NIGHT");
  const [coAt, setCoAt] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const call = async (data: RoomInput, ok: string) => {
    setErr(null);
    try {
      const r = await save.mutateAsync({ data });
      toast({ title: ok, description: r.message });
      await invalidate();
      return r;
    } catch (e) { setErr(errMsg(e)); toast({ title: "처리 실패", description: errMsg(e), variant: "destructive" }); return null; }
  };

  const submitEdit = async () => {
    if (!edit) return;
    const data: RoomInput = {
      action: "save",
      id: edit.isNew ? undefined : edit.id,
      number: edit.number,
      type: edit.type,
      status: edit.status as RoomInputStatus | undefined,
      isActive: edit.isActive,
      cleaningMinutes: edit.cleaningMinutes,
      nextReservationAt: edit.nextReservationAt ?? null,
    };
    if (await call(data, edit.isNew ? "객실 등록 완료" : "객실 정보 저장")) setEdit(null);
  };

  const openCheckin = (r: Room) => {
    setErr(null);
    setCheckin(r); setStayType("NIGHT");
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    const [hh, mm] = (ctx.data?.settings.checkoutTime ?? "11:00").split(":");
    const local = toLocalInput(d.toISOString()).slice(0, 11) + `${hh}:${mm}`;
    setCoAt(local);
  };
  const setDayDefault = (t: RoomInputStayType) => {
    setStayType(t);
    if (t === "DAY") setCoAt(toLocalInput(new Date(Date.now() + 4 * 3600 * 1000).toISOString()));
  };
  const submitCheckin = async () => {
    if (!checkin) return;
    const iso = fromLocalInput(coAt);
    if (!iso) { setErr("퇴실 예정시간을 입력해 주세요."); return; }
    const r = await call({ action: "checkin", id: checkin.id, stayType, checkoutAt: iso }, `${checkin.number}호 체크인`);
    if (r) { if (r.code) setCode({ room: checkin.number, code: r.code }); setCheckin(null); }
  };

  return (
    <>
      <PageHeader eyebrow="ROOMS" title="객실 관리" desc="체크인 시 고객 이용 코드가 새로 발급되고, 체크아웃 시 고객 접근 권한이 종료됩니다. 예약 정보는 내부 가상 데이터이며 PMS와 연동되지 않습니다."
        actions={isAdmin && <Button className="h-11" onClick={() => { setErr(null); setEdit({ isNew: true, number: "", type: "스탠다드", status: "VACANT", isActive: true, cleaningMinutes: ctx.data?.settings.cleaningMinutes ?? 30, nextReservationAt: null }); }} data-testid="button-add-room"><Plus className="mr-1.5 h-4 w-4" />객실 등록</Button>} />
      {rooms.isError && <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />}
      {rooms.isLoading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}</div>}
      {rooms.data?.length === 0 && <EmptyState icon={<BedDouble className="h-6 w-6" />} title="등록된 객실이 없습니다" />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(rooms.data ?? []).map((r) => {
          const ext = extensionInfo(r, maxExt);
          return (
            <div key={r.id} className={cn("flex flex-col rounded-2xl border bg-card", !r.isActive && "opacity-60")} data-testid={`card-room-${r.id}`}>
              <div className="flex items-start justify-between border-b p-5 pb-4">
                <div>
                  <div className="font-display text-3xl font-bold text-[#142B45]">{r.number}<span className="ml-1 text-base font-medium">호</span></div>
                  <div className="text-sm text-muted-foreground">{r.type}{!r.isActive && " · 비활성"}</div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Pill code={r.status} label={ROOM_STATUS[r.status]} testId={`status-room-${r.id}`} />
                  {r.activeOrders > 0 && <span className="text-xs font-semibold text-[#8a6a35]">진행 요청 {r.activeOrders}건</span>}
                </div>
              </div>
              <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2.5 p-5 text-sm">
                <Row icon={BedDouble} k="이용 유형" v={r.stay ? STAY_TYPE[r.stay.stayType] : "-"} />
                <Row icon={Clock} k="입실" v={dt(r.stay?.checkInAt)} />
                <Row icon={LogOut} k="퇴실 예정" v={dt(r.stay?.checkoutAt)} />
                <Row icon={CalendarClock} k="다음 예약" v={dt(r.nextReservationAt)} />
                <Row icon={Sparkles} k="청소 소요" v={`${r.cleaningMinutes}분`} />
                <Row icon={KeyRound} k="이용 코드" v={r.stay ? <span className="font-mono font-bold tracking-widest" data-testid={`text-access-code-${r.id}`}>{r.stay.accessCode}</span> : "-"} />
                <div className="col-span-2 mt-1"><Pill tone={ext.ok ? "success" : "neutral"} label={ext.text} /></div>
              </dl>
              <div className="flex gap-2 border-t p-3">
                {r.stay ? (
                  <Button variant="outline" className="h-11 flex-1" onClick={() => setCheckout(r)} data-testid={`button-checkout-${r.id}`}><LogOut className="mr-1.5 h-4 w-4" />체크아웃</Button>
                ) : (
                  <Button className="h-11 flex-1" disabled={!r.isActive} onClick={() => openCheckin(r)} data-testid={`button-checkin-${r.id}`}><LogIn className="mr-1.5 h-4 w-4" />체크인</Button>
                )}
                <Button variant="outline" className="h-11" onClick={() => { setErr(null); setEdit({ ...r }); }} data-testid={`button-edit-room-${r.id}`}><Pencil className="mr-1.5 h-4 w-4" />설정</Button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="font-display text-xl">{edit?.isNew ? "객실 등록" : `${edit?.number}호 설정`}</DialogTitle><DialogDescription>{isAdmin ? "객실번호·유형·활성 여부는 관리자만 변경할 수 있습니다." : "프런트는 상태·예약·청소시간을 관리할 수 있습니다."}</DialogDescription></DialogHeader>
          {edit && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>객실번호</Label><Input className="h-11" value={edit.number ?? ""} disabled={!isAdmin} onChange={(e) => setEdit({ ...edit, number: e.target.value })} data-testid="input-room-number" /></div>
              <div className="space-y-1.5"><Label>객실 유형</Label><Input className="h-11" value={edit.type ?? ""} disabled={!isAdmin} onChange={(e) => setEdit({ ...edit, type: e.target.value })} data-testid="input-room-type" /></div>
              <div className="space-y-1.5"><Label>객실 상태</Label>
                <Select value={edit.status} onValueChange={(v) => setEdit({ ...edit, status: v as Room["status"] })}>
                  <SelectTrigger className="h-11" data-testid="select-room-status"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ROOM_STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>청소 소요시간(분)</Label><Input type="number" min={0} max={240} className="h-11" value={edit.cleaningMinutes ?? 0} onChange={(e) => setEdit({ ...edit, cleaningMinutes: Number(e.target.value) })} data-testid="input-cleaning-minutes" /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label>다음 예약 시작시간 (가상 예약)</Label>
                <div className="flex gap-2">
                  <Input type="datetime-local" className="h-11" value={toLocalInput(edit.nextReservationAt)} onChange={(e) => setEdit({ ...edit, nextReservationAt: fromLocalInput(e.target.value) })} data-testid="input-next-reservation" />
                  <Button variant="outline" className="h-11" onClick={() => setEdit({ ...edit, nextReservationAt: null })} data-testid="button-clear-reservation">비우기</Button>
                </div>
              </div>
              <label className="flex items-center justify-between rounded-xl border p-3 sm:col-span-2"><span className="text-sm font-medium">객실 활성화 {!isAdmin && <span className="text-xs text-muted-foreground">(관리자 전용)</span>}</span><Switch checked={!!edit.isActive} disabled={!isAdmin} onCheckedChange={(v) => setEdit({ ...edit, isActive: v })} data-testid="switch-room-active" /></label>
            </div>
          )}
          {err && <p className="text-sm text-[#b91c1c]" data-testid="text-room-error">{err}</p>}
          <DialogFooter><Button variant="outline" className="h-11" onClick={() => setEdit(null)}>닫기</Button><Button className="h-11" onClick={submitEdit} disabled={save.isPending} data-testid="button-save-room">{save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}저장</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!checkin} onOpenChange={(v) => !v && setCheckin(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-display text-xl">{checkin?.number}호 체크인</DialogTitle><DialogDescription>체크인하면 새 고객 이용 코드가 발급됩니다.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {(["DAY", "NIGHT"] as const).map((t) => (
              <button key={t} onClick={() => setDayDefault(t)} className={cn("h-14 rounded-xl border text-base font-semibold", stayType === t ? "border-[#142B45] bg-[#142B45] text-[#F8F6F0]" : "bg-card")} data-testid={`button-staytype-${t}`}>{STAY_TYPE[t]}</button>
            ))}
          </div>
          <div className="space-y-1.5"><Label>퇴실 예정시간 (한국시간)</Label><Input type="datetime-local" className="h-11" value={coAt} onChange={(e) => setCoAt(e.target.value)} data-testid="input-checkout-at" /></div>
          {err && <p className="text-sm text-[#b91c1c]">{err}</p>}
          <DialogFooter><Button variant="outline" className="h-11" onClick={() => setCheckin(null)}>취소</Button><Button className="h-11" onClick={submitCheckin} disabled={save.isPending} data-testid="button-confirm-checkin">{save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}체크인</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!code} onOpenChange={(v) => !v && setCode(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader><DialogTitle className="font-display text-xl">{code?.room}호 고객 이용 코드</DialogTitle><DialogDescription>고객에게 안내해 주세요. QR 스캔 후 이 코드를 입력해야 서비스를 이용할 수 있습니다.</DialogDescription></DialogHeader>
          <div className="my-2 rounded-2xl bg-[#142B45] py-6 font-mono text-5xl font-bold tracking-[0.3em] text-[#C9A66B]" data-testid="text-new-code">{code?.code}</div>
          <Button variant="outline" className="h-11" onClick={() => { void navigator.clipboard.writeText(code?.code ?? ""); toast({ title: "코드 복사됨" }); }} data-testid="button-copy-code"><Copy className="mr-1.5 h-4 w-4" />복사</Button>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!checkout} onOpenChange={(v) => !v && setCheckout(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{checkout?.number}호 체크아웃</AlertDialogTitle><AlertDialogDescription>체크아웃하면 현재 고객의 서비스 접근 권한이 즉시 종료되고, 객실은 청소 상태로 전환됩니다. 진행 중 요청 {checkout?.activeOrders ?? 0}건을 확인하세요.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="h-11">취소</AlertDialogCancel><AlertDialogAction className="h-11" onClick={async () => { if (checkout) await call({ action: "checkout", id: checkout.id }, `${checkout.number}호 체크아웃`); setCheckout(null); }} data-testid="button-confirm-checkout">체크아웃</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Row({ icon: Icon, k, v }: { icon: typeof Clock; k: string; v: ReactNode }) {
  return <div><dt className="flex items-center gap-1 text-xs text-muted-foreground"><Icon className="h-3 w-3" />{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>;
}

export default function Rooms() {
  useTitle("객실 관리", "객실 상태, 체크인·체크아웃, 예약·청소시간 관리");
  return <StaffShell><Body /></StaffShell>;
}
