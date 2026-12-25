import express from 'express';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createStore} from './store.js';
import {makeEngine} from './engine.js';
import {verifyBot,discordJson,random,equal,createSessions} from './auth.js';
import {modules,count} from './registry.js';
import {validateSite,siteHtml,cleanDomain,verifyTxt,siteHeaders} from './sites.js';
import {providerFields} from './providers.js';
const dir=dirname(fileURLToPath(import.meta.url));
const root=resolve(dir,'..');
const cfg=process.env;
process.umask(0o077);
if(!cfg.PUBLIC_URL||!cfg.DISCORD_CLIENT_ID||!cfg.DISCORD_CLIENT_SECRET||!cfg.MASTER_KEY)throw Error('Set PUBLIC_URL, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET and MASTER_KEY before launching.');
const publicUrl=new URL(cfg.PUBLIC_URL);if(publicUrl.pathname!=='/'||publicUrl.search||publicUrl.hash||publicUrl.username||publicUrl.password||!(publicUrl.protocol==='https:'||publicUrl.protocol==='http:'&&['localhost','127.0.0.1'].includes(publicUrl.hostname)))throw Error('PUBLIC_URL must be an HTTPS origin, or localhost for development.');
const origin=publicUrl.origin,host=publicUrl.hostname,callback=origin+'/auth/discord/callback',secure=publicUrl.protocol==='https:';
const store=createStore(resolve(cfg.DATA_DIR||resolve(root,'data'),'studio.sqlite'),cfg.MASTER_KEY);
const engine=makeEngine(store,{maxRunning:Math.max(0,Number(cfg.MAX_RUNNING_BOTS)||0),verifyOwnership:verifyBot});
const sessions=createSessions({secure});
const app=express();app.disable('x-powered-by');if(cfg.TRUST_PROXY==='1')app.set('trust proxy',1);
const failure=(message,status=400)=>Object.assign(Error(message),{public:true,status});
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const rates=new Map(),deletingAccounts=new Set();
function rate(bucket,limit,ms){return (req,res,next)=>{const key=bucket+':'+(req.session?.user?.id||req.ip),now=Date.now();let a=rates.get(key);if(!a||a.until<=now)a={n:0,until:now+ms};if(++a.n>limit)return res.status(429).json({error:'Too many requests. Try again later.'});rates.set(key,a);next();};}
const rateTimer=setInterval(()=>{for(const [k,v] of rates)if(v.until<Date.now())rates.delete(k);},60000);rateTimer.unref();
app.use((req,res,next)=>{
 // A claimed custom host may only serve that owner's published website, never platform auth or API.
 const requestHost=(req.get('host')||'').toLowerCase().split(':')[0];
 if(requestHost!==host){
  const domain=store.domainForHost(requestHost);
  if(!domain?.verified||!['GET','HEAD'].includes(req.method)||req.path!=='/')return res.status(404).send('Not found');
  const site=store.site(domain.bot);if(!site?.published)return res.status(404).send('Not found');
  siteHeaders(res);return res.type('html').send(siteHtml(site));
 }
 res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' https:; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",'Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cache-Control':'no-store'});
 if(secure)res.set('Strict-Transport-Security','max-age=31536000');
 next();
});
app.use(express.json({limit:'64kb'}));
app.use((req,res,next)=>{req.session=sessions.read(req);next();});
app.get('/health',(_req,res)=>res.json({ok:true,service:'Hexo Studio'}));
app.use('/static',express.static(resolve(root,'public'),{index:false,maxAge:'1h',dotfiles:'deny'}));
app.get('/',(_req,res)=>res.sendFile(resolve(root,'public/index.html')));
app.get('/dashboard',(req,res)=>req.session?.user?res.sendFile(resolve(root,'public/dashboard.html')):res.redirect('/'));
app.get('/privacy',(_req,res)=>res.sendFile(resolve(root,'public/privacy.html')));
app.get('/auth/discord',rate('oauth',12,60000),(req,res)=>{
 const state=random();sessions.clear(req,res);sessions.create(res,{state,oauthExpires:Date.now()+600000});
 const p=new URLSearchParams({client_id:cfg.DISCORD_CLIENT_ID,response_type:'code',redirect_uri:callback,scope:'identify',state});
 res.redirect('https://discord.com/oauth2/authorize?'+p);
});
app.get('/auth/discord/callback',rate('callback',20,60000),wrap(async(req,res)=>{
 const s=req.session;const code=req.query.code;
 if(!s?.state||s.oauthExpires<Date.now()||!equal(s.state,req.query.state)||typeof code!=='string')throw failure('Invalid or expired Discord sign-in. Start again.');
 sessions.remove(s.id);
 let profile;
 try{
  const token=await discordJson('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:cfg.DISCORD_CLIENT_ID,client_secret:cfg.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code,redirect_uri:callback})});
  profile=await discordJson('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token.access_token}});
 }catch{throw failure('Discord sign-in failed. Try again.');}
 if(!/^\d{17,20}$/.test(profile?.id||''))throw failure('Invalid Discord profile.');
 const user={id:profile.id,name:String(profile.global_name||profile.username||'Discord user').slice(0,100)};store.account(user.id,user.name);sessions.create(res,{user});res.redirect('/dashboard');
}));
app.get('/sites/:slug',(req,res)=>{const s=store.siteForSlug(req.params.slug);if(!s?.published)return res.status(404).send('Website not found.');siteHeaders(res);res.type('html').send(siteHtml(s));});
app.use('/api',(req,res,next)=>{
 if(!req.session?.user||!store.accountExists(req.session.user.id)||deletingAccounts.has(req.session.user.id))return res.status(401).json({error:'Sign in with Discord.'});
 if(!['GET','HEAD'].includes(req.method)&&(!equal(req.get('X-CSRF-Token'),req.session.csrf)||req.get('Origin')!==origin))return res.status(403).json({error:'Invalid request origin or CSRF token.'});
 next();
},rate('api',150,60000));
const owner=req=>req.session.user.id;
app.get('/api/me',(req,res)=>res.json({user:req.session.user,csrf:req.session.csrf,callback,domainTarget:cfg.DOMAIN_TARGET||host}));
app.get('/api/modules',(_req,res)=>res.json({modules,count}));
app.get('/api/bots',(req,res)=>res.json(store.list(owner(req)).map(b=>({...b,status:engine.status(b.id)}))));
app.post('/api/logout',(req,res)=>{sessions.clear(req,res);res.json({ok:true});});
app.post('/api/bots',rate('create',4,60000),wrap(async(req,res)=>{
 const {token,privileged,confirm}=req.body||{};
 if(confirm!==true)throw failure('Confirm that Studio may replace guild slash commands for this bot.');
 let app;try{app=await verifyBot(token,owner(req));}catch{throw failure('Bot token or ownership verification failed. Sign in as the application owner (or owning team owner).');}
 if(deletingAccounts.has(owner(req))||!store.accountExists(owner(req)))throw failure('Account is being removed.');
 let id;try{ id=store.createBot(owner(req),app.id,String(app.name||'Discord bot').slice(0,100),token,privileged===true);}catch{throw failure('That application is already connected.');}
 res.status(201).json({id});
}));
app.param('id',(req,res,next,id)=>{const bot=store.owned(owner(req),id);if(!bot)return res.status(404).json({error:'Bot not found.'});req.bot=bot;next();});
app.get('/api/bots/:id',(req,res)=>res.json({...req.bot,status:engine.status(req.bot.id),providers:store.providers(req.bot.id),site:store.site(req.bot.id),domain:store.domain(req.bot.id)}));
app.post('/api/bots/:id/start',rate('launch',8,60000),wrap(async(req,res)=>{await engine.start(req.bot.id);res.json({ok:true,status:engine.status(req.bot.id)});}));
app.post('/api/bots/:id/stop',wrap(async(req,res)=>{await engine.stop(req.bot.id);res.json({ok:true});}));
app.post('/api/bots/:id/token',rate('rotate',4,60000),wrap(async(req,res)=>{
 const {token,privileged}=req.body||{};let app;try{app=await verifyBot(token,owner(req));}catch{throw failure('Bot token or ownership validation failed.');}
 if(app.id!==req.bot.app)throw failure('This token must belong to the same Discord application.');
 await engine.rotate(req.bot.id,owner(req),token,privileged===true);res.json({ok:true});
}));
app.delete('/api/bots/:id',wrap(async(req,res)=>{if(req.body?.confirm!=='DELETE')throw failure('Type DELETE to confirm.');await engine.remove(req.bot.id,owner(req));res.json({ok:true});}));
app.delete('/api/account',wrap(async(req,res)=>{if(req.body?.confirm!=='DELETE')throw failure('Type DELETE to confirm.');const uid=owner(req);deletingAccounts.add(uid);try{for(const b of store.list(uid))await engine.remove(b.id,uid);store.deleteAccount(uid);sessions.revokeUser(uid);sessions.clear(req,res);res.json({ok:true});}finally{deletingAccounts.delete(uid);}}));
app.post('/api/bots/:id/guilds/:guild/sync',rate('sync',6,60000),wrap(async(req,res)=>{const result=await engine.sync(req.bot.id,req.params.guild);res.json(result);}));
app.post('/api/bots/:id/guilds/:guild/modules/:module',rate('command-update',30,60000),wrap(async(req,res)=>{
 if(typeof req.body?.enabled!=='boolean')throw failure('Choose enabled or disabled.');
 const result=await engine.setEnabled(req.bot.id,req.params.guild,req.params.module,req.body.enabled);res.json(result);
}));
app.put('/api/bots/:id/guilds/:guild/modules/:module/commands',rate('command-update',30,60000),wrap(async(req,res)=>{
 if(typeof req.body?.enabled!=='boolean'||!Array.isArray(req.body?.commands))throw failure('Select the commands and module state.');
 const result=await engine.setSelection(req.bot.id,req.params.guild,req.params.module,req.body.enabled,req.body.commands);res.json(result);
}));
app.get('/api/bots/:id/guilds/:guild/modules',(req,res)=>{
 res.json(engine.guildModules(req.bot.id,req.params.guild));
});
app.put('/api/bots/:id/credentials/:provider',(req,res)=>{
 const p=req.params.provider,fields=providerFields[p];if(!fields)throw failure('Unknown provider.');
 const value={};for(const f of fields){const v=req.body?.[f];if(typeof v!=='string'||v.length<1||v.length>500)throw failure('Enter your own '+f+'.');value[f]=v;}
 store.credential(req.bot.id,p,value);res.json({ok:true});
});
app.delete('/api/bots/:id/credentials/:provider',(req,res)=>{if(!providerFields[req.params.provider])throw failure('Unknown provider.');store.credential(req.bot.id,req.params.provider,null);res.json({ok:true});});
app.put('/api/bots/:id/site',(req,res)=>{let site;try{site=validateSite(req.body||{});}catch(e){throw failure(e.message);}const {slug,...data}=site;try{store.saveSite(req.bot.id,slug,data);}catch{throw failure('That website slug is taken.');}res.json({site});});
app.get('/api/bots/:id/preview',(req,res)=>{const site=store.site(req.bot.id);if(!site)return res.status(404).send('Save a draft first.');siteHeaders(res,true);res.type('html').send(siteHtml(site));});
app.delete('/api/bots/:id/site',(req,res)=>{store.removeSite(req.bot.id);res.json({ok:true});});
app.post('/api/bots/:id/domain',(req,res)=>{let d;try{d=cleanDomain(req.body?.host,host);res.json(store.claimDomain(req.bot.id,d));}catch(e){throw failure(e.message.includes('UNIQUE')?'That hostname is already claimed.':e.message);}});
app.post('/api/bots/:id/domain/verify',rate('dns',10,60000),wrap(async(req,res)=>{const d=store.domain(req.bot.id);if(!d)throw failure('Claim a domain first.');const ok=await verifyTxt(d.host,d.challenge);store.verifyDomain(req.bot.id,d.host,d.challenge,ok);res.json({verified:ok});}));
app.delete('/api/bots/:id/domain',(req,res)=>{store.removeDomain(req.bot.id);res.json({ok:true});});
const domainTimer=setInterval(async()=>{for(const d of store.domains().filter(x=>x.verified)){const ok=await verifyTxt(d.host,d.challenge);store.verifyDomain(d.bot,d.host,d.challenge,ok);}},3600000);domainTimer.unref();
app.use((req,res)=>res.status(404).json({error:'Not found.'}));
app.use((e,req,res,next)=>{if(res.headersSent)return next(e);res.status(e.status||400).json({error:e.public?e.message:'Request could not be completed.'});});
const server=app.listen(Number(cfg.PORT)||3000,'0.0.0.0',()=>{console.log('Hexo Studio listening. Discord callback: '+callback);engine.restore().catch(()=>{});});
async function shutdown(){clearInterval(domainTimer);clearInterval(rateTimer);sessions.close();server.close();await engine.shutdown();store.close();process.exit(0);}
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
