import { pool } from "@workspace/db";
import type { PoolClient } from "pg";
import type { Request, Response, NextFunction } from "express";
import { randomBytes, createHash, scryptSync, timingSafeEqual } from "node:crypto";

export const token = () => randomBytes(24).toString("hex");
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export function passwordHash(value: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(value, salt, 64).toString("hex")}`;
}
export function passwordMatches(value: string, stored: string) {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const actual = scryptSync(value, salt, 64);
  const expected = Buffer.from(key, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export class HotelError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function ensure(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new HotelError(status, message);
}
export type Identity = {
  user: { id: number; username: string; name: string; role: "ADMIN" | "FRONT"; isActive: boolean } | null;
  guest: { id: number; roomId: number; roomNumber: string; stayType: "DAY" | "NIGHT"; checkoutAt: string } | null;
};
declare global {
  namespace Express { interface Request { hotelIdentity?: Identity } }
}
export async function identity(req: Request): Promise<Identity> {
  if (req.hotelIdentity) return req.hotelIdentity;
  const empty: Identity = { user: null, guest: null };
  const cookie = req.cookies?.hotel_session;
  if (typeof cookie !== "string" || cookie.length > 128) return empty;
  const { rows } = await pool.query(`
    SELECT g.user_id, g.stay_id, u.username,u.name,u.role,u.is_active,
      s.room_id,s.stay_type,s.expected_checkout_at,s.status,r.room_number,r.is_active room_active
    FROM guest_sessions g LEFT JOIN users u ON u.id=g.user_id
    LEFT JOIN stays s ON s.id=g.stay_id LEFT JOIN rooms r ON r.id=s.room_id
    WHERE g.session_token_hash=$1 AND g.revoked_at IS NULL AND g.expires_at>now()`, [hash(cookie)]);
  const s = rows[0];
  if (s?.user_id && s.is_active) empty.user = {id:s.user_id,username:s.username,name:s.name,role:s.role,isActive:true};
  if (s?.stay_id && s.status === "ACTIVE" && s.room_active && new Date(s.expected_checkout_at).getTime() > Date.now())
    empty.guest = {id:s.stay_id,roomId:s.room_id,roomNumber:s.room_number,stayType:s.stay_type,checkoutAt:s.expected_checkout_at.toISOString()};
  req.hotelIdentity = empty;
  return empty;
}
export async function staff(req: Request, admin = false) {
  const { user } = await identity(req);
  ensure(user, "직원 로그인이 필요합니다.", 401);
  ensure(!admin || user.role === "ADMIN", "관리자 권한이 필요합니다.", 403);
  return user;
}
export async function guest(req: Request) {
  const { guest: g } = await identity(req);
  ensure(g, "이용 코드로 객실에 접속해 주세요. 퇴실 또는 이용 시간이 만료되었습니다.", 401);
  return g;
}
export async function session(req: Request, res: Response, userId: number | null, stayId: number | null, expires: Date) {
  const raw = token();
  await pool.query(`INSERT INTO guest_sessions (session_token_hash,user_id,stay_id,expires_at) VALUES ($1,$2,$3,$4)`, [hash(raw),userId,stayId,expires]);
  if (req.cookies?.hotel_session) await pool.query(`UPDATE guest_sessions SET revoked_at=now() WHERE session_token_hash=$1`,[hash(req.cookies.hotel_session)]);
  res.cookie("hotel_session", raw, {httpOnly:true, secure:req.secure || req.get("x-forwarded-proto")==="https",sameSite:"lax",path:"/api",maxAge:Math.max(0,expires.getTime()-Date.now())});
}
export async function transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const result=await fn(c); await c.query("COMMIT"); return result; }
  catch(e) { await c.query("ROLLBACK"); throw e; }
  finally { c.release(); }
}
export async function activeTrainingSession(c: Pick<PoolClient, "query"> = pool) {
  const { rows } = await c.query(
    `SELECT id, round_number "roundNumber", name, status, started_at "startedAt", ended_at "endedAt"
     FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1`,
  );
  const r = rows[0];
  return r
    ? {
        id: r.id as number,
        roundNumber: r.roundNumber as number,
        name: r.name as string,
        status: r.status as "ACTIVE" | "ENDED",
        startedAt: (r.startedAt as Date).toISOString(),
        endedAt: r.endedAt ? (r.endedAt as Date).toISOString() : null,
      }
    : null;
}
export async function audit(
  c: Pick<PoolClient, "query">,
  actor: string,
  userId: number | null,
  action: string,
  target: string,
  oldValue: unknown,
  newValue: unknown,
  reason = "",
  trainingSessionId?: number | null,
) {
  await c.query(
    `INSERT INTO audit_logs(hotel_id,training_session_id,user_id,actor,action,target,old_value,new_value,reason)
     VALUES(1,COALESCE($8,(SELECT id FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1)),$1,$2,$3,$4,$5,$6,$7)`,
    [userId, actor, action, target, JSON.stringify(oldValue), JSON.stringify(newValue), reason, trainingSessionId ?? null],
  );
}
export async function expireHolds() {
  await transaction(async c => {
    const { rows } = await c.query(`UPDATE orders SET approval_status='EXPIRED', fulfillment_status='CANCELLED',
      payment_status='CANCELLED',updated_at=now() WHERE approval_status='APPROVED'
      AND payment_status NOT IN ('PAID','NOT_REQUIRED') AND payment_deadline<now() RETURNING id, training_session_id`);
    for (const o of rows) {
      await c.query(`UPDATE extension_requests SET status='EXPIRED',hold_expires_at=NULL WHERE order_id=$1`,[o.id]);
      await c.query(`UPDATE payments SET payment_status='CANCELLED' WHERE order_id=$1`,[o.id]);
      await audit(c,"시스템",null,"연장 결제기한 만료",`주문 ${o.id}`,{approvalStatus:"APPROVED"},{approvalStatus:"EXPIRED"},"15분 결제기한 만료",o.training_session_id);
    }
  });
}
const limits = new Map<string,{count:number;end:number}>();
export function protect(req: Request, _res: Response, next: NextFunction) {
  try {
    if (!["GET","HEAD","OPTIONS"].includes(req.method)) {
      ensure(req.is("application/json") || req.get("content-length")==="0" || !req.get("content-length"),"JSON 요청만 허용합니다.",415);
      const origin=req.get("origin");
      const expected=req.get("x-forwarded-host") || req.get("host");
      if(origin) ensure(new URL(origin).host===expected,"다른 사이트에서 보낸 요청은 차단됩니다.",403);
      ensure(req.get("sec-fetch-site")!=="cross-site","다른 사이트에서 보낸 요청은 차단됩니다.",403);
      const key=`${req.ip}:${req.path.includes("login")||req.path==="/guest"?"auth":"write"}`;
      const now=Date.now(); let l=limits.get(key);
      if (!l || l.end<now) { l={count:0,end:now+60000};limits.set(key,l); }
      ensure(++l.count <= (key.endsWith("auth")?20:120),"요청이 많습니다. 잠시 후 다시 시도해 주세요.",429);
      if (limits.size>10000) for (const [k,v] of limits) if(v.end<now) limits.delete(k);
    }
    next();
  } catch(e) { next(e); }
}
