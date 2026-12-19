import { betterAuth } from 'better-auth';
import type { Pool } from 'pg';

export function localAuth(database: Pool, baseURL: string, secret: string, sendResetLink?:(email:string,url:string)=>Promise<void>) {
  return betterAuth({
    appName: 'NounIQ',
    baseURL,
    trustedOrigins: [baseURL],
    secret,
    database,
    advanced: { cookiePrefix: 'nouniq-local', ipAddress: { ipAddressHeaders: ['x-nouniq-peer'] } },
    emailAndPassword: { enabled: true, minPasswordLength: 12, revokeSessionsOnPasswordReset: true,
      ...(sendResetLink?{sendResetPassword:async({user,url}:{user:{email:string};url:string})=>{
        void sendResetLink(user.email,url).catch(()=>console.error('Account recovery email delivery failed'));
      }}:{}) },
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: true },
    telemetry: { enabled: false },
    // Avoid serializing credentials, request bodies or database parameters in diagnostics.
    logger: { level: 'warn', log: level => console.error('Authentication', level) }
  });
}
