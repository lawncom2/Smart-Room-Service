import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesTextSearch } from "../src/lib/search.ts";
import { submissionKey, finishSubmission } from "../src/lib/submission.ts";
import { formatAuditEntry } from "../src/lib/audit-format.ts";

test("room search matches uppercase, lowercase, numeric and full-width room numbers", () => {
  for (const query of ["QCV35U9A", "qcv35u9a", " qCv35U9a ", "ＱＣＶ３５Ｕ９Ａ"]) {
    assert.equal(matchesTextSearch(query, ["QCV35U9A", "SH-EXAMPLE", null]), true);
  }
  assert.equal(matchesTextSearch("305", ["305", undefined]), true);
  assert.equal(matchesTextSearch("306", ["305"]), false);
});
test("search matches Korean names, staff and English product descriptions", () => {
  assert.equal(matchesTextSearch("수건", ["수건 추가"]), true);
  assert.equal(matchesTextSearch("americano", ["AMERICANO"]), true);
  assert.equal(matchesTextSearch("STAFF", [null, "Hotel Staff"]), true);
  assert.equal(matchesTextSearch(" ", [undefined]), true);
});
test("ambiguous network failure and module reload reuse the pending request key", async () => {
  const values = new Map();
  globalThis.sessionStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const payload = {orderType:"FOOD",items:[{serviceId:1,quantity:2}]};
  const first = submissionKey("cart:1:FOOD", payload);
  assert.equal(submissionKey("cart:1:FOOD", payload), first);
  const reloaded = await import(`../src/lib/submission.ts?reload=1`);
  assert.equal(reloaded.submissionKey("cart:1:FOOD", payload), first);
  assert.notEqual(submissionKey("cart:2:FOOD", payload), first);
  assert.notEqual(submissionKey("cart:1:AMENITY", payload), first);
  finishSubmission("cart:1:FOOD");
  assert.notEqual(submissionKey("cart:1:FOOD", payload), first);
  const changed = submissionKey("cart:1:FOOD", {...payload,memo:"변경"});
  assert.notEqual(changed, first);
  values.set("hotel-submission:cart:1:FOOD", "invalid json");
  assert.doesNotThrow(() => submissionKey("cart:1:FOOD", payload));
});

test("audit formatter translates action names and shows only changed fields in Korean", () => {
  const paid = formatAuditEntry(
    "simulate_success",
    JSON.stringify({ payment: "PAYMENT_PENDING", approval: "NOT_REQUIRED", fulfillment: "REQUESTED" }),
    JSON.stringify({ payment_status: "PAID", approval_status: "NOT_REQUIRED", fulfillment_status: "REQUESTED" }),
  );
  assert.equal(paid.actionLabel, "결제 완료 (모의)");
  assert.equal(paid.kind, "diff");
  assert.deepEqual(paid.changes, [
    { key: "paymentStatus", label: "결제 상태", before: "결제 대기", after: "결제 확인" },
  ]);

  const created = formatAuditEntry("주문 접수", "{}", JSON.stringify({ type: "FOOD", totalAmount: 4000 }));
  assert.equal(created.actionLabel, "주문 접수");
  assert.equal(created.kind, "created");
  assert.deepEqual(created.changes, [
    { key: "type", label: "주문 유형", after: "음식·음료" },
    { key: "totalAmount", label: "주문 금액", after: "4,000원" },
  ]);

  const baseSettings = {
    name: "SMART HOTEL",
    dayRate: 10000,
    soundEnabled: true,
    enabledMethods: ["BANK", "NAVER", "KAKAO", "CARD"],
  };
  const settingsChanged = formatAuditEntry(
    "업소 설정 변경",
    JSON.stringify(baseSettings),
    JSON.stringify({ ...baseSettings, dayRate: 12000, enabledMethods: ["BANK", "CARD"] }),
  );
  assert.equal(settingsChanged.kind, "diff");
  assert.deepEqual(settingsChanged.changes, [
    { key: "dayRate", label: "대실 연장 요금", before: "10,000원", after: "12,000원" },
    { key: "enabledMethods", label: "결제수단", before: "계좌입금, 네이버페이, 카카오페이, 신용카드", after: "계좌입금, 신용카드" },
  ]);

  const settingsSame = formatAuditEntry("업소 설정 변경", JSON.stringify(baseSettings), JSON.stringify(baseSettings));
  assert.equal(settingsSame.kind, "unchanged");
  assert.deepEqual(settingsSame.changes, []);

  const roomCheckin = formatAuditEntry(
    "객실 checkin",
    JSON.stringify({ number: "305", status: "VACANT", isActive: true }),
    JSON.stringify({ room_number: "305", room_status: "OCCUPIED", is_active: true }),
  );
  assert.equal(roomCheckin.actionLabel, "객실 체크인");
  assert.deepEqual(roomCheckin.changes, [
    { key: "roomStatus", label: "객실 상태", before: "공실", after: "이용 중" },
  ]);
});
