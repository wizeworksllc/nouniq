import {receiptService} from '../src/receipt-service.ts';
const server=receiptService('/var/lib/nouniq-receipts/receipts.db');
server.listen(8090,'0.0.0.0');
for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close());
