import {request} from 'node:http';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

const origin='https://nouniq.com';
const login='/api/auth/sign-in/email';
const signup='/api/auth/sign-up/email';
const invalid={email:randomUUID()+'@example.invalid',password:randomUUID()};
async function post(path,source,payload,expected) {
  const status=await new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:4310,method:'POST',path,
      headers:{Host:'nouniq.com',Origin:source,'Content-Type':'application/json'}},
      res=>{res.resume();resolve(res.statusCode);});
    req.on('error',reject);req.end(JSON.stringify(payload));
  });
  console.log(path,source,status);
  assert.equal(status,expected);
}
await post(login,'https://example.invalid',{},403);
await post(login,origin,invalid,401);
await post(signup,origin,{...invalid,name:'Release check'},400); // No yes to the terms.
await post(signup,origin,{...invalid,terms:true,name:'Release check',password:'x'},400);
// With mail on, the form checks the input first (400). Without mail, it is closed (503).
const mail=!!(process.env.NOUNIQ_RESEND_KEY||process.env.NOUNIQ_SMTP)&&!!process.env.NOUNIQ_CONTACT_TO;
await post('/api/contact',origin,{},mail?400:503);
