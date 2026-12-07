import { useState, type FormEvent } from "react";
import { Link, Redirect, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useLoginStaff, getGetHotelContextQueryKey } from "@workspace/api-client-react";
import { Loader2, LogIn, KeyRound, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/hotel-ui";
import { errMsg, useHotel, useTitle } from "@/lib/hotel";

const DEMO = [
  { u: "admin", p: "hotel2026!", role: "관리자 (ADMIN)", note: "모든 메뉴 · 설정 · 통계" },
  { u: "front", p: "hotel2026!", role: "프런트 (FRONT)", note: "주문 · 객실 · 대시보드" },
];

export default function StaffLogin() {
  useTitle("프런트 로그인", "SMART HOTEL SERVICE 직원 로그인 - 교육용 공개 계정 안내");
  const ctx = useHotel();
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const login = useLoginStaff();
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [err, setErr] = useState<string | null>(null);

  if (ctx.data?.user) return <Redirect to="/front/dashboard" />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await login.mutateAsync({ data: { username: username.trim(), password } });
      qc.clear();
      await qc.invalidateQueries({ queryKey: getGetHotelContextQueryKey() });
      navigate("/front/dashboard");
    } catch (e2) { setErr(errMsg(e2)); }
  };

  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-[#142B45] p-12 text-[#F8F6F0] lg:flex lg:flex-col">
        <img src={`${import.meta.env.BASE_URL}images/lobby.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#142B45] via-[#142B45]/70 to-[#142B45]/40" />
        <div className="relative"><BrandMark light /></div>
        <div className="relative mt-auto max-w-md">
          <div className="mb-4 h-px w-16 bg-[#C9A66B]" />
          <h2 className="font-display text-4xl font-semibold leading-tight">객실의 요청이<br />가장 먼저 닿는 곳.</h2>
          <p className="mt-4 text-[#F8F6F0]/75">신규 신청, 연장 승인, 입금 확인, 처리 완료까지. 프런트 데스크의 하루를 한 화면에서 실습합니다.</p>
        </div>
      </div>
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <Link href="/" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="link-home"><ArrowLeft className="h-4 w-4" />소개 화면</Link>
          <div className="lg:hidden mb-6"><BrandMark /></div>
          <h1 className="font-display text-3xl font-bold text-[#142B45]">프런트 로그인</h1>
          <p className="mt-2 text-sm text-muted-foreground">직원 계정으로 로그인하세요. 권한(관리자/프런트)은 서버에서 확인합니다.</p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="space-y-1.5"><Label htmlFor="u">아이디</Label><Input id="u" className="h-12 text-base" autoComplete="username" value={username} onChange={(e) => setU(e.target.value)} required data-testid="input-username" /></div>
            <div className="space-y-1.5"><Label htmlFor="p">비밀번호</Label><Input id="p" type="password" className="h-12 text-base" autoComplete="current-password" value={password} onChange={(e) => setP(e.target.value)} required data-testid="input-password" /></div>
            {err && <div className="rounded-lg border border-[#DC2626]/25 bg-[#DC2626]/5 px-3 py-2.5 text-sm text-[#b91c1c]" data-testid="text-login-error">{err}</div>}
            <Button type="submit" className="h-12 w-full text-base" disabled={login.isPending} data-testid="button-login">
              {login.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}로그인
            </Button>
          </form>
          <div className="mt-10 rounded-2xl border border-[#C9A66B]/50 bg-[#C9A66B]/8 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#142B45]"><KeyRound className="h-4 w-4 text-[#8a6a35]" />교육용 공개 계정</div>
            <p className="mt-1 text-xs text-muted-foreground">실습을 위해 공개된 계정입니다. 실제 운영 시에는 반드시 비밀번호를 변경하세요.</p>
            <div className="mt-3 space-y-2">
              {DEMO.map((d) => (
                <button key={d.u} type="button" onClick={() => { setU(d.u); setP(d.p); }} className="flex w-full items-center justify-between rounded-xl border bg-card px-4 py-3 text-left hover:border-[#C9A66B]" data-testid={`button-fill-${d.u}`}>
                  <div><div className="text-sm font-semibold">{d.role}</div><div className="text-xs text-muted-foreground">{d.note}</div></div>
                  <div className="text-right font-mono text-xs"><div>{d.u}</div><div className="text-muted-foreground">{d.p}</div></div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
