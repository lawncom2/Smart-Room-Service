import { useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useEnterGuestRoom } from "@workspace/api-client-react";
import { KeyRound, Loader2, GraduationCap, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHotel, useTitle, errMsg } from "@/lib/hotel";

export default function GuestEntry() {
  useTitle("객실 QR 접속", "객실 이용 코드를 입력하고 서비스를 시작하세요");
  const { roomToken = "" } = useParams<{ roomToken: string }>();
  const ctx = useHotel();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const enter = useEnterGuestRoom();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const isDemo = !!ctx.data && ctx.data.demoRoomToken === roomToken;
  const name = ctx.data?.settings.name ?? "SMART HOTEL";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await enter.mutateAsync({ data: { roomToken, code: code.trim().toUpperCase() } });
      qc.clear();
      navigate("/guest");
    } catch (e2) { setErr(errMsg(e2)); }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-[#142B45] text-[#F8F6F0]">
      <div className="relative h-64 overflow-hidden">
        <img src={`${import.meta.env.BASE_URL}images/hero.jpg`} alt="" className="h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[#142B45]" />
        <div className="absolute bottom-6 left-6">
          <div className="text-xs font-bold tracking-[0.3em] text-[#C9A66B]">{name.toUpperCase()}</div>
          <h1 className="mt-1 font-display text-3xl font-semibold">객실 서비스</h1>
        </div>
      </div>
      <div className="rise flex-1 rounded-t-[28px] bg-background px-6 pb-10 pt-8 text-foreground">
        {ctx.data?.guest && (
          <Link href="/guest" className="mb-5 flex items-center justify-between rounded-2xl border border-[#C9A66B]/60 bg-[#C9A66B]/10 p-4 text-sm font-semibold text-[#142B45]" data-testid="link-continue">
            {ctx.data.guest.roomNumber}호 이용 중 · 계속하기<ArrowRight className="h-4 w-4" />
          </Link>
        )}
        <h2 className="font-display text-2xl font-bold text-[#142B45]">이용 코드 입력</h2>
        <p className="mt-1.5 text-[15px] text-muted-foreground">체크인 시 프런트에서 안내받은 코드를 입력해 주세요.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="relative">
            <KeyRound className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8a6a35]" />
            <Input inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="영문·숫자 이용 코드" className="h-16 pl-12 font-mono text-xl uppercase tracking-[0.25em]" minLength={4} maxLength={40} required data-testid="input-stay-code" />
          </div>
          {err && <div className="rounded-xl bg-[#DC2626]/8 px-4 py-3 text-sm text-[#b91c1c]" data-testid="text-entry-error">{err}</div>}
          <Button type="submit" className="h-14 w-full text-base" disabled={enter.isPending || code.trim().length < 4} data-testid="button-enter-room">
            {enter.isPending && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}서비스 시작
          </Button>
        </form>
        {isDemo && (
          <div className="mt-6 rounded-2xl border border-dashed border-[#C9A66B] bg-[#C9A66B]/8 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#142B45]"><GraduationCap className="h-4 w-4 text-[#8a6a35]" />교육용 데모 객실 305호</div>
            <p className="mt-1 text-sm text-muted-foreground">실습용 이용 코드는 <b className="font-mono text-[#142B45]">3050</b> 입니다. 실제 고객 정보가 아닌 가상 데이터입니다.</p>
            <Button type="button" variant="outline" className="mt-3 h-11 w-full" onClick={() => setCode("3050")} data-testid="button-fill-demo-code">3050 입력하기</Button>
          </div>
        )}
        <p className="mt-8 text-center text-xs text-muted-foreground">QR코드는 객실 식별용이며, 이용 권한은 이용 코드로 확인합니다. 퇴실 시 자동으로 종료됩니다.</p>
      </div>
    </div>
  );
}
