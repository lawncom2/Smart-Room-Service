import { Phone, MapPin, Clock, Info, Landmark } from "lucide-react";
import { GuestShell } from "@/components/guest-shell";
import { DemoTag } from "@/components/hotel-ui";
import { useTitle, won, dt } from "@/lib/hotel";

export default function GuestGuide() {
  useTitle("이용 안내", "객실 서비스 이용 안내와 프런트 연락처");
  return (
    <GuestShell>
      {(g, { settings: s }) => (
        <div className="rise space-y-4 px-4 pt-5">
          <h1 className="font-display text-2xl font-bold text-[#142B45]">이용 안내</h1>
          {s.guide && <div className="whitespace-pre-wrap rounded-2xl border bg-card p-5 text-[15px] leading-relaxed" data-testid="text-guide">{s.guide}</div>}
          <div className="divide-y rounded-2xl border bg-card">
            <a href={`tel:${s.phone}`} className="flex min-h-14 items-center gap-3 px-4 py-3" data-testid="link-guide-phone"><Phone className="h-5 w-5 text-[#8a6a35]" /><span className="flex-1">프런트 연락처</span><b>{s.phone || "-"}</b></a>
            <div className="flex min-h-14 items-center gap-3 px-4 py-3"><MapPin className="h-5 w-5 text-[#8a6a35]" /><span className="flex-1">주소</span><span className="text-right text-sm">{s.address || "-"}</span></div>
            <div className="flex min-h-14 items-center gap-3 px-4 py-3"><Clock className="h-5 w-5 text-[#8a6a35]" /><span className="flex-1">나의 퇴실 예정</span><b>{dt(g.checkoutAt)}</b></div>
            <div className="flex min-h-14 items-center gap-3 px-4 py-3"><Clock className="h-5 w-5 text-[#8a6a35]" /><span className="flex-1">기본 퇴실시간</span><b>{s.checkoutTime}</b></div>
          </div>
          <div className="rounded-2xl border bg-card p-4 text-sm">
            <div className="mb-2 font-bold text-[#142B45]">연장 요금 <DemoTag className="ml-1" /></div>
            <div className="flex justify-between py-1"><span>대실 연장</span><b>시간당 {won(s.dayRate)}</b></div>
            <div className="flex justify-between py-1"><span>숙박 퇴실 연장</span><b>시간당 {won(s.nightRate)}</b></div>
            <p className="mt-2 text-xs text-muted-foreground">연장은 최대 {s.maxExtensionHours}시간까지 신청할 수 있으며, 프런트 승인 후 확정됩니다.</p>
          </div>
          {s.bankGuide && <div className="rounded-2xl border bg-card p-4 text-sm"><div className="mb-2 flex items-center gap-2 font-bold text-[#142B45]"><Landmark className="h-4 w-4 text-[#8a6a35]" />계좌입금 안내</div><p className="whitespace-pre-wrap">{s.bankGuide}</p></div>}
          <div className="flex gap-2 rounded-xl bg-[#C9A66B]/10 p-3 text-xs"><Info className="h-4 w-4 shrink-0 text-[#8a6a35]" />이 서비스는 교육용 실습 환경입니다. 모든 결제는 모의 결제이며 실제 금전 거래가 발생하지 않습니다.</div>
        </div>
      )}
    </GuestShell>
  );
}
