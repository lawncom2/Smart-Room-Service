# E2E: 숙박 이용 전체 생애주기 (Stay lifecycle)

## 최종 요약

- 고객 모바일 390×844, 프런트·관리자 데스크톱 1440×900에서 실제 브라우저 클릭으로 검증했다. 동시 서버 응답에서 고객은 직원 계정 없음, 프런트는 FRONT, 관리자는 ADMIN으로 기능적 세션 분리를 확인했다.
- QR 코드 입력·오류 거절, 장바구니 수량·합계·메모, 주문 접수, 연장 승인, 모의 결제 실패→재시도→성공, 가상 입금 확인, 직원 처리 시작·완료를 확인했다.
- 가상 입금 확인만으로는 퇴실시간이 바뀌지 않았고, 직원 완료 시 2026-12-08 11:00→12:00 KST로 정확히 1시간 연장됐다. 고객·프런트·관리자 화면 새로고침 후에도 유지됐다.
- 새로고침 없는 주문·승인·처리 상태 갱신을 확인했다. 5초 폴링은 절대적인 5초 이내 보장으로 해석하지 않는다. 첫 실행 관찰값은 약 4.9~5.5초이며 일부 후속 관찰은 동작 직후부터 측정한 지연값이 아니다.
- 퇴실 후 고객 홈·서비스·주문·결제 결과 화면 접근 차단과 기존 코드 거절을 확인했다. 처음 불명확했던 체크아웃 클릭은 §8에서 별도 확인했다: 확인 버튼 한 번→POST checkout 200→청소 중/이용 코드 없음.
- 전체 타입 검사, 프런트 회귀 3개, API·불변조건 106개가 통과했다. 읽기 전용 확인 스크립트도 실행해 SQL 오류를 수정하고 정상 종료를 확인했다.
- 실제 금전 거래와 앱 코드 변경은 없었다. 임시 객실 두 개만 사용하고 최종 체크아웃·비활성화했으며 실습 기록은 삭제하지 않았다.

**증거 한계:** 이 결과는 자동 브라우저 실행 보고서다. 재실행 가능한 독립 Playwright 테스트 모음은 추가하지 않았다. 아래 JS 파일은 주석으로 된 동작 기록이며, 셸 스크립트는 이번 실행의 DB/로컬 캡처 확인용이다. 잘못 분류된 스크린샷은 §7에서 제외·정정했다. 브라우저 프로세스 ID나 쿠키 자체는 조사하지 않았다. 처음 제출에 관한 근거 불충분 관찰은 미확정으로 보존했으며, 네트워크를 캡처한 한 번의 제출은 주문 한 건으로 정상 처리됐다.

아래는 실행 순서대로 남긴 기록이다. K1 체크아웃의 이전 `UNVERIFIED` 표기는 §8의 최종 PASS로 대체된다. R16/R17은 원래 과제 밖의 추가 경계조건으로 브라우저 검증하지 않았다.

Base URL: https://84e97ea8-3b87-4768-a1eb-a169a76753f7-00-3mpdkrqkupkcl-d8kapevd.pike.replit.dev
Run date: 2026-12-07 (UTC 06:2x–06:38 for the mutations below; KST = UTC+9)

## 1. Procedure (reproducible)

Roles used separate role pages/sessions. Concurrent HTTP context responses confirmed guest without staff identity, FRONT, and ADMIN (section 7.6). Browser process IDs and raw cookie jars were not recorded; separate Chromium processes are not claimed.

| Role | Viewport | Entry |
| --- | --- | --- |
| Guest | 390x844 (mobile) | `/guest/room/:roomToken` (QR entry); roomToken comes from `/admin/qr` |
| Front desk | 1440x900 | `/front/rooms` (account: front) |
| Admin | 1440x900 | `/admin/qr`, `/front/rooms` (account: admin) |

Steps:
1. Admin creates a test room (ECSh7fr, standard, 청소 30분) and checks it in from front desk (1 night, checkout 2026-12-08 11:00 KST).
2. Guest enters a wrong usage code (expect rejection), then the correct code (expect `/guest/services`). The code is typed only into the browser and is not stored here.
3. Food order (7,000원): guest submits, front approves if required, payment via NAVER simulator (no card data), front `process` then `complete`. Guest polls the order list.
4. Extension (NIGHT_EXTENSION, 1 hour, 15,000원): guest submits from `/guest/services`; front opens the order and approves; guest selects BANK and presses 결제; front runs `confirm_bank` → `process` → `complete`. Checkout time is read from the room list API before and after.
5. Front checks out the room. Guest QR, `/guest/services`, `/guest/orders` and `/guest/payment/result` must show the access-closed screen; the old usage code must be rejected.
6. Admin deactivates the test room (설정 → 객실 활성화 off → 저장) so it does not stay bookable.

