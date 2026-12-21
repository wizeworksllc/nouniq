// People see the number of a version: 1, 2, 3. Inside, a version has the key of the draft save that became it.
// The studio sends both. Pages that only have the key, like the sentence of a step, look up the number here.
const known=new Map<string,number>();
export function learnNumbers(drafts:{definition:string;numbers?:Record<string,number>|null}[]){
  for(const d of drafts)for(const [key,number] of Object.entries(d.numbers??{}))known.set(d.definition+'\n'+key,number);
}
export const versionNumber=(definition:string,version:number)=>known.get(definition+'\n'+version)??version;
