// Recorded Stagehand notebook steps for the "stay lifecycle follow-up" run (temporary room ECTMP1, room id 19).
//
// This is NOT a rerunnable Playwright spec. Refs (snapshotLocators/snapshotRefs) and viewport coordinates
// were valid only for the observation they came from. The steps are kept as the reproducible procedure
// and as a record of the exact actions and verification reads.
//
// Secrets: the usage code and QR token are never written here. Supply them at runtime from the environment:
//   ECTMP1_USAGE_CODE  (typed into the guest QR form; never logged)
//
// Role pages: guest 390x844, front 1440x900, admin 1440x900.
// Simultaneous /context reads showed guest without a staff identity, front FRONT, admin ADMIN.
// Browser-context handles/process IDs were not retained. Do not infer a specific browser API or
// process-isolation mechanism from this record; see the evidence limitations in the report.

// ---- Identity check (read-only, used for X2/X3 role proof) ----
// for (const [label, p] of [['guest', guestPage], ['front', frontPage], ['admin', adminPage]]) {
//   console.log(label, await p.evaluate(async () => {
//     const r = await fetch('/api/hotel/context', { credentials: 'include' });
//     const j = await r.json().catch(() => null);
//     return { status: r.status, path: location.pathname, role: j?.user?.role ?? j?.role ?? null };
//   }));
// }
// Observed: guest -> status 200, role null (no staff identity); front -> FRONT; admin -> ADMIN (same time).

// ---- R18: first extension submit (single submit captured) ----
// Capture: guestPage.evaluate(() => window.__net) after installing a fetch recorder before the submit.
// Action: one coordinate click on the 신청 button of /guest/services?tab=extension (fresh screenshot coordinates).
// Expected: exactly one POST /api/hotel/orders (200), navigation to /guest/orders, one order row.
// Observed: order 49 (NIGHT_EXTENSION, 15000, PENDING/UNPAID), one POST, navigation to /guest/orders.

// ---- P1-P4: approval, payment failure, retry, processing ----
// front: open order 49 detail -> button-action-approve (APPROVED/UNPAID)
// guest: button-pay with NAVER -> simulator -> button-simulate-failure (FAILED)
// guest: 결제 다시 시도 -> /guest/payment/49 -> NAVER -> button-simulate-success (PAID)
// front: button-action-process -> button-action-complete (COMPLETED; stay expected_checkout +1h)

// ---- C1-C5: cart ----
// guest /guest/services: 담기 생수 x1, 담기 컵라면 x2 (quantity + on 컵라면 once), badge 3, total 7,000원
// guest /guest/cart: memo "교육용 장바구니 메모 테스트 - 조용히 부탁", 주문 접수하기 -> order 50
// guest page.goto('/guest/orders') and page.goto('/guest/cart') -> history persists, cart empty

// ---- X1-X3: persistence (page.goto reloads) ----
// guestPage.goto(`${base}/guest`);  front: frontPage.goto(`${base}/front/rooms`);  admin: adminPage.goto(`${base}/front/rooms`);
// Read ECTMP1 card text: '퇴실 예정 12. 08. 12:00'. Admin nav includes ADMINISTRATION and 객실 등록; front nav does not.

// ---- K1: front checkout (state verified in DB; the triggering click is not confirmed, see report) ----
// frontPage: click 체크아웃 on ECTMP1 card -> in-page modal "ECTMP1호 체크아웃" -> confirm 체크아웃.
// Verify: stay 15 CHECKED_OUT, room 19 CLEANING, audit 객실 checkout, order 50 CANCELLED.

// ---- K2: deactivate temporary room only ----
// adminPage: 설정 (ECTMP1 card only) -> toggle 객실 활성화 off -> 저장 -> toast 객실 정보가 저장되었습니다.
// Verify: rooms id 19 is_active = false (audit 객실 save).
