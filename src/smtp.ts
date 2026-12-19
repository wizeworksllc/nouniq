import {readFileSync} from 'node:fs';
import nodemailer from 'nodemailer';

export function smtpConnection(file:string|undefined=process.env.NOUNIQ_SMTP){
  let config;
  try{config=file?JSON.parse(readFileSync(file,'utf8')):{from:'notifications@nouniq.test',host:'mailpit',port:1025,secure:false};}catch{throw Error('Check the SMTP settings file.');}
  if(!config || typeof config.from!=='string' || !/^[^\s<>@]+@[^\s<>@]+$/.test(config.from) ||
    typeof config.host!=='string'||!config.host || !Number.isInteger(config.port)||config.port<1||config.port>65535 ||
    typeof config.secure!=='boolean'||(config.user!==undefined||config.password!==undefined) &&
    (typeof config.user!=='string'||typeof config.password!=='string'||!config.user||!config.password))
    throw Error('Check the SMTP host, port, TLS mode, sender and credentials.');
  const capture=config.host==='mailpit' && config.port===1025 && !config.user && !config.password;
  const smtp=nodemailer.createTransport({host:config.host,port:config.port,secure:config.secure,requireTLS:!config.secure&&!capture,
    ...(config.user?{auth:{user:config.user,pass:config.password}}:{}),disableFileAccess:true,disableUrlAccess:true,
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000});
  return {smtp,from:{name:'NounIQ',address:config.from as string}};
}
