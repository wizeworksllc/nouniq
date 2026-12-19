export const closureLabels={failed:'Fulfillment failed',no_reply:'Closed without reply',false_alarm:'False alarm',withdrawn:'Withdrawn',related:'Related work stopped'};
export type Closure=keyof typeof closureLabels;
export function closureLabel(kind?:Closure|null){
  return kind?closureLabels[kind]:'Closed';
}
