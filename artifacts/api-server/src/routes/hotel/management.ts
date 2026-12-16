import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  SaveRoomBody, SaveRoomResponse, ListRoomsResponse, SaveServiceBody, SaveServiceResponse, ListServicesResponse,
  SaveHotelSettingsBody, SaveHotelSettingsResponse, SaveHotelUserBody, SaveHotelUserResponse, ListHotelUsersResponse,
  ListHotelAuditQueryParams, ListHotelAuditResponse, ListHotelNotificationsResponse, ReadHotelNotificationsResponse,
} from "@workspace/api-zod";
import { audit, ensure, identity, passwordHash, staff, token, transaction } from "../../lib/hotel/core";
import { roomList, serviceList } from "../../lib/hotel/queries";
const router:IRouter=Router();

router.get("/rooms",async(req,res):Promise<void>=>{
  await staff(req); res.json(ListRoomsResponse.parse(await roomList()));
});
router.post("/rooms",async(req,res):Promise<void>=>{
  const input=SaveRoomBody.parse(req.body);
  const user=await staff(req,input.action==="rotate"||(input.action==="save"&&!input.id));
  let code:string|undefined;
  let id=input.id;
  await transaction(async c=>{
    let room;
    if(id) {
      room=(await c.query("SELECT * FROM rooms WHERE id=$1 AND hotel_id=1 FOR UPDATE",[id])).rows[0];
      ensure(room,"객실을 찾을 수 없습니다.",404);
    } else {
      ensure(input.action==="save"&&input.number&&input.type,"객실번호와 객실 유형을 입력해 주세요.");
      const config=(await c.query("SELECT settings FROM hotels WHERE id=1")).rows[0].settings;
      room=(await c.query(`INSERT INTO rooms(hotel_id,room_number,room_type,qr_token,cleaning_minutes) VALUES(1,$1,$2,$3,$4) RETURNING *`,[input.number,input.type,token(),input.cleaningMinutes??config.cleaningMinutes])).rows[0];
      id=room.id;
    }
    const stay=(await c.query("SELECT * FROM stays WHERE room_id=$1 AND status='ACTIVE' FOR UPDATE",[id])).rows[0];
    if(user.role==="FRONT"&&input.action==="save") {
      ensure((input.number===undefined||input.number===room.room_number)
        &&(input.type===undefined||input.type===room.room_type)
        &&(input.isActive===undefined||input.isActive===room.is_active),
        "객실번호·유형·활성 여부 변경은 관리자만 가능합니다.",403);
    }
    switch(input.action) {
      case "save":
        ensure(input.isActive!==false||!stay,"이용 중인 객실은 먼저 퇴실 처리해 주세요.");
        if(input.status&&stay) ensure(["OCCUPIED","CHECKOUT_SOON"].includes(input.status),"이용 중인 객실의 상태를 변경하려면 먼저 퇴실 처리해 주세요.");
        if(input.status&&!stay) ensure(!["OCCUPIED","CHECKOUT_SOON"].includes(input.status),"체크인으로 이용 중 상태를 설정해 주세요.");
        if(stay&&input.cleaningMinutes!==undefined&&input.nextReservationAt===undefined) {
          const next=(await c.query(`SELECT min(reservation_start) start FROM reservations
            WHERE room_id=$1 AND status='CONFIRMED' AND reservation_end>now()`,[id])).rows[0].start;
          const held=(await c.query(`SELECT max(e.requested_checkout_at) until FROM extension_requests e JOIN orders o ON o.id=e.order_id
            WHERE o.room_id=$1 AND o.approval_status='APPROVED' AND o.fulfillment_status NOT IN ('COMPLETED','CANCELLED')`,[id])).rows[0].until;
          const end=Math.max(new Date(stay.expected_checkout_at).getTime(),held?new Date(held).getTime():0);
          ensure(!next||new Date(next).getTime()>=end+input.cleaningMinutes*60000,
            "변경할 청소시간이 현재 투숙·승인된 연장·다음 예약과 충돌합니다.",409);
        }
        await c.query(`UPDATE rooms SET room_number=COALESCE($2,room_number),room_type=COALESCE($3,room_type),
          room_status=COALESCE($4,room_status),is_active=COALESCE($5,is_active),cleaning_minutes=COALESCE($6,cleaning_minutes),updated_at=now() WHERE id=$1`,
          [id,input.number,input.type,input.status,input.isActive,input.cleaningMinutes]);
        if(input.nextReservationAt!==undefined) {
          const next=input.nextReservationAt?new Date(input.nextReservationAt):null;
          if(next) {
            ensure(Number.isFinite(next.getTime())&&next.getTime()>Date.now(),"다음 예약 시작시간을 올바르게 입력해 주세요.");
            if(stay) {
              const holds=await c.query(`SELECT max(e.requested_checkout_at) until FROM extension_requests e JOIN orders o ON o.id=e.order_id
                WHERE o.room_id=$1 AND o.approval_status='APPROVED' AND o.fulfillment_status NOT IN ('COMPLETED','CANCELLED')`,[id]);
              const held=holds.rows[0].until;
              const end=Math.max(new Date(stay.expected_checkout_at).getTime(),held?new Date(held).getTime():0);
              ensure(next.getTime()>=end+(input.cleaningMinutes??room.cleaning_minutes)*60000,"현재 투숙·승인된 연장·청소시간과 겹치는 예약입니다.",409);
            }
          }
          await c.query("UPDATE reservations SET status='CANCELLED' WHERE room_id=$1 AND status='CONFIRMED' AND reservation_end>now()",[id]);
          if(next) await c.query(`INSERT INTO reservations(hotel_id,room_id,reservation_start,reservation_end) VALUES(1,$1,$2,$3)`,[id,next,new Date(next.getTime()+86400000)]);
        }break;
      case "rotate":
        await c.query("UPDATE rooms SET qr_token=$2,updated_at=now() WHERE id=$1",[id,token()]);break;
      case "checkin": {
        ensure(!stay&&room.is_active&&["VACANT","RESERVED"].includes(room.room_status),"활성 공실 또는 예약 예정 객실만 체크인할 수 있습니다.",409);
        const config=(await c.query("SELECT settings FROM hotels WHERE id=1")).rows[0].settings;
        const koreanDate=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
        let defaultNightCheckout=new Date(`${koreanDate}T${config.checkoutTime}:00+09:00`);
        if(defaultNightCheckout.getTime()<=Date.now()) defaultNightCheckout=new Date(defaultNightCheckout.getTime()+86400000);
        const checkout=input.checkoutAt?new Date(input.checkoutAt):input.stayType==="DAY"?new Date(Date.now()+3*3600000):defaultNightCheckout;
        ensure(Number.isFinite(checkout.getTime())&&checkout.getTime()>Date.now(),"퇴실 예정시간은 현재 이후여야 합니다.");
        const reservation=(await c.query(`SELECT min(reservation_start) next FROM reservations WHERE room_id=$1 AND status='CONFIRMED' AND reservation_end>now()`,[id])).rows[0];
        ensure(!reservation.next||checkout.getTime()+room.cleaning_minutes*60000<=new Date(reservation.next).getTime(),"다음 예약 및 청소시간과 겹칩니다.",409);
        code=token().slice(0,8).toUpperCase();
        await c.query(`INSERT INTO stays(hotel_id,room_id,training_session_id,stay_type,expected_checkout_at,access_code)
          VALUES(1,$1,(SELECT id FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1),$2,$3,$4)`,[id,input.stayType??"NIGHT",checkout,code]);
        await c.query("UPDATE rooms SET room_status='OCCUPIED',updated_at=now() WHERE id=$1",[id]);
        break;
      }
      case "checkout":
        ensure(stay,"현재 이용 중인 객실이 아닙니다.",409);
        ensure(!(await c.query("SELECT id FROM orders WHERE stay_id=$1 AND payment_status='PAID' AND fulfillment_status NOT IN ('COMPLETED','CANCELLED') LIMIT 1",[stay.id])).rows.length,
          "결제된 미완료 주문을 먼저 완료하거나 환불해 주세요.",409);
        {
          const pending=await c.query(`SELECT id,order_number,approval_status,payment_status,fulfillment_status FROM orders
            WHERE stay_id=$1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED') FOR UPDATE`,[stay.id]);
          for(const o of pending.rows) await audit(c,user.name,user.id,"퇴실에 따른 신청 취소",`주문 ${o.order_number}`,
            {approval:o.approval_status,payment:o.payment_status,fulfillment:o.fulfillment_status},
            {approval:o.approval_status,payment:"CANCELLED",fulfillment:"CANCELLED"},"객실 퇴실 처리");
        }
        await c.query("UPDATE stays SET status='CHECKED_OUT',actual_checkout_at=now(),access_code='' WHERE id=$1",[stay.id]);
        await c.query("UPDATE guest_sessions SET revoked_at=now() WHERE stay_id=$1 AND revoked_at IS NULL",[stay.id]);
        await c.query(`UPDATE extension_requests SET status='CANCELLED',hold_expires_at=NULL WHERE order_id IN
          (SELECT id FROM orders WHERE stay_id=$1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED'))`,[stay.id]);
        await c.query(`UPDATE payments SET payment_status='CANCELLED' WHERE order_id IN
          (SELECT id FROM orders WHERE stay_id=$1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED'))`,[stay.id]);
        await c.query(`UPDATE orders SET fulfillment_status='CANCELLED',payment_status='CANCELLED',updated_at=now()
          WHERE stay_id=$1 AND fulfillment_status NOT IN ('COMPLETED','CANCELLED')`,[stay.id]);
        await c.query("UPDATE rooms SET room_status='CLEANING',updated_at=now() WHERE id=$1",[id]);break;
    }
    const after=(await c.query("SELECT room_number,room_type,room_status,is_active,cleaning_minutes FROM rooms WHERE id=$1",[id])).rows[0];
    await audit(c,user.name,user.id,`객실 ${input.action}`,`객실 ${room.room_number}`,
      {number:room.room_number,status:room.room_status,isActive:room.is_active},after,"");
  });
  res.json(SaveRoomResponse.parse({id,code,message:code?`체크인되었습니다. 이용 코드: ${code}`:"객실 정보가 저장되었습니다."}));
});
router.get("/services",async(req,res):Promise<void>=>{
  const {user}=await identity(req); res.json(ListServicesResponse.parse(await serviceList(!!user)));
});
router.post("/services",async(req,res):Promise<void>=>{
  const user=await staff(req,true); const input=SaveServiceBody.parse(req.body);
  let id=input.id;
  await transaction(async c=>{
    const category=(await c.query(`INSERT INTO service_categories(hotel_id,name) VALUES(1,$1)
      ON CONFLICT(hotel_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,[input.category])).rows[0];
    const values=[category.id,input.serviceType,input.name,input.description,input.price,input.isActive,input.isAvailable];
    let old={};
    if(id) {
      old=(await c.query("SELECT * FROM services WHERE id=$1 AND hotel_id=1 FOR UPDATE",[id])).rows[0];
      ensure(old,"서비스를 찾을 수 없습니다.",404);
      await c.query(`UPDATE services SET category_id=$1,service_type=$2,name=$3,description=$4,price=$5,is_active=$6,is_available=$7 WHERE id=$8`,[...values,id]);
    } else id=(await c.query(`INSERT INTO services(hotel_id,category_id,service_type,name,description,price,is_active,is_available)
      VALUES(1,$1,$2,$3,$4,$5,$6,$7) RETURNING id`,values)).rows[0].id;
    await audit(c,user.name,user.id,"메뉴 저장",`서비스 ${id}`,old,input);
  });
  res.json(SaveServiceResponse.parse({id,message:"메뉴 정보가 저장되었습니다."}));
});
router.post("/settings",async(req,res):Promise<void>=>{
  const user=await staff(req,true); const input=SaveHotelSettingsBody.parse(req.body);
  if(input.logoUrl) {
    let valid=false;
    try { valid=new URL(input.logoUrl).protocol==="https:"; } catch {}
    ensure(valid,"로고는 HTTPS 이미지 주소로 입력해 주세요.");
  }
  await transaction(async c=>{
    const old=(await c.query("SELECT settings FROM hotels WHERE id=1 FOR UPDATE")).rows[0].settings;
    await c.query("UPDATE hotels SET name=$1,settings=$2,updated_at=now() WHERE id=1",[input.name,JSON.stringify(input)]);
    await c.query(`INSERT INTO settings(hotel_id,setting_key,setting_value) VALUES(1,'hotel',$1)
      ON CONFLICT(hotel_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,updated_at=now()`,[JSON.stringify(input)]);
    await audit(c,user.name,user.id,"업소 설정 변경","업소 설정",old,input);
  });
  res.json(SaveHotelSettingsResponse.parse({message:"업소 설정이 저장되어 고객 화면에 반영되었습니다."}));
});
router.get("/users",async(req,res):Promise<void>=>{
  await staff(req,true);
  res.json(ListHotelUsersResponse.parse((await pool.query(`SELECT id,username,name,role,is_active "isActive" FROM users WHERE hotel_id=1 ORDER BY id`)).rows));
});
router.post("/users",async(req,res):Promise<void>=>{
  const user=await staff(req,true); const input=SaveHotelUserBody.parse(req.body);
  ensure(input.id!==user.id||(input.isActive&&input.role==="ADMIN"),"자신의 관리자 권한을 해제할 수 없습니다.");
  ensure(input.id||input.password,"새 직원의 비밀번호를 입력해 주세요.");
  let id=input.id;
  await transaction(async c=>{
    let old={};
    if(id) {
      old=(await c.query("SELECT id,username,name,role,is_active FROM users WHERE id=$1 AND hotel_id=1 FOR UPDATE",[id])).rows[0];
      ensure(old,"직원을 찾을 수 없습니다.",404);
      await c.query(`UPDATE users SET username=$2,name=$3,role=$4,is_active=$5,password_hash=COALESCE($6,password_hash) WHERE id=$1`,
        [id,input.username,input.name,input.role,input.isActive,input.password?passwordHash(input.password):null]);
      await c.query("UPDATE guest_sessions SET revoked_at=now() WHERE user_id=$1 AND user_id<>$2",[id,user.id]);
    } else id=(await c.query(`INSERT INTO users(hotel_id,username,name,password_hash,role,is_active) VALUES(1,$1,$2,$3,$4,$5) RETURNING id`,
      [input.username,input.name,passwordHash(input.password!),input.role,input.isActive])).rows[0].id;
    await audit(c,user.name,user.id,"직원 정보 저장",`직원 ${id}`,old,{id,username:input.username,name:input.name,role:input.role,isActive:input.isActive,passwordChanged:!!input.password});
  });
  res.json(SaveHotelUserResponse.parse({id,message:"직원 계정 정보가 저장되었습니다."}));
});
router.get("/audit",async(req,res):Promise<void>=>{
  await staff(req,true);
  const query=ListHotelAuditQueryParams.parse(req.query);
  const filterSessionId=query.sessionId&&query.sessionId>0?query.sessionId:null;
  const {rows}=await pool.query(`SELECT a.id,a.training_session_id "trainingSessionId",ts.name "trainingSessionLabel",
      a.actor,a.action,a.target,a.reason,a.old_value "oldValue",a.new_value "newValue",a.created_at "createdAt"
    FROM audit_logs a LEFT JOIN training_sessions ts ON ts.id=a.training_session_id
    WHERE a.hotel_id=1 AND ($1::integer IS NULL OR a.training_session_id=$1)
    ORDER BY a.created_at DESC,a.id DESC LIMIT 1000`,[filterSessionId]);
  res.json(ListHotelAuditResponse.parse(rows.map(r=>({...r,trainingSessionId:r.trainingSessionId??null,trainingSessionLabel:r.trainingSessionLabel??null,oldValue:JSON.stringify(r.oldValue),newValue:JSON.stringify(r.newValue),createdAt:r.createdAt.toISOString()}))));
});
router.get("/notifications",async(req,res):Promise<void>=>{
  await staff(req);
  const {rows}=await pool.query(`SELECT n.id,n.message,n.is_read "isRead",n.order_id "orderId",n.created_at "createdAt"
    FROM notifications n JOIN orders o ON o.id=n.order_id
    WHERE n.hotel_id=1
      AND (o.training_session_id IS NULL OR o.training_session_id=(SELECT id FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1))
    ORDER BY n.id DESC LIMIT 100`);
  res.json(ListHotelNotificationsResponse.parse(rows.map(r=>({...r,createdAt:r.createdAt.toISOString()}))));
});
router.post("/notifications",async(req,res):Promise<void>=>{
  await staff(req);await pool.query("UPDATE notifications SET is_read=true WHERE hotel_id=1 AND NOT is_read");
  res.json(ReadHotelNotificationsResponse.parse({message:"알림을 읽음 처리했습니다."}));
});
export default router;
