import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { errMsg, statusTone, useHotel, type Tone } from "@/lib/hotel";

const toneCls: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-border",
  gold: "bg-[#C9A66B]/15 text-[#7a5d2c] border-[#C9A66B]/40",
  navy: "bg-[#142B45]/8 text-[#142B45] border-[#142B45]/20",
  success: "bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25",
  warning: "bg-[#D97706]/10 text-[#9a5404] border-[#D97706]/30",
  error: "bg-[#DC2626]/10 text-[#b91c1c] border-[#DC2626]/25",
};

export function Pill({ code, label, tone, className, testId }: { code?: string; label: string; tone?: Tone; className?: string; testId?: string }) {
  const t = tone ?? statusTone(code ?? "");
  return (
    <span data-testid={testId} className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", toneCls[t], className)}>
      {label}
    </span>
  );
}

export function DemoTag({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded border border-[#C9A66B]/60 bg-[#C9A66B]/10 px-1.5 py-px text-[10px] font-bold tracking-[0.12em] text-[#8a6a35]", className)}>
      DEMO
    </span>
  );
}

export function BrandMark({ light, small }: { light?: boolean; small?: boolean }) {
  const ctx = useHotel();
  const name = ctx.data?.settings.name ?? "SMART HOTEL";
  const logo = ctx.data?.settings.logoUrl;
  return (
    <div className="flex items-center gap-2.5">
      <div className={cn("grid place-items-center rounded-full border", small ? "h-8 w-8" : "h-10 w-10", light ? "border-[#C9A66B]/70 text-[#C9A66B]" : "border-[#C9A66B] text-[#142B45]")}>
        {logo ? <img src={logo} alt={`${name} 로고`} className="h-full w-full rounded-full object-contain" /> : <span className="font-display text-sm font-bold">{name.slice(0, 1)}</span>}
      </div>
      <div className="leading-tight">
        <div className={cn("text-[13px] font-bold tracking-[0.22em]", light ? "text-[#F8F6F0]" : "text-[#142B45]")}>{name}</div>
        {!small && <div className={cn("text-[10px] tracking-[0.18em]", light ? "text-[#C9A66B]" : "text-[#8a6a35]")}>SERVICE v1.0 EDU</div>}
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, desc, actions }: { eyebrow?: string; title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <div className="mb-1 text-xs font-semibold tracking-[0.2em] text-[#8a6a35]">{eyebrow}</div>}
        <h1 className="font-display text-2xl font-bold text-[#142B45] md:text-3xl">{title}</h1>
        {desc && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = "데이터를 불러오지 못했습니다" }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div data-testid="state-error" className="flex flex-col items-start gap-3 rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/5 p-5">
      <div className="flex items-center gap-2 font-semibold text-[#b91c1c]"><AlertTriangle className="h-5 w-5" />{title}</div>
      <p className="text-sm text-[#7f1d1d]">{errMsg(error)}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} data-testid="button-retry"><RefreshCw className="mr-1.5 h-4 w-4" />다시 시도</Button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#C9A66B]/50 bg-card/60 px-6 py-12 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-full bg-[#C9A66B]/12 text-[#8a6a35]">{icon}</div>
      <div className="font-display text-lg font-semibold text-[#142B45]">{title}</div>
      {desc && <p className="max-w-sm text-sm text-muted-foreground">{desc}</p>}
      {action}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" data-testid="state-loading">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-card-border bg-card shadow-sm", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-5 py-3.5">
          <h2 className="text-[15px] font-bold text-[#142B45]">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}
