import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useListRooms, getListRoomsQueryKey, useSaveRoom, type Room } from "@workspace/api-client-react";
import { Download, Copy, RotateCcw, Printer, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, ErrorState, Pill, EmptyState } from "@/components/hotel-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, appUrl, errMsg, ROOM_STATUS, useInvalidateAll } from "@/lib/hotel";

function useQr(url: string) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    let live = true;
    setSrc("");
    QRCode.toDataURL(url, { width: 640, margin: 2, color: { dark: "#142B45", light: "#FFFFFFFF" }, errorCorrectionLevel: "M" }).then((d) => { if (live) setSrc(d); });
    return () => { live = false; };
  }, [url]);
  return src;
}

function Card({ r, hotel, onRotate, printOne }: { r: Room; hotel: string; onRotate: (r: Room) => void; printOne: (id: number) => void }) {
  const url = appUrl(`/guest/room/${r.qrToken}`);
  const src = useQr(url);
  const { toast } = useToast();
  return (
    <div className="print-card print-page flex flex-col rounded-2xl border bg-card" data-print-id={r.id} data-testid={`card-qr-${r.id}`}>
      <div className="flex flex-col items-center px-6 pb-4 pt-6 text-center">
        <div className="text-[11px] font-bold tracking-[0.3em] text-[#8a6a35]">{hotel}</div>
        <div className="mt-1 font-display text-2xl font-bold text-[#142B45]">{r.number}호 객실 서비스</div>
        {src ? <img src={src} alt={`${r.number}호 QR코드`} className="my-3 h-48 w-48" data-testid={`img-qr-${r.id}`} /> : <Skeleton className="my-3 h-48 w-48" />}
        <div className="text-sm font-medium">휴대전화 카메라로 QR코드를 스캔하세요.</div>
        <div className="mt-0.5 text-xs text-muted-foreground">시간 연장 / 음식 주문 / 객실 비품 요청</div>
        <div className="mt-2 rounded border border-[#C9A66B]/60 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#8a6a35]">교육 실습용</div>
      </div>
      <div className="no-print border-t p-3">
        <div className="mb-2 flex items-center justify-between text-xs"><Pill code={r.status} label={ROOM_STATUS[r.status]} /><span className={r.isActive ? "text-[#15803D]" : "text-[#b91c1c]"}>QR {r.isActive ? "사용 가능" : "객실 비활성"} · {r.stay ? "이용 세션 있음" : "세션 없음"}</span></div>
        <div className="truncate rounded bg-muted px-2 py-1 font-mono text-[10px] text-muted-foreground">{url}</div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          <a href={src || undefined} download={`room-${r.number}-qr.png`} aria-label={`${r.number}호 QR PNG 저장`} className="flex h-10 items-center justify-center rounded-md border text-xs font-medium hover:bg-muted" data-testid={`button-download-qr-${r.id}`}><Download className="h-4 w-4" /></a>
          <Button variant="outline" className="h-10" onClick={async () => { try { await navigator.clipboard.writeText(url); toast({ title: "주소 복사됨", description: url }); } catch { toast({ title: "주소를 복사하지 못했습니다", description: "브라우저의 클립보드 권한을 확인하거나 표시된 주소를 직접 복사해 주세요.", variant: "destructive" }); } }} data-testid={`button-copy-url-${r.id}`} aria-label="주소 복사"><Copy className="h-4 w-4" /></Button>
          <Button variant="outline" className="h-10" onClick={() => printOne(r.id)} data-testid={`button-print-${r.id}`} aria-label="안내문 인쇄"><Printer className="h-4 w-4" /></Button>
          <Button variant="outline" className="h-10" onClick={() => onRotate(r)} data-testid={`button-rotate-${r.id}`} aria-label="토큰 재발급"><RotateCcw className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
}

function Body() {
  const ctx = useHotel();
  const user = ctx.data?.user;
  const rooms = useListRooms({ query: { enabled: !!user, refetchInterval: 5000, queryKey: getListRoomsQueryKey() } });
  const save = useSaveRoom();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [rot, setRot] = useState<Room | null>(null);
  const [only, setOnly] = useState<number | null>(null);

  const printOne = (id: number) => { setOnly(id); setTimeout(() => { window.print(); setOnly(null); }, 80); };
  const doRotate = async () => {
    if (!rot) return;
    try { const r = await save.mutateAsync({ data: { action: "rotate", id: rot.id } }); toast({ title: `${rot.number}호 토큰 재발급`, description: r.message }); await invalidate(); }
    catch (e) { toast({ title: "재발급 실패", description: errMsg(e), variant: "destructive" }); }
    setRot(null);
  };

  return (
    <>
      <div className="no-print">
        <PageHeader eyebrow="ROOM QR" title="객실 QR 관리" desc="QR에는 추측하기 어려운 객실 토큰만 포함됩니다. 실제 주문 권한은 체크인 시 발급되는 이용 코드로 확인합니다. 재발급하면 기존 QR은 즉시 무효가 됩니다."
          actions={<Button className="h-11" onClick={() => window.print()} data-testid="button-print-all"><Printer className="mr-1.5 h-4 w-4" />전체 QR 인쇄</Button>} />
      </div>
      {only !== null && <style>{`@media print { .print-card:not([data-print-id="${only}"]) { display: none !important; } }`}</style>}
      {rooms.isError && <ErrorState error={rooms.error} onRetry={() => rooms.refetch()} />}
      {rooms.isLoading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-96 rounded-2xl" />)}</div>}
      {rooms.data?.length === 0 && <EmptyState icon={<QrCode className="h-6 w-6" />} title="객실이 없습니다" />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 print:block">
        {(rooms.data ?? []).map((r) => <Card key={r.id} r={r} hotel={ctx.data?.settings.name ?? "SMART HOTEL"} onRotate={setRot} printOne={printOne} />)}
      </div>
      <AlertDialog open={!!rot} onOpenChange={(v) => !v && setRot(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{rot?.number}호 QR 토큰 재발급</AlertDialogTitle><AlertDialogDescription>기존에 인쇄된 QR코드로는 더 이상 접속할 수 없습니다. 새 안내문을 인쇄해 객실에 비치해야 합니다.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="h-11">취소</AlertDialogCancel><AlertDialogAction className="h-11" onClick={doRotate} data-testid="button-confirm-rotate">재발급</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default function QrAdmin() {
  useTitle("객실 QR 관리", "객실별 QR 생성, PNG 저장, 인쇄, 토큰 재발급");
  return <StaffShell adminOnly><Body /></StaffShell>;
}
