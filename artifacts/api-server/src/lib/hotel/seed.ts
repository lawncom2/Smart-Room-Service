import type { PoolClient } from "pg";
import { transaction, passwordHash, token, audit } from "./core";

export const defaultSettings = {
  name:"SMART HOTEL", phone:"02-000-0305", address:"서울특별시 · 교육용 가상 호텔",
  logoUrl:"", dayRate:10000, nightRate:15000, cleaningMinutes:30,
  guide:"편안한 휴식을 위한 스마트 객실 서비스입니다. 모든 결제는 교육용 모의 결제이며 실제 금전 거래는 발생하지 않습니다. 시간 연장은 프런트 승인 후 이용하실 수 있습니다. 문의는 객실 전화 0번으로 연락해 주세요.",
  primaryColor:"#142B45",goldColor:"#C9A66B",checkoutTime:"11:00",maxExtensionHours:3,
  bankGuide:"교육은행 · 실습용 가상계좌 DEMO-305 (실제 입금 금지)\n주문번호를 입금자명으로 기재하는 과정을 실습합니다.",
  enabledMethods:["BANK","NAVER","KAKAO","CARD"],soundEnabled:true,
};

const SEEDED_ACTIVE_ROOMS = ["201", "202", "301", "304", "305", "401"];

/** Refresh naturally aged-out ACTIVE stays on initial demo rooms without reopening checked-out stays. */
export async function refreshExpiredDemoStay(c: PoolClient, roomId: number, roomNumber: string) {
  const hours = roomNumber === "304" ? 2 : 24;
  const checkout = new Date(Date.now() + hours * 3600000);
  const updated = (await c.query(
    `UPDATE stays
     SET check_in_at = now() - interval '2 hours',
         expected_checkout_at = $2
     WHERE room_id = $1 AND status = 'ACTIVE' AND expected_checkout_at <= now()
     RETURNING *`,
    [roomId, checkout],
  )).rows[0];
  if (!updated) return null;
  await c.query(
    `UPDATE reservations
     SET reservation_start = $2, reservation_end = $3
     WHERE room_id = $1 AND status = 'CONFIRMED' AND reservation_end <= now()`,
    [roomId, new Date(checkout.getTime() + 5 * 3600000), new Date(checkout.getTime() + 29 * 3600000)],
  );
  return updated;
}

