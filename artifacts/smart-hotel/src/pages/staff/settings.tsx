import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSaveHotelSettings, type HotelSettings, type HotelSettingsEnabledMethodsItem } from "@workspace/api-client-react";
import { Save, Loader2, CreditCard, Link2Off } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Pill, DemoTag } from "@/components/hotel-ui";
import { StaffShell } from "@/components/staff-shell";
import { TrainingSessionPanel } from "@/components/training-session-panel";
import { useHotel, useTitle, errMsg, METHOD, useInvalidateAll } from "@/lib/hotel";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>;
}

function Body() {
  const ctx = useHotel();
  const save = useSaveHotelSettings();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [f, setF] = useState<HotelSettings | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const inited = useRef(false);
  useEffect(() => { if (ctx.data && !inited.current) { inited.current = true; setF({ ...ctx.data.settings }); } }, [ctx.data]);

  if (!f) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-96" /></div>;
  const set = <K extends keyof HotelSettings>(k: K, v: HotelSettings[K]) => setF({ ...f, [k]: v });
  const toggleMethod = (m: HotelSettingsEnabledMethodsItem, on: boolean) => set("enabledMethods", on ? [...new Set([...f.enabledMethods, m])] : f.enabledMethods.filter((x) => x !== m));

  const submit = async () => {
    setErr(null);
    try { const r = await save.mutateAsync({ data: f }); toast({ title: "설정 저장 완료", description: r.message }); await invalidate(); }
    catch (e) { setErr(errMsg(e)); toast({ title: "저장 실패", description: errMsg(e), variant: "destructive" }); }
  };

  return (
    <>
      <PageHeader eyebrow="PROPERTY SETTINGS" title="업소 맞춤 설정" desc="저장한 내용은 서버에 기록되고 고객 화면에 즉시 반영됩니다. 객실 수·객실번호는 객실 관리, 메뉴 가격은 메뉴 관리에서 변경합니다."
        actions={<Button className="h-11" onClick={submit} disabled={save.isPending} data-testid="button-save-settings">{save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}저장</Button>} />
      {err && <div className="mb-4 rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/5 px-4 py-3 text-sm text-[#b91c1c]" data-testid="text-settings-error">{err}</div>}
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="xl:col-span-2">
          <TrainingSessionPanel />
        </div>
        <Panel title="기본 정보">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="호텔 이름"><Input className="h-11" value={f.name} onChange={(e) => set("name", e.target.value)} data-testid="input-hotel-name" /></Field>
            <Field label="프런트 연락처"><Input className="h-11" value={f.phone} onChange={(e) => set("phone", e.target.value)} data-testid="input-hotel-phone" /></Field>
            <div className="sm:col-span-2"><Field label="주소"><Input className="h-11" value={f.address} onChange={(e) => set("address", e.target.value)} data-testid="input-hotel-address" /></Field></div>
            <div className="sm:col-span-2"><Field label="로고 이미지 URL" hint="파일 업로드는 지원하지 않습니다. 이미지 주소를 입력하세요."><Input className="h-11" value={f.logoUrl} onChange={(e) => set("logoUrl", e.target.value)} placeholder="https://" data-testid="input-logo-url" /></Field>
              {f.logoUrl && <img src={f.logoUrl} alt="로고 미리보기" className="mt-2 h-12 rounded border bg-white object-contain p-1" />}</div>
            <Field label="브랜드 기본 색상"><div className="flex gap-2"><input type="color" value={f.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} className="h-11 w-14 rounded border" data-testid="input-primary-color" /><Input className="h-11 font-mono" value={f.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} /></div></Field>
            <Field label="브랜드 포인트 색상"><div className="flex gap-2"><input type="color" value={f.goldColor} onChange={(e) => set("goldColor", e.target.value)} className="h-11 w-14 rounded border" data-testid="input-gold-color" /><Input className="h-11 font-mono" value={f.goldColor} onChange={(e) => set("goldColor", e.target.value)} /></div></Field>
          </div>
        </Panel>
        <Panel title="운영 · 요금">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="대실 연장 요금 (시간당, 원)"><Input type="number" className="h-11" value={f.dayRate} onChange={(e) => set("dayRate", Number(e.target.value))} data-testid="input-day-rate" /></Field>
            <Field label="숙박 연장 요금 (시간당, 원)"><Input type="number" className="h-11" value={f.nightRate} onChange={(e) => set("nightRate", Number(e.target.value))} data-testid="input-night-rate" /></Field>
            <Field label="기본 퇴실시간"><Input type="time" className="h-11" value={f.checkoutTime} onChange={(e) => set("checkoutTime", e.target.value)} data-testid="input-checkout-time" /></Field>
            <Field label="기본 청소 소요시간 (분)"><Input type="number" className="h-11" value={f.cleaningMinutes} onChange={(e) => set("cleaningMinutes", Number(e.target.value))} data-testid="input-cleaning" /></Field>
            <Field label="최대 연장 가능 시간">
              <div className="grid grid-cols-3 gap-1 rounded-lg border p-1">{[1, 2, 3].map((h) => <button key={h} type="button" onClick={() => set("maxExtensionHours", h)} className={`h-9 rounded-md text-sm font-semibold ${f.maxExtensionHours === h ? "bg-[#142B45] text-white" : ""}`} data-testid={`button-max-ext-${h}`}>{h}시간</button>)}</div>
            </Field>
            <label className="flex items-center justify-between rounded-xl border p-3 self-end"><span className="text-sm font-medium">신규 신청 알림음 기본 사용</span><Switch checked={f.soundEnabled} onCheckedChange={(v) => set("soundEnabled", v)} data-testid="switch-sound" /></label>
          </div>
        </Panel>
        <Panel title={<span className="flex items-center gap-2">결제 설정 <DemoTag /></span>}>
          <p className="mb-3 text-sm text-muted-foreground">현재 결제 모드: <b>{ctx.data?.paymentMode}</b> (교육용 모의 결제). 실제 금전 거래는 발생하지 않습니다.</p>
          <div className="space-y-2">
            {(Object.keys(METHOD) as HotelSettingsEnabledMethodsItem[]).map((m) => (
              <label key={m} className="flex items-center justify-between rounded-xl border p-3.5">
                <span className="flex items-center gap-2 text-sm font-medium"><CreditCard className="h-4 w-4 text-[#8a6a35]" />{METHOD[m]} <span className="text-xs text-muted-foreground">{m === "BANK" ? "직원 수동 입금 확인" : "모의 결제"}</span></span>
                <Switch checked={f.enabledMethods.includes(m)} onCheckedChange={(v) => toggleMethod(m, v)} data-testid={`switch-method-${m}`} />
              </label>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-dashed p-4">
            <div className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground">외부 결제 연동 상태</div>
            {[["토스페이먼츠 테스트 결제 (PG_TEST)", ctx.data?.tossConnected], ["카카오페이 테스트 결제", false]].map(([n, on]) => (
              <div key={String(n)} className="flex items-center justify-between py-1.5 text-sm"><span className="flex items-center gap-2"><Link2Off className="h-4 w-4 text-muted-foreground" />{n}</span><Pill tone={on ? "success" : "neutral"} label={on ? "연동됨" : "미연동"} /></div>
            ))}
            <p className="mt-2 text-xs text-muted-foreground">테스트 키가 설정되지 않아 외부 결제는 비활성 상태이며 모의 결제로 안내됩니다.</p>
          </div>
        </Panel>
        <Panel title="고객 안내 문구">
          <div className="space-y-4">
            <Field label="계좌입금 안내" hint="교육용이므로 실제 계좌번호 대신 가상 안내를 입력하세요."><Textarea rows={4} value={f.bankGuide} onChange={(e) => set("bankGuide", e.target.value)} data-testid="input-bank-guide" /></Field>
            <Field label="이용 안내 문구" hint="고객 화면의 이용 안내 탭에 표시됩니다."><Textarea rows={7} value={f.guide} onChange={(e) => set("guide", e.target.value)} data-testid="input-guide" /></Field>
          </div>
        </Panel>
      </div>
    </>
  );
}

export default function SettingsAdmin() {
  useTitle("업소 설정", "호텔 정보, 요금, 결제 수단, 안내 문구 설정");
  return <StaffShell adminOnly><Body /></StaffShell>;
}
