import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
export { newKey, submissionKey, finishSubmission } from "./submission";
import {
  useGetHotelContext,
  getGetHotelContextQueryKey,
  getListHotelOrdersQueryKey,
  getListRoomsQueryKey,
  getGetHotelDashboardQueryKey,
  getListHotelNotificationsQueryKey,
  getListHotelAuditQueryKey,
  getListServicesQueryKey,
  getListHotelUsersQueryKey,
  getListTrainingSessionsQueryKey,
} from "@workspace/api-client-react";

export const TZ = "Asia/Seoul";

export function won(n: number | null | undefined): string {
  return `${new Intl.NumberFormat("ko-KR").format(n ?? 0)}원`;
}

export function dt(v: string | null | undefined, opts?: Intl.DateTimeFormatOptions): string {
  if (!v) return "-";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: TZ,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...opts,
  }).format(d);
}

export function hm(v: string | null | undefined): string {
  return dt(v, { month: undefined, day: undefined });
}

/** ISO -> value for <input type="datetime-local"> in Seoul time */
export function toLocalInput(v: string | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
  return parts.replace(" ", "T");
}

/** datetime-local value (Seoul) -> ISO */
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(`${v}:00+09:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function errMsg(e: unknown): string {
  if (!e) return "알 수 없는 오류가 발생했습니다.";
  if (e instanceof Error) {
    const data = (e as Error & { data?: unknown }).data;
    if (data && typeof data === "object") {
      const rec = data as Record<string, unknown>;
      for (const k of ["message", "error", "detail"]) {
        if (typeof rec[k] === "string") return rec[k] as string;
      }
    }
    return e.message;
  }
  return String(e);
}

export function useTitle(title: string, description?: string) {
  useEffect(() => {
    document.title = `${title} | SMART HOTEL SERVICE`;
    if (description) {
      const m = document.querySelector('meta[name="description"]');
      if (m) m.setAttribute("content", description);
    }
  }, [title, description]);
}

export function useHotel() {
  return useGetHotelContext({ query: { queryKey: getGetHotelContextQueryKey(), staleTime: 3000, refetchInterval: 5000 } });
}


export function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [
        getListHotelOrdersQueryKey(),
        getListRoomsQueryKey(),
        getGetHotelDashboardQueryKey(),
        getListHotelNotificationsQueryKey(),
        getListHotelAuditQueryKey(),
        getListServicesQueryKey(),
        getListHotelUsersQueryKey(),
        getListTrainingSessionsQueryKey(),
        getGetHotelContextQueryKey(),
      ].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
}

export const ORDER_TYPE: Record<string, string> = {
  FOOD: "음식·음료",
  AMENITY: "비품·서비스",
  DAY_EXTENSION: "대실 연장",
  NIGHT_EXTENSION: "숙박 퇴실 연장",
};
export const APPROVAL: Record<string, string> = {
  NOT_REQUIRED: "승인 불필요", PENDING: "승인 대기", APPROVED: "승인 완료", REJECTED: "승인 거절", EXPIRED: "승인 만료",
};
export const PAYMENT: Record<string, string> = {
  NOT_REQUIRED: "결제 불필요", UNPAID: "미결제", PAYMENT_PENDING: "결제 대기", PAID: "결제 확인",
  FAILED: "결제 실패", CANCELLED: "결제 취소", REFUNDED: "환불 완료",
};
export const FULFILL: Record<string, string> = {
  REQUESTED: "신청 접수", PROCESSING: "처리 중", COMPLETED: "처리 완료", CANCELLED: "신청 취소",
};
export const METHOD: Record<string, string> = {
  BANK: "계좌입금", NAVER: "네이버페이", KAKAO: "카카오페이", CARD: "신용카드",
};
export const ROOM_STATUS: Record<string, string> = {
  VACANT: "공실", OCCUPIED: "이용 중", CHECKOUT_SOON: "퇴실 예정", CLEANING: "청소 중", MAINTENANCE: "점검 중", RESERVED: "예약 예정",
};
export const STAY_TYPE: Record<string, string> = { DAY: "대실", NIGHT: "숙박" };
export const ROLE: Record<string, string> = { ADMIN: "관리자", FRONT: "프런트" };

export type Tone = "neutral" | "gold" | "navy" | "success" | "warning" | "error";
export function statusTone(s: string): Tone {
  if (["APPROVED", "PAID", "COMPLETED", "VACANT"].includes(s)) return "success";
  if (["PENDING", "PAYMENT_PENDING", "UNPAID", "CHECKOUT_SOON", "RESERVED"].includes(s)) return "warning";
  if (["REJECTED", "FAILED", "EXPIRED", "MAINTENANCE"].includes(s)) return "error";
  if (["PROCESSING", "OCCUPIED", "REQUESTED"].includes(s)) return "navy";
  if (["CLEANING"].includes(s)) return "gold";
  return "neutral";
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => {
    const value = typeof c === "string" && /^[\s]*[=+\-@\t\r]/.test(c) ? `'${c}` : String(c);
    return `"${value.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function appUrl(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${window.location.origin}${base}${path}`;
}
