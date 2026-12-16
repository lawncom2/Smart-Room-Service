import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Redirect, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListHotelNotifications,
  getListHotelNotificationsQueryKey,
  useReadHotelNotifications,
  useLogoutHotel,
} from "@workspace/api-client-react";
import {
  LayoutDashboard, ClipboardList, BedDouble, UtensilsCrossed, QrCode, BarChart3, Settings, Users, ScrollText,
  Bell, BellRing, Volume2, VolumeX, LogOut, Menu, X, WifiOff, CheckCheck, ShieldAlert, Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/hotel-ui";
import { dt, errMsg, useHotel, ROLE } from "@/lib/hotel";

const NAV = [
  { href: "/front/dashboard", label: "통합 대시보드", icon: LayoutDashboard, admin: false },
  { href: "/front/orders", label: "주문 관리", icon: ClipboardList, admin: false },
  { href: "/front/rooms", label: "객실 관리", icon: BedDouble, admin: false },
  { href: "/admin/menu", label: "메뉴·요금", icon: UtensilsCrossed, admin: true },
  { href: "/admin/qr", label: "객실 QR", icon: QrCode, admin: true },
  { href: "/admin/statistics", label: "매출 통계", icon: BarChart3, admin: true },
  { href: "/admin/settings", label: "업소 설정", icon: Settings, admin: true },
  { href: "/admin/users", label: "직원 계정", icon: Users, admin: true },
  { href: "/admin/audit", label: "처리 이력", icon: ScrollText, admin: true },
];

let audioCtx: AudioContext | null = null;
let soundOwner: number | undefined;
let soundPreference = false;
function chime() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  [880, 1318.5].forEach((f, i) => {
    const o = audioCtx!.createOscillator();
    const g = audioCtx!.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, now + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.18, now + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.5);
    o.connect(g).connect(audioCtx!.destination);
    o.start(now + i * 0.18);
    o.stop(now + i * 0.18 + 0.55);
  });
}

