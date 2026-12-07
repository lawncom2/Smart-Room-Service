import { useMemo, useState } from "react";
import { useListServices, getListServicesQueryKey, useSaveService, type ServiceInput, type Service } from "@workspace/api-client-react";
import { Plus, Pencil, UtensilsCrossed, Package, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, ErrorState, ListSkeleton, Pill, EmptyState } from "@/components/hotel-ui";
import { StaffShell } from "@/components/staff-shell";
import { useHotel, useTitle, won, errMsg, useInvalidateAll } from "@/lib/hotel";
import { cn } from "@/lib/utils";

const blank: ServiceInput = { name: "", description: "", category: "간편식", serviceType: "FOOD", price: 0, isAvailable: true, isActive: true };

function Body() {
  const ctx = useHotel();
  const user = ctx.data?.user;
  const services = useListServices({ query: { enabled: !!user, refetchInterval: 5000, queryKey: getListServicesQueryKey() } });
  const save = useSaveService();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [form, setForm] = useState<ServiceInput | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"FOOD" | "AMENITY">("FOOD");

  const groups = useMemo(() => {
    const m = new Map<string, Service[]>();
    (services.data ?? []).filter((s) => s.serviceType === tab).forEach((s) => m.set(s.category, [...(m.get(s.category) ?? []), s]));
    return [...m.entries()];
  }, [services.data, tab]);

  const submit = async (data: ServiceInput, close = true) => {
    setErr(null);
    try {
      const r = await save.mutateAsync({ data });
      toast({ title: "저장 완료", description: r.message });
      await invalidate();
      if (close) setForm(null);
    } catch (e) { setErr(errMsg(e)); toast({ title: "저장 실패", description: errMsg(e), variant: "destructive" }); }
  };
  const toInput = (s: Service): ServiceInput => ({ id: s.id, name: s.name, description: s.description, category: s.category, serviceType: s.serviceType, price: s.price, isAvailable: s.isAvailable, isActive: s.isActive });

  return (
    <>
      <PageHeader eyebrow="MENU & RATES" title="메뉴 및 요금 관리" desc="가격 변경은 이후 주문부터 적용됩니다. 기존 주문은 주문 당시 상품명·가격 스냅샷을 유지합니다. 대실·숙박 연장 요금은 업소 설정에서 관리합니다."
        actions={<Button className="h-11" onClick={() => { setErr(null); setForm({ ...blank, serviceType: tab, category: tab === "FOOD" ? "간편식" : "객실 비품" }); }} data-testid="button-add-service"><Plus className="mr-1.5 h-4 w-4" />서비스 추가</Button>} />
      <div className="mb-5 inline-flex rounded-xl border bg-card p-1">
        {([["FOOD", "음식·음료", UtensilsCrossed], ["AMENITY", "비품·서비스", Package]] as const).map(([k, l, Icon]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold", tab === k ? "bg-[#142B45] text-[#F8F6F0]" : "text-muted-foreground")} data-testid={`tab-${k}`}><Icon className="h-4 w-4" />{l}</button>
        ))}
      </div>
      {services.isLoading && <ListSkeleton />}
      {services.isError && <ErrorState error={services.error} onRetry={() => services.refetch()} />}
      {services.data && groups.length === 0 && <EmptyState icon={<UtensilsCrossed className="h-6 w-6" />} title="등록된 서비스가 없습니다" />}
      <div className="space-y-6">
        {groups.map(([cat, list]) => (
          <div key={cat}>
            <div className="mb-2 flex items-center gap-3"><h3 className="font-display text-lg font-bold text-[#142B45]">{cat}</h3><div className="h-px flex-1 bg-[#C9A66B]/40" /></div>
            <div className="overflow-hidden rounded-2xl border bg-card">
              {list.map((s) => (
                <div key={s.id} className={cn("flex flex-wrap items-center gap-4 border-b px-5 py-3.5 last:border-0", !s.isActive && "opacity-55")} data-testid={`row-service-${s.id}`}>
                  <div className="min-w-[180px] flex-1">
                    <div className="font-semibold">{s.name} {!s.isActive && <Pill tone="neutral" label="비활성" />}</div>
                    <div className="text-xs text-muted-foreground">{s.description}</div>
                  </div>
                  <div className="w-28 text-right tabular font-bold text-[#142B45]">{s.price === 0 ? "무료" : won(s.price)}</div>
                  <label className="flex items-center gap-2 text-sm"><Switch checked={s.isAvailable} disabled={save.isPending} onCheckedChange={(v) => submit({ ...toInput(s), isAvailable: v }, false)} data-testid={`switch-available-${s.id}`} />{s.isAvailable ? "판매 중" : <span className="font-semibold text-[#b91c1c]">품절</span>}</label>
                  <Button variant="outline" className="h-10" onClick={() => { setErr(null); setForm(toInput(s)); }} data-testid={`button-edit-service-${s.id}`}><Pencil className="mr-1.5 h-4 w-4" />편집</Button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="font-display text-xl">{form?.id ? "서비스 편집" : "서비스 추가"}</DialogTitle><DialogDescription>0원으로 설정하면 무료 서비스로 결제 없이 처리됩니다.</DialogDescription></DialogHeader>
          {form && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label>서비스명</Label><Input className="h-11" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="input-service-name" /></div>
              <div className="space-y-1.5"><Label>유형</Label>
                <div className="grid grid-cols-2 gap-1 rounded-lg border p-1">{(["FOOD", "AMENITY"] as const).map((t) => <button key={t} type="button" onClick={() => setForm({ ...form, serviceType: t })} className={cn("h-9 rounded-md text-sm font-medium", form.serviceType === t ? "bg-[#142B45] text-white" : "")} data-testid={`button-type-${t}`}>{t === "FOOD" ? "음식·음료" : "비품·서비스"}</button>)}</div>
              </div>
              <div className="space-y-1.5"><Label>카테고리</Label><Input className="h-11" list="cats" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} data-testid="input-service-category" />
                <datalist id="cats">{["간편식", "식사류", "음료", "기타", "객실 비품", "객실 서비스"].map((c) => <option key={c} value={c} />)}</datalist></div>
              <div className="space-y-1.5"><Label>가격 (원)</Label><Input type="number" min={0} className="h-11" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} data-testid="input-service-price" /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label>설명</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="input-service-description" /></div>
              <label className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm">판매 가능</span><Switch checked={form.isAvailable} onCheckedChange={(v) => setForm({ ...form, isAvailable: v })} data-testid="switch-form-available" /></label>
              <label className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm">노출(활성)</span><Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} data-testid="switch-form-active" /></label>
            </div>
          )}
          {err && <p className="text-sm text-[#b91c1c]">{err}</p>}
          <DialogFooter><Button variant="outline" className="h-11" onClick={() => setForm(null)}>닫기</Button><Button className="h-11" disabled={save.isPending} onClick={() => form && submit(form)} data-testid="button-save-service">{save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}저장</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function MenuAdmin() {
  useTitle("메뉴·요금 관리", "서비스 메뉴 등록, 가격, 판매 상태 관리");
  return <StaffShell adminOnly><Body /></StaffShell>;
}