Polling evidence: the UI states "5초 자동 갱신 · 화면이 열려 있을 때만 수신". Sync delay was measured by reading DOM text every 500 ms without reloads. Server state was checked against the DB (`orders`, `audit_logs`) and `/api/hotel/rooms`.

## 2. Results

Evidence basis: DB and audit log (psql), API GETs, and UI snapshots. Where UI and server disagree, server state is the reference.

| # | Requirement | Result | Observed |
| --- | --- | --- | --- |
| R1 | Guest QR entry shows the usage-code form | PASS | Code form shown at `/guest/room/:roomToken` (mobile). |
| R2 | Wrong usage code rejected; correct code accepted | PASS | Wrong code rejected; correct code opened services. |
| R3 | Front check-in issues a usage code and sets stay ACTIVE | PASS | ECSh7fr checked in as 1-night stay; checkout 2026-12-08 11:00 KST. |
| R4 | Food order payment via simulator | PASS (with note) | Order 47 (FOOD, 7,000원) paid via NAVER simulator. The first payment attempt failed, and the retry succeeded. Failure cause was not captured. |
| R5 | Food order processing and completion sync to guest by polling | PASS | Order 47 went 처리 완료 on the guest screen in 5.5 s (5-second polling, no reload). |
| R6 | Extension request creates a pending order with no payment link | PASS (snapshot-based) | Order 48 (SH-MXCW8K9X-7805, NIGHT_EXTENSION, 1 h, 15,000원) inserted as PENDING/UNPAID. Guest card showed no 결제 link before approval. Confirmed by snapshot, not a server-side check. |
| R7 | Front approval reaches guest by polling (no reload) | PASS | Guest card showed 결제하기 after 5.2 s. |
| R8 | BANK payment moves to PAYMENT_PENDING; guest sees 결제 대기 | PASS | Order 48 PAYMENT_PENDING; guest 결제 대기. |
| R9 | `confirm_bank` → PAID; checkout unchanged | PASS | Order 48 PAID; checkout stayed 2026-12-08T02:00Z (11:00 KST). |
| R10 | `process` syncs to guest | PASS | Guest 처리 중 at 4.9 s, no reload (single sample). |
| R11 | `complete` applies +1 h checkout and syncs | PASS | Order 48 COMPLETED; checkout 03:00Z (12:00 KST). Guest showed 처리 완료 and 퇴실 12:00 within ~1 s. |
| R12 | Checkout closes guest access on all guest routes | PASS | Guest QR, `/guest/services`, `/guest/orders`, `/guest/payment/result` show "객실 QR로 입장해 주세요". |
| R13 | Admin/front reflect checkout | PASS | Front card: 청소 중, 이용 코드 "-", 이용 중 아님. Admin QR: 청소 중, QR 사용 가능, 세션 없음. |
| R14 | Old usage code rejected after checkout | PASS | Re-entry via QR shows "이용 코드가 올바르지 않거나 이용 시간이 만료되었습니다." (the code value is not recorded). |
| R15 | Admin can deactivate the test room | PASS | 설정 → 객실 활성화 off → 저장. Toast "객실 정보가 저장되었습니다." API: `isActive: false`, `status: CLEANING`. Front and admin cards show "· 비활성". |
| R16 | Extension conflict check (duplicate pending request → 409) | UNVERIFIED | Not run in the browser. Server code path exists (`checkExtension`, 409). |
| R17 | Extension cap (max 3 hours per request) | UNVERIFIED | UI offers only options up to `maxExtensionHours`; server enforces the cap. Not tested with a value above the cap. |
| R18 | First extension submit creates an order | UNCERTAIN (first-run observation); follow-up single submit NORMAL | First-run: a locator click navigated to `/guest/orders` with no order row. No POST or URL evidence was retained, so this is recorded as an uncertain automation reference error, not a confirmed product defect. Follow-up: one captured submit produced one POST and one order row (section 6). See section 3. |
| R19 | Console errors during the run | PASS | Only Vite/React DevTools info and "Browserbase keeping connection alive". No errors. |
| R20 | API regression (106 checks), front regression (3 checks), full typecheck | PASS (main agent shell) | Executed in this task: `pnpm run typecheck`, `pnpm --filter @workspace/smart-hotel test` (3 passed), `node artifacts/api-server/tests/hotel-smoke.mjs` (106 passed). The browser tester did not rerun these commands. |

