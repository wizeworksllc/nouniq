import {setTimeout as sleep} from 'node:timers/promises';
import {isIP} from 'node:net';
import {maxFileBytes,pictureType} from './attachments.ts';
import {checkDownload} from './scan-download.ts';
import {contact} from './contact.ts';
import {pageTitle,sitePages} from './company.ts';
import type {AgentAccess} from './agent-oauth.ts';
import {bytesAtMost,readAtMost,serveAgents} from './mcp.ts';
import {serveSupport,type supportAuth} from './support-auth.ts';
import {portalAddress,zoneLabel,zoneSlug} from './portal-address.ts';
import {currentSetup} from './address-config.ts';
import {inboundRequest} from './inbound.ts';
import { InvalidAnswers } from './intake.ts';
import { createServer, type ServerResponse } from 'node:http';
import { readdirSync,readFileSync } from 'node:fs';
import { toNodeHandler, fromNodeHeaders } from 'better-auth/node';
import type { localAuth } from './auth.ts';
import type {emailChange} from './email-change.ts';
import type {EmailProof} from './email-proof.ts';
import { InvalidPublication, type Kernel } from './kernel.ts';
import { body, workspaceRequest, taskReport, InputError, uuidPattern } from './workspace-api.ts';
import {serveRequestLink} from './request-link.ts';

const sourceContract = readFileSync(new URL('./source-api.openapi.json', import.meta.url));
const site = readFileSync(new URL('./public.html',import.meta.url));
const safe=(text:string)=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
// Each page has its own title and description, also before the script runs.
function sitePage(path:string,origin:string){
  const about=sitePages[path]?.[1];
  return site.toString().replace(/<title>.*<\/title>/,()=>'<title>'+safe(pageTitle(path))+'</title>'+(about?'':'\n  <meta name="robots" content="noindex">'))
    .replace(/(<meta name="description" content=")[^"]*/,(_,tag)=>tag+safe(about??'This page is not here.'))
    .replace('</head>',()=>about?'  <link rel="canonical" href="'+origin+path+'">\n</head>':'</head>');
}
const siteStyle = readFileSync(new URL('./public.css',import.meta.url));
const siteBundle = readFileSync(new URL('../dist/public.js',import.meta.url));
const home = readFileSync(new URL('./account.html', import.meta.url));
const script = readFileSync(new URL('./account.js', import.meta.url));
const appearance = readFileSync(new URL('./appearance.js', import.meta.url));
const style = readFileSync(new URL('./account.css', import.meta.url));
const silica = readFileSync(new URL('../dist/silica.css', import.meta.url));
const tenantId = uuidPattern;
const workspace = readFileSync(new URL('./workspace.html', import.meta.url));
const bundle = readFileSync(new URL('../dist/workspace.js', import.meta.url));
const design = readFileSync(new URL('./workspace.css', import.meta.url));
const dashboardStyle = readFileSync(new URL('./dashboard.css', import.meta.url));
const branding = new Map<string,{type:string;content:Buffer}>();
for(const file of ['svg/color/nouniq-symbol-color.svg','svg/color/nouniq-horizontal-color.svg','svg/mono/nouniq-horizontal-ivory.svg','favicons/favicon.svg','favicons/favicon.ico',
  'favicons/favicon-32x32.png','favicons/apple-touch-icon.png','favicons/site.webmanifest','favicons/android-chrome-192x192.png','favicons/android-chrome-512x512.png']){
  const name=file.slice(file.lastIndexOf('/')+1);
  const type=name.endsWith('.svg')?'image/svg+xml':name.endsWith('.ico')?'image/x-icon':name.endsWith('.webmanifest')?'application/manifest+json':'image/png';
  const read=readFileSync(new URL('../images/NounIQ-Logo-Pack/'+file,import.meta.url));
  // The list of icons in the logo pack points at the top of the site. Here the icons are under /icons.
  const content=name==='site.webmanifest'?Buffer.from(read.toString('utf8').replaceAll('"/android','"/icons/android')):read;
  branding.set((file.startsWith('svg/')?'/branding/':'/icons/')+name,{type,content});
}
// The pictures in NounIQ emails (src/email.ts). scripts/mail-icons.ps1 makes them.
for(const name of readdirSync(new URL('../images/mail/',import.meta.url)))
  if(/^[a-z-]+\.png$/.test(name))branding.set('/mail/'+name,{type:'image/png',content:readFileSync(new URL('../images/mail/'+name,import.meta.url))});
