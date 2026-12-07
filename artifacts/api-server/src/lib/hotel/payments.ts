// Education-only providers. No live credential or card-data input is accepted.
export interface PaymentProvider {
  createPayment(amount:number): {status:string;amount:number};
  confirmPayment(): {status:string};
  getPaymentStatus(status:string): string;
  cancelPayment(): {status:string};
}
export class MockPaymentProvider implements PaymentProvider {
  createPayment(amount:number) { return {status:"PAYMENT_PENDING",amount}; }
  confirmPayment() { return {status:"PAID"}; }
  getPaymentStatus(status:string) { return status; }
  cancelPayment() { return {status:"CANCELLED"}; }
}
export class ManualBankTransferProvider extends MockPaymentProvider {}
export class TossTestPaymentProvider implements PaymentProvider {
  readonly connected=false;
  createPayment(_amount:number):never { throw new Error("토스 테스트 결제 미연동: 교육용 모의 결제를 이용해 주세요."); }
  confirmPayment():never { throw new Error("토스 테스트 결제 미연동"); }
  getPaymentStatus(_status:string):never { throw new Error("토스 테스트 결제 미연동"); }
  cancelPayment():never { throw new Error("토스 테스트 결제 미연동"); }
}
