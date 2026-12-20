export const closureLabels={failed:'It did not work',no_reply:'No answer came',false_alarm:'False alarm',withdrawn:'Stopped',related:'Stopped with another request'};
export type Closure=keyof typeof closureLabels;
export function closureLabel(kind?:Closure|null){
  return kind?closureLabels[kind]:'Closed';
}