Checkout times: before extension 2026-12-08T02:00Z (11:00 KST); after complete 2026-12-08T03:00Z (12:00 KST).

Order timeline (from `audit_logs`, room 18): 주문 48 created 06:32:48Z; pay 06:33:53Z; confirm_bank 06:34:18Z; process 06:34:42Z; complete 06:35:08Z; room checkout 06:36:03Z; room save (deactivate) 06:37:59Z.

## 3. Open issue: first extension submit

- Observed: a locator click on the extension 신청 button navigated to `/guest/orders`. No order row, audit row (주문 접수), or notification was created for the stay.
- Code reading (not evidence of a product defect): `artifacts/smart-hotel/src/pages/guest/services.tsx` navigates only after `submit.mutateAsync` resolves (lines 114–118), so a navigation implies a 2xx response. The server (`artifacts/api-server/src/routes/hotel/orders.ts`) inserts a row on every non-duplicate 2xx path. The only 2xx path without an insert is the duplicate-key return, and no other order on room 18 has that key (room 18 has orders 47 and 48 only).
- Status: UNCERTAIN. The first-run observation has no retained POST or URL evidence, so it is recorded as a possible automation reference error (a stale or wrong locator), not a product defect. The single submit that was captured with a network recorder in the follow-up run produced one POST, a 200, and one order row, which is normal behavior. No app code was changed. If it recurs, capture the network log for the same single-click submit before drawing a conclusion.

## 4. Files and data

- No application files modified.
- This report, a commented action record, and a read-only verification script were added under `tests/e2e/`. No runnable browser regression suite is claimed.
- The test rooms ECSh7fr and ECTMP1 were used. Their test stays and orders were preserved and the rooms were checked out/deactivated. Existing product rooms and their orders were not changed.
- Auth cookies, usage codes, and QR tokens are intentionally not stored here.

## 5. Screenshot references (run session)

qr6y21 (guest blocked after checkout), k45bq9 (admin QR after checkout), 430ave (front rooms after checkout), myvxkg (guest 처리 완료, 퇴실 12:00), z4mokp (front approve dialog), 7zolc2 (guest pending extension), gd6fwp (order 47 처리 완료), hbuh44 (admin QR before re-entry), xwyzal (front rooms), damw1w (guest code form), zo18vd (guest rejection after old code), y203n4 (admin rooms after save), f1eyf3 (front rooms after save), fysgfp (guest rejection screen).

## 6. Follow-up run (temporary room ECTMP1, room id 19)

Run window: UTC 06:40–06:53 on 2026-12-07. Role pages: guest 390x844, front 1440x900, admin 1440x900. Functional session separation is evidenced in section 7.6; browser process isolation was not measured. Usage codes, QR tokens, and auth cookies are not recorded.

