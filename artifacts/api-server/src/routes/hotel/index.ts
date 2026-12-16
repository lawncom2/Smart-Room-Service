import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { pool } from "@workspace/db";
import {
  GetHotelContextResponse, LoginStaffBody, LoginStaffResponse, LogoutHotelResponse, EnterGuestRoomBody, EnterGuestRoomResponse,
} from "@workspace/api-zod";
import { protect, identity, ensure, passwordMatches, session, hash, HotelError, audit, transaction, activeTrainingSession } from "../../lib/hotel/core";
import { settings } from "../../lib/hotel/queries";
import { refreshExpiredDemoStay } from "../../lib/hotel/seed";
import orders from "./orders";
import management from "./management";
import statistics from "./statistics";
import trainingSessions from "./training-sessions";

const router:IRouter=Router();
router.use(protect);
router.use((_req,res,next)=>{
  res.set("Cache-Control","no-store");
  res.set("X-Content-Type-Options","nosniff");
  next();
});
router.get("/context",async(req,res):Promise<void>=>{
  const who=await identity(req);
  const [demoRes,activeSession]=await Promise.all([
    pool.query("SELECT qr_token FROM rooms WHERE hotel_id=1 AND room_number='305' AND is_active"),
    activeTrainingSession(),
  ]);
  const demo=demoRes.rows[0];
  res.json(GetHotelContextResponse.parse({...who,settings:await settings(),demoRoomToken:demo?.qr_token??"",paymentMode:"DEMO",tossConnected:false,activeSession}));
});
router.post("/login",async(req,res):Promise<void>=>{
  const input=LoginStaffBody.parse(req.body);
  const user=(await pool.query("SELECT * FROM users WHERE username=$1 AND hotel_id=1 AND is_active",[input.username])).rows[0];
  // A fixed-cost dummy hash prevents username probing by timing.
  const valid=passwordMatches(input.password,user?.password_hash??"ab3a8d2afea6de8b572c9dc6337c14b2:147898a35f69cd61278f62d54017245f84a2c2572b68e0e42ec804bfbd3a5cc4d10141c4ede596a946c216d401ed7ab730b9e2e9e3cd6291a3a6b655f8a41ca8");
  ensure(user&&valid,"아이디 또는 비밀번호가 올바르지 않습니다.",401);
  await session(req,res,user.id,null,new Date(Date.now()+12*3600000));
  await audit(pool,user.name,user.id,"직원 로그인","직원 계정",{}, {role:user.role});
  res.json(LoginStaffResponse.parse({message:"로그인되었습니다."}));
});
router.post("/logout",async(req,res):Promise<void>=>{
  if(req.cookies?.hotel_session) await pool.query("UPDATE guest_sessions SET revoked_at=now() WHERE session_token_hash=$1",[hash(req.cookies.hotel_session)]);
  res.clearCookie("hotel_session",{path:"/api",httpOnly:true,sameSite:"lax"});
  res.json(LogoutHotelResponse.parse({message:"로그아웃되었습니다."}));
});
router.post("/guest",async(req,res):Promise<void>=>{
  const input=EnterGuestRoomBody.parse(req.body);
  const code=input.code.trim().toUpperCase();
  await transaction(async c=>{
    const r=(await c.query(`SELECT r.id, r.room_number FROM rooms r WHERE r.qr_token=$1 AND r.is_active AND r.hotel_id=1 FOR UPDATE`,[input.roomToken])).rows[0];
    ensure(r,"유효한 객실 QR과 이용 코드인지 확인해 주세요.",401);
    let stay=(await c.query(`SELECT s.* FROM stays s WHERE s.room_id=$1 AND s.status='ACTIVE' AND s.expected_checkout_at>now()
      AND UPPER(s.access_code)=$2 FOR UPDATE`,[r.id,code])).rows[0];
    if(!stay && r.room_number==="305" && code==="3050") {
      const aged=(await c.query(`SELECT s.id FROM stays s WHERE s.room_id=$1 AND s.status='ACTIVE' AND s.expected_checkout_at<=now()
        AND s.access_code='3050' FOR UPDATE`,[r.id])).rows[0];
      if(aged) stay=await refreshExpiredDemoStay(c,r.id,r.room_number);
    }
    ensure(stay,"이용 코드가 올바르지 않거나 이용 시간이 만료되었습니다.",401);
    // Session insertion uses the same room lock to avoid checkout races.
    const {token,hash:makeHash}=await import("../../lib/hotel/core");
    const raw=token();
    await c.query("INSERT INTO guest_sessions(session_token_hash,stay_id,expires_at) VALUES($1,$2,$3)",[makeHash(raw),stay.id,stay.expected_checkout_at]);
    if(req.cookies?.hotel_session) await c.query("UPDATE guest_sessions SET revoked_at=now() WHERE session_token_hash=$1",[makeHash(req.cookies.hotel_session)]);
    res.cookie("hotel_session",raw,{httpOnly:true,secure:req.secure||req.get("x-forwarded-proto")==="https",sameSite:"lax",path:"/api",maxAge:7*86400000});
  });
  res.json(EnterGuestRoomResponse.parse({message:"객실 서비스에 접속되었습니다."}));
});
router.use(orders);
router.use(management);
router.use(statistics);
router.use(trainingSessions);
const errorHandler:ErrorRequestHandler=(err,req,res,_next)=>{
  if(err instanceof HotelError) {res.status(err.status).json({error:err.message});return;}
  if(err?.name==="ZodError") {res.status(400).json({error:"입력 내용을 확인해 주세요.",details:err.issues?.map((i:{path:unknown[];message:string})=>`${i.path.join(".")}: ${i.message}`)});return;}
  if(err?.code==="23505") {res.status(409).json({error:"이미 등록된 정보이거나 중복 요청입니다. 최신 상태를 확인해 주세요."});return;}
  if(err?.code==="40P01"||err?.code==="40001") {res.status(409).json({error:"다른 직원이 처리 중입니다. 잠시 후 다시 시도해 주세요."});return;}
  req.log.error({err},"Hotel API error");
  res.status(500).json({error:"요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요."});
};
router.use(errorHandler);
export default router;
