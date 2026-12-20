export type FollowupAssignment={run:string;node:string;kind:string;provider:string;instructions:string};
export type Disposition='reversed'|'retained'|'no_effect';
export function canReconcile(effect:{kind:string;state:string;attempts:number}){
  if(effect.kind==='equipment loan')return effect.state==='issued';
  if(effect.kind==='humanTask')return effect.state==='completed';
  if(effect.kind==='receipt')return effect.state==='confirmed'||effect.attempts>0&&['blocked','retrying'].includes(effect.state);
  return effect.kind==='directory membership'&&(effect.state==='confirmed'||effect.state==='manual'||effect.attempts>0&&effect.state==='queued');
}

export const dispositions:Record<Disposition,string>={reversed:'It is undone',retained:'It stays as it is',no_effect:'Nothing had happened'};
export type FollowupReport={disposition:Disposition;evidence:string};
