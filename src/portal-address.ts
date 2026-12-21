// Each support page has one address that customers see.
// 1. The company's own checked address, such as help.example.com.
// 2. Otherwise <slug>.<zone>, such as kestrel-foods.nouniq.support, when the host has a support zone.
// 3. Otherwise the old path on the platform, such as nouniq.com/support/kestrel-foods.
// The zone is one DNS wildcard and one Caddy block, so a new page needs no DNS change.
// This file has no I/O, so the browser and the server use the same rules.

const zonePattern=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const slugPattern=/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

// These names belong to the zone itself. Caddy sends www to the platform.
// custom: the CNAME targets of own addresses live under custom.<zone> (ADR-031).
export const reservedSlugs=['www','mail','api','app','admin','status','custom'];

// An empty string turns the zone off. A wrong value turns it off too, so a typo cannot route strangers.
export function supportZone(value:string|undefined){
  const zone=value?.trim().toLowerCase()??'';
  return zonePattern.test(zone)?zone:'';
}

export function portalAddress(origin:string,slug:string,domain?:string|null,zone=''){
  const address=new URL(origin);
  if(!domain&&!zone)return address.origin+'/support/'+slug;
  // A new hostname keeps the scheme and port, so localhost previews work too.
  address.hostname=domain||slug+'.'+zone;
  return address.origin+'/';
}

// A slug that can be a host label in the zone.
export const zoneLabel=(slug:string)=>slugPattern.test(slug)&&!reservedSlugs.includes(slug);

// The slug of a host in the zone, or null. Only one label: deeper names are not support pages.
export function zoneSlug(hostname:string,zone:string){
  if(!zone||!hostname.endsWith('.'+zone))return null;
  const label=hostname.slice(0,-zone.length-1);
  return zoneLabel(label)?label:null;
}
