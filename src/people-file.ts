import {emailPattern} from './email-domains.ts';

export type PersonEntry={name:string;job:string|null;email:string|null;phone:string|null;team:string|null};
export const peopleExample='Name,Job title,Email,Phone,Team\nDana Ruiz,Director of claims,dana@example.com,555-0142,\nLena Fischer,Front desk,,,\n';
export const mostPeople=500;
const limits={name:100,job:100,email:254,phone:40,team:100} as const;
const columns:Record<string,keyof PersonEntry>={name:'name','full name':'name','job title':'job',job:'job',title:'job',email:'email','email address':'email',phone:'phone','phone number':'phone',team:'team',department:'team'};

// The fields of one person, from a form or from a line of a file.
export function readPersonFields(input:Record<string,unknown>):PersonEntry{
  const out={} as Record<keyof PersonEntry,string|null>;
  for(const key of Object.keys(limits) as (keyof PersonEntry)[]){
    const value=input[key]??'';
    if(typeof value!=='string'||value.includes('\0')||value.trim().length>limits[key])throw Error('Check the '+(key==='job'?'job title':key)+'. It can have '+limits[key]+' letters.');
    out[key]=value.trim()||null;
  }
  if(!out.name)throw Error('Type a name.');
  if(out.email){out.email=out.email.toLowerCase();if(!emailPattern.test(out.email))throw Error('Look at the email again.');}
  return {...out,name:out.name};
}
// A small reader for files that Excel and Google Sheets save. A field in quotes can have a comma or a new line in it.
function lines(text:string){
  const comma=(text.split('\n',1)[0].match(/;/g)?.length??0)>(text.split('\n',1)[0].match(/,/g)?.length??0)?';':',',rows:string[][]=[[]];
  let field='',quoted=false;
  const end=()=>{rows.at(-1)!.push(field);field='';};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c!=='"')field+=c;else if(text[i+1]==='"'){field+='"';i++;}else quoted=false;}
    else if(c==='"'&&!field)quoted=true;
    else if(c===comma)end();
    else if(c==='\n'){end();rows.push([]);}
    else if(c!=='\r')field+=c;
  }
  if(quoted)throw Error('A quote mark is open. Save the file again as CSV.');
  end();
  return rows.filter(r=>r.some(f=>f.trim()));
}
export function readPeopleFile(text:string):PersonEntry[]{
  const [head,...rows]=lines(text.replace(/^\uFEFF/,'')),keys=(head??[]).map(h=>columns[h.trim().toLowerCase()]);
  if(!keys.includes('name'))throw Error('The first line must have the column “Name”.');
  if(!rows.length)throw Error('There is nobody in this file.');
  if(rows.length>mostPeople)throw Error('One file can have '+mostPeople+' people.');
  const seen=new Set<string>();
  return rows.map((row,i)=>{
    try{
      const p=readPersonFields(Object.fromEntries(keys.flatMap((k,n)=>k?[[k,row[n]??'']]:[])));
      if(p.email&&seen.has(p.email))throw Error('This email is in the file two times.');
      if(p.email)seen.add(p.email);
      return p;
    }catch(e){throw Error('Line '+(i+2)+': '+(e as Error).message);}
  });
}