| # | Check | Result | Observed |
| --- | --- | --- | --- |
| R18 | First extension submit creates an order | NORMAL for the one captured submit; first-run observation UNCERTAIN (see section 3) | One coordinate click on the 신청 button sent exactly one `POST /api/hotel/orders` (200, message 연장 신청이 접수되었습니다.), navigated `/guest/services?tab=extension` → `/guest/orders`, and created order 49 (NIGHT_EXTENSION, 15,000원, PENDING/UNPAID), a `extension_requests` row (02:00Z → 03:00Z, 60 min), a notification, and audit 주문 접수. A stale-ref locator click earlier in the session produced no POST and no navigation. The earlier-run navigation without a row has no retained network or URL evidence and is recorded as uncertain (possible automation reference error), not as a product defect. |
| P1 | Front approval reaches guest without reload | PASS | Order 49 APPROVED/UNPAID (audit approve 06:44:40Z). Guest card showed 결제하기 within the poll window. |
| P2 | Payment failure path | PASS | NAVER DEMO simulator → simulate-failure. DB order 49 FAILED (audit simulate_failure 06:46:09Z). Guest result page showed 결제가 완료되지 않았습니다 / 결제 실패; front row showed 결제 실패. |
| P3 | Retry after failure | PASS | 결제 다시 시도 → /guest/payment/49 (method unselected) → NAVER → simulate-success. DB PAID (pay 06:46:49Z, simulate_success 06:46:59Z). Front row showed 결제 확인 and guest result showed 결제가 확인되었습니다 without reload. |
| P4 | Processing and completion sync | PASS | 처리 시작 (process 06:47:46Z) → guest 처리 중. 처리 완료 (complete 06:48:09Z) → DB COMPLETED. Stay 15 expected checkout moved 02:00Z → 03:00Z (12:00 KST). |
| C1 | Cart: add, change quantity, totals | PASS | 생수 ×1 (1,000원) and 컵라면 ×2 (3,000원 each). Badge 3, total 7,000원. Memo entered. |
| C2 | Cart order creation and memo | PASS | Order 50 (SH-MXCWUO2U-2332, FOOD, 7,000원, memo saved, NOT_REQUIRED/UNPAID). order_items: 생수 1×1,000, 컵라면 2×3,000. Front and admin notifications seen. |
| C3 | Cart history persists after reload | PASS | Reloaded /guest/orders shows SH-MXCWUO2U-2332 and SH-MXCWMBBC-1634. |
| C4 | Cart empty after ordering | PASS | Reloaded /guest/cart shows 장바구니가 비어 있습니다, badge gone. |
| C5 | Checkout cancels pending cart order | OBSERVED (app behavior) | Checkout at 06:52:08Z set order 50 to CANCELLED with audit 퇴실에 따른 신청 취소. Order 50 was not paid. |
| X1 | Extension persists after reload, guest home | PASS (DOM evidence, §7) | /guest reload shows 퇴실 예정 12. 08. 12:00 and header 퇴실 12:00. |
| X2 | Extension persists after reload, front room management | PASS (DOM evidence, §7) | /front/rooms reload shows ECTMP1 퇴실 예정 12. 08. 12:00. Front session persisted. Nav shows only 통합 대시보드, 주문 관리, 객실 관리. No ADMINISTRATION section and no 객실 등록 button. |
| X3 | Extension persists after reload, admin room management | PASS (DOM evidence, §7) | Admin /front/rooms reload shows ECTMP1 퇴실 예정 12. 08. 12:00. ADMINISTRATION menu is visible for admin. |
| K1 | Front checkout | State PASS (DB); the triggering click is UNVERIFIED | Checkout confirm modal (in-page, not native) lists 진행 중 요청 1건. The confirm click reported a stale-ref error, but the DB shows stay 15 CHECKED_OUT at 06:52:08Z (audit 객실 checkout). The exact triggering click is not confirmed. Room became CLEANING, and the guest QR screen showed 접근 권한이 종료되었습니다. |
| K2 | Admin deactivates temporary room | PASS | 설정 → 객실 활성화 off → 저장. Toast 객실 정보가 저장되었습니다. DB rooms id 19: is_active=false, status CLEANING (audit 객실 save 06:53:10Z). Admin and front cards show · 비활성. |
| K3 | Guest access closed after checkout and deactivation | PASS for `/guest`, `/guest/services`, `/guest/orders`, `/guest/payment/result` (fresh loads, DOM, §7.6). Old-code re-entry is UNVERIFIED in this follow-up (the follow-up guest session holds no old code; first-run rejection is R14 via zo18vd). | Each of the four guest routes shows 객실 QR로 입장해 주세요 / 접근 권한이 종료되었습니다, with no order number or payment text. |

Poll timing caveat: the 106–251 ms figures measured poll start, not action time. They are not sync-latency measurements.

Existing records not changed: ECSh7fr, orders 47/48, EDU-* rooms and orders. Room 19 was the only room modified (checkout and deactivation). Order 49 remains COMPLETED/PAID. Order 50 is CANCELLED.

Automation: no runnable Playwright spec was added. The executed notebook steps are preserved in `tests/e2e/stay-lifecycle-session2.notebook.js` (record only; refs and coordinates are session-specific). Read-only DB and screenshot checks are in `tests/e2e/verify-session2.sh`.

R20 was executed successfully by the main agent in this task (see the result table); the browser tester did not repeat it.

