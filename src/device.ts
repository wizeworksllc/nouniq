// A browser tells its name in a long line. This makes a short one that a person knows.
export function device(agent?:string|null){
  const a=agent??'';
  const browser=/Edg\//.test(a)?'Edge':/Firefox\//.test(a)?'Firefox':/Chrome\//.test(a)?'Chrome':/Safari\//.test(a)?'Safari':'a browser';
  const system=/iPhone/.test(a)?'iPhone':/iPad/.test(a)?'iPad':/Android/.test(a)?'Android phone':/Windows/.test(a)?'Windows computer':/Mac OS/.test(a)?'Mac':/Linux/.test(a)?'Linux computer':'Computer';
  return {name:system+', '+browser,phone:/iPhone|Android|iPad/.test(a)};
}
