export interface AuditChangeRow {
  key: string;
  label: string;
  before?: string;
  after?: string;
}

export interface FormattedAudit {
  actionLabel: string;
  kind: "diff" | "created" | "unchanged" | "raw";
  changes: AuditChangeRow[];
  rawOld?: string;
  rawNew?: string;
}

const ACTION_LABELS: Record<string, string> = {
  approve: "연장 승인",
  reject: "연장 거절",
  pay: "결제 요청",
  simulate_success: "결제 완료 (모의)",
  simulate_failure: "결제 실패 (모의)",
  confirm_bank: "계좌입금 확인",
  process: "처리 시작",
  complete: "처리 완료",
  cancel: "주문 취소",
  refund: "환불 처리",
  "객실 create": "객실 등록",
  "객실 update": "객실 정보 수정",
  "객실 status": "객실 상태 변경",
  "객실 checkin": "객실 체크인",
  "객실 checkout": "객실 퇴실",
};

const ROOM_STATUS_VALUES = new Set([
  "VACANT",
  "OCCUPIED",
  "CHECKOUT_SOON",
  "CLEANING",
  "MAINTENANCE",
  "RESERVED",
]);

const FIELD_LABELS: Record<string, string> = {
  approvalStatus: "승인 상태",
  paymentStatus: "결제 상태",
  fulfillmentStatus: "처리 상태",
  type: "주문 유형",
  serviceType: "서비스 구분",
  totalAmount: "주문 금액",
  price: "가격",
  role: "권한",
  roomNumber: "객실 번호",
  roomType: "객실 유형",
  roomStatus: "객실 상태",
  status: "상태",
  isActive: "사용 여부",
  isAvailable: "판매 상태",
  cleaningMinutes: "청소 시간",
  name: "이름",
  username: "아이디",
  passwordChanged: "비밀번호",
  category: "카테고리",
  description: "설명",
  guide: "이용 안내",
  phone: "대표 전화",
  address: "주소",
  dayRate: "대실 연장 요금",
  nightRate: "숙박 연장 요금",
  logoUrl: "로고 주소",
  bankGuide: "입금 안내",
  goldColor: "포인트 색상",
  primaryColor: "기본 색상",
  checkoutTime: "기본 퇴실 시간",
  soundEnabled: "알림음",
  enabledMethods: "결제수단",
  maxExtensionHours: "최대 연장 시간",
  policy: "미처리 주문 방침",
  closedStaysCount: "종료된 이용 건",
  revokedGuestSessionsCount: "해제된 고객 세션",
  cancelledOrdersCount: "취소된 주문",
  refundedOrdersCount: "환불된 주문",
  completedOrdersCount: "완료된 주문",
  previousSessionId: "이전 회차",
  trainingSessionId: "실습 회차 ID",
  roundNumber: "실습 회차",
  scenario: "시작 구성",
  paymentMode: "결제 모드",
  mode: "결제 모드",
  createdStaysCount: "생성된 이용 건",
  createdOrdersCount: "생성된 주문",
};

const ENUM_LABELS: Record<string, Record<string, string>> = {
  approvalStatus: {
    NOT_REQUIRED: "승인 불필요",
    PENDING: "승인 대기",
    APPROVED: "승인 완료",
    REJECTED: "승인 거절",
    EXPIRED: "승인 만료",
  },
  paymentStatus: {
    NOT_REQUIRED: "결제 불필요",
    UNPAID: "미결제",
    PAYMENT_PENDING: "결제 대기",
    PAID: "결제 확인",
    FAILED: "결제 실패",
    CANCELLED: "결제 취소",
    REFUNDED: "환불 완료",
  },
  fulfillmentStatus: {
    REQUESTED: "신청 접수",
    PROCESSING: "처리 중",
    COMPLETED: "처리 완료",
    CANCELLED: "신청 취소",
  },
  type: {
    FOOD: "음식·음료",
    AMENITY: "비품·서비스",
    DAY_EXTENSION: "대실 연장",
    NIGHT_EXTENSION: "숙박 퇴실 연장",
  },
  serviceType: {
    FOOD: "음식·음료",
    AMENITY: "비품·서비스",
  },
  roomStatus: {
    VACANT: "공실",
    OCCUPIED: "이용 중",
    CHECKOUT_SOON: "퇴실 예정",
    CLEANING: "청소 중",
    MAINTENANCE: "점검 중",
    RESERVED: "예약 예정",
  },
  role: {
    ADMIN: "관리자",
    FRONT: "프런트",
  },
  status: {
    ACTIVE: "진행 중",
    ENDED: "종료",
  },
  scenario: {
    STANDARD: "기본 실습 구성",
    EMPTY: "빈 상태로 시작",
  },
  policy: {
    COMPLETE_PAID: "결제확인·무료 완료, 미결제 취소",
    CANCEL_ALL: "미처리 일괄 정리",
  },
  paymentMode: {
    DEMO: "교육용 모의 결제",
  },
  mode: {
    DEMO: "교육용 모의 결제",
  },
};

const METHOD_LABELS: Record<string, string> = {
  BANK: "계좌입금",
  NAVER: "네이버페이",
  KAKAO: "카카오페이",
  CARD: "신용카드",
};

