// Small words for the guide videos. Each one makes one ItsaDemo step.
// A target is a role and name, a label, a text or css. See docs/SCENARIOS.md in ItsaDemo.
export const button=name=>({role:'button',name});
export const link=name=>({role:'link',name});
export const heading=name=>({role:'heading',name});
export const label=text=>({label:text});
export const text=words=>({text:words});
export const css=rule=>({css:rule});

// The voice says it while the next steps run. Use wait for a line that must end first.
export const say=(words,{wait=false}={})=>({action:'narrate',text:words,...(wait?{}:{wait:false})});
export const pause=duration=>({action:'pause',duration});
export const show=(target,duration=1800,words)=>({action:'highlight',target,duration,...(words?{label:words}:{})});
export const click=target=>({action:'click',target});
export const hover=target=>({action:'hover',target});
export const see=target=>({action:'assert',target});
export const gone=target=>({action:'assert',target,state:'hidden'});
export const waitFor=(target,timeout)=>({action:'waitFor',target,...(timeout?{timeout}:{})});
export const type=(target,words,delay=55)=>({action:'type',target,text:words,delay});
export const fill=(target,words)=>({action:'fill',target,text:words});
export const pick=(target,option)=>({action:'select',target,label:option});
export const press=key=>({action:'press',key});
export const scroll=target=>({action:'scroll',target});
export const upload=(target,file)=>({action:'upload',target,file});
