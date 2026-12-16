import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { SubmitHotelOrderBody, SubmitHotelOrderResponse, ActOnOrderBody, ActOnOrderParams, ActOnOrderResponse, ListHotelOrdersQueryParams, ListHotelOrdersResponse } from "@workspace/api-zod";
import { audit, ensure, expireHolds, guest, identity, staff, token, transaction } from "../../lib/hotel/core";
import { checkExtension, orderList, settings } from "../../lib/hotel/queries";
import { MockPaymentProvider, ManualBankTransferProvider } from "../../lib/hotel/payments";

const router:IRouter=Router();
router.get("/orders",async(req,res):Promise<void>=>{
  const who=await identity(req);
  ensure(who.user||who.guest,"로그인 또는 객실 접속이 필요합니다.",401);
  const query=ListHotelOrdersQueryParams.parse(req.query);
  res.json(ListHotelOrdersResponse.parse(await orderList(who.user?undefined:who.guest!.id, who.user?query.sessionId:undefined)));
});
router.post("/orders",async(req,res):Promise<void>=>{
  const g=await guest(req);
  const input=SubmitHotelOrderBody.parse(req.body);
  await expireHolds();
  const config=await settings();
  const result=await transaction(async c=>{
    // Room lock serializes extension requests, approvals, checkout and payment completion.
    await c.query("SELECT id FROM rooms WHERE id=$1 FOR UPDATE",[g.roomId]);
    const stay=(await c.query("SELECT * FROM stays WHERE id=$1 AND status='ACTIVE' AND expected_checkout_at>now() FOR UPDATE",[g.id])).rows[0];
    ensure(stay,"이용 시간이 만료되었습니다.",401);
    const prior=(await c.query("SELECT id,stay_id FROM orders WHERE idempotency_key=$1",[input.idempotencyKey])).rows[0];
    if(prior) { ensure(prior.stay_id===g.id,"중복 요청 키가 유효하지 않습니다.",409); return {id:prior.id,message:"이미 접수된 주문입니다."}; }
    const extension=input.orderType.endsWith("EXTENSION");
    let total=0;
    let original:Date|undefined; let requested:Date|undefined;
    const snapshots:{serviceId:number|null;name:string;unitPrice:number;quantity:number;subtotal:number}[]=[];
    if(extension) {
      ensure(input.hours && input.hours<=config.maxExtensionHours,"허용된 연장 시간을 선택해 주세요.");
      ensure(input.orderType===(stay.stay_type==="DAY"?"DAY_EXTENSION":"NIGHT_EXTENSION"),"현재 객실 이용 유형에 맞는 연장을 선택해 주세요.");
      original=new Date(stay.expected_checkout_at);
      requested=new Date(original.getTime()+input.hours*3600000);
      ensure(await checkExtension(c,g.roomId,requested),"다음 예약·청소시간 또는 진행 중인 연장 신청과 충돌합니다.",409);
      const rate=stay.stay_type==="DAY"?config.dayRate:config.nightRate;
      total=rate*input.hours;
      snapshots.push({serviceId:null,name:`${stay.stay_type==="DAY"?"대실 시간":"숙박 퇴실시간"} 연장 ${input.hours}시간`,unitPrice:rate,quantity:input.hours,subtotal:total});
    } else {
      ensure(input.items?.length,"주문할 항목을 선택해 주세요.");
      const ids=new Set<number>();
      for(const item of input.items) {
        ensure(!ids.has(item.serviceId),"동일한 상품은 수량으로 입력해 주세요.");ids.add(item.serviceId);
        const service=(await c.query("SELECT * FROM services WHERE id=$1 AND hotel_id=1 FOR SHARE",[item.serviceId])).rows[0];
        ensure(service?.is_active&&service.is_available,"선택한 상품은 현재 주문할 수 없습니다.");
        ensure(service.service_type===input.orderType,"한 주문에는 같은 종류의 서비스만 담아 주세요.");
        const subtotal=service.price*item.quantity; total+=subtotal;
        snapshots.push({serviceId:service.id,name:service.name,unitPrice:service.price,quantity:item.quantity,subtotal});
      }
    }
    const o=(await c.query(`INSERT INTO orders(hotel_id,room_id,stay_id,training_session_id,order_number,order_type,idempotency_key,total_amount,
      approval_status,payment_status,customer_memo)
      VALUES(1,$1,$2,COALESCE($10,(SELECT id FROM training_sessions WHERE hotel_id=1 AND status='ACTIVE' LIMIT 1)),$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [g.roomId,g.id,`SH-${Date.now().toString(36).toUpperCase()}-${token().slice(0,4).toUpperCase()}`,input.orderType,input.idempotencyKey,total,
        extension?"PENDING":"NOT_REQUIRED",total===0?"NOT_REQUIRED":"UNPAID",input.memo??"",stay.training_session_id??null])).rows[0];
    for(const item of snapshots) await c.query(`INSERT INTO order_items(order_id,service_id,service_name_snapshot,unit_price,quantity,subtotal)
      VALUES($1,$2,$3,$4,$5,$6)`,[o.id,item.serviceId,item.name,item.unitPrice,item.quantity,item.subtotal]);
    if(extension) await c.query(`INSERT INTO extension_requests(order_id,original_checkout_at,requested_checkout_at,extension_minutes) VALUES($1,$2,$3,$4)`,
      [o.id,original,requested,input.hours!*60]);
    await c.query(`INSERT INTO notifications(hotel_id,order_id,message) VALUES(1,$1,$2)`,[o.id,`${g.roomNumber}호 · ${snapshots.map(s=>s.name).join(", ")} 신청이 접수되었습니다.`]);
    await audit(c,`${g.roomNumber}호 고객`,null,"주문 접수",`주문 ${o.id}`,{}, {type:input.orderType,totalAmount:total});
    return {id:o.id,message:extension?"연장 신청이 접수되었습니다. 프런트 승인을 기다려 주세요.":"주문이 접수되었습니다."};
  });
  res.json(SubmitHotelOrderResponse.parse(result));
});
router.post("/orders/:id/action",async(req,res):Promise<void>=>{
  const {id}=ActOnOrderParams.parse(req.params);
  const input=ActOnOrderBody.parse(req.body);
  const who=await identity(req);
  ensure(who.user||who.guest,"로그인 또는 객실 접속이 필요합니다.",401);
  const customerActions=["pay","simulate_success","simulate_failure","cancel"];
  if(!customerActions.includes(input.action)) await staff(req,input.action==="refund");
  await expireHolds();
  const config=await settings();
  await transaction(async c=>{
    const base=(await c.query("SELECT room_id FROM orders WHERE id=$1 AND hotel_id=1",[id])).rows[0];
    ensure(base,"주문을 찾을 수 없습니다.",404);
    await c.query("SELECT id FROM rooms WHERE id=$1 FOR UPDATE",[base.room_id]);
    const o=(await c.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE",[id])).rows[0];
    ensure(who.user||o.stay_id===who.guest?.id,"다른 객실의 주문에는 접근할 수 없습니다.",403);
    const old={approval:o.approval_status,payment:o.payment_status,fulfillment:o.fulfillment_status};
    const e=(await c.query("SELECT * FROM extension_requests WHERE order_id=$1",[id])).rows[0];
    const p=(await c.query("SELECT * FROM payments WHERE order_id=$1 FOR UPDATE",[id])).rows[0];
    const activeStay=(await c.query("SELECT * FROM stays WHERE id=$1 FOR UPDATE",[o.stay_id])).rows[0];
    ensure(activeStay,"객실 이용 내역을 찾을 수 없습니다.",404);
    if(input.action!=="refund")
      ensure(activeStay.status==="ACTIVE","퇴실한 이용 건은 변경할 수 없습니다.",409);
    const live=!["COMPLETED","CANCELLED"].includes(o.fulfillment_status);
    const ready=["APPROVED","NOT_REQUIRED"].includes(o.approval_status);
    const funded=["PAID","NOT_REQUIRED"].includes(o.payment_status);
    switch(input.action) {
      case "approve":
        ensure(live&&o.approval_status==="PENDING"&&e,"승인 대기 중인 연장 신청만 승인할 수 있습니다.",409);
        ensure(new Date(activeStay.expected_checkout_at).getTime()>Date.now(),"이용 시간이 만료되었습니다.",409);
        ensure(new Date(activeStay.expected_checkout_at).getTime()===new Date(e.original_checkout_at).getTime(),"현재 퇴실시간이 변경되어 다시 신청해야 합니다.",409);
        ensure(await checkExtension(c,o.room_id,new Date(e.requested_checkout_at),id),"다음 예약·청소시간 또는 다른 연장 신청과 충돌합니다.",409);
        await c.query(`UPDATE orders SET approval_status='APPROVED',approved_by=$2,approved_at=now(),payment_deadline=now()+interval '15 minutes' WHERE id=$1`,[id,who.user!.id]);
        await c.query(`UPDATE extension_requests SET status='HELD',hold_expires_at=now()+interval '15 minutes' WHERE order_id=$1`,[id]);break;
      case "reject":
        ensure(live&&o.approval_status==="PENDING","승인 대기 중인 신청만 거절할 수 있습니다.",409);
        ensure(input.reason?.trim(),"거절 사유를 입력해 주세요.");
        await c.query(`UPDATE orders SET approval_status='REJECTED',fulfillment_status='CANCELLED',payment_status='CANCELLED' WHERE id=$1`,[id]);
        await c.query(`UPDATE extension_requests SET status='REJECTED',hold_expires_at=NULL WHERE order_id=$1`,[id]);break;
      case "pay": {
        ensure(live&&ready&&o.total_amount>0,"승인된 유료 주문만 결제할 수 있습니다.",409);
        ensure(["UNPAID","FAILED"].includes(o.payment_status),"이미 결제 요청이 접수되었거나 결제된 주문입니다.",409);
        ensure(input.method&&config.enabledMethods.includes(input.method),"현재 이용할 수 없는 결제수단입니다.");
        const provider=input.method==="BANK"?new ManualBankTransferProvider():new MockPaymentProvider();
        const payment=provider.createPayment(o.total_amount);
        await c.query(`INSERT INTO payments(order_id,payment_method,payment_provider,amount,payment_status)
          VALUES($1,$2,$3,$4,$5) ON CONFLICT(order_id) DO UPDATE SET payment_method=EXCLUDED.payment_method,
          payment_provider=EXCLUDED.payment_provider,payment_status=EXCLUDED.payment_status,confirmed_by=NULL,confirmed_at=NULL`,
          [id,input.method,input.method==="BANK"?"MANUAL":"MOCK",payment.amount,payment.status]);
        await c.query(`UPDATE orders SET payment_status='PAYMENT_PENDING' WHERE id=$1`,[id]);break;
      }
      case "simulate_success":
      case "simulate_failure":
      case "confirm_bank":
        ensure(live&&ready&&o.payment_status==="PAYMENT_PENDING"&&p,"결제 대기 중인 주문만 처리할 수 있습니다.",409);
        ensure(p.amount===o.total_amount&&p.payment_mode==="DEMO","금액 또는 결제 모드가 일치하지 않습니다.",409);
        if(input.action==="confirm_bank") ensure(p.payment_method==="BANK","계좌입금 주문이 아닙니다.");
        else ensure(p.payment_method!=="BANK","계좌입금은 프런트 직원의 확인이 필요합니다.",403);
        {
          const status=input.action==="simulate_failure"?"FAILED":new MockPaymentProvider().confirmPayment().status;
          await c.query("UPDATE orders SET payment_status=$2 WHERE id=$1",[id,status]);
          await c.query(`UPDATE payments SET payment_status=$2,confirmed_by=$3,confirmed_at=CASE WHEN $2='PAID' THEN now() ELSE NULL END WHERE order_id=$1`,
            [id,status,who.user?.id??null]);
        }break;
      case "process":
        ensure(live&&ready&&funded&&o.fulfillment_status==="REQUESTED","승인·결제 조건을 충족한 접수 건만 처리할 수 있습니다.",409);
        await c.query("UPDATE orders SET fulfillment_status='PROCESSING',assigned_to=$2 WHERE id=$1",[id,who.user!.id]);break;
      case "complete":
        ensure(live&&ready&&funded&&o.fulfillment_status==="PROCESSING","결제 확인 후 처리 중인 주문만 완료할 수 있습니다.",409);
        if(e) {
          ensure(new Date(activeStay.expected_checkout_at).getTime()===new Date(e.original_checkout_at).getTime(),"퇴실시간이 변경되어 완료할 수 없습니다.",409);
          ensure(await checkExtension(c,o.room_id,new Date(e.requested_checkout_at),id),"다음 예약 및 청소시간과 충돌합니다.",409);
          await c.query("UPDATE stays SET expected_checkout_at=$2 WHERE id=$1",[o.stay_id,e.requested_checkout_at]);
          await c.query("UPDATE guest_sessions SET expires_at=$2 WHERE stay_id=$1 AND revoked_at IS NULL",[o.stay_id,e.requested_checkout_at]);
          await c.query("UPDATE extension_requests SET status='COMPLETED',hold_expires_at=NULL WHERE order_id=$1",[id]);
        }
        await c.query("UPDATE orders SET fulfillment_status='COMPLETED',completed_at=now(),assigned_to=$2 WHERE id=$1",[id,who.user!.id]);break;
      case "cancel":
        ensure(live&&o.payment_status!=="PAID","결제 완료 건은 관리자 환불 처리가 필요합니다.",409);
        ensure(who.user||o.fulfillment_status==="REQUESTED","이미 처리 중인 건은 프런트에 문의해 주세요.",409);
        await c.query("UPDATE orders SET fulfillment_status='CANCELLED',payment_status='CANCELLED' WHERE id=$1",[id]);
        await c.query("UPDATE extension_requests SET status='CANCELLED',hold_expires_at=NULL WHERE order_id=$1",[id]);
        await c.query("UPDATE payments SET payment_status='CANCELLED' WHERE order_id=$1",[id]);break;
      case "refund":
        ensure(o.payment_status==="PAID","결제된 주문만 환불할 수 있습니다.",409);
        ensure(!(e&&o.fulfillment_status==="COMPLETED"),"완료된 시간 연장은 환불할 수 없습니다. 기록을 보존합니다.",409);
        ensure(input.reason?.trim(),"환불 사유를 입력해 주세요.");
        await c.query("UPDATE orders SET payment_status='REFUNDED',fulfillment_status='CANCELLED' WHERE id=$1",[id]);
        await c.query("UPDATE payments SET payment_status='REFUNDED' WHERE order_id=$1",[id]);
        await c.query("UPDATE extension_requests SET status='CANCELLED',hold_expires_at=NULL WHERE order_id=$1",[id]);break;
    }
    await c.query("UPDATE orders SET updated_at=now() WHERE id=$1",[id]);
    const after=(await c.query("SELECT approval_status,payment_status,fulfillment_status FROM orders WHERE id=$1",[id])).rows[0];
    await audit(c,who.user?.name??`${who.guest!.roomNumber}호 고객`,who.user?.id??null,input.action,`주문 ${o.order_number}`,old,after,input.reason??"",o.training_session_id);
  });
  res.json(ActOnOrderResponse.parse({id,message:input.action==="confirm_bank"?"가상 입금내역을 확인하여 교육용 결제를 확인했습니다.":"처리 결과가 저장되었습니다."}));
});
export default router;