// Pictures of the app for the website. scripts/site-pictures.mjs makes them.
const pictureDir=new URL('./pictures/',import.meta.url);
const pictures=new Map(readdirSync(pictureDir).filter(name=>name.endsWith('.webp')).map(name=>['/pictures/'+name,readFileSync(new URL(name,pictureDir))]));
// Inter, version 5.3.2 of @fontsource-variable/inter. Few visitors have it installed. The license is beside the files.
const fonts=new Map(['inter-latin','inter-latin-ext'].map(name=>['/fonts/'+name+'.woff2',readFileSync(new URL('./fonts/'+name+'.woff2',import.meta.url))]));
const fileDownload = new RegExp('^/api/tenants/(' + tenantId + ')/files/(' + tenantId + ')/(initiator|provider|manager)/(' + tenantId + ')$', 'i');
const draftDownload = new RegExp('^/api/tenants/(' + tenantId + ')/intake/(' + tenantId + ')/files/([1-9][0-9]{0,9})/(' + tenantId + ')$', 'i');
const agentDraftDownload = new RegExp('^/api/tenants/(' + tenantId + ')/agent-files/(' + tenantId + ')/(' + tenantId + ')$', 'i');
const agentUpload=/^\/api\/agent-files\/([A-Za-z0-9_-]{43})$/;
const queue = new RegExp('^/api/tenants/(' + tenantId + ')/tasks$', 'i');
const completion = new RegExp('^/api/tenants/(' + tenantId + ')/tasks/(' + tenantId + ')/([^/]+)/complete$', 'i');

const agentPages=/^\/\.well-known\/oauth-(?:protected-resource(?:\/mcp)?|authorization-server(?:\/api\/auth)?)$/;
const openOAuth=new Set(['token','register','revoke'].map(name=>'/api/auth/oauth2/'+name));
const openHeaders={'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Authorization, Content-Type, MCP-Protocol-Version','Access-Control-Max-Age':'600'};
// view: show a PNG or JPEG picture in the page. Every other file, and every picture without view, is a download.
async function download(res:ServerResponse,read:()=>Promise<{name:string;bytes:Buffer}>,view=false) {
  const data=await checkDownload(read);
  if(typeof data==='string'){
    res.writeHead(data==='blocked'?403:503,{'Content-Type':'text/plain; charset=utf-8'});
    res.end(data==='blocked'?'Download blocked by file screening. Contact support.':'File screening unavailable. Please try again later.');
    return;
  }
  const picture=view?pictureType(data.bytes):null;
  if(picture){
    res.writeHead(200,{'Content-Type':picture,'Content-Length':data.bytes.length,'Content-Disposition':'inline','Cache-Control':'private, max-age=3600',
      'Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff'});
    res.end(data.bytes);return;
  }
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':data.bytes.length,
    'Content-Disposition':`attachment; filename="${data.name.replace(/[^A-Za-z0-9 ._()-]/g,'_')}"; filename*=UTF-8''`+encodeURIComponent(data.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))});
  res.end(data.bytes);
}

