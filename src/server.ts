import {accountMail,recoveryMailer} from './recovery-mail.ts';
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync, readFileSync, linkSync, unlinkSync } from 'node:fs';
import pg from 'pg';
import { forgetOldSignIns, localAuth } from './auth.ts';
import { agentAccess, cleanAgentAccess } from './agent-oauth.ts';
import { Kernel } from './kernel.ts';
import { localhostServer } from './http.ts';
import { operatorServer } from './operator-api.ts';

function signingSecret() {
  if(process.env.NOUNIQ_RELEASE){
    const secret=process.env.NOUNIQ_SIGNING_SECRET;
    if(!secret||secret.length<32)throw Error('Missing release signing key');
    return secret;
  }
  const target = '/var/lib/nouniq-auth/signing-key';
  const candidate = target + '.' + randomUUID();
  writeFileSync(candidate, randomBytes(48).toString('base64url'), { flag: 'wx', mode: 0o600 });
  try { linkSync(candidate, target); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
  finally { unlinkSync(candidate); }
  return readFileSync(target, 'utf8');
}
if (!process.env.AUTH_DATABASE_URL || !process.env.DATABASE_URL) throw new Error('Run the localhost Compose API');
const database = new pg.Pool({ max: process.env.NOUNIQ_RELEASE ? 4 : 10, connectionString: process.env.DATABASE_URL });
const accounts = new pg.Pool({ max: process.env.NOUNIQ_RELEASE ? 3 : 10, connectionString: process.env.AUTH_DATABASE_URL, options: '-c search_path=auth' });
const origin = process.env.LOCAL_ORIGIN ?? 'http://localhost:4310';
if(process.env.NOUNIQ_RELEASE&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))
  throw Error('Set the canonical HTTPS origin');
const secret=signingSecret();
// Support pages live at <slug>.<zone> when this is set, such as nouniq.support.
const zone=supportZone(process.env.NOUNIQ_SUPPORT_DOMAIN);
if(process.env.NOUNIQ_SUPPORT_DOMAIN&&!zone)throw Error('NOUNIQ_SUPPORT_DOMAIN is not a hostname');
import {supportAuth} from './support-auth.ts';
import {supportZone} from './portal-address.ts';
import {emailChange} from './email-change.ts';
import {emailProof} from './email-proof.ts';
const mailFile=process.env.NOUNIQ_RECOVERY_SMTP??process.env.NOUNIQ_SMTP;
const kernel=new Kernel(database),mail=accountMail(mailFile);
// Without a mail server there is no code, so a developer can still make accounts.
const proof=emailProof(accounts,secret,origin,mail,code=>kernel.lookInvite(code));
// Agents sign in to this address (ADR-038). Without an own host it is <origin>/mcp.
const mcpOrigin=process.env.NOUNIQ_MCP_ORIGIN||origin;
if(new URL(mcpOrigin).origin!==mcpOrigin||process.env.NOUNIQ_RELEASE&&!mcpOrigin.startsWith('https://'))throw Error('NOUNIQ_MCP_ORIGIN is not a web address');
const auth=localAuth(accounts, origin, secret, recoveryMailer(mailFile),proof.on?proof.checkSignUp:undefined,
  {mcpOrigin,places:async user=>(await kernel.workspaces(user)).filter(w=>w.roles.includes('agent')).map(w=>({tenant:w.tenant,title:w.title}))});
const agents=agentAccess(accounts,origin,token=>(auth.api.agentVerify as unknown as (input:{body:{token:string}})=>Promise<Record<string,unknown>|null>)({body:{token}}),mcpOrigin);
const change=emailChange(accounts,auth,secret,origin,mail,user=>kernel.emailLimits(user));
const server = localhostServer(auth, kernel, origin,supportAuth(accounts,origin,secret,zone),async()=>{
  await Promise.all([database.query('SELECT 1 FROM kernel.memberships LIMIT 0'),accounts.query('SELECT 1 FROM auth."user" LIMIT 0')]);
},zone,async()=>(await database.query(`SELECT 1 FROM pg_stat_activity WHERE application_name='nouniq-worker'
  AND state_change>now()-interval '2 minutes' LIMIT 1`)).rowCount===1,change,proof,agents);
// The console of WizeWorks. Without a token there is no such server (ADR-044).
const operator=process.env.NOUNIQ_OPERATOR_TOKEN?operatorServer(process.env.NOUNIQ_OPERATOR_TOKEN,accounts,database):undefined;
operator?.listen(4312,'0.0.0.0');
const forget = () => void Promise.all([forgetOldSignIns(accounts),cleanAgentAccess(accounts),kernel.forgetInviteAddresses()]).catch(() => console.error('Old sign-ins could not be deleted'));
forget();
setInterval(forget, 3600000).unref();
// An email about a changed address that did not go out goes out here.
const remind = () => void change.deliver().catch(() => console.error('Account email delivery failed'));
remind();
setInterval(remind, 60000).unref();
server.listen(4310, '0.0.0.0', () => console.log('NounIQ is available at ' + origin+(zone?'. Support pages are at <name>.'+zone:'')));
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  operator?.close();
  server.close(async () => { await Promise.all([database.end(), accounts.end()]); });
});
