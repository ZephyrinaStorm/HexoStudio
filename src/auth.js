import {randomBytes,timingSafeEqual} from 'node:crypto';
export const random=()=>randomBytes(32).toString('base64url');
export const equal=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&x.length>0&&timingSafeEqual(x,y);};
export function cookies(header=''){return Object.fromEntries(header.split(';').map(v=>v.trim().split('=').slice(0,2)).filter(v=>v.length===2));}
export async function discordJson(url,options={}){
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000),...options});if(!response.ok)throw Error('Discord request failed ('+response.status+').');return response.json();
}
export function verifyApp(app,owner){
 // Individual owner or owning team's actual owner only; ordinary developers cannot enroll.
 if(app.team){if(app.team.owner_user_id!==owner)throw Error('Only the Discord developer team owner can connect this application.');}
 else if(!app.owner||app.owner.id!==owner)throw Error('Sign in as the Discord application owner.');
 if(!/^\d{17,20}$/.test(app.id||''))throw Error('Discord application ID is missing.');
 return app;
}
export async function verifyBot(token,owner){
 if(typeof token!=='string'||token.length<35||token.length>250||!/^[-_A-Za-z0-9.]+$/.test(token))throw Error('Enter a Discord bot token, not a user token.');
 const app=await discordJson('https://discord.com/api/v10/applications/@me',{headers:{Authorization:'Bot '+token}});
 return verifyApp(app,owner);
}
export function createSessions({secure=true,maxAge=12*3600000}={}){
 const sessions=new Map(),cookieName=secure?'__Host-hexo':'hexo_dev';
 function read(req){const id=cookies(req.headers.cookie)[cookieName],s=sessions.get(id);if(!s||s.expires<Date.now()){if(id)sessions.delete(id);return null;}return {id,...s};}
 function set(res,id,age){res.cookie(cookieName,id,{httpOnly:true,secure,sameSite:'lax',path:'/',maxAge:age});}
 function create(res,fields){const id=random(),s={...fields,csrf:random(),expires:Date.now()+maxAge};sessions.set(id,s);set(res,id,maxAge);return {id,...s};}
 function clear(req,res){const s=read(req);if(s)sessions.delete(s.id);res.clearCookie(cookieName,{httpOnly:true,secure,sameSite:'lax',path:'/'});}
 const timer=setInterval(()=>{for(const [k,s] of sessions)if(s.expires<Date.now())sessions.delete(k);},60000);timer.unref();
 return {read,create,clear,remove:id=>sessions.delete(id),revokeUser:id=>{for(const [k,v] of sessions)if(v.user?.id===id)sessions.delete(k);},close:()=>clearInterval(timer)};
}
