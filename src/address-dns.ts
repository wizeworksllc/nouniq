import {resolveCname,resolveNs} from 'node:dns/promises';

// Public DNS answers only. The resolver can be replaced, so the tests make no network calls.
export type Lookup={cname:(name:string)=>Promise<string[]>;ns:(name:string)=>Promise<string[]>};
export const publicLookup:Lookup={cname:name=>resolveCname(name),ns:name=>resolveNs(name)};

// Who runs a zone, from the end of its name servers. A name that is not here shows no provider.
const providers:[RegExp,string][]=[
  [/\.ns\.cloudflare\.com$/,'Cloudflare'],[/\.domaincontrol\.com$/,'GoDaddy'],[/\.registrar-servers\.com$/,'Namecheap'],
  [/\.awsdns-\d+\./,'Amazon Route 53'],[/\.azure-dns\./,'Azure DNS'],[/\.googledomains\.com$/,'Google Cloud DNS'],
  [/\.wixdns\.net$/,'Wix'],[/\.ui-dns\./,'IONOS'],[/\.dns-parking\.com$/,'Hostinger'],[/\.digitalocean\.com$/,'DigitalOcean'],
  [/\.worldnic\.com$/,'Network Solutions'],[/\.bluehost\.com$/,'Bluehost'],[/\.dnsimple\.com$/,'DNSimple'],
  [/\.nsone\.net$/,'NS1'],[/\.porkbun\.com$/,'Porkbun'],[/\.gandi\.net$/,'Gandi'],[/\.squarespacedns\.com$/,'Squarespace']
];
const clean=(name:string)=>name.toLowerCase().replace(/\.$/,'');

// The zone is the nearest name above the address that has name servers. The top-level domain is never asked.
// The address itself is not asked: after its CNAME is added, a resolver can answer for the target instead.
export async function dnsHost(hostname:string,lookup:Lookup){
  const labels=hostname.split('.');
  for(let i=1;i<labels.length-1;i++){
    const zone=labels.slice(i).join('.');
    const servers=(await lookup.ns(zone).catch(()=>[])).map(clean);
    if(!servers.length)continue;
    const provider=providers.find(([end])=>servers.some(s=>end.test(s)))?.[1]??'';
    return {zone,provider};
  }
  return {zone:'',provider:''};
}

// Where the address points now, without the last dot. Empty when it has no CNAME.
export async function pointsAt(hostname:string,lookup:Lookup){
  return (await lookup.cname(hostname).catch(()=>[])).map(clean);
}