## 7. Evidence review corrections (follow-up run)

No journey was re-run for this section. The checks below read existing retained files and read-only page state.

### 7.1 Screenshot misclassification (corrected)

Retained per-call images are in the notebook observation directory (`<call>-<pageVar>.jpeg`). Matching was done by sha256.

| Id cited earlier | Actual source | Actual content | Correct use |
| --- | --- | --- | --- |
| 22j47r | byte-identical to `120-adminPage.jpeg` (sha256 4b2b2e71…) | Admin view of `/front/rooms` (호텔 관리자, ADMINISTRATION menu). ECTMP1 not in frame. | NOT guest evidence. Remove from X1. |
| pcfjwt | byte-identical to `121-adminPage.jpeg` (4b2b2e71…) | Admin view of `/front/rooms`. ECTMP1 not in frame. | NOT front evidence. Remove from X2. |
| hroyc3 | byte-identical to `122-adminPage.jpeg` (4b2b2e71…) | Admin view of `/front/rooms`. ECTMP1 not in frame. | NOT admin-ECTMP1 evidence. Use the DOM for X3. |
| lg89il | byte-identical to `120-guestPage.jpeg` (67ba11ea…) | Guest `/guest` at 390x844: ECTMP1호 · 숙박 · 퇴실 12:00, 퇴실 예정 12. 08. 12:00. | Correct X1 screenshot. |
| jsgx30 | byte-identical to `130-adminPage.jpeg` (a0c58bc5…) | Admin room list with ECTMP1 card visible after 저장 (see §7.3). | K2 screenshot. |
| agub6v | byte-identical to `126-guestPage.jpeg` and `127`–`129` (e1302e71…) | Guest `/guest` access-ended screen. | K3 (`/guest` only). |

Note: the earlier reply also labeled `7bk0fu`, `aoy8j5`, and `lcba02` as guest images. Those are not in the retained attachment set; the correct guest image for the same state is `120-guestPage.jpeg` (lg89il).

### 7.2 X1–X3 DOM evidence (role, URL, text)

| Check | Role identity (read-only `GET /api/hotel/context`) | URL and viewport | DOM evidence file (line) | Text |
| --- | --- | --- | --- | --- |
| X1 guest home | no staff identity (role null) | `/guest`, 390x844 | `120-guestPage.snapshot.txt` lines 9–29 | "ECTMP1호 고객님, 환영합니다.", "퇴실 예정 12. 08. 12:00" |
| X2 front rooms | FRONT (`프런트 직원`, `프런트 · front`) | `/front/rooms`, 1440x900 | `121-frontPage.snapshot.txt` lines 21, 26, 483–504 | ECTMP1 card "퇴실 예정 12. 08. 12:00"; "로그아웃" present; no ADMINISTRATION and no 객실 등록 in the snapshot |
| X3 admin rooms | ADMIN (`호텔 관리자`, `관리자 · admin`) | `/front/rooms`, 1440x900 | `122-adminPage.snapshot.txt` lines 17, 28, 52, 492–513 | ECTMP1 card "퇴실 예정 12. 08. 12:00"; ADMINISTRATION and 객실 등록 present |

Screenshots for X2 and X3 (`121-frontPage.jpeg`, `122-adminPage.jpeg`) show only the top of the room grid, so ECTMP1 is not visible in them. The DOM files above are the evidence for those rows.

### 7.3 Session separation

- Proven: at the same time, the front tab reported role FRONT and the admin tab reported role ADMIN on `/api/hotel/context`. Two tabs cannot show different roles from one cookie jar, so the front and admin sessions are separate.
- Proven: the guest tab reported no staff identity (role null) while both staff tabs were logged in. The guest tab does not share the staff session.
- UNVERIFIED: cookie-level isolation (cookie names and values per context). The notebook does not expose the context handles and `crypto.subtle` is unavailable there, so this check could not be run.
- UNVERIFIED: separate Chromium processes per role. No browser or process identifier was retained, and no specific context-construction API is claimed.

### 7.4 Other status changes in this review