export async function seedHotel() {
  await transaction(async c => {
    await c.query("SELECT pg_advisory_xact_lock(804502)");
    if ((await c.query("SELECT id FROM hotels LIMIT 1")).rows.length) {
      const expired = (await c.query(
        `SELECT r.id, r.room_number
         FROM rooms r
         JOIN stays s ON s.room_id = r.id AND s.status = 'ACTIVE'
         WHERE r.hotel_id = 1 AND r.room_number = ANY($1::text[]) AND s.expected_checkout_at <= now()`,
        [SEEDED_ACTIVE_ROOMS],
      )).rows;
      for (const row of expired) {
        await refreshExpiredDemoStay(c, row.id, row.room_number);
      }
      return;
    }
    await c.query("INSERT INTO hotels(id,name,settings) VALUES(1,$1,$2)",[defaultSettings.name,JSON.stringify(defaultSettings)]);
    for (const [username,name,role] of [["admin","호텔 관리자","ADMIN"],["front","프런트 직원","FRONT"]])
      await c.query("INSERT INTO users(hotel_id,username,name,password_hash,role) VALUES(1,$1,$2,$3,$4)",[username,name,passwordHash("hotel2026!"),role]);
    const numbers=["201","202","203","301","302","303","304","305","401","402"];
    const statuses=["OCCUPIED","OCCUPIED","CLEANING","OCCUPIED","VACANT","MAINTENANCE","CHECKOUT_SOON","OCCUPIED","OCCUPIED","RESERVED"];
    const stayIds: number[]=[];
    for(let i=0;i<numbers.length;i++) {
      const room=(await c.query(`INSERT INTO rooms(hotel_id,room_number,room_type,room_status,qr_token) VALUES(1,$1,$2,$3,$4) RETURNING id`,
        [numbers[i], i>7?"프리미엄 스위트":i>2?"디럭스 더블":"스탠다드 더블",statuses[i],token()])).rows[0];
      if(["OCCUPIED","CHECKOUT_SOON"].includes(statuses[i]!)) {
        const checkout=new Date(Date.now()+(numbers[i]==="304"?1:24)*3600000);
        const stay=(await c.query(`INSERT INTO stays(hotel_id,room_id,stay_type,check_in_at,expected_checkout_at,access_code)
          VALUES(1,$1,$2,now()-interval '2 hours',$3,$4) RETURNING id`,[room.id,numbers[i]==="201"?"DAY":"NIGHT",checkout,numbers[i]==="305"?"3050":token().slice(0,8).toUpperCase()])).rows[0];
        stayIds.push(stay.id);
        await c.query(`INSERT INTO reservations(hotel_id,room_id,reservation_start,reservation_end)
          VALUES(1,$1,$2,$3)`,[room.id,new Date(checkout.getTime()+5*3600000),new Date(checkout.getTime()+29*3600000)]);
      }
    }
    const catalog: [string,string,string,number,string][] = [
      ["컵라면","간편식","FOOD",3000,"따뜻한 물과 함께 준비해 드립니다."],
      ["생수","음료","FOOD",1000,"시원한 생수 500ml"],
      ["아메리카노","음료","FOOD",3000,"갓 내린 풍부한 향의 커피"],
      ["탄산음료","음료","FOOD",2000,"시원하게 즐기는 탄산음료"],
      ["치킨","식사류","FOOD",20000,"바삭한 프라이드 치킨"],
      ["피자","식사류","FOOD",22000,"치즈와 토핑이 풍성한 피자"],
      ["샌드위치","간편식","FOOD",6000,"신선한 재료로 만든 샌드위치"],
      ["수건 추가","객실 비품","AMENITY",0,"깨끗한 수건을 객실로 전달합니다."],
      ["생수 추가","객실 비품","AMENITY",0,"기본 제공 생수 추가 요청"],
      ["휴지 추가","객실 비품","AMENITY",0,"객실용 휴지를 추가로 준비합니다."],
      ["침구 교체","객실 서비스","AMENITY",0,"쾌적한 침구로 교체해 드립니다."],
      ["객실 청소","객실 서비스","AMENITY",0,"청소 가능 시간을 요청사항에 남겨 주세요."],
      ["냉난방 점검","시설 점검","AMENITY",0,"냉난방 장치 점검을 요청합니다."],
      ["시설 수리 요청","시설 점검","AMENITY",0,"불편하신 시설을 알려 주세요."],
      ["기타 문의","기타","AMENITY",0,"프런트 직원에게 문의합니다."],
    ];
    for(const [name,category,type,price,description] of catalog) {
      const cat=(await c.query(`INSERT INTO service_categories(hotel_id,name) VALUES(1,$1) ON CONFLICT(hotel_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,[category])).rows[0];
      await c.query(`INSERT INTO services(hotel_id,category_id,service_type,name,description,price) VALUES(1,$1,$2,$3,$4,$5)`,[cat.id,type,name,description,price]);
    }
    // Synthetic education records make the workflow immediately explorable.
    for(let i=0;i<12;i++) {
      const stay=(await c.query("SELECT * FROM stays WHERE id=$1",[stayIds[i%stayIds.length]])).rows[0];
      const complete=i<7; const food=i%3!==0; const amount=food?[6000,20000,3000,22000][i%4]!:0;
      const created=new Date(Date.now()-(i<6?(i+1)*86400000:(12-i)*600000));
      const o=(await c.query(`INSERT INTO orders(hotel_id,room_id,stay_id,order_number,order_type,idempotency_key,total_amount,
        approval_status,payment_status,fulfillment_status,customer_memo,assigned_to,created_at,updated_at,completed_at)
        VALUES(1,$1,$2,$3,$4,$5,$6,'NOT_REQUIRED',$7,$8,$9,$10,$11,$11,$12) RETURNING id`,
        [stay.room_id,stay.id,`EDU-${String(i+1).padStart(5,"0")}`,food?"FOOD":"AMENITY",token(),amount,
          complete?(food?"PAID":"NOT_REQUIRED"):(food?"UNPAID":"NOT_REQUIRED"),complete?"COMPLETED":i===8?"PROCESSING":"REQUESTED",
          i%2?"문 앞에 놓아 주세요.":"교육용 가상 주문",complete?2:null,created,complete?new Date(created.getTime()+18*60000):null])).rows[0];
      await c.query(`INSERT INTO order_items(order_id,service_name_snapshot,unit_price,quantity,subtotal) VALUES($1,$2,$3,1,$3)`,[o.id,food?(amount===20000?"치킨":amount===22000?"피자":amount===3000?"아메리카노":"샌드위치"):"수건 추가",amount]);
      if(complete&&food) await c.query(`INSERT INTO payments(order_id,payment_method,payment_provider,amount,payment_status,confirmed_by,confirmed_at) VALUES($1,$2,'MOCK',$3,'PAID',2,$4)`,[o.id,["CARD","NAVER","KAKAO"][i%3],amount,created]);
      if(!complete) await c.query(`INSERT INTO notifications(hotel_id,order_id,message) VALUES(1,$1,$2)`,[o.id,`${numbers.find((_,j)=>j+1===stay.room_id) ?? "305"}호 · 새로운 ${food?"음식 주문":"비품 요청"}이 접수되었습니다.`]);
    }
    await audit(c,"시스템",null,"교육 데이터 생성","호텔",{}, {mode:"DEMO"},"실제 고객·거래 데이터가 아닌 교육용 가상 데이터입니다.");
  });
}
