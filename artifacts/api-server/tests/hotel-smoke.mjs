import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const base="http://localhost:80/api/hotel";
let checks=0;
function client() {
  let cookie="";
  const raw=async(path,body)=>{
    const res=await fetch(base+path,{method:body===undefined?"GET":"POST",headers:{"content-type":"application/json",...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const set=res.headers.get("set-cookie");
    if(set)cookie=set.split(";")[0];
    const result=await res.json();
    return {status:res.status,body:result};
  };
  const fn=async(path,body,expected=200)=>{
    const {status,body:result}=await raw(path,body);
    assert.equal(status,expected,`${path}: ${JSON.stringify(result)}`);checks++;
    return result;
  };
  fn.raw=raw;
  return fn;
}
const admin=client(),front=client(),a=client(),b=client(),anonymous=client();
const db=new pg.Pool({connectionString:process.env.DATABASE_URL});
let roomId,stayId;
try {
  await anonymous("/rooms",undefined,401);
  await anonymous("/orders",undefined,401);
  await anonymous("/login",{username:"admin",password:"incorrect"},401);
  await admin("/login",{username:"admin",password:"hotel2026!"});
  await front("/login",{username:"front",password:"hotel2026!"});
  await front("/users",undefined,403);
  const context=await anonymous("/context");
  assert.equal(context.paymentMode,"DEMO");assert.equal(context.tossConnected,false);
  assert.equal(context.user,null);assert.equal(context.guest,null);checks+=4;
  const settings=context.settings;
  const saved=await admin("/rooms",{action:"save",number:`T${Date.now().toString().slice(-7)}`,type:"자동 검증용"});
  roomId=saved.id;
  await front("/rooms",{action:"rotate",id:roomId},403);
  await front("/rooms",{action:"save",id:roomId,type:"권한 없는 변경"},403);
  await front("/rooms",{action:"save",id:roomId,cleaningMinutes:30});
  const checkin=await front("/rooms",{action:"checkin",id:roomId,stayType:"NIGHT",checkoutAt:new Date(Date.now()+24*3600000).toISOString()});
  const room=(await admin("/rooms")).find(r=>r.id===roomId);
  stayId=room.stay.id;
  await a("/guest",{roomToken:room.qrToken,code:"wrong"},401);
  await a("/guest",{roomToken:room.qrToken,code:checkin.code});
  await b("/guest",{roomToken:context.demoRoomToken,code:"3050"});
  await a("/rooms",undefined,401);
  const catalog=await a("/services");
  const food=catalog.find(s=>s.serviceType==="FOOD"&&s.isAvailable&&s.isActive);
  const amenity=catalog.find(s=>s.serviceType==="AMENITY"&&s.price===0);
  assert(food&&amenity);checks++;
  const payload={orderType:"FOOD",idempotencyKey:randomUUID(),items:[{serviceId:food.id,quantity:2}],totalAmount:1,memo:"자동 검증 · 교육용"};
  const order=await a("/orders",payload);
  const duplicate=await a("/orders",payload);
  assert.equal(order.id,duplicate.id);checks++;
  const myOrders=await a("/orders");
  const meal=myOrders.find(o=>o.id===order.id);
  assert.equal(meal.totalAmount,food.price*2);assert.equal(meal.items[0].unitPrice,food.price);checks+=2;
  assert(!(await b("/orders")).some(o=>o.id===order.id));checks++;
  await b(`/orders/${order.id}/action`,{action:"pay",method:"CARD"},403);
  await front(`/orders/${order.id}/action`,{action:"complete"},409);
  await a(`/orders/${order.id}/action`,{action:"pay",method:"CARD"});
  await a(`/orders/${order.id}/action`,{action:"simulate_failure"});
  await a(`/orders/${order.id}/action`,{action:"pay",method:"NAVER"});
  await a(`/orders/${order.id}/action`,{action:"simulate_success"});
  await a(`/orders/${order.id}/action`,{action:"simulate_success"},409);
  await front(`/orders/${order.id}/action`,{action:"process"});
  await front(`/orders/${order.id}/action`,{action:"complete"});
  await front(`/orders/${order.id}/action`,{action:"complete"},409);
  const free=await a("/orders",{orderType:"AMENITY",idempotencyKey:randomUUID(),items:[{serviceId:amenity.id,quantity:1}]});
  await front(`/orders/${free.id}/action`,{action:"process"});
  await front(`/orders/${free.id}/action`,{action:"complete"});
  await a("/orders",{orderType:"DAY_EXTENSION",hours:1,idempotencyKey:randomUUID()},400);
  const ext=await a("/orders",{orderType:"NIGHT_EXTENSION",hours:1,idempotencyKey:randomUUID()});
  await a(`/orders/${ext.id}/action`,{action:"pay",method:"BANK"},409);
  await a("/orders",{orderType:"NIGHT_EXTENSION",hours:1,idempotencyKey:randomUUID()},409);
  const approveRace=await Promise.all([
    front.raw(`/orders/${ext.id}/action`,{action:"approve"}),
    admin.raw(`/orders/${ext.id}/action`,{action:"approve"}),
  ]);
  assert.deepEqual(approveRace.map(r=>r.status).sort(),[200,409],`concurrent approve: ${JSON.stringify(approveRace)}`);checks++;
  await front(`/orders/${ext.id}/action`,{action:"approve"},409);
  await a(`/orders/${ext.id}/action`,{action:"pay",method:"BANK"});
  await a(`/orders/${ext.id}/action`,{action:"simulate_success"},403);
  await a(`/orders/${ext.id}/action`,{action:"confirm_bank"},401);
  const before=(await a("/context")).guest.checkoutAt;
  await front(`/orders/${ext.id}/action`,{action:"confirm_bank"});
  await front(`/orders/${ext.id}/action`,{action:"confirm_bank"},409);
  assert.equal((await a("/context")).guest.checkoutAt,before);checks++;
  await front(`/orders/${ext.id}/action`,{action:"process"});
  const completeRace=await Promise.all([
    front.raw(`/orders/${ext.id}/action`,{action:"complete"}),
    admin.raw(`/orders/${ext.id}/action`,{action:"complete"}),
  ]);
  assert.deepEqual(completeRace.map(r=>r.status).sort(),[200,409],`concurrent complete: ${JSON.stringify(completeRace)}`);checks++;
  assert.equal(new Date((await a("/context")).guest.checkoutAt)-new Date(before),3600000);checks++;
  const reject=await a("/orders",{orderType:"NIGHT_EXTENSION",hours:1,idempotencyKey:randomUUID()});
  await front(`/orders/${reject.id}/action`,{action:"reject"},400);
  await front(`/orders/${reject.id}/action`,{action:"reject",reason:"검증용 거절 사유"});
  await a(`/orders/${reject.id}/action`,{action:"pay",method:"KAKAO"},409);
  const expiry=await a("/orders",{orderType:"NIGHT_EXTENSION",hours:1,idempotencyKey:randomUUID()});
  await front(`/orders/${expiry.id}/action`,{action:"approve"});
  await db.query("UPDATE orders SET payment_deadline=now()-interval '1 minute' WHERE id=$1",[expiry.id]);
  const expired=(await a("/orders")).find(o=>o.id===expiry.id);
  const expiredStaff=(await front("/orders")).find(o=>o.id===expiry.id);
  assert.equal(expired.approvalStatus,"EXPIRED");assert.equal(expired.fulfillmentStatus,"CANCELLED");
  assert.equal(expiredStaff.approvalStatus,"EXPIRED");assert.equal(expiredStaff.fulfillmentStatus,"CANCELLED");checks+=4;
  await a(`/orders/${expiry.id}/action`,{action:"pay",method:"CARD"},409);
  const afterExpiry=await a("/orders",{orderType:"NIGHT_EXTENSION",hours:1,idempotencyKey:randomUUID()});
  await a(`/orders/${afterExpiry.id}/action`,{action:"cancel"});
  const pendingConflict=await a("/orders",{orderType:"NIGHT_EXTENSION",hours:2,idempotencyKey:randomUUID()});
  const conflictAt=new Date(new Date((await a("/context")).guest.checkoutAt).getTime()+90*60000).toISOString();
  await admin("/rooms",{action:"save",id:roomId,nextReservationAt:conflictAt});
  await front(`/orders/${pendingConflict.id}/action`,{action:"approve"},409);
  await front(`/orders/${pendingConflict.id}/action`,{action:"reject",reason:"다음 예약 및 청소시간 충돌"});
  await front("/rooms",{action:"save",id:roomId,cleaningMinutes:120},409);
  await a("/orders",{orderType:"NIGHT_EXTENSION",hours:2,idempotencyKey:randomUUID()},409);
  const dashboard=await front("/dashboard");
  assert.equal(dashboard.actualRevenue,0);assert.equal(dashboard.daily.length,7);checks+=2;
  assert.equal(typeof dashboard.cancelledCount,"number");assert(dashboard.cancelledCount>=2);checks+=2;
  const refundOrder=await a("/orders",{orderType:"FOOD",idempotencyKey:randomUUID(),items:[{serviceId:food.id,quantity:1}]});
  await a(`/orders/${refundOrder.id}/action`,{action:"pay",method:"CARD"});
  await a(`/orders/${refundOrder.id}/action`,{action:"simulate_success"});
  await front(`/orders/${refundOrder.id}/action`,{action:"refund",reason:"권한 확인"},403);
  await admin(`/orders/${refundOrder.id}/action`,{action:"refund",reason:"교육용 환불 확인"});
  const afterRefund=await front("/dashboard");
  assert.equal(afterRefund.refundedCount,dashboard.refundedCount+1);
  assert.equal(afterRefund.refundedAmount,dashboard.refundedAmount+food.price);
  assert.equal(afterRefund.todayAmount,dashboard.todayAmount);checks+=3;
  const audit=await admin("/audit");
  assert(audit.some(log=>log.action==="confirm_bank"));assert(audit.some(log=>log.action==="complete"));checks+=2;
  const note=await front("/notifications");assert(note.length>0);checks++;
  await front("/notifications",{});
  await front("/rooms",{action:"checkout",id:roomId});
  assert.equal((await a("/context")).guest,null);checks++;
  await a("/orders",undefined,401);
  await admin("/rooms",{action:"save",id:roomId,status:"VACANT",isActive:false});
  await b("/logout",{});
  await b("/orders",undefined,401);
  await admin("/settings",settings);
  console.log(`PASS: ${checks} API and invariant checks. No real payment was used.`);
} finally {
  // Remove only this run's synthetic QA records, preserving all product seed/user data.
  if(roomId) {
    const c=await db.connect();
    try {
      await c.query("BEGIN");
      const ids=(await c.query("SELECT id FROM orders WHERE room_id=$1",[roomId])).rows.map(r=>r.id);
      for(const table of ["notifications","payments","extension_requests","order_items"]) {
        await c.query(`DELETE FROM ${table} WHERE order_id=ANY($1::int[])`,[ids]);
      }
      await c.query("DELETE FROM orders WHERE room_id=$1",[roomId]);
      await c.query("DELETE FROM guest_sessions WHERE stay_id IN (SELECT id FROM stays WHERE room_id=$1)",[roomId]);
      await c.query("DELETE FROM stays WHERE room_id=$1",[roomId]);
      await c.query("DELETE FROM reservations WHERE room_id=$1",[roomId]);
      await c.query("DELETE FROM rooms WHERE id=$1",[roomId]);
      await c.query("COMMIT");
    }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
  }
  await db.end();
}