export function StaffShell({ children, adminOnly }: { children: ReactNode; adminOnly?: boolean }) {
  const ctx = useHotel();
  const user = ctx.data?.user ?? null;
  const [loc, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(soundOwner === user?.id && soundPreference);
  useEffect(() => {
    if (!ctx.data?.settings.soundEnabled || soundOwner !== user?.id) {
      setSound(false); soundPreference = false;
    }
    soundOwner = user?.id;
  }, [ctx.data?.settings.soundEnabled, user?.id]);

  const notif = useListHotelNotifications({
    query: { enabled: !!user, refetchInterval: 5000, queryKey: getListHotelNotificationsQueryKey() },
  });
  const readAll = useReadHotelNotifications();
  const logout = useLogoutHotel();

  const unread = (notif.data ?? []).filter((n) => !n.isRead);
  const prevUnread = useRef<number | null>(null);
  useEffect(() => {
    if (!notif.data) return;
    const c = unread.length;
    if (prevUnread.current !== null && c > prevUnread.current) {
      if (sound) chime();
      toast({ title: "신규 신청 알림", description: unread[0]?.message ?? "새 요청이 접수되었습니다." });
    }
    prevUnread.current = c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notif.data]);

  const toggleSound = async () => {
    if (!sound) {
      try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = audioCtx ?? new Ctor();
        await audioCtx.resume();
        chime();
        setSound(true);
        soundPreference = true;
        soundOwner = user?.id;
      } catch {
        toast({ title: "알림음을 켤 수 없습니다", description: "브라우저가 소리 재생을 허용하지 않습니다.", variant: "destructive" });
      }
    } else { setSound(false); soundPreference = false; }
  };

  const markRead = async () => {
    try {
      await readAll.mutateAsync();
      await qc.invalidateQueries({ queryKey: getListHotelNotificationsQueryKey() });
    } catch (e) {
      toast({ title: "읽음 처리 실패", description: errMsg(e), variant: "destructive" });
    }
  };

  const doLogout = async () => {
    try {
      await logout.mutateAsync();
      soundPreference = false; setSound(false);
      qc.clear();
      navigate("/front/login");
    } catch (e) { toast({ title: "로그아웃 실패", description: errMsg(e), variant: "destructive" }); }
  };

  if (ctx.isLoading) {
    return (
      <div className="flex min-h-[100dvh]">
        <div className="hidden w-64 bg-[#142B45] lg:block" />
        <div className="flex-1 space-y-4 p-8"><Skeleton className="h-10 w-72" /><Skeleton className="h-40 w-full" /><Skeleton className="h-72 w-full" /></div>
      </div>
    );
  }
  if (ctx.isError) {
    return (
      <div className="grid min-h-[100dvh] place-items-center p-6 text-center">
        <div className="space-y-3">
          <WifiOff className="mx-auto h-8 w-8 text-[#DC2626]" />
          <p className="font-semibold">서버에 연결할 수 없습니다.</p>
          <p className="text-sm text-muted-foreground">{errMsg(ctx.error)}</p>
          <Button onClick={() => ctx.refetch()} data-testid="button-retry-context">다시 연결</Button>
        </div>
      </div>
    );
  }
  if (!user) return <Redirect to="/front/login" />;

  const isAdmin = user.role === "ADMIN";
  const nav = NAV.filter((n) => isAdmin || !n.admin);

  const sidebar = (
    <nav className="flex h-full flex-col bg-[#142B45] text-[#F8F6F0]">
      <div className="flex items-center justify-between px-5 pb-6 pt-6">
        <BrandMark light />
        <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(false)} aria-label="메뉴 닫기" data-testid="button-close-nav"><X className="h-5 w-5" /></button>
      </div>
      <div className="mx-5 gold-rule opacity-60" />
      <div className="flex-1 space-y-0.5 overflow-y-auto px-3 py-5">
        <div className="px-3 pb-2 text-[10px] font-semibold tracking-[0.24em] text-[#C9A66B]/80">FRONT DESK</div>
        {nav.filter((n) => !n.admin).map((n) => <NavItem key={n.href} {...n} active={loc === n.href} onClick={() => setOpen(false)} />)}
        {isAdmin && <div className="px-3 pb-2 pt-5 text-[10px] font-semibold tracking-[0.24em] text-[#C9A66B]/80">ADMINISTRATION</div>}
        {nav.filter((n) => n.admin).map((n) => <NavItem key={n.href} {...n} active={loc === n.href} onClick={() => setOpen(false)} />)}
      </div>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-[#C9A66B] text-sm font-bold text-[#142B45]">{user.name.slice(0, 1)}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold" data-testid="text-staff-name">{user.name}</div>
            <div className="text-xs text-[#C9A66B]">{ROLE[user.role]} · {user.username}</div>
          </div>
        </div>
        <Button variant="outline" className="h-11 w-full border-white/20 bg-transparent text-[#F8F6F0] hover:bg-white/10 hover:text-white" onClick={doLogout} disabled={logout.isPending} data-testid="button-logout">
          <LogOut className="mr-2 h-4 w-4" />로그아웃
        </Button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-[100dvh] bg-background">
      <aside className="sticky top-0 hidden h-[100dvh] w-64 shrink-0 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#142B45]/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 rise">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-8">
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="메뉴 열기" data-testid="button-open-nav"><Menu className="h-5 w-5" /></button>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {ctx.data?.activeSession && (
              <span className="flex items-center gap-1.5 rounded-full border border-[#C9A66B]/50 bg-[#C9A66B]/10 px-3 py-1.5 font-semibold text-[#142B45]" data-testid="badge-active-session">
                <Layers className="h-3.5 w-3.5 text-[#8a6a35]" />
                {ctx.data.activeSession.name}
              </span>
            )}
            {notif.isError ? (
              <button onClick={() => notif.refetch()} className="flex items-center gap-1.5 rounded-full border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-1.5 font-medium text-[#b91c1c]" data-testid="status-polling-error">
                <WifiOff className="h-3.5 w-3.5" />갱신 실패 · 재시도 중 (눌러서 즉시 재시도)
              </button>
            ) : (
              <span className="flex items-center gap-1.5 rounded-full border border-[#15803D]/25 bg-[#15803D]/5 px-3 py-1.5 font-medium text-[#15803D]" data-testid="status-polling">
                <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />5초 자동 갱신 · 화면이 열려 있을 때만 수신
              </span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-10" onClick={toggleSound} data-testid="button-toggle-sound" aria-pressed={sound}>
              {sound ? <Volume2 className="mr-1.5 h-4 w-4 text-[#8a6a35]" /> : <VolumeX className="mr-1.5 h-4 w-4" />}
              <span className="hidden sm:inline">알림음 {sound ? "켜짐" : "꺼짐"}</span>
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="relative h-10 w-10 p-0" data-testid="button-notifications" aria-label="알림">
                  {unread.length > 0 ? <BellRing className="h-4 w-4 text-[#142B45]" /> : <Bell className="h-4 w-4" />}
                  {unread.length > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#C9A66B] px-1 text-[11px] font-bold text-[#142B45]" data-testid="badge-unread">{unread.length}</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[340px] p-0">
                <div className="flex items-center justify-between border-b px-4 py-3">
                  <div className="text-sm font-bold text-[#142B45]">신규 신청 알림</div>
                  <Button size="sm" variant="ghost" onClick={markRead} disabled={readAll.isPending || unread.length === 0} data-testid="button-mark-read"><CheckCheck className="mr-1 h-4 w-4" />모두 읽음</Button>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  {(notif.data ?? []).length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">알림이 없습니다.</div>}
                  {(notif.data ?? []).slice(0, 30).map((n) => (
                    <Link key={n.id} href="/front/orders" className={cn("block border-b px-4 py-3 text-sm last:border-0 hover:bg-muted/60", !n.isRead && "bg-[#C9A66B]/8")} data-testid={`link-notification-${n.id}`}>
                      <div className="flex items-start gap-2">
                        {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#C9A66B]" />}
                        <div><div className={cn(!n.isRead && "font-semibold")}>{n.message}</div><div className="mt-0.5 text-xs text-muted-foreground">{dt(n.createdAt)}</div></div>
                      </div>
                    </Link>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </header>
        <main className="relative flex-1 px-4 py-6 md:px-8 md:py-8">
          {adminOnly && !isAdmin ? (
            <div className="mx-auto mt-16 max-w-md rounded-2xl border bg-card p-8 text-center">
              <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#D97706]" />
              <h1 className="font-display text-xl font-bold text-[#142B45]">관리자 전용 화면입니다</h1>
              <p className="mt-2 text-sm text-muted-foreground">프런트 계정으로는 접근할 수 없습니다. 관리자에게 문의하세요.</p>
              <Link href="/front/dashboard" className="mt-5 inline-flex h-11 items-center rounded-lg bg-[#142B45] px-5 text-sm font-semibold text-[#F8F6F0]" data-testid="link-back-dashboard">대시보드로 이동</Link>
            </div>
          ) : (
            <div className="rise mx-auto max-w-[1400px]">{children}</div>
          )}
        </main>
      </div>
    </div>
  );
}

function NavItem({ href, label, icon: Icon, active, onClick }: { href: string; label: string; icon: typeof Bell; active: boolean; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} data-testid={`link-nav-${href.replace(/\//g, "-").slice(1)}`}
      className={cn("flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
        active ? "bg-[#F8F6F0] text-[#142B45]" : "text-[#F8F6F0]/80 hover:bg-white/8 hover:text-white")}>
      <Icon className={cn("h-[18px] w-[18px]", active ? "text-[#8a6a35]" : "text-[#C9A66B]")} />
      {label}
    </Link>
  );
}