- K1 (front checkout): the state change is DB-verified (stay 15 CHECKED_OUT at 06:52:08Z, room 19 CLEANING, audit 객실 checkout, order 50 CANCELLED). The triggering click is UNVERIFIED. Retained observations: `124-frontPage.snapshot.txt` has the open alertdialog "ECTMP1호 체크아웃" (the 체크아웃 button is listed). `125-frontPage.snapshot.txt` still contains that dialog text (line 598) after the stale-ref confirm error. `126-frontPage.snapshot.txt` has no dialog and the room is 청소 중. No first-run checkout click log exists in the retained files, and the API server log (`/tmp/logs/artifactsapi-server_API_Server_20261207_061915_772_7be808e8.log`, 1392 bytes) has no checkout request line. Neither the first run nor the follow-up records a click-to-request link.
- K3: PASS for the four guest routes (fresh loads, §7.6). Old-code re-entry is UNVERIFIED in the follow-up.
- R18: see sections 2 and 3. The follow-up single submit is normal. The first-run observation is uncertain and is not a product defect.
- R20: PASS in the main agent's shell; not repeated by the browser tester.

### 7.5 Preserved automation

- `tests/e2e/stay-lifecycle-session2.notebook.js`: the executed notebook steps, with refs and coordinates marked as session-specific. Not a runnable spec.
- `tests/e2e/verify-session2.sh`: read-only DB checks and screenshot sha256 check. Requires `DATABASE_URL`.

### 7.6 Guest route re-check, identity, image resolution, R14 evidence

Read-only review. No stay or order was created, and no state was changed.

Guest routes (390x844 guest tab; each route was loaded fresh, then read after a 2.5 s wait):

| Route | Result (DOM) | Observation |
| --- | --- | --- |
| `/guest` | access-ended screen (checked in the prior step, §6 K3) | `126-guestPage` (agub6v) |
| `/guest/services` | "객실 QR로 입장해 주세요" + "접근 권한이 종료되었습니다"; no service choices | `138-guestPage` (screenshot vyvrze). An earlier read (133) showed a loading skeleton; after the wait it showed the access-ended screen. |
| `/guest/orders` | access-ended; no order number in the DOM | `139-guestPage` (screenshot 3qhrjz) |
| `/guest/payment/result` | access-ended; no payment text | `140-guestPage` (screenshot 66rk8q) |

Identity booleans (`GET /api/hotel/context`, read-only, HTTP 200 on every tab, read in the same step as observation 137; cookies were not read):

| Tab | Viewport / path | hasGuest | hasUser | role |
| --- | --- | --- | --- | --- |
| guest | 390x844, `/guest/payment/result` | false | false | null |
| front | 1440x900, `/front/rooms` | false | true | FRONT |
| admin | 1440x900, `/front/rooms` | false | true | ADMIN |

`hasGuest` is false on all three tabs after checkout, so it does not separate the roles. The separation signal is `hasUser` and `role`: the guest tab has no staff user, and the front and admin tabs each have a different staff role at the same time. Per the request, no further context or process investigation was done.

Image resolution and content (dimensions from the JPEG header; sha256 prefixes):

| File | Resolution | Role / route | Content | sha256 |
| --- | --- | --- | --- | --- |
| zo18vd.jpg | 390x844 | guest, first run | 이용 코드 입력 with the rejection text "이용 코드가 올바르지 않거나 이용 시간이 만료되었습니다." The code field shows a value; it is not recorded here. | 38e2a2fb4f6e |
| agub6v.jpg | 390x844 | guest | access-ended screen | e1302e7196e1 |
| qr6y21.jpg | 390x844 | guest | access-ended screen (same bytes as agub6v) | e1302e7196e1 |
| lg89il.jpg | 390x844 | guest `/guest` home | ECTMP1 home, 퇴실 12:00 | 67ba11ea3755 |
| 22j47r.jpg, pcfjwt.jpg, hroyc3.jpg | 1440x900 | admin `/front/rooms` (identical bytes) | ECTMP1 not in frame | 4b2b2e71d8b7 |
| jsgx30.jpg | 1440x900 | admin `/front/rooms` | ECTMP1 card after 저장 | a0c58bc5845d |

The front tab has no valid ECTMP1 screenshot in this review. Use the DOM: `137-frontPage.snapshot.txt` (after checkout) lists ECTMP1 as 청소 중, 이용 코드 "-", 이용 중 아님, and 비활성.

R14 (old usage code rejected after checkout): PASS in the first run, based on zo18vd (guest, 390x844). It was not re-run in the follow-up because the follow-up guest session holds no old code. The result is recorded here without the code value.

