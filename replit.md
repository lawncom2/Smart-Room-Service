# SMART HOTEL SERVICE

한국 숙박업 경영자 교육용 객실 QR 주문·모의 결제 및 프런트 통합관리 플랫폼.

## Product constraints

- **Education Edition only.** All data is synthetic; no real money, live payment mode, real bank account, real card input, or real PMS integration.
- DEMO supports bank-transfer exercises, Naver Pay, Kakao Pay, and card simulations. External PG tests are explicitly **unconnected** and disabled, not simulated as real integrations.
- Public educational accounts are displayed on the login screen. Do not repurpose these accounts for an actual hotel without replacing the educational access model.
- Guest QR identifies the room; an active stay and its access code grant access. Checkout revokes sessions. Fixed QR tokens alone must never authorize orders.
- Orders always live in PostgreSQL. Client state may only hold an unsubmitted cart.
- Price snapshots are server-calculated. Approval, payment, and fulfillment are separate state machines. Paid extensions change checkout only on staff completion.
- Locale: Korean, KRW integer amounts, Asia/Seoul.

## Run and verify

- Managed API workflow: `artifacts/api-server: API Server`
- Managed web workflow: `artifacts/smart-hotel: web`
- `pnpm run typecheck`
- `pnpm --filter @workspace/smart-hotel test` — 검색 대소문자·숫자 정규화 및 응답 유실 후 재시도 키 보존 검사.
- `node artifacts/api-server/tests/hotel-smoke.mjs` — API workflow must be running; tests create and clean up only their temporary room and orders.
- `pnpm --filter @workspace/api-spec run codegen`
- `pnpm --filter @workspace/db run push` — development schema only.

## Structure

- `artifacts/smart-hotel/src/`: React application, guest and staff screens.
- `artifacts/api-server/src/routes/hotel/`: authenticated HTTP endpoints and domain routes.
- `artifacts/api-server/src/lib/hotel/`: sessions, transactions, seed data, query projections, payment providers.
- `lib/api-spec/openapi.yaml`: API contract; regenerate hooks and validators after changes.
- `lib/db/src/schema/hotel.ts`: Drizzle schema and database constraints.
- Original requirements: `attached_assets/Pasted-SMART-HOTEL-SERVICE-v1-0-1-UX-UI--1796621537632_1796621537633.txt`.

## Architecture

- Opaque random session cookies, hashed session tokens in DB, HttpOnly/SameSite cookies, origin/content-type CSRF checks, and write/login rate limits.
- User explicitly requested username/password-hash and session authentication in the master specification; password storage uses salted scrypt.
- Room-row locks serialize check-in/out, order creation, extension approval, and completion. Transactions preserve state changes and audit logs together.
- Staff-only data and guest data are scoped on the server, not merely hidden in the UI.
- Polling is for visible-page updates only; no closed-browser push notification claim.
- Seed initialization inserts synthetic data only into an empty application; no startup-time schema DDL.
- Startup or connectivity errors fail explicitly; no in-memory substitute for PostgreSQL.
