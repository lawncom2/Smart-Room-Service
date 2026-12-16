import { pgTable, serial, text, integer, boolean, timestamp, jsonb, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const time = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();
export const hotels = pgTable("hotels", {
  id: serial("id").primaryKey(), name: text("name").notNull(), settings: jsonb("settings").notNull(),
  createdAt: time("created_at"), updatedAt: time("updated_at"),
});
export const users = pgTable("users", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  username: text("username").notNull().unique(), name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(), role: text("role").notNull(),
  isActive: boolean("is_active").notNull().default(true), createdAt: time("created_at"),
}, t => [check("users_role", sql`${t.role} IN ('ADMIN','FRONT')`)]);
export const trainingSessions = pgTable("training_sessions", {
  id: serial("id").primaryKey(),
  hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  roundNumber: integer("round_number").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("ACTIVE"),
  startedAt: time("started_at"),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  startedBy: integer("started_by").references(() => users.id),
  note: text("note").notNull().default(""),
}, t => [
  uniqueIndex("training_session_hotel_round").on(t.hotelId, t.roundNumber),
  uniqueIndex("one_active_training_session").on(t.hotelId).where(sql`${t.status} = 'ACTIVE'`),
  check("training_session_status", sql`${t.status} IN ('ACTIVE','ENDED')`),
  check("training_session_round", sql`${t.roundNumber} >= 1`),
]);
export const rooms = pgTable("rooms", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  number: text("room_number").notNull(), type: text("room_type").notNull(),
  status: text("room_status").notNull().default("VACANT"), qrToken: text("qr_token").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true), cleaningMinutes: integer("cleaning_minutes").notNull().default(30),
  createdAt: time("created_at"), updatedAt: time("updated_at"),
}, t => [
  uniqueIndex("room_hotel_number").on(t.hotelId, t.number),
  check("rooms_status", sql`${t.status} IN ('VACANT','OCCUPIED','CHECKOUT_SOON','CLEANING','MAINTENANCE','RESERVED')`),
  check("rooms_cleaning", sql`${t.cleaningMinutes} BETWEEN 0 AND 240`),
]);
export const stays = pgTable("stays", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  roomId: integer("room_id").notNull().references(() => rooms.id),
  trainingSessionId: integer("training_session_id").references(() => trainingSessions.id),
  stayType: text("stay_type").notNull(),
  checkInAt: time("check_in_at"), checkoutAt: timestamp("expected_checkout_at", { withTimezone: true }).notNull(),
  actualCheckoutAt: timestamp("actual_checkout_at", { withTimezone: true }), status: text("status").notNull().default("ACTIVE"),
  accessCode: text("access_code").notNull(),
}, t => [
  uniqueIndex("one_active_stay_per_room").on(t.roomId).where(sql`${t.status} = 'ACTIVE'`),
  index("stays_session").on(t.trainingSessionId),
  check("stays_type", sql`${t.stayType} IN ('DAY','NIGHT')`),
]);
export const sessions = pgTable("guest_sessions", {
  id: serial("id").primaryKey(), tokenHash: text("session_token_hash").notNull().unique(),
  stayId: integer("stay_id").references(() => stays.id), userId: integer("user_id").references(() => users.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, t => [check("session_one_identity", sql`(${t.stayId} IS NULL) <> (${t.userId} IS NULL)`)]);
export const reservations = pgTable("reservations", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  roomId: integer("room_id").notNull().references(() => rooms.id),
  start: timestamp("reservation_start", { withTimezone: true }).notNull(),
  end: timestamp("reservation_end", { withTimezone: true }).notNull(), status: text("status").notNull().default("CONFIRMED"),
}, t => [index("reservation_room_start").on(t.roomId, t.start), check("reservation_time_range", sql`${t.end} > ${t.start}`)]);
export const categories = pgTable("service_categories", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  name: text("name").notNull(), displayOrder: integer("display_order").notNull().default(0),
}, t => [uniqueIndex("category_hotel_name").on(t.hotelId, t.name)]);
export const services = pgTable("services", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  serviceType: text("service_type").notNull(), name: text("name").notNull(),
  description: text("description").notNull().default(""), price: integer("price").notNull(),
  isActive: boolean("is_active").notNull().default(true), isAvailable: boolean("is_available").notNull().default(true),
}, t => [check("service_price", sql`${t.price} >= 0`), check("service_type", sql`${t.serviceType} IN ('FOOD','AMENITY')`)]);
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  roomId: integer("room_id").notNull().references(() => rooms.id), stayId: integer("stay_id").notNull().references(() => stays.id),
  trainingSessionId: integer("training_session_id").references(() => trainingSessions.id),
  orderNumber: text("order_number").notNull().unique(), orderType: text("order_type").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(), totalAmount: integer("total_amount").notNull(),
  approvalStatus: text("approval_status").notNull(), paymentStatus: text("payment_status").notNull(),
  fulfillmentStatus: text("fulfillment_status").notNull().default("REQUESTED"),
  customerMemo: text("customer_memo").notNull().default(""),
  approvedBy: integer("approved_by").references(() => users.id), approvedAt: timestamp("approved_at", { withTimezone: true }),
  assignedTo: integer("assigned_to").references(() => users.id),
  paymentDeadline: timestamp("payment_deadline", { withTimezone: true }), completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: time("created_at"), updatedAt: time("updated_at"),
}, t => [
  index("orders_stay_created").on(t.stayId, t.createdAt), index("orders_hotel_created").on(t.hotelId, t.createdAt),
  index("orders_session_created").on(t.trainingSessionId, t.createdAt),
  check("order_amount", sql`${t.totalAmount} >= 0`),
  check("order_type", sql`${t.orderType} IN ('FOOD','AMENITY','DAY_EXTENSION','NIGHT_EXTENSION')`),
  check("order_approval", sql`${t.approvalStatus} IN ('NOT_REQUIRED','PENDING','APPROVED','REJECTED','EXPIRED')`),
  check("order_payment", sql`${t.paymentStatus} IN ('NOT_REQUIRED','UNPAID','PAYMENT_PENDING','PAID','FAILED','CANCELLED','REFUNDED')`),
  check("order_fulfillment", sql`${t.fulfillmentStatus} IN ('REQUESTED','PROCESSING','COMPLETED','CANCELLED')`),
]);
export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(), orderId: integer("order_id").notNull().references(() => orders.id),
  serviceId: integer("service_id").references(() => services.id), name: text("service_name_snapshot").notNull(),
  unitPrice: integer("unit_price").notNull(), quantity: integer("quantity").notNull(), subtotal: integer("subtotal").notNull(),
}, t => [check("item_amounts", sql`${t.unitPrice} >= 0 AND ${t.quantity} > 0 AND ${t.subtotal} = ${t.unitPrice} * ${t.quantity}`)]);
export const extensions = pgTable("extension_requests", {
  id: serial("id").primaryKey(), orderId: integer("order_id").notNull().unique().references(() => orders.id),
  originalCheckoutAt: timestamp("original_checkout_at", { withTimezone: true }).notNull(),
  requestedCheckoutAt: timestamp("requested_checkout_at", { withTimezone: true }).notNull(),
  minutes: integer("extension_minutes").notNull(), holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
  status: text("status").notNull().default("PENDING"),
}, t => [check("extension_range", sql`${t.requestedCheckoutAt} > ${t.originalCheckoutAt} AND ${t.minutes} > 0`)]);
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(), orderId: integer("order_id").notNull().unique().references(() => orders.id),
  method: text("payment_method").notNull(), provider: text("payment_provider").notNull(),
  mode: text("payment_mode").notNull().default("DEMO"), amount: integer("amount").notNull(),
  status: text("payment_status").notNull(), providerKey: text("provider_payment_key").unique(),
  confirmedBy: integer("confirmed_by").references(() => users.id), confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: time("created_at"),
}, t => [check("education_only", sql`${t.mode} IN ('DEMO','PG_TEST')`), check("payment_amount", sql`${t.amount} >= 0`)]);
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  orderId: integer("order_id").notNull().references(() => orders.id),
  message: text("message").notNull(), isRead: boolean("is_read").notNull().default(false), createdAt: time("created_at"),
});
export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  trainingSessionId: integer("training_session_id").references(() => trainingSessions.id),
  userId: integer("user_id").references(() => users.id), actor: text("actor").notNull(),
  target: text("target").notNull(), action: text("action").notNull(),
  oldValue: jsonb("old_value").notNull(), newValue: jsonb("new_value").notNull(),
  reason: text("reason").notNull().default(""), createdAt: time("created_at"),
}, t => [
  index("audit_hotel_created").on(t.hotelId, t.createdAt),
  index("audit_session_created").on(t.trainingSessionId, t.createdAt),
]);
export const settings = pgTable("settings", {
  id: serial("id").primaryKey(), hotelId: integer("hotel_id").notNull().references(() => hotels.id),
  key: text("setting_key").notNull(), value: jsonb("setting_value").notNull(), updatedAt: time("updated_at"),
}, t => [uniqueIndex("settings_hotel_key").on(t.hotelId, t.key)]);
