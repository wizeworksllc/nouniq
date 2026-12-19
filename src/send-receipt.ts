import type {DeliveryClaim,DeliveryResult} from './kernel.ts';

export async function sendReceipt(claim: DeliveryClaim, endpoint='http://receipt-receiver:8090/receipts'): Promise<DeliveryResult> {
  if(process.env.NOUNIQ_RELEASE)return {problem:'No external receipt provider is configured.',retryable:false};
  try {
    const response=await fetch(endpoint,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(2500),
      headers:{'Content-Type':'application/json','Idempotency-Key':claim.id},
      body:JSON.stringify({scenario:claim.scenario})
    });
    if (!response.ok) {
      await response.body?.cancel();
      return {problem:'Receiver returned HTTP '+response.status,retryable:response.status>=500 || [408,429].includes(response.status)};
    }
    const data=await response.json();
    if (data.delivery!==claim.id || typeof data.receipt!=='string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.receipt)) {
      return {problem:'Receiver confirmation did not match the delivery',retryable:false};
    }
    return {receipt:data.receipt};
  } catch {
    return {problem:'No usable confirmation from the local receiver',retryable:true};
  }
}
