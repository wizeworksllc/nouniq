import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import type { Pool } from 'pg';
import { agentPlugins, forgetAgentAccess, type AgentSetup } from './agent-oauth.ts';
import { rulesDate } from './company.ts';
import { wrongCode } from './email-domains.ts';
import type { SignUpCheck } from './email-proof.ts';

// An old sign-in keeps an internet address and a browser name. The privacy page says that they go away within a day.
// An old address goes away the same way, 7 days after its change (ADR-036).
export async function forgetOldSignIns(accounts:Pool){
  for(const table of ['session','verification','support_session','support_verification','email_change','email_proof'])
    await accounts.query('DELETE FROM '+table+' WHERE "expiresAt"<now()');
}

export function localAuth(database: Pool, baseURL: string, secret: string, sendResetLink?:(email:string,url:string)=>Promise<void>, signUpCheck?:SignUpCheck, agents:AgentSetup={}) {
  return betterAuth({
    appName: 'NounIQ',
    baseURL,
    trustedOrigins: [baseURL],
    secret,
    database,
    advanced: { cookiePrefix: 'nouniq-local', ipAddress: { ipAddressHeaders: ['x-nouniq-peer'] } },
    emailAndPassword: { enabled: true, minPasswordLength: 12, revokeSessionsOnPasswordReset: true,
      // The password is new already, so a problem here must not stop the reset. The connections do not work anymore in any case.
      onPasswordReset: async({user}:{user:{id:string}})=>{await forgetAgentAccess(database,user.id).catch(()=>console.error('Agent connections could not be deleted'));},
      ...(sendResetLink?{sendResetPassword:async({user,url}:{user:{email:string};url:string})=>{
        void sendResetLink(user.email,url).catch(()=>console.error('Account recovery email delivery failed'));
      }}:{}) },
    // Nobody gets an account without a yes to the terms. We keep which version it was. The time is the creation time of the account.
    user: { additionalFields: { termsVersion: { type: 'string', required: false, input: false, returned: false } } },
    hooks: { before: createAuthMiddleware(async ctx => {
      if (ctx.path !== '/sign-up/email') return;
      const { terms, email, password, name, ticket, code } = ctx.body ?? {};
      if (terms !== true) throw new APIError('BAD_REQUEST', { message: 'Say yes to the terms first.' });
      if (!signUpCheck) return;
      // A code works one time, so look at the other words before it.
      if (typeof email !== 'string' || typeof name !== 'string' || !name.trim() || typeof password !== 'string' || password.length < 12 || password.length > 128)
        throw new APIError('BAD_REQUEST', { message: 'Look at your name, your email and your password again.' });
      if (!await signUpCheck(email, ticket, code)) throw new APIError('BAD_REQUEST', { message: wrongCode, field: 'code' });
    }) },
    // Every way to sign in makes a session, so a locked account stops here, also after a new password (ADR-043).
    databaseHooks: { session: { create: { before: async session => {
      if ((await database.query('SELECT FROM "user" WHERE id=$1 AND "lockedAt" IS NOT NULL', [session.userId])).rowCount)
        throw new APIError('FORBIDDEN', { message: 'This account is locked. Write to support@nouniq.com.' });
    } } }, user: { create: { before: async user => {
      // For 7 days, the old address of an account can take that account back. Until then, nobody else can use it.
      if ((await database.query('SELECT FROM email_change WHERE "oldEmail"=$1 AND "changedAt" IS NOT NULL AND "undoneAt" IS NULL AND "expiresAt">now()', [user.email])).rowCount)
        throw new APIError('UNPROCESSABLE_ENTITY', { message: 'User already exists. Use another email.' });
      return { data: { ...user, termsVersion: rulesDate, ...(signUpCheck ? { emailVerified: true } : {}) } };
    } } } },
    plugins: [...agentPlugins(database, baseURL, agents)],
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: true },
    telemetry: { enabled: false },
    // Avoid serializing credentials, request bodies or database parameters in diagnostics.
    logger: { level: 'warn', log: level => console.error('Authentication', level) }
  });
}
