// Each row of a paged query also has the count of all rows and the number of the page. When nothing matches, one row has only those two.
export function pageOf<T extends {matched:number;page:number}>(found:T[],known:(row:T)=>unknown){
  return {matched:found[0]?.matched??0,page:found[0]?.page??0,rows:found.filter(r=>known(r)!=null).map(({matched:_,page:__,...row})=>row)};
}
