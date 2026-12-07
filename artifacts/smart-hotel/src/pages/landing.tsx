import { Link } from "wouter";
import { QrCode, KeyRound, ClipboardCheck, Wallet, CircleCheckBig, Smartphone, MonitorSmartphone, ShieldCheck, ArrowRight, GraduationCap, BellRing, BarChart3, Landmark, Link2Off, Clock } from "lucide-react";
import { BrandMark, DemoTag } from "@/components/hotel-ui";
import { useHotel, useTitle, won } from "@/lib/hotel";

const FLOW = [
  { icon: QrCode, t: "QR 스캔", d: "객실 비치 QR에는 추측하기 어려운 객실 토큰만 담깁니다." },
  { icon: KeyRound, t: "이용 코드 확인", d: "체크인 때 발급된 코드로 이번 투숙객만 입장합니다." },
  { icon: ClipboardCheck, t: "프런트 승인", d: "연장은 다음 예약·청소시간을 보고 직원이 결정합니다." },
  { icon: Wallet, t: "모의 결제", d: "계좌입금은 직원 확인, 간편결제는 교육용 시뮬레이터." },
  { icon: CircleCheckBig, t: "처리 완료", d: "결제 확인 후 처리, 연장은 퇴실 예정시간에 반영됩니다." },
];