## 8. K1 re-run (front checkout trigger, room 19 ECTMP1)

Scope: K1 only, to close the checkout-click evidence gap in this task. The full journey was not repeated. Only room 19 changed. No orders or records were deleted. Usage codes and cookies are not recorded.
Run window: the front recorder timestamps show check-in 07:08:49.832Z and checkout 07:09:43.410Z on 2026-12-07. The admin save timestamps were not retained. Viewports: front and admin 1440x900, guest 390x844.

| Step | Request (method, path, body.action, body.id) | Response | Result |
| --- | --- | --- | --- |
| Admin enable and vacate (`button-edit-room-19` → switch on, 상태 공실, 저장) | POST /api/hotel/rooms, save, id 19 | 200 | PASS. Server then VACANT, isActive true. |
| Front check-in (`button-checkin-19` → `button-confirm-checkin`, 숙박, checkout 12/08/2026 11:00 KST) | POST /api/hotel/rooms, checkin, id 19 (bodyKeys: action,checkoutAt,id,stayType) | 200 (t 07:08:49.832Z) | PASS. Card 이용 중. |
| Trigger: `button-checkout-19` (single click, no request expected) | no non-GET request recorded | n/a | PASS. Opened the "ECTMP1호 체크아웃" confirm dialog only. |
| Confirm: `button-confirm-checkout` (single click) | POST /api/hotel/rooms, checkout, id 19 (bodyKeys: action,id) | 200 (t 07:09:43.410Z) | PASS. Front card 청소 중, 이용 코드 "-". |
| Read-only server check after checkout | GET /api/hotel/rooms (admin and front tabs) | 200 both | Room 19 status CLEANING, isActive true. |
| Admin deactivate (`button-edit-room-19` → switch off, 저장) | POST /api/hotel/rooms, save, id 19 (bodyKeys: action,cleaningMinutes,id,isActive,nextReservationAt,number,status,type) | 200 | PASS. Toast 객실 정보가 저장되었습니다. |
| Final server state | GET /api/hotel/rooms | 200 | Room 19: status CLEANING, isActive false. Admin and front cards show 비활성. |

Trigger verdict: the checkout trigger click (`button-checkout-19`) sends no request and opens the confirm dialog. The request is sent by `button-confirm-checkout`, and that request is `POST /api/hotel/rooms` with `action=checkout`, `id=19`, status 200. No stale-ref error occurred in this run, and no double click was made.

Guest after checkout: `/guest/payment/result` (390x844, fresh load after deactivation) shows "객실 QR로 입장해 주세요" with the access-ended text. Guest `/guest/services`, `/guest/orders`, and `/guest/` were not re-read in this K1 run. §7.6 holds the earlier re-check.

Not verified in this run: DB rows (stay, audit) were not queried, and the old-code rejection (R14) was not re-run.

Script fragments used (session-specific refs are placeholders from this run; the selectors are testid-based):

```javascript
// Front check-in confirm (after the check-in dialog was observed)
await frontPage.locator('[data-testid="button-confirm-checkin"]').click();
// Checkout trigger, then observe the dialog before confirming
await frontPage.locator('[data-testid="button-checkout-19"]').click();
// Confirm checkout (one click)
await frontPage.locator('[data-testid="button-confirm-checkout"]').click();
```

```javascript
// Request recorder used for the admin save (records method, path, action, id, bodyKeys, status only)
window.__k1Save = [];
const orig = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.origin);
  const method = (init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
  const rec = { method, path: url.pathname };
  try { if (typeof init.body === 'string') { const b = JSON.parse(init.body); rec.action = b.action ?? null; rec.id = b.id ?? null; rec.bodyKeys = Object.keys(b).sort().join(','); } } catch (e) {}
  const res = await orig(input, init);
  rec.status = res.status;
  window.__k1Save.push(rec);
  return res;
};
```

The earlier front recorder (`window.__k1`, installed on the front tab) was used to capture the check-in and checkout entries above. Admin settings switch and save used snapshot refs for the ECTMP1 modal (switch ref 0-10585, 저장 ref 0-10657 in that observation). These refs are session-specific and are not reusable.

Verdict K1 re-run: PASS for the checkout trigger evidence (button-checkout-19 opens the dialog with no request; button-confirm-checkout sends POST action=checkout, id=19, status 200). Room 19 is left CLEANING and deactivated (isActive false).