// zone: the support zone, such as nouniq.support. Empty keeps every support page at /support/<slug>.
export function localhostServer(auth: ReturnType<typeof localAuth>, kernel: Kernel, origin: string, portal?:ReturnType<typeof supportAuth>,ready?:()=>Promise<void>,zone='',awake?:()=>Promise<boolean>,change?:ReturnType<typeof emailChange>,proof?:EmailProof,agents?:AgentAccess) {
  const handleAuth = toNodeHandler(auth);
  // Agents have their own host in production. It has the MCP address and the way to sign in, and nothing else (ADR-038).
  const agentHost=agents&&agents.mcpOrigin!==origin?new URL(agents.mcpOrigin).host:'';
  const stillAgent=async(who:{tenant:string;actor:string})=>(await kernel.workspaces(who.actor)).some((w:{tenant:string;roles:string[]})=>w.tenant===who.tenant&&w.roles.includes('agent'));
  // The settings page shows each support address before it is saved, so it must know the zone.
  // It also says if a company can connect its own address yet (ADR-031).
  const workspacePage=Buffer.from(workspace.toString().replace('<head>','<head>'+(zone?'<meta name="support-zone" content="'+zone+'">':'')+
    '<meta name="own-address" content="'+(currentSetup().on?'on':'off')+'">'));
  // A page asks for this at the end of each visit, so one answer serves everybody for ten seconds.
  // pages: this server and the database. worker: the program that sends email and runs the timed steps.
  let health={at:0,pages:true,worker:true};
  const status=async()=>{
    if(Date.now()-health.at>10000){
      health={...health,at:Date.now()};
      // A database that hangs gives no error, so silence for five seconds is an answer too.
      const look=async()=>{await ready?.();return await awake?.()??true;};
      const late=sleep(5000,null,{ref:false}).then(()=>{throw Error('no answer');});
      try{const worker=await Promise.race([look(),late]);health={at:Date.now(),pages:true,worker};}catch{health={at:Date.now(),pages:false,worker:false};}
    }
    return {works:health.pages&&health.worker,pages:health.pages,worker:health.worker,at:new Date(health.at).toISOString()};
  };
  return createServer(async (req, res) => {
    const reply = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      if(req.method==='GET'&&req.url==='/livez')return reply(200,{live:true});
      if(req.method==='GET'&&req.url==='/readyz'&&ready){
        try{await ready();return reply(200,{ready:true});}catch{return reply(503,{ready:false});}
      }
      // In AKS, only the Caddy pods may reach this service. Caddy replaces this header.
      const peer=req.headers['x-nouniq-client'];
      req.headers['x-nouniq-peer'] = process.env.NOUNIQ_TRUST_CADDY==='1'&&typeof peer==='string'&&isIP(peer)?peer:req.socket.remoteAddress;
      const platform=new URL(origin);
      const host=req.headers.host?.toLowerCase()??'';
      const path=new URL(req.url??'/',origin).pathname;
      // Link checkers ask for the head of a page. Node sends no body for them.
      if(req.method==='HEAD'&&!path.startsWith('/api/'))req.method='GET';
      const forAgents=!!agentHost&&host===agentHost;
      if(forAgents&&path!=='/'&&path!=='/mcp'&&!agentPages.test(path))return reply(404,{error:'Unknown endpoint'});
      if(agents&&agentPages.test(path)&&(!agentHost||forAgents||!path.startsWith('/.well-known/oauth-protected-resource'))&&(forAgents||host===platform.host)){
        res.setHeader('Access-Control-Allow-Origin','*');
        if(req.method==='OPTIONS'){res.writeHead(204,openHeaders);return res.end();}
        if(req.method!=='GET')return reply(405,{error:'Use GET'});
        return reply(200,path.startsWith('/.well-known/oauth-protected-resource')?agents.resource(path):
          await auth.api.getOAuthServerConfig({request:new Request(origin+path,{headers:{accept:'application/json'}}),asResponse:false}));
      }
      if(agents&&(forAgents||!agentHost&&host===platform.host&&path==='/mcp'))return await serveAgents(req,res,path,kernel,agents,stillAgent);
      let portalOrigin=origin;
      if(host!==platform.host){
        const hostname=host.split(':')[0];
        const valid=/^[a-z0-9.-]{3,240}$/.test(hostname)&&host===hostname+platform.host.slice(platform.hostname.length);
        // A host in the support zone names its page. Any other host must be a checked company address.
        const slug=valid&&(zoneSlug(hostname,zone)??await kernel.portalHost(hostname));
        if(!slug)return reply(403,{error:'Unknown support host.'});
        portalOrigin=platform.protocol+'//'+host;
        if(req.method==='GET'&&(path==='/'||path==='/support/'+slug||path==='/support/'+slug+'/')){
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
          return res.end(site.toString().replace('<head>','<head><meta name="portal" content="'+slug+'"><meta name="platform" content="'+platform.origin+'">'));
        }
        if(!path.startsWith('/api/support/'+slug+'/')&&
          !(req.method==='GET'&&['/public.css','/public.js','/silica.css','/branding/nouniq-horizontal-color.svg','/icons/favicon.ico','/icons/favicon.svg','/favicon.ico',...fonts.keys()].includes(path)))
          return reply(404,{error:'Unknown portal page.'});
      }
      // The old address of a support page goes to its own host. The query stays, and the browser keeps the #page.
      const old=zone&&req.method==='GET'&&host===platform.host&&/^\/support\/([a-z0-9-]{3,40})\/?$/.exec(path);
      if(old&&zoneLabel(old[1])){
        const page=await kernel.findPortal(old[1]);
        res.writeHead(308,{Location:portalAddress(origin,old[1],page?.domain,zone)+new URL(req.url??'/',origin).search});
        return res.end();
      }
      if(req.method==='GET'&&path==='/api/status')return reply(200,await status());
      if(req.method==='GET'&&['/robots.txt','/sitemap.xml','/.well-known/security.txt'].includes(path)){
        res.writeHead(200,{'Content-Type':(path==='/sitemap.xml'?'application/xml':'text/plain')+'; charset=utf-8'});
        return res.end(path==='/robots.txt'?['User-agent: *','Disallow: /workspace','Disallow: /api/','Sitemap: '+origin+'/sitemap.xml',''].join('\n'):
          path==='/sitemap.xml'?'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(sitePages).map(p=>'<url><loc>'+origin+p+'</loc></url>').join('')+'</urlset>\n':
          ['Contact: '+origin+'/contact?topic=security','Expires: '+new Date(Date.now()+180*86400000).toISOString(),'Preferred-Languages: en','Canonical: '+origin+path,'Policy: '+origin+'/security',''].join('\n'));
      }
      if(path==='/api/contact'&&req.method==='POST'){
        if(req.headers.origin!==origin)return reply(403,{error:'Same-origin request required'});
        return await contact(req,reply);
      }
      if (req.method === 'GET' && path === '/appearance.js') {
        res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(appearance);
      }
      const font=req.method==='GET'?fonts.get(path):undefined;
      if(font){
        // A font never changes under the same name, so the browser keeps it.
        res.writeHead(200,{'Content-Type':'font/woff2','Cache-Control':'public, max-age=31536000, immutable'});return res.end(font);
      }
      const picture=req.method==='GET'?pictures.get(path):undefined;
      if(picture){
        res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});return res.end(picture);
      }
      const brand=branding.get(path==='/favicon.ico'?'/icons/favicon.ico':path);
      if(req.method==='GET' && brand){
        // Email apps fetch the email pictures again and again, so they may keep them for a day.
        res.writeHead(200,{'Content-Type':brand.type,...(path.startsWith('/mail/')?{'Cache-Control':'public, max-age=86400'}:{})});return res.end(brand.content);
      }
      if (req.method === 'GET' && ['/workspace','/workspace.js','/workspace.css'].includes(path)) {
        const asset = path === '/workspace' ? ['text/html', workspacePage] as const :
          path.endsWith('.js') ? ['text/javascript',bundle] as const : ['text/css',Buffer.concat([design,dashboardStyle])] as const;
        res.writeHead(200, { 'Content-Type': asset[0] + '; charset=utf-8' });
        return res.end(asset[1]);
      }
      if (req.method === 'GET' && (path === '/account.css' || path === '/silica.css')) {
        res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
        return res.end(path === '/silica.css' ? silica : style);
      }
      if(req.method==='GET'){
        const params=new URL(req.url!,origin).searchParams;
        const page=path.replace(/(.)\/$/,'$1');
        const account=path==='/login'||path==='/signup'||path==='/join'||path==='/'&&(params.has('account')||params.has('recovery'));
        const asset=account?home:path==='/account.js'?script:path==='/request'?site:path==='/public.js'?siteBundle:path==='/public.css'?siteStyle:
          Object.hasOwn(sitePages,page)?sitePage(page,origin):/^\/support\/(?:[a-z0-9-]+\/?)?$/.test(path)?site:null;
        if(asset){
          const mime=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html';
          res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});
          return res.end(asset);
        }
      }
      if(portal&&path.startsWith('/api/support/')){
        if(req.method!=='GET'&&req.headers.origin!==portalOrigin)return reply(403,{error:'Same-origin request required'});
        return await serveSupport(req,res,path,kernel,portal,reply,download,portalOrigin);
      }
      if(req.method==='GET' && path==='/api/v1/openapi.json'){
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
        return res.end(sourceContract);
      }
      if(path.startsWith('/api/v1/sources/')){
        const response=await inboundRequest(req,path,kernel);
        if(response.retryAfter)res.setHeader('Retry-After',String(response.retryAfter));
        return reply(response.status,response.value);
      }
      if(req.method==='GET' && path==='/api/account-capabilities')
        return reply(200,{passwordRecovery:!!auth.options.emailAndPassword?.sendResetPassword,emailChange:!!change?.on,signUpCode:!!proof?.on});
      if(change&&(path==='/api/account/email'||path.startsWith('/api/account/email/'))){
        if(req.method!=='GET'&&req.headers.origin!==origin)return reply(403,{error:'Same-origin request required'});
        const answer=await change.serve(req,path);
        return reply(answer.status,answer.value);
      }
      // The page behind the link in an email to a person without an account (ADR-042). The key is the only proof.
      if(path.startsWith('/api/request/')){
        if(req.method!=='POST')return reply(405,{error:'Use POST'});
        if(req.headers.origin!==origin)return reply(403,{error:'Same-origin request required'});
        const answer=await serveRequestLink(path.slice(13),await body(req,16384),kernel);
        return answer?reply(200,answer):reply(404,{error:'Unknown endpoint'});
      }
      if(proof&&(path==='/api/account/sign-up/code'||path==='/api/account/invite'||path.startsWith('/api/account/proof/'))){
        if(req.method!=='GET'&&req.headers.origin!==origin)return reply(403,{error:'Same-origin request required'});
        const answer=await proof.serve(req,path,async()=>(await auth.api.getSession({headers:fromNodeHeaders(req.headers)}))?.user);
        return reply(answer.status,answer.value);
      }
      // An agent app calls these from its own server, without a cookie.
      if(agents&&openOAuth.has(path)){
        res.setHeader('Access-Control-Allow-Origin','*');
        if(req.method==='OPTIONS'){res.writeHead(204,openHeaders);return res.end();}
        if(req.method!=='POST')return reply(405,{error:'Use POST'});
        delete req.headers.cookie;
        const text=await readAtMost(req,65536);
        if(text===null){res.setHeader('Connection','close');return reply(413,{error:'Request is too large'});}
        // Better Auth takes a body that somebody read already.
        (req as typeof req&{body?:string}).body=text;
        return await handleAuth(req,res);
      }
      // The computer of an agent sends a file here. The address has a secret that works for one file, so there is no cookie.
      const upload=agents&&agentUpload.exec(path);
      if(upload){
        if(req.method!=='PUT'){res.setHeader('Allow','PUT');return reply(405,{error:'Use PUT'});}
        res.setHeader('Connection','close');
        const place=await kernel.agentUpload(upload[1]);
        if(!place)return reply(404,{error:'This address does not work anymore. Ask for a new one with attach_file.'});
        const bytes=await bytesAtMost(req,maxFileBytes);
        if(!bytes)return reply(413,{error:'A file can have 10 MB at most.'});
        await kernel.putAgentFile(place,bytes);
        return reply(200,{file:place.id,bytes:bytes.length});
      }
      if (path.startsWith('/api/auth/')) {
        // The sign-in library has more OAuth pages. We use only these.
        if(/oauth|well-known|%|\/\//i.test(path)&&!(agents&&(path==='/api/auth/oauth2/authorize'&&req.method==='GET'||path==='/api/auth/oauth2/consent'&&req.method==='POST')))
          return reply(404,{error:'Unknown endpoint'});
        if (req.method !== 'GET' && req.headers.origin !== origin) return reply(403, { error: 'Same-origin request required' });
        await handleAuth(req, res);
        return;
      }
      const match = req.method === 'GET' ? queue.exec(path) : req.method === 'POST' ? completion.exec(path) : null;
      if (!match && !path.startsWith('/api/tenants/') && !path.startsWith('/api/workspaces')) {
        if(req.method!=='GET'||path.startsWith('/api/')||!req.headers.accept?.includes('text/html'))return reply(404, { error: 'Unknown endpoint' });
        res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});return res.end(sitePage(path,origin));
      }
      if (req.method === 'POST' && req.headers.origin !== origin) return reply(403, { error: 'Same-origin request required' });
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!session) return reply(401, { error: 'Sign in to continue' });
      const file=req.method==='GET' && fileDownload.exec(path);
      if (file && (file[3]==='initiator' || file[3]==='provider' || file[3]==='manager')) {
        const role=file[3];
        return await download(res,()=>kernel.getFile({tenant:file[1],actor:session.user.id},file[2],role,file[4]),new URL(req.url??'',origin).searchParams.has('view'));
      }
      const waiting=req.method==='GET' && agentDraftDownload.exec(path);
      if (waiting) return await download(res,()=>kernel.agentDraftFile({tenant:waiting[1],actor:session.user.id},waiting[2],waiting[3]),new URL(req.url??'',origin).searchParams.has('view'));
      const draftFile=req.method==='GET' && draftDownload.exec(path);
      if (draftFile) {
        return await download(res,()=>kernel.requestDraftFile({tenant:draftFile[1],actor:session.user.id},draftFile[2],Number(draftFile[3]),draftFile[4]));
      }
      if (!match) {
        const result = path==='/api/workspaces/agent-address'?{address:agents?agentHost?agents.mcpOrigin:origin+'/mcp':null}:await workspaceRequest(req,path,session.user,kernel,proof,agents);
        if (result === undefined) return reply(404,{ error:'Unknown endpoint' });
        return reply(200,result);
      }
      const who = { tenant: match[1], actor: session.user.id };
      if (req.method === 'GET') return reply(200, await kernel.assigned(who));
      let node: string;
      try { node = decodeURIComponent(match[3]); } catch { return reply(400, { error: 'Invalid task ID' }); }
      const {report,revision}=await taskReport(req);
      return reply(200, { completed: await kernel.complete(who, match[2], node,undefined,report,undefined,revision) });
    } catch (err) {
      if (res.headersSent) { res.destroy(); return; }
      if (err instanceof InputError || err instanceof InvalidAnswers) return reply(400,{error:err.message});
      if (err instanceof InvalidPublication) return reply(422,{error:err.message});
      if (err instanceof Error && err.message.startsWith('Request draft changed.')) return reply(409,{error:err.message});
      if (err instanceof Error && err.message==='Request draft unavailable') return reply(404,{error:err.message});
      if (err instanceof Error && /^(Stale draft revision|A different decision was already recorded|Start key conflicts|Duplicate review changed|Identity mapping changed|Assignment changed|Question changed|Note changed|Waiting for the requester)/.test(err.message)) return reply(409,{error:err.message});
      if (err instanceof Error && /^(Assign each step|A different person must request|Give a reason for reassignment|Choose a different provider|Choose an eligible provider)/.test(err.message)) return reply(422,{error:err.message});
      if (err instanceof Error && /^(Invitation unavailable|Published version unavailable|Run unavailable|Workspace record unavailable)$/.test(err.message)) return reply(404,{error:err.message});
      if (err instanceof Error && err.message === 'Access denied') return reply(403, { error: 'Membership required' });
      if (err instanceof Error && err.message === 'Task unavailable') return reply(404, { error: 'Task unavailable' });
      console.error('Local API request failed');
      return reply(500, { error: 'Request could not be completed' });
    }
  });
}