export default function Landing() {
  useTitle("교육용 시작", "SMART HOTEL SERVICE v1.0 Education Edition - 숙박업 객실 QR 주문·결제 및 프런트 통합관리 실습");
  const ctx = useHotel();
  const s = ctx.data?.settings;
  const demo = ctx.data?.demoRoomToken;
  const user = ctx.data?.user;

  return (
    <div className="min-h-[100dvh] bg-background">
      {/* HERO */}
      <section className="relative overflow-hidden bg-[#142B45] text-[#F8F6F0]">
        <img src={`${import.meta.env.BASE_URL}images/hero.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#142B45] via-[#142B45]/85 to-[#142B45]/30" />
        <div className="relative mx-auto max-w-6xl px-6 pb-20 pt-6 md:pb-28">
          <div className="flex items-center justify-between">
            <BrandMark light />
            <Link href={user ? "/front/dashboard" : "/front/login"} className="inline-flex h-11 items-center rounded-full border border-[#C9A66B]/60 px-5 text-sm font-semibold hover:bg-white/10" data-testid="link-header-login">{user ? `${user.name} · 대시보드` : "직원 로그인"}</Link>
          </div>
          <div className="mt-16 max-w-2xl md:mt-24">
            <div className="rise inline-flex items-center gap-2 rounded-full border border-[#C9A66B]/50 bg-[#142B45]/50 px-3 py-1 text-xs font-semibold tracking-[0.18em] text-[#C9A66B]"><GraduationCap className="h-3.5 w-3.5" />v1.0 EDUCATION EDITION</div>
            <h1 className="rise mt-5 font-display text-4xl font-semibold leading-[1.2] md:text-6xl" style={{ animationDelay: "80ms" }}>객실의 작은 요청을<br /><span className="text-[#C9A66B]">컨시어지의 품격</span>으로.</h1>
            <p className="rise mt-6 max-w-xl text-base text-[#F8F6F0]/80 md:text-lg" style={{ animationDelay: "160ms" }}>스마트 객실 서비스 통합관리 시스템. 고객의 스마트폰 QR 주문부터 프런트 승인, 결제 확인, 처리 완료까지 숙박업 경영자가 실제 흐름 그대로 실습합니다.</p>
            <div className="rise mt-9 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: "240ms" }}>
              {demo ? (
                <Link href={`/guest/room/${demo}`} className="inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-[#C9A66B] px-7 text-base font-bold text-[#142B45] hover:bg-[#d4b47e]" data-testid="link-demo-guest"><Smartphone className="h-5 w-5" />305호 고객 화면 체험</Link>
              ) : (
                <span className="inline-flex h-14 items-center rounded-xl bg-white/10 px-7 text-sm">데모 객실 정보를 불러오는 중...</span>
              )}
              <Link href="/front/login" className="inline-flex h-14 items-center justify-center gap-2 rounded-xl border border-[#F8F6F0]/30 px-7 text-base font-semibold hover:bg-white/10" data-testid="link-front-login"><MonitorSmartphone className="h-5 w-5" />프런트 관리 화면</Link>
            </div>
            <p className="mt-4 text-sm text-[#F8F6F0]/60">데모 이용 코드 <b className="font-mono text-[#C9A66B]">3050</b> · 모든 데이터는 교육용 가상 데이터입니다.</p>
          </div>
        </div>
      </section>

      {/* ACCESS CARDS */}
      <section className="relative mx-auto -mt-12 max-w-6xl px-6">
        <div className="grid gap-4 md:grid-cols-[1.2fr_1fr_1fr]">
          <div className="rounded-2xl border bg-card p-6 shadow-lg shadow-[#142B45]/5">
            <div className="text-xs font-bold tracking-[0.2em] text-[#8a6a35]">GUEST · 고객</div>
            <h3 className="mt-2 font-display text-xl font-bold text-[#142B45]">305호 숙박 고객으로 입장</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">QR 스캔 화면 → 이용 코드 3050 입력 → 음식 주문, 비품 요청, 퇴실 연장 신청.</p>
            {demo && <Link href={`/guest/room/${demo}`} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#142B45]" data-testid="link-card-guest">고객 화면 열기<ArrowRight className="h-4 w-4" /></Link>}
          </div>
          {[["admin", "관리자 ADMIN", "설정 · 메뉴 · QR · 통계 · 계정 · 이력"], ["front", "프런트 FRONT", "대시보드 · 주문 처리 · 객실 운영"]].map(([u, r, d]) => (
            <Link key={u} href="/front/login" className="group rounded-2xl border bg-card p-6 transition hover:border-[#C9A66B]" data-testid={`link-account-${u}`}>
              <div className="text-xs font-bold tracking-[0.2em] text-[#8a6a35]">교육용 공개 계정</div>
              <h3 className="mt-2 font-display text-xl font-bold text-[#142B45]">{r}</h3>
              <div className="mt-3 rounded-lg bg-muted px-3 py-2 font-mono text-sm">{u} / hotel2026!</div>
              <p className="mt-2 text-xs text-muted-foreground">{d}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* FLOW */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-xl">
          <div className="text-xs font-bold tracking-[0.24em] text-[#8a6a35]">SERVICE FLOW</div>
          <h2 className="mt-2 font-display text-3xl font-bold text-[#142B45]">한 건의 요청이 지나는 다섯 단계</h2>
        </div>
        <ol className="mt-10 grid gap-6 md:grid-cols-5">
          {FLOW.map(({ icon: Icon, t, d }, i) => (
            <li key={t} className="relative">
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-full border border-[#C9A66B] bg-card text-[#142B45]"><Icon className="h-5 w-5" /></div>
                {i < FLOW.length - 1 && <div className="hidden h-px flex-1 bg-[#C9A66B]/50 md:block" />}
              </div>
              <div className="mt-4 text-xs font-semibold text-[#8a6a35]">0{i + 1}</div>
              <div className="font-bold text-[#142B45]">{t}</div>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* STATUS MODEL */}
      <section className="bg-[#142B45] py-20 text-[#F8F6F0]">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 md:grid-cols-[1fr_1.3fr]">
          <div>
            <div className="text-xs font-bold tracking-[0.24em] text-[#C9A66B]">THREE STATES</div>
            <h2 className="mt-2 font-display text-3xl font-semibold">승인, 결제, 처리.<br />세 가지 상태를 따로 봅니다.</h2>
            <p className="mt-4 text-[#F8F6F0]/75">승인되지 않은 연장은 결제할 수 없고, 결제되지 않은 유료 서비스는 완료할 수 없습니다. 모든 규칙은 서버가 강제하며, 상태 변경마다 담당자·시간·사유가 기록됩니다.</p>
          </div>
          <div className="space-y-3">
            {[["승인 상태", ["승인 불필요", "승인 대기", "승인 완료", "승인 거절", "승인 만료"]], ["결제 상태", ["결제 불필요", "미결제", "결제 대기", "결제 확인", "결제 실패", "환불 완료"]], ["처리 상태", ["신청 접수", "처리 중", "처리 완료", "신청 취소"]]].map(([k, list]) => (
              <div key={k as string} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="mb-3 text-sm font-bold text-[#C9A66B]">{k as string}</div>
                <div className="flex flex-wrap gap-2">{(list as string[]).map((x) => <span key={x} className="rounded-full border border-white/15 px-3 py-1 text-sm">{x}</span>)}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* RATES + FEATURES */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="relative overflow-hidden rounded-2xl md:row-span-2">
            <img src={`${import.meta.env.BASE_URL}images/service.jpg`} alt="객실 룸서비스" className="h-full min-h-[280px] w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#142B45] p-6 text-[#F8F6F0]">
              <div className="flex items-center gap-2 text-xs tracking-[0.2em] text-[#C9A66B]">실습 요금 <DemoTag /></div>
              <div className="mt-2 flex items-center gap-2"><Clock className="h-4 w-4" />대실 연장 시간당 <b>{won(s?.dayRate ?? 10000)}</b></div>
              <div className="mt-1 flex items-center gap-2"><Clock className="h-4 w-4" />숙박 연장 시간당 <b>{won(s?.nightRate ?? 15000)}</b></div>
            </div>
          </div>
          {[
            { icon: BellRing, t: "신규 신청 알림", d: "5초 주기 서버 조회와 알림 배지, 직원이 켜는 알림음. 화면이 닫혀 있을 때의 푸시는 지원하지 않습니다." },
            { icon: Landmark, t: "계좌입금 수동 확인", d: "고객의 입금 표시만으로 완료되지 않습니다. 직원이 가상 입금 내역을 확인합니다." },
            { icon: BarChart3, t: "교육용 매출 통계", d: "유형·객실·결제수단·시간대별 집계와 CSV. 모의 금액은 실제 매출에 포함되지 않습니다." },
            { icon: ShieldCheck, t: "권한 분리", d: "관리자와 프런트, 고객 세션을 서버에서 분리합니다. 퇴실 시 고객 접근이 종료됩니다." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl border bg-card p-6">
              <Icon className="h-6 w-6 text-[#8a6a35]" />
              <h3 className="mt-3 font-bold text-[#142B45]">{t}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PAYMENT SAFETY */}
      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-6 rounded-3xl border-2 border-[#C9A66B]/60 bg-[#C9A66B]/8 p-8 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#142B45]">이 환경에서는 실제 돈이 움직이지 않습니다</h2>
            <p className="mt-2 text-sm text-muted-foreground">결제 모드는 DEMO(교육용 모의 결제)로 고정되어 있습니다. 카드번호를 입력받지 않으며, 외부 PG 연동은 아래와 같이 표시됩니다.</p>
          </div>
          <div className="space-y-2 text-sm">
            {["토스페이먼츠 테스트", "카카오페이 테스트"].map((x) => <div key={x} className="flex items-center gap-3 rounded-xl bg-card px-4 py-2.5"><Link2Off className="h-4 w-4 text-muted-foreground" /><span className="flex-1">{x}</span><b className="text-muted-foreground">{ctx.data?.tossConnected && x.startsWith("토스") ? "연동됨" : "미연동"}</b></div>)}
          </div>
        </div>
      </section>

      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
          <BrandMark small />
          <div>{s?.name ?? "SMART HOTEL"} · {s?.phone} · 스마트 객실 서비스 통합관리 시스템 v1.0 Education Edition · Asia/Seoul · KRW</div>
        </div>
      </footer>
    </div>
  );
}
