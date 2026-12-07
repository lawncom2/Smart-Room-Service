import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useLogoutHotel, type GuestStay, type HotelContext } from "@workspace/api-client-react";
import { Home, LayoutGrid, ReceiptText, BookOpen, ShoppingBag, QrCode, LogOut, WifiOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useHotel, errMsg, STAY_TYPE, hm } from "@/lib/hotel";

export type CartLine = { serviceId: number; name: string; price: number; quantity: number; serviceType: "FOOD" | "AMENITY" };
const KEY = "smart-hotel-cart-draft";
const EVT = "smart-hotel-cart";

function read(key: string): CartLine[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is CartLine => x && Number.isInteger(x.serviceId) && Number.isInteger(x.quantity) && x.quantity > 0 && x.quantity <= 20 && typeof x.name === "string" && Number.isInteger(x.price) && x.price >= 0 && ["FOOD", "AMENITY"].includes(x.serviceType)) : [];
  } catch { return []; }
}
export function useCart() {
  const ctx = useHotel();
  const stayId = ctx.data?.guest?.id;
  const key = `${KEY}:${stayId ?? "none"}`;
  const [stored, setStored] = useState<{ key: string; lines: CartLine[] }>(() => ({ key, lines: read(key) }));
  const lines = stayId ? (stored.key === key ? stored.lines : read(key)) : [];
  useEffect(() => {
    const h = () => setStored({ key, lines: read(key) });
    h();
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, [key]);
  const write = (next: CartLine[]) => { sessionStorage.setItem(key, JSON.stringify(next.filter((l) => l.quantity > 0))); window.dispatchEvent(new Event(EVT)); };
  return {
    lines,
    count: lines.reduce((a, l) => a + l.quantity, 0),
    total: lines.reduce((a, l) => a + l.quantity * l.price, 0),
    qty: (id: number) => lines.find((l) => l.serviceId === id)?.quantity ?? 0,
    set: (line: Omit<CartLine, "quantity">, quantity: number) => {
      const q = Math.max(0, Math.min(20, quantity));
      const rest = read(key).filter((l) => l.serviceId !== line.serviceId);
      write(q > 0 ? [...rest, { ...line, quantity: q }] : rest);
    },
    removeType: (t: CartLine["serviceType"]) => write(read(key).filter((l) => l.serviceType !== t)),
    clear: () => write([]),
  };
}

const NAV = [
  { href: "/guest", label: "홈", icon: Home },
  { href: "/guest/services", label: "서비스", icon: LayoutGrid },
  { href: "/guest/orders", label: "신청 내역", icon: ReceiptText },
  { href: "/guest/guide", label: "이용 안내", icon: BookOpen },
];

export function GuestShell({ children }: { children: (g: GuestStay, ctx: HotelContext) => ReactNode }) {
  const ctx = useHotel();
  const [loc] = useLocation();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const cart = useCart();
  const qc = useQueryClient();
  const logout = useLogoutHotel();
  const [, navigate] = useLocation();
  const guest = ctx.data?.guest ?? null;
  const name = ctx.data?.settings.name ?? "SMART HOTEL";

  const leave = async () => {
    setLogoutError(null);
    try {
      await logout.mutateAsync();
      cart.clear(); qc.clear(); navigate("/");
    } catch (e) { setLogoutError(errMsg(e)); }
  };

  let body: ReactNode;
  if (ctx.isLoading) body = <div className="space-y-3 p-5"><Skeleton className="h-36 rounded-3xl" /><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-24 rounded-2xl" /></div>;
  else if (ctx.isError) body = (
    <div className="p-8 text-center"><WifiOff className="mx-auto h-8 w-8 text-[#DC2626]" /><p className="mt-3 font-semibold">연결에 실패했습니다</p><p className="text-sm text-muted-foreground">{errMsg(ctx.error)}</p><Button className="mt-4 h-12" onClick={() => ctx.refetch()} data-testid="button-retry-guest">다시 시도</Button></div>
  );
  else if (!guest) body = <EntryPrompt demoToken={ctx.data?.demoRoomToken} />;
  else body = children(guest, ctx.data!);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-background shadow-[0_0_60px_rgba(20,43,69,0.08)]">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-[#142B45] px-5 py-3.5 text-[#F8F6F0]">
        <div>
          {ctx.data?.settings.logoUrl && <img src={ctx.data.settings.logoUrl} alt={`${name} 로고`} className="mb-1 h-8 max-w-36 object-contain" />}
          <div className="text-[11px] font-bold tracking-[0.28em] text-[#C9A66B]">{name.toUpperCase()}</div>
          {guest && <div className="text-xs text-[#F8F6F0]/75">{guest.roomNumber}호 · {STAY_TYPE[guest.stayType]} · 퇴실 {hm(guest.checkoutAt)}</div>}
        </div>
        {guest && (
          <div className="flex items-center gap-1">
            <Link href="/guest/cart" className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-white/10" aria-label="장바구니" data-testid="link-cart">
              <ShoppingBag className="h-5 w-5" />
              {cart.count > 0 && <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#C9A66B] px-1 text-[11px] font-bold text-[#142B45]" data-testid="badge-cart">{cart.count}</span>}
            </Link>
            <button onClick={leave} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10" aria-label="나가기" data-testid="button-guest-logout"><LogOut className="h-5 w-5" /></button>
          </div>
        )}
      </header>
      <main className="flex-1 pb-28">{logoutError && <p role="alert" className="p-4 text-sm text-red-700">나가기에 실패했습니다: {logoutError}</p>}{body}</main>
      {guest && (
        <nav className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-md -translate-x-1/2 grid-cols-4 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/guest" ? loc === "/guest" : loc.startsWith(href);
            return (
              <Link key={href} href={href} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium", active ? "text-[#142B45]" : "text-muted-foreground")} data-testid={`link-guest-nav-${label}`}>
                <Icon className={cn("h-[22px] w-[22px]", active && "text-[#8a6a35]")} />{label}
                {active && <span className="absolute bottom-[calc(env(safe-area-inset-bottom)+2px)] h-0.5 w-8 rounded-full bg-[#C9A66B]" />}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}

function EntryPrompt({ demoToken }: { demoToken?: string }) {
  return (
    <div className="rise px-6 py-12 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-[#C9A66B] text-[#8a6a35]"><QrCode className="h-7 w-7" /></div>
      <h1 className="mt-5 font-display text-2xl font-bold text-[#142B45]">객실 QR로 입장해 주세요</h1>
      <p className="mt-2 text-sm text-muted-foreground">이용 세션이 없거나 퇴실 처리되어 접근 권한이 종료되었습니다. 객실에 비치된 QR코드를 스캔하고 프런트에서 받은 이용 코드를 입력하세요.</p>
      {demoToken && (
        <Link href={`/guest/room/${demoToken}`} className="mt-6 inline-flex h-12 items-center rounded-xl bg-[#142B45] px-6 text-sm font-semibold text-[#F8F6F0]" data-testid="link-demo-room">305호 교육용 데모로 입장</Link>
      )}
      <div className="mt-3"><Link href="/" className="text-sm text-muted-foreground underline" data-testid="link-intro">소개 화면으로</Link></div>
    </div>
  );
}