const IGNORED_KEYS = new Set(["id", "hotel_id", "category_id", "created_at", "updated_at"]);

export function formatAuditAction(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function canonicalKey(key: string, value: unknown): string {
  switch (key) {
    case "approval":
    case "approval_status":
    case "approvalStatus":
      return "approvalStatus";
    case "payment":
    case "payment_status":
    case "paymentStatus":
      return "paymentStatus";
    case "fulfillment":
    case "fulfillment_status":
    case "fulfillmentStatus":
      return "fulfillmentStatus";
    case "number":
    case "room_number":
    case "roomNumber":
      return "roomNumber";
    case "room_type":
    case "roomType":
      return "roomType";
    case "room_status":
    case "roomStatus":
      return "roomStatus";
    case "status":
      return typeof value === "string" && ROOM_STATUS_VALUES.has(value) ? "roomStatus" : "status";
    case "is_active":
    case "isActive":
      return "isActive";
    case "is_available":
    case "isAvailable":
      return "isAvailable";
    case "service_type":
    case "serviceType":
      return "serviceType";
    case "cleaning_minutes":
    case "cleaningMinutes":
      return "cleaningMinutes";
    default:
      return key;
  }
}

function parseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (IGNORED_KEYS.has(k)) continue;
    const ck = canonicalKey(k, v);
    out[ck] = v;
  }
  return out;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => valuesEqual(v, b[i]));
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

function formatFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "없음";
  if (typeof value === "boolean") {
    if (key === "soundEnabled") return value ? "켜짐" : "꺼짐";
    if (key === "isActive") return value ? "활성" : "비활성";
    if (key === "isAvailable") return value ? "판매 중" : "품절";
    if (key === "passwordChanged") return value ? "변경됨" : "유지";
    return value ? "예" : "아니오";
  }
  if (typeof value === "number") {
    if (["totalAmount", "price", "dayRate", "nightRate"].includes(key)) {
      return `${new Intl.NumberFormat("ko-KR").format(value)}원`;
    }
    if (key === "cleaningMinutes") return `${value}분`;
    if (key === "maxExtensionHours") return `${value}시간`;
    if (key === "roundNumber") return `${value}회차`;
    if (key.endsWith("Count")) return `${value}건`;
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "없음";
    if (key === "enabledMethods") {
      return value.map((m) => METHOD_LABELS[String(m)] ?? String(m)).join(", ");
    }
    return value.map(String).join(", ");
  }
  if (typeof value === "string") {
    const mapped = ENUM_LABELS[key]?.[value];
    if (mapped) return mapped;
    return value;
  }
  return JSON.stringify(value);
}

export function formatAuditEntry(
  action: string,
  oldValue: string | null | undefined,
  newValue: string | null | undefined,
): FormattedAudit {
  const actionLabel = formatAuditAction(action);
  const parsedOld = parseJsonObject(oldValue);
  const parsedNew = parseJsonObject(newValue);

  if (parsedOld === null || parsedNew === null) {
    return {
      actionLabel,
      kind: "raw",
      changes: [],
      rawOld: oldValue || undefined,
      rawNew: newValue || undefined,
    };
  }

  const oldNorm = normalizeObject(parsedOld);
  const newNorm = normalizeObject(parsedNew);
  const oldKeys = Object.keys(oldNorm);
  const newKeys = Object.keys(newNorm);

  // Event or creation record where oldValue is empty {}
  if (oldKeys.length === 0 && newKeys.length > 0) {
    const changes: AuditChangeRow[] = [];
    for (const k of newKeys) {
      if (k === "passwordChanged" && newNorm[k] === false) continue;
      changes.push({
        key: k,
        label: FIELD_LABELS[k] ?? k,
        after: formatFieldValue(k, newNorm[k]),
      });
    }
    return { actionLabel, kind: "created", changes };
  }

  // Diff between old and new
  const allKeys = Array.from(new Set([...oldKeys, ...newKeys]));
  const changes: AuditChangeRow[] = [];
  for (const k of allKeys) {
    const hasOld = k in oldNorm;
    const hasNew = k in newNorm;
    const ov = oldNorm[k];
    const nv = newNorm[k];

    if (k === "passwordChanged") {
      if (nv === true) {
        changes.push({ key: k, label: FIELD_LABELS[k] ?? k, after: "변경됨" });
      }
      continue;
    }

    if (hasOld && hasNew) {
      if (!valuesEqual(ov, nv)) {
        changes.push({
          key: k,
          label: FIELD_LABELS[k] ?? k,
          before: formatFieldValue(k, ov),
          after: formatFieldValue(k, nv),
        });
      }
    } else if (!hasOld && hasNew) {
      // Only show newly introduced key if it's meaningful (skip fields absent from old snapshot like roomType on room status updates when unchanged/redundant? Actually showing newly recorded values is useful when training session ends, etc.)
      if (nv !== null && nv !== undefined && nv !== "") {
        changes.push({
          key: k,
          label: FIELD_LABELS[k] ?? k,
          after: formatFieldValue(k, nv),
        });
      }
    }
  }

  if (changes.length === 0) {
    return { actionLabel, kind: "unchanged", changes: [] };
  }

  return { actionLabel, kind: "diff", changes };
}
