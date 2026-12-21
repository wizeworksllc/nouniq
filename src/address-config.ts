import {cloudflareEdge,fakeEdge,type Edge} from './edge.ts';
import {supportZone} from './portal-address.ts';

// Own addresses are on when an edge can make their certificates (ADR-031).
// Production: NOUNIQ_CLOUDFLARE_TOKEN and NOUNIQ_CLOUDFLARE_ZONE (the zone id of the support zone).
// This computer: a fake edge, so every step works without Cloudflare.
export type AddressSetup={on:boolean;edge:Edge;base:string;local:boolean};

export function addressSetup(env:NodeJS.ProcessEnv=process.env):AddressSetup{
  const zone=supportZone(env.NOUNIQ_SUPPORT_DOMAIN),release=!!env.NOUNIQ_RELEASE;
  const token=env.NOUNIQ_CLOUDFLARE_TOKEN?.trim(),id=env.NOUNIQ_CLOUDFLARE_ZONE?.trim();
  if(token&&id&&/^[a-f0-9]{32}$/.test(id)&&zone)return {on:true,edge:cloudflareEdge(token,id),base:'custom.'+zone,local:!release};
  if(!release)return {on:true,edge:fakeEdge(),base:'custom.'+(zone||'nouniq.support'),local:true};
  return {on:false,edge:fakeEdge(),base:'',local:false};
}

let setup:AddressSetup|undefined;
export const currentSetup=()=>setup??=addressSetup();
