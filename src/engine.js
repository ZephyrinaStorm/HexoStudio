import {Client,GatewayIntentBits,Partials,PermissionFlagsBits,ChannelType,EmbedBuilder,MessageFlags,Routes} from 'discord.js';
import {randomInt,randomUUID} from 'node:crypto';
import {modules,byKey,permitted} from './registry.js';
import {readPlan,writeModule,allowedCommand,moduleOverview,reconcileGuild,deployedCount} from './command-plan.js';
import {fetchActivity,validateCreator} from './providers.js';
const P=PermissionFlagsBits, DAY=86400000;
const limit=(x,n=1000)=>String(x??'').slice(0,n);
export const embed=(title,description='')=>({embeds:[new EmbedBuilder().setColor(0x71e3c8).setTitle(limit(title,256)).setDescription(limit(description||'Done.',4096)).setTimestamp().toJSON()],allowedMentions:{parse:[]}});
const err=msg=>{const e=Error(msg);e.public=true;throw e;};
const list=(items,empty='Nothing configured yet.')=>items.length?items.slice(0,25).join('\n'):empty;
const rows=(o)=>Object.entries(o||{});
const top=(o,f=x=>x)=>rows(o).sort((a,b)=>f(b[1])-f(a[1])).slice(0,10).map(([id,v],i)=>`${i+1}. <@${id}> — ${f(v)}`);
const short=()=>randomUUID().slice(0,8);
const fill=(s,values)=>String(s||'').replace(/\{(\w+)\}/g,(m,k)=>Object.hasOwn(values,k)?values[k]:m);
const emojiKey=e=>e.id||e.name;
const privilegedRoleBits=Object.entries(P).filter(([k,v])=>typeof v==='bigint'&&(/^(Manage|Administrator|KickMembers|BanMembers|ModerateMembers|MentionEveryone|MoveMembers|MuteMembers|DeafenMembers|ViewAuditLog|ViewGuildInsights)/.test(k))).reduce((n,[,v])=>n|v,0n);
const roleSafe=(r,g)=>r&&r.id!==g.id&&!r.managed&&r.editable&&(r.permissions.bitfield&privilegedRoleBits)===0n;
function ensureRole(r,g,actor){if(!roleSafe(r,g)|| (actor&&actor.id!==g.ownerId&&actor.roles.highest.comparePositionTo(r)<=0))err('Choose a non-privileged role below both the bot and your highest role.');}
function ensureTarget(i,m){if(!m||m.id===i.guild.ownerId||m.id===i.user.id||m.id===i.client.user.id||(!i.memberPermissions.has(P.Administrator)&&i.member.roles.highest.comparePositionTo(m.roles.highest)<=0)||(i.user.id!==i.guild.ownerId&&i.member.roles.highest.comparePositionTo(m.roles.highest)<=0))err('You cannot moderate this member because of server role hierarchy.');}
const append=(a,x,max=100)=>{if(a.length>=max)err('This module has reached its safe record limit. Remove an old entry first.');a.push(x);};
function randomWinners(entries,n){const pool=[...new Set(entries)],result=[];while(pool.length&&result.length<n)result.push(pool.splice(randomInt(pool.length),1)[0]);return result;}
const modDefaults={
 automod:{},autoroles:{roles:[]},reactionroles:{maps:[]},leveling:{xp:{},ignore:[]},giveaways:{records:{}},polls:{records:{}},tempvc:{rooms:{}},invites:{counts:{},bonus:{},baseline:{}},welcomer:{},qotd:{questions:[]},birthdays:{dates:{},sent:{}},starboard:{ignore:[],posts:{}},counting:{scores:{}},economy:{wallets:{}},tickets:{records:{}},moderation:{warnings:{}},youtube:{creators:[],seen:{}},twitch:{creators:[],seen:{}},kick:{creators:[],seen:{}}
};
const defaults=k=>structuredClone(modDefaults[k]||{});
export function makeEngine(store,{maxRunning=0,verifyOwnership,clientFactory=options=>new Client(options)}={}){
 const running=new Map(),statuses=new Map(),pending=new Map(),deleting=new Set();
 const get=(id,g,k)=>{const state=store.state(id,g);return {...defaults(k),...state[k],enabled:readPlan(state)[k]?.enabled===true};};
 const edit=(id,g,k,f)=>store.mutate(id,g,data=>{const d={...defaults(k),...data[k]};const result=f(d);data[k]=d;return result;});
 const note=(id,status)=>statuses.set(id,status);
 const status=id=>statuses.get(id)||{state:'stopped',guilds:[]};
 const live=(id,client)=>running.get(id)?.client===client&&!deleting.has(id)&&store.exists(id);
 function launchAction(id,fn){const prev=pending.get(id)||Promise.resolve();const task=prev.catch(()=>{}).then(fn);pending.set(id,task);task.finally(()=>{if(pending.get(id)===task)pending.delete(id);}).catch(()=>{});return task;}
 async function stopInternal(id,keepActive=false){
  const instance=running.get(id);running.delete(id);
  if(instance){clearInterval(instance.timer);clearInterval(instance.ownershipTimer);for(const t of instance.delays)clearTimeout(t);instance.client.removeAllListeners();instance.client.on('error',()=>{});await instance.client.destroy();}
  if(!keepActive&&store.exists(id))store.active(id,false);note(id,{state:'stopped',guilds:[]});
 }
 function onlineGuild(id,guildId){
  const instance=running.get(id),guild=instance?.client.guilds.cache.get(guildId);
  if(!instance||!live(id,instance.client)||!instance.client.isReady()||!guild||guild.available===false)err('Bot must be online in that guild.');
  return {instance,guild};
 }
 function syncView(id,guildId){const plan=readPlan(store.state(id,guildId));const status=running.get(id)?.syncStates.get(guildId);return {desired:deployedCount(plan),synced:status?.synced===true,count:status?.count??null,error:status?.error||null};}
 function updateStatus(id,instance){if(live(id,instance.client))note(id,{state:instance.client.isReady()?'online':'connecting',guilds:[...instance.client.guilds.cache.values()].map(g=>({id:g.id,name:g.name})),registrationErrors:[...instance.syncStates.values()].filter(x=>x.error).length});}
 async function register(id,instance,guild){
  if(!live(id,instance.client))err('Bot is no longer online.');
  const previous=instance.syncStates.get(guild.id);
  instance.syncStates.set(guild.id,{synced:false,count:previous?.count??null,error:null});
  try{const result=await reconcileGuild(guild,readPlan(store.state(id,guild.id)));instance.syncStates.set(guild.id,result);}
  catch{instance.syncStates.set(guild.id,{synced:false,count:previous?.count??null,error:'Discord could not synchronize commands. Check bot permissions and retry Sync guild commands.'});}
  updateStatus(id,instance);
  return syncView(id,guild.id);
 }
 async function changeModule(id,guildId,key,on,commands){
  return launchAction(id,async()=>{
   const {instance,guild}=onlineGuild(id,guildId);
   const previously=readPlan(store.state(id,guildId))[key];
   const selected=commands===undefined?previously?.commands:commands;
   store.mutate(id,guildId,data=>writeModule(data,key,on,selected));
   // Persist the desired plan before calling Discord. Removed actions are blocked immediately.
   let warning=null;
   if(key==='invites'&&on&&!previously?.enabled){try{await syncInvites(id,guild);}catch{warning='Invite tracking needs Manage Server permission for its baseline.';}}
   const result=await register(id,instance,guild);
   return {...result,warning};
  });
 }
 async function startInternal(id){
  if(deleting.has(id)||!store.exists(id))err('Bot no longer exists.');
  if(running.has(id))return;
  if(maxRunning&&running.size>=maxRunning)err('Hosting capacity reached. Try again later.');
  const b=store.bot(id),token=store.token(id);
  if(verifyOwnership){let app;try{app=await verifyOwnership(token,b.owner);}catch{store.active(id,false);note(id,{state:'ownership check required',guilds:[]});err('Bot ownership could not be verified. Replace the token or try again.');}if(app.id!==b.app)err('This token belongs to a different application.');}
  if(deleting.has(id)||!store.exists(id))err('Bot no longer exists.');
  const intents=[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.GuildMessageReactions,GatewayIntentBits.GuildVoiceStates,GatewayIntentBits.GuildInvites];
  if(b.privileged)intents.push(GatewayIntentBits.GuildMembers,GatewayIntentBits.MessageContent);
  const client=clientFactory({intents,partials:[Partials.Message,Partials.Channel,Partials.Reaction,Partials.User],allowedMentions:{parse:[]}});
  const instance={client,delays:new Set(),flood:new Map(),xpCooldown:new Map(),providerBusy:new Set(),providerLast:new Map(),tickBusy:false,syncStates:new Map()};running.set(id,instance);note(id,{state:'connecting',guilds:[]});
  const guard=fn=>(...args)=>{if(live(id,client))Promise.resolve(fn(...args)).catch(()=>{});};
  client.once('clientReady',guard(async()=>{updateStatus(id,instance);await launchAction(id,async()=>{for(const g of client.guilds.cache.values()){if(!live(id,client))return;await register(id,instance,g);if(get(id,g.id,'invites').enabled)await syncInvites(id,g).catch(()=>{});}updateStatus(id,instance);});}));
  client.on('guildCreate',guard(async g=>{updateStatus(id,instance);await launchAction(id,async()=>{if(live(id,client))await register(id,instance,g);});}));
  client.on('guildDelete',guard(async g=>{if(g.available!==false){store.clearGuild(id,g.id);instance.syncStates.delete(g.id);}updateStatus(id,instance);}));
  client.on('error',()=>{});client.on('shardError',()=>{});
  client.on('invalidated',()=>{launchAction(id,()=>stopInternal(id)).catch(()=>{});});
  client.on('interactionCreate',guard(i=>interaction(id,instance,i)));
  client.on('messageCreate',guard(m=>message(id,instance,m)));
  client.on('guildMemberAdd',guard(m=>join(id,instance,m)));
  client.on('guildMemberRemove',guard(m=>leave(id,m)));
  client.on('messageReactionAdd',guard((r,u)=>reaction(id,r,u,true)));
  client.on('messageReactionRemove',guard((r,u)=>reaction(id,r,u,false)));
  client.on('voiceStateUpdate',guard((old,next)=>voice(id,old,next)));
  client.on('inviteCreate',guard(inv=>syncInvites(id,inv.guild)));
  client.on('inviteDelete',guard(inv=>syncInvites(id,inv.guild)));
  instance.timer=setInterval(guard(async()=>{if(instance.tickBusy||!client.isReady())return;instance.tickBusy=true;try{for(const g of client.guilds.cache.values()){if(!live(id,client))break;await tick(id,instance,g).catch(()=>{});}}finally{instance.tickBusy=false;} }),30000);
  // Fail closed if application control is revoked. Transient API outages stop the worker.
  if(verifyOwnership)instance.ownershipTimer=setInterval(guard(async()=>{try{const app=await verifyOwnership(store.token(id),b.owner);if(app.id!==b.app)throw Error();}catch{await launchAction(id,()=>stopInternal(id));if(store.exists(id))note(id,{state:'ownership check required',guilds:[]});}}),3600000);
  try{await client.login(token);if(!live(id,client))return;store.active(id,true);}catch{await stopInternal(id);note(id,{state:'connection failed',guilds:[]});err('Discord connection failed. Check token and privileged intents in Developer Portal.');}
 }
 async function send(g,channelId,title,description){const ch=channelId&&await g.channels.fetch(channelId).catch(()=>null);if(!ch?.isTextBased()||!ch.isSendable())err('Set an accessible text channel first.');return ch.send(embed(title,description));}
 async function syncInvites(id,g){if(!g||!get(id,g.id,'invites').enabled)return;const inv=await g.invites.fetch();edit(id,g.id,'invites',d=>{d.baseline=Object.fromEntries(inv.map(v=>[v.code,{uses:v.uses||0,inviter:v.inviter?.id||null}]));});}
 async function draw(id,g,recordId,reroll=false){
  const r=edit(id,g.id,'giveaways',d=>{const r=d.records[recordId];if(!r)err('Unknown giveaway ID.');if(r.state!==(reroll?'ended':'open'))err('Giveaway is not in the required state.');r.winners=randomWinners(r.entries,r.count);r.state='ended';return structuredClone(r);});
  await send(g,r.channel,'Giveaway results',`**${r.prize}**\n${r.winners.length?r.winners.map(x=>'<@'+x+'>').join(', '):'No eligible entries.'}`).catch(()=>{});return r;
 }
 async function qPost(id,g){const d=get(id,g.id,'qotd');if(!d.questions.length)err('Add at least one question.');const question=d.questions[(d.cursor||0)%d.questions.length];await send(g,d.channel,'Question of the day',question);edit(id,g.id,'qotd',v=>{v.cursor=(v.cursor||0)+1;v.last=Date.now();});return question;}
 async function pollProvider(id,instance,g,key,force=false){
  const d=get(id,g.id,key);if(!force&&!d.enabled)return 'Disabled.';
  if(!d.creators.length)err('Add a creator first.');if(!d.channel)err('Configure an alert channel first.');
  const lock=g.id+':'+key;if(instance.providerBusy.has(lock))return 'A provider check is already in progress.';const now=Date.now(),interval=key==='youtube'?900000:180000;
  if(now-(instance.providerLast.get(lock)||0)<interval)return 'Provider check is cooling down.';
  instance.providerBusy.add(lock);instance.providerLast.set(lock,now);
  try{
   const result=await fetchActivity(key,store.getCredential(id,key),d.creators);
   let sent=0;for(const a of result){
    if(!live(id,instance.client))break;
    const current=get(id,g.id,key);if(!current.creators.includes(a.creator)||(!current.enabled&&!force))continue;
    const previous=current.seen[a.creator];
    // YouTube baselines the latest existing upload. Streams notify when first observed live.
    if(previous!==a.id&&!(key==='youtube'&&!previous)){
     await send(g,current.channel,key==='youtube'?'New YouTube upload':'Live stream',fill(current.message||'{creator} — {title}',{creator:a.creator,title:a.title})+'\n'+a.url);sent++;
    }
    edit(id,g.id,key,v=>{v.seen[a.creator]=a.id;});
   }
   return 'Provider checked. '+sent+' new alert(s) sent.';
  }catch(e){if(e.public)throw e;err('Provider check failed. Verify your credentials, channel IDs and provider quota.');}
  finally{instance.providerBusy.delete(lock);}
 }
 async function star(id,g,m,reactionCount){
  const d=get(id,g.id,'starboard');if(!d.enabled||!d.channel||d.channel===m.channelId||d.ignore.includes(m.channelId)||reactionCount<(d.threshold||3)||!m.author||m.author.bot)return;
  const dest=await g.channels.fetch(d.channel).catch(()=>null);if(!dest?.isSendable())return;
  const perms=m.channel.permissionsFor(g.roles.everyone),targetPerms=dest.permissionsFor(g.roles.everyone);
  // Never copy messages from a restricted channel; only link, no message body.
  if(!perms?.has(P.ViewChannel)||!targetPerms?.has(P.ViewChannel))return;
  const text=`⭐ ${reactionCount} • <@${m.author.id}>\n${m.url}`;
  if(d.posts[m.id]){const existing=await dest.messages.fetch(d.posts[m.id]).catch(()=>null);if(existing){await existing.edit(embed('Starboard',text));return;}}
  const created=await dest.send(embed('Starboard',text));edit(id,g.id,'starboard',v=>{if(Object.keys(v.posts).length<1000)v.posts[m.id]=created.id;});
 }
 async function interaction(id,instance,i){
  if(!i.inGuild()||!i.isChatInputCommand())return;
  const key=i.commandName,name=i.options.getSubcommand(false),cfg=byKey[key]?.commands.find(x=>x.name===name);
  if(!cfg)return;const g=i.guild,gid=g.id,actor=i.user.id,now=Date.now();
  if(i.commandGuildId!==gid||!allowedCommand(store.state(id,gid),key,name)){await i.reply({...embed('Command not enabled','This command is not selected for this server. Open Hexo Studio to manage your guild commands.'),flags:MessageFlags.Ephemeral});return;}
  if(!permitted(i,cfg)){await i.reply({...embed('Permission required','You do not have permission to use this command.'),flags:MessageFlags.Ephemeral});return;}
  await i.deferReply({flags:MessageFlags.Ephemeral});
  const reply=async(title,description)=>i.editReply(embed(title,description));
  const d=()=>get(id,gid,key),e=f=>edit(id,gid,key,f),s=n=>i.options.getString(n),n=o=>i.options.getInteger(o),b=o=>i.options.getBoolean(o),u=(o='member')=>i.options.getUser(o),r=()=>i.options.getRole('role'),ch=(o='channel')=>i.options.getChannel(o),member=async()=>g.members.fetch(u().id).catch(()=>null);
  const record=(data,rid=s('id'))=>{const result=data.records[rid];if(!result)err('Record not found.');return result;};
  const done=x=>reply(byKey[key].label,x);
  const set=(field,value)=>{e(v=>{v[field]=value;});return done('Updated '+field+'.');};
  const enabled=()=>{if(!d().enabled)err('Enable this module first.');};
  const channelSet=()=>{const c=ch();if(!c?.isTextBased()||!c.isSendable())err('Select a text channel.');return set('channel',c.id);};
  try{
   if(!live(id,instance.client))return;
   if(!allowedCommand(store.state(id,gid),key,name))err('This command has been disabled.');
   if(name==='enable'||name==='disable'){const result=await changeModule(id,gid,key,name==='enable');return await done((name==='disable'?'Module disabled. Its commands are removed; re-enable it in your Studio dashboard.':'Module enabled.')+(result.synced?'':' Discord sync pending: use the dashboard to retry.')+(result.warning?' '+result.warning:''));}
   if(name==='status')return await done(`**${d().enabled?'Enabled':'Disabled'}**\nChannel: ${d().channel?'<#'+d().channel+'>':'not configured'}\n${key==='automod'?'Action: '+(d().mode||'alert'):''}`);
   if(name==='channel')return await channelSet();
   switch(key){
   case 'info':{
    if(name==='help'){
     const plan=readPlan(store.state(id,gid));const entries=modules.filter(m=>plan[m.key].enabled).map(m=>{const names=m.commands.filter(c=>plan[m.key].commands.includes(c.name)&&permitted(i,c)).map(c=>c.name);return names.length?'**/'+m.key+'** — '+names.join(', '):null;}).filter(Boolean);
     return await done(entries.join('\n')||'No commands selected for this server.');
    }
    if(name==='botinfo')return await done('**'+i.client.user.username+'**\nApplication ID: '+i.client.user.id+'\nServers: '+i.client.guilds.cache.size+'\nSelected commands here: '+deployedCount(readPlan(store.state(id,gid)))+'\nAvailable modules: '+modules.length);
    if(name==='serverinfo')return await done('**'+g.name+'**\nServer ID: '+g.id+'\nMembers: '+g.memberCount+'\nCreated: <t:'+Math.floor(g.createdTimestamp/1000)+':D>');
    if(name==='userinfo'){const target=u()||i.user;const member=await g.members.fetch(target.id).catch(()=>null);return await done('**'+target.username+'**\nUser ID: '+target.id+'\nAccount created: <t:'+Math.floor(target.createdTimestamp/1000)+':D>'+(member?.joinedTimestamp?'\nJoined server: <t:'+Math.floor(member.joinedTimestamp/1000)+':D>':''));}
    if(name==='ping'){const ping=i.client.ws.ping;return await done('Gateway latency: '+(Number.isFinite(ping)&&ping>=0?Math.round(ping)+' ms':'Not measured yet.'));}
    break;}
   case 'moderation':{
    if(name==='ban'||name==='kick'||name==='mute'||name==='unmute'){const m=await member();ensureTarget(i,m);const why=s('reason')||'Moderator action';if(name==='ban'){if(!m.bannable)err('Bot cannot ban that member.');await m.ban({reason:why});}else if(name==='kick'){if(!m.kickable)err('Bot cannot kick that member.');await m.kick(why);}else{if(!m.moderatable)err('Bot cannot timeout that member.');await m.timeout(name==='mute'?n('minutes')*60000:null,why);}return await done(name+' completed for '+m.user.username+'.');}
    if(name==='unban'){if(!/^\d{17,20}$/.test(s('id')))err('Enter a valid Discord user ID.');await g.bans.remove(s('id'),s('reason')||'Moderator action');return await done('Ban removed.');}
    if(name==='warn'){const m=await member();ensureTarget(i,m);e(v=>append(v.warnings[m.id]||=([]),{reason:s('reason'),by:actor,at:now},100));return await done('Warning recorded.');}
    if(name==='warnings')return await done(list((d().warnings[u().id]||[]).map(w=>new Date(w.at).toISOString().slice(0,10)+' — '+w.reason),'No warnings.'));
    if(name==='clearwarns'){const m=await member();ensureTarget(i,m);e(v=>delete v.warnings[m.id]);return await done('Warnings cleared.');}
    if(name==='purge'){if(!i.channel.bulkDelete)err('Use a server text channel.');const x=await i.channel.bulkDelete(n('amount'),true);return await done('Deleted '+x.size+' messages (messages older than 14 days excluded).');}
    if(name==='slowmode'){if(!i.channel.setRateLimitPerUser)err('Use a supported text channel.');await i.channel.setRateLimitPerUser(n('seconds'));return await done('Slowmode updated.');}
    if(name==='lock'){if(!i.channel.permissionOverwrites)err('Use a server text channel.');await i.channel.permissionOverwrites.edit(g.roles.everyone,{SendMessages:b('locked')?false:null});return await done(b('locked')?'Channel locked.':'Channel lock override removed.');}
    break;}
   case 'giveaways':{
    if(name==='start'){const rid=short();e(v=>{if(Object.keys(v.records).length>=300)err('Too many giveaway records.');v.records[rid]={prize:s('prize'),count:n('winners'),end:now+n('minutes')*60000,channel:i.channelId,entries:[],winners:[],state:'open'};});await send(g,i.channelId,'Giveaway',`**${s('prize')}**\nEnter with /giveaways enter id:${rid}\nEnds <t:${Math.floor((now+n('minutes')*60000)/1000)}:R>`);return await done('Giveaway ID: '+rid);}
    if(name==='list')return await done(list(rows(d().records).map(([id,r])=>id+' — '+r.prize+' ('+r.state+')')));
    if(name==='end'||name==='reroll'){const x=await draw(id,g,s('id'),name==='reroll');return await done('Winners: '+(x.winners.map(x=>'<@'+x+'>').join(', ')||'None'));}
    if(['enter','leave','cancel','extend'].includes(name)){e(v=>{const x=record(v);if(x.state!=='open'||(x.end<=now&&name!=='cancel'))err('Giveaway is closed.');if(name==='enter'){if(!x.entries.includes(actor))append(x.entries,actor,10000);}if(name==='leave')x.entries=x.entries.filter(a=>a!==actor);if(name==='cancel')x.state='cancelled';if(name==='extend')x.end+=n('minutes')*60000;});return await done('Giveaway '+name+' completed.');}
    const x=record(d());return await done(name==='entries'?'Entries: '+x.entries.length:name==='winners'?(x.winners.map(x=>'<@'+x+'>').join(', ')||'No winners yet.'):`${x.prize}\nState: ${x.state}\nEntries: ${x.entries.length}\nEnds <t:${Math.floor(x.end/1000)}:R>`);
   }
   case 'automod':{
    if(name==='mode'){if(!['alert','delete','timeout'].includes(s('action')))err('Choose alert, delete or timeout.');if(ch()&&!ch().isTextBased())err('Choose a text alert channel.');e(v=>{v.mode=s('action');if(ch())v.channel=ch().id;});return await done('AutoMod action and alert channel updated.');}
    if(name==='wordadd'||name==='wordremove'){const word=s('word').trim().toLowerCase();if(!word)err('Enter a word.');e(v=>{v.words||=[];if(name==='wordadd'&&!v.words.includes(word))append(v.words,word,200);if(name==='wordremove')v.words=v.words.filter(x=>x!==word);});return await done('Word list updated.');}
    if(name==='words')return await done(list(d().words||[]));
    if(name==='links')return await set('links',b('enabled'));
    if(name==='mentions'||name==='spam')return await set(name,n('limit'));
    if(name==='exempt')return await set('exempt',r()?.id||null);
    break;}
   case 'autoroles':{
    if(name==='add'||name==='remove'){if(name==='add')ensureRole(r(),g,i.member);e(v=>{if(name==='add'&&!v.roles.includes(r().id))append(v.roles,r().id,20);if(name==='remove')v.roles=v.roles.filter(x=>x!==r().id);});return await done('Roles updated.');}
    if(name==='list'||name==='test')return await done(list(d().roles.map(x=>'<@&'+x+'> — '+(roleSafe(g.roles.cache.get(x),g)?'assignable':'not safe/assignable'))));
    if(name==='bots')return await set('bots',b('enabled'));if(name==='delay')return await set('delay',n('seconds'));if(name==='clear')return await set('roles',[]);
    if(name==='apply'){const m=await member();ensureTarget(i,m);for(const x of d().roles)ensureRole(g.roles.cache.get(x),g,i.member);await m.roles.add(d().roles);return await done('Roles applied.');}break;}
   case 'reactionroles':{
    if(name==='setup'){const msg=await send(g,i.channelId,'Choose your roles',s('text'));return await done('Message ID: '+msg.id+' — use /reactionroles add to attach roles.');}
    if(name==='add'){ensureRole(r(),g,i.member);const m=await i.channel.messages?.fetch(s('message')).catch(()=>null);if(!m||m.author.id!==i.client.user.id)err('Use a message created by this bot in this channel.');const em=s('emoji');await m.react(em);e(v=>{v.maps=v.maps.filter(x=>!(x.message===m.id&&x.emoji===em));append(v.maps,{channel:i.channelId,message:m.id,emoji:em,role:r().id},100);});return await done('Reaction mapping added.');}
    if(name==='remove'){e(v=>{v.maps=v.maps.filter(x=>!(x.message===s('message')&&x.emoji===s('emoji')));});return await done('Mapping removed.');}
    if(name==='clear')return await set('maps',[]);
    if(name==='toggle'){enabled();if(!d().maps.some(x=>x.role===r().id))err('This role is not a configured self-service role.');ensureRole(r(),g);const m=await g.members.fetch(actor);if(m.roles.cache.has(r().id))await m.roles.remove(r());else await m.roles.add(r());return await done('Your role selection updated.');}
    return await done(list(d().maps.filter(x=>name==='list'||x.message===s('message')).map(x=>x.message+' '+x.emoji+' → <@&'+x.role+'> '+(roleSafe(g.roles.cache.get(x.role),g)?'':'(not assignable)'))));
   }
   case 'leveling':{
    if(name==='rank'){const x=u()?.id||actor, xp=d().xp[x]||0;return await done(`<@${x}> • XP: ${xp} • Level: ${Math.floor(Math.sqrt(xp/100))}`);}
    if(name==='leaderboard')return await done(list(top(d().xp)));
    if(name==='setxp'||name==='resetxp'){e(v=>{v.xp[u().id]=name==='resetxp'?0:n('xp');});return await done('XP updated.');}
    if(name==='xpconfig')return await set('perMessage',n('xp'));
    if(name==='ignore'||name==='unignore'){e(v=>{v.ignore=v.ignore.filter(x=>x!==ch().id);if(name==='ignore')append(v.ignore,ch().id,100);});return await done('Ignored channels updated.');}break;}
   case 'polls':{
    if(name==='create'){const choices=s('choices').split(',').map(x=>x.trim()).filter(Boolean);if(choices.length<2||choices.length>10||new Set(choices).size!==choices.length)err('Enter 2–10 distinct comma-separated choices.');const rid=short();e(v=>{if(Object.keys(v.records).length>=300)err('Too many polls. Clear closed records.');v.records[rid]={question:s('question'),choices,votes:{},state:'open'};});await send(g,i.channelId,'Poll',s('question')+'\n'+choices.map((x,j)=>(j+1)+'. '+x).join('\n')+'\nVote: /polls vote id:'+rid);return await done('Poll ID: '+rid);}
    if(name==='list')return await done(list(rows(d().records).map(([x,p])=>x+' — '+p.question+' ('+p.state+')')));
    if(name==='clear'){e(v=>{for(const x of Object.keys(v.records))if(v.records[x].state!=='open')delete v.records[x];});return await done('Closed records removed.');}
    if(name==='vote'||name==='close'||name==='cancel'||name==='reopen'||name==='addoption'||name==='removeoption'){e(v=>{const x=record(v);if(name==='vote'){if(x.state!=='open'||n('choice')>x.choices.length)err('Poll is closed or invalid choice.');x.votes[actor]=n('choice')-1;}else if(name==='close')x.state='closed';else if(name==='cancel')x.state='cancelled';else if(name==='reopen'){if(x.state!=='closed')err('Only closed polls may be reopened.');x.state='open';}else{if(x.state!=='open'||Object.keys(x.votes).length)err('Choices can only change before voting.');if(name==='addoption'){if(x.choices.includes(s('choice')))err('Choice already exists.');append(x.choices,s('choice'),10);}else{if(x.choices.length<=2||n('choice')>x.choices.length)err('Keep at least two choices.');x.choices.splice(n('choice')-1,1);}}});return await done('Poll updated.');}
    const x=record(d());return await done(x.question+' ('+x.state+')\n'+x.choices.map((c,j)=>(j+1)+'. '+c+' — '+Object.values(x.votes).filter(v=>v===j).length+' votes').join('\n'));
   }
   case 'tempvc':{
    if(name==='setup'){if(ch().type!==ChannelType.GuildVoice)err('Choose a server voice channel.');return await set('lobby',ch().id);}
    if(name==='list')return await done(list(rows(d().rooms).map(([cid,x])=>'<#'+cid+'> — <@'+x.owner+'>')));
    const m=await g.members.fetch(actor),room=m.voice.channel,rec=room&&d().rooms[room.id];if(!rec)err('Join a temporary room first.');
    if(name==='claim'){if(room.members.has(rec.owner))err('The owner is still in the room.');e(v=>{v.rooms[room.id].owner=actor;});return await done('You are now the room owner.');}
    if(rec.owner!==actor)err('Only the room owner can manage this temporary room.');
    if(name==='rename')await room.setName(limit(s('name'),100));if(name==='limit')await room.setUserLimit(n('limit'));
    if(name==='lock'||name==='unlock')await room.permissionOverwrites.edit(g.roles.everyone,{Connect:name==='lock'?false:(rec.originalConnect??null)});
    if(name==='delete'){await room.delete('Temporary room owner requested deletion');e(v=>delete v.rooms[room.id]);}return await done('Room updated.');
   }
   case 'invites':{
    if(name==='sync'){enabled();await syncInvites(id,g);return await done('Invite baseline refreshed.');}
    if(name==='invites'){const id=u()?.id||actor;return await done(`<@${id}> — tracked: ${d().counts[id]||0}, bonus: ${d().bonus[id]||0}`);}
    if(name==='leaderboard'){const data=d(),total={...data.counts};for(const [id,v] of rows(data.bonus))total[id]=(total[id]||0)+v;return await done(list(top(total)));}
    if(name==='info'){const x=d().baseline[s('code')];return await done(x?`Uses: ${x.uses}\nInviter: ${x.inviter?'<@'+x.inviter+'>':'unknown'}`:'Unknown invite.');}
    if(['reset','bonus','removebonus'].includes(name)){e(v=>{const id=u().id;if(name==='reset'){delete v.counts[id];delete v.bonus[id];}if(name==='bonus')v.bonus[id]=n('amount');if(name==='removebonus')delete v.bonus[id];});return await done('Invite score updated.');}break;}
   case 'welcomer':{
    if(name==='message'||name==='leavemessage')return await set(name==='message'?'message':'leaveMessage',s('text'));
    if(name==='leavechannel'){if(!ch().isTextBased())err('Choose a text channel.');return await set('leaveChannel',ch().id);}
    if(name==='leaveenable'||name==='leavedisable')return await set('leaveEnabled',name==='leaveenable');
    if(name==='preview')return await done(fill(d().message||'Welcome {member} to {server}!',{member:'<@'+actor+'>',server:g.name}));
    if(name==='reset'){store.mutate(id,gid,v=>delete v[key]);return await done('Welcome configuration reset.');}break;}
   case 'qotd':{
    if(name==='add'){e(v=>append(v.questions,s('question'),1000));return await done('Question added.');}
    if(name==='remove'){e(v=>{if(n('number')>v.questions.length)err('Unknown question number.');v.questions.splice(n('number')-1,1);});return await done('Question removed.');}
    if(name==='list')return await done(list(d().questions.map((x,j)=>(j+1)+'. '+x)));
    if(name==='post'){await qPost(id,g);return await done('Question posted.');}if(name==='interval')return await set('hours',n('hours'));if(name==='clear')return await set('questions',[]);break;}
   case 'birthdays':{
    if(name==='set'){const month=n('month'),day=n('day'),date=new Date(Date.UTC(2000,month-1,day));if(date.getUTCMonth()!==month-1)err('Invalid month and day.');e(v=>{v.dates[actor]={month,day};});return await done('Birthday saved without a birth year.');}
    if(name==='remove'){e(v=>{delete v.dates[actor];delete v.sent[actor];});return await done('Birthday removed.');}
    if(name==='list'||name==='next'){const t=new Date(),md=t.getUTCMonth()*100+t.getUTCDate();let a=rows(d().dates).sort((a,b)=>((a[1].month-1)*100+a[1].day-md+1200)%1200-((b[1].month-1)*100+b[1].day-md+1200)%1200);if(name==='next')a=a.slice(0,5);return await done(list(a.map(([x,v])=>'<@'+x+'> — '+v.month+'/'+v.day)));}
    if(name==='message')return await set('message',s('text'));if(name==='test')return await done(fill(d().message||'Happy birthday {member}!',{member:'<@'+actor+'>'}));break;}
   case 'starboard':{
    if(name==='threshold')return await set('threshold',n('count'));if(name==='emoji')return await set('emoji',s('emoji'));
    if(name==='ignore'||name==='unignore'){e(v=>{v.ignore=v.ignore.filter(x=>x!==ch().id);if(name==='ignore')append(v.ignore,ch().id,100);});return await done('Excluded channels updated.');}
    if(name==='list')return await done(list(rows(d().posts).map(([x,y])=>x+' → '+y)));
    if(name==='refresh'){const msg=await i.channel.messages?.fetch(s('message')).catch(()=>null);if(!msg)err('Message unavailable.');const count=msg.reactions.cache.find(x=>emojiKey(x.emoji)===(d().emoji||'⭐'))?.count||0;await star(id,g,msg,count);return await done('Message re-evaluated.');}break;}
   case 'counting':{
    if(name==='reset'||name==='set'){e(v=>{v.current=name==='reset'?0:n('number');v.last=null;});return await done('Count updated.');}
    if(name==='record')return await done('Highest count: '+(d().record||0));
    if(name==='leaderboard')return await done(list(top(d().scores)));
    if(name==='strict')return await set('strict',b('enabled'));
    if(name==='help')return await done('Post the next number in the configured channel. One person cannot count twice in a row. Strict mode resets on invalid numbers.');break;}
   case 'economy':{
    const wallet=(v,x)=>v.wallets[x]||={balance:0,daily:0,work:0};
    if(name==='balance'||name==='profile'){const x=u()?.id||actor,w=d().wallets[x]||{balance:0};return await done(`<@${x}> — ${w.balance} virtual credits. No cash value.`);}
    if(name==='leaderboard')return await done(list(top(d().wallets,x=>x.balance)));
    if(name==='daily'||name==='work'){const amount=name==='daily'?100:randomInt(15,41);e(v=>{const w=wallet(v,actor);if(now-w[name]<(name==='daily'?DAY:3600000))err('Reward is on cooldown.');w[name]=now;w.balance=Math.min(1e9,w.balance+amount);});return await done('Earned '+amount+' virtual credits.');}
    if(name==='give'){if(u().bot||u().id===actor)err('Choose another human member.');if(!await member())err('Choose a server member.');e(v=>{const from=wallet(v,actor),to=wallet(v,u().id),amount=n('amount');if(from.balance<amount||to.balance+amount>1e9)err('Insufficient balance or recipient limit.');from.balance-=amount;to.balance+=amount;});return await done('Virtual credits transferred.');}
    if(name==='coinflip')return await done(randomInt(2)?'Heads':'Tails');if(name==='roll')return await done('Rolled '+randomInt(1,n('sides')+1)+' of '+n('sides'));if(name==='guess'){const v=randomInt(1,6);return await done('Number was '+v+'. '+(v===n('number')?'Correct!':'Try again.'));}
    if(name==='reset'){e(v=>delete v.wallets[u().id]);return await done('Virtual balance reset.');}break;}
   case 'tickets':{
    if(name==='setup'){if(ch().type!==ChannelType.GuildCategory)err('Select a category.');return await set('category',ch().id);}
    if(name==='staff'){if(r().id===g.id)err('Choose a dedicated staff role, not everyone.');return await set('staff',r().id);}
    if(name==='open'){enabled();const x=d();if(!x.category)err('Ticket category not configured.');if(rows(x.records).some(([,v])=>v.owner===actor))err('You already have an open ticket.');if(Object.keys(x.records).length>=100)err('Open ticket limit reached.');const over=[{id:g.id,deny:[P.ViewChannel]},{id:actor,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]},{id:i.client.user.id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.ManageChannels]}];if(x.staff&&g.roles.cache.has(x.staff))over.push({id:x.staff,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]});const c=await g.channels.create({name:'ticket-'+actor.slice(-6),type:ChannelType.GuildText,parent:x.category,permissionOverwrites:over,topic:limit(s('topic'),1000)});e(v=>{v.records[c.id]={owner:actor};});await c.send(embed('Support ticket',s('topic')));return await done('Opened <#'+c.id+'>.');}
    if(name==='list')return await done(list(rows(d().records).filter(([,v])=>v.owner===actor||i.memberPermissions.has(P.ManageChannels)||i.member.roles.cache.has(d().staff)).map(([id])=>'<#'+id+'>')));
    const rec=d().records[i.channelId];if(!rec||!(rec.owner===actor||i.memberPermissions.has(P.ManageChannels)||i.member.roles.cache.has(d().staff)))err('Use this in a ticket you own or staff-manage.');
    if(name==='close'){await done('Closing ticket.');await i.channel.delete('Ticket closed');e(v=>delete v.records[i.channelId]);return;}
    if(name==='adduser'||name==='removeuser'){const m=await member();if(!m||m.id===rec.owner||m.id===i.client.user.id)err('Choose a different guest.');await i.channel.permissionOverwrites.edit(m.id,{ViewChannel:name==='adduser'?true:null,SendMessages:name==='adduser'?true:null,ReadMessageHistory:name==='adduser'?true:null});return await done('Guest access updated.');}break;}
   case 'youtube':case 'twitch':case 'kick':{
    if(name==='add'||name==='remove'){const creator=validateCreator(key,s('creator'));e(v=>{if(name==='add'&&!v.creators.includes(creator))append(v.creators,creator,25);if(name==='remove'){v.creators=v.creators.filter(x=>x!==creator);delete v.seen[creator];}});return await done('Creator list updated.');}
    if(name==='list')return await done(list(d().creators));if(name==='message')return await set('message',s('text'));
    if(name==='test'){await send(g,d().channel,'Test alert','This is a test, not a live notification.');return await done('Test embed sent.');}
    if(name==='check')return await done(await pollProvider(id,instance,g,key,true));break;}
   }
   err('This command could not complete.');
  }catch(e){await reply('Action not completed',e.public?e.message:'Check your configuration, bot permissions, and Discord availability.').catch(()=>{});}
 }
 async function message(id,instance,m){
  if(!m.guild||m.author.bot||m.webhookId)return;const g=m.guild,gid=g.id,actor=m.author.id,now=Date.now();
  const a=get(id,gid,'automod');
  if(a.enabled&&m.member&&!m.member.permissions.has(P.ManageMessages)&&!m.member.roles.cache.has(a.exempt)){
   let why='';const content=m.content?.toLowerCase()||'';
   if((a.words||[]).some(w=>content.includes(w)))why='Blocked word or phrase';
   if(a.links&&/https?:\/\/|discord\.gg\//i.test(content))why='External link';
   if(a.mentions&&m.mentions.users.size+m.mentions.roles.size>a.mentions)why='Mention limit';
   if(a.spam){const key=gid+':'+actor,old=instance.flood.get(key)||[];const times=old.filter(t=>now-t<10000);times.push(now);instance.flood.set(key,times);if(times.length>a.spam)why='Message flood';}
   if(why){if(['delete','timeout'].includes(a.mode)&&m.deletable)await m.delete().catch(()=>{});if(a.mode==='timeout'&&m.member.moderatable)await m.member.timeout(60000,'AutoMod: '+why).catch(()=>{});if(a.channel){await send(g,a.channel,'AutoMod action',why+' • <@'+actor+'> • <#'+m.channelId+'>').catch(()=>{});}else if(a.mode==='alert')await m.channel.send(embed('AutoMod notice',why+' • <@'+actor+'>')).catch(()=>{});return;}
  }
  const l=get(id,gid,'leveling');if(l.enabled&&!l.ignore.includes(m.channelId)){
   const k=gid+':'+actor;if(now-(instance.xpCooldown.get(k)||0)>=60000){instance.xpCooldown.set(k,now);const level=edit(id,gid,'leveling',v=>{const old=v.xp[actor]||0;v.xp[actor]=Math.min(1e8,old+(v.perMessage||10));const level=Math.floor(Math.sqrt(v.xp[actor]/100));return level>Math.floor(Math.sqrt(old/100))?level:0;});if(level&&l.channel)await send(g,l.channel,'Level up','<@'+actor+'> reached level '+level+'.').catch(()=>{});}
  }
  const c=get(id,gid,'counting');if(c.enabled&&c.channel===m.channelId&&m.content){
   const result=edit(id,gid,'counting',v=>{const good=/^\d+$/.test(m.content)&&Number(m.content)===(v.current||0)+1&&v.last!==actor;if(good){v.current=(v.current||0)+1;v.last=actor;v.record=Math.max(v.record||0,v.current);v.scores[actor]=(v.scores[actor]||0)+1;return 'good';}if(v.strict){v.current=0;v.last=null;return 'reset';}return 'bad';});
   await m.react(result==='good'?'✅':'❌').catch(()=>{});if(result==='reset')await m.channel.send(embed('Count reset','Start again at 1.')).catch(()=>{});
  }
  if(instance.flood.size>10000)for(const [k,v] of instance.flood)if(now-v.at(-1)>10000)instance.flood.delete(k);
  if(instance.xpCooldown.size>10000)for(const [k,v] of instance.xpCooldown)if(now-v>60000)instance.xpCooldown.delete(k);
 }
 async function join(id,instance,m){
  const g=m.guild,gid=g.id;const ar=get(id,gid,'autoroles');
  if(ar.enabled&&(!m.user.bot||ar.bots)){
   const apply=async()=>{if(!live(id,instance.client))return;const d=get(id,gid,'autoroles');if(!d.enabled)return;const member=await g.members.fetch(m.id).catch(()=>null);if(member){const roles=d.roles.filter(x=>roleSafe(g.roles.cache.get(x),g));if(roles.length)await member.roles.add(roles,'Automatic join roles').catch(()=>{});}};
   if(ar.delay){const t=setTimeout(()=>{instance.delays.delete(t);apply().catch(()=>{});},ar.delay*1000);instance.delays.add(t);}else await apply();
  }
  const w=get(id,gid,'welcomer');if(w.enabled&&w.channel)await send(g,w.channel,'Welcome',fill(w.message||'Welcome {member} to {server}!',{member:'<@'+m.id+'>',server:g.name})).catch(()=>{});
  const inv=get(id,gid,'invites');if(inv.enabled&&!m.user.bot){try{const current=await g.invites.fetch();const result=edit(id,gid,'invites',v=>{const changed=current.filter(x=>v.baseline[x.code]&&(x.uses||0)>(v.baseline[x.code].uses||0));v.baseline=Object.fromEntries(current.map(x=>[x.code,{uses:x.uses||0,inviter:x.inviter?.id||null}]));if(changed.size===1){const x=changed.first();if(x.inviter?.id){v.counts[x.inviter.id]=(v.counts[x.inviter.id]||0)+1;return x.inviter.id;}}return null;});if(inv.channel)await send(g,inv.channel,'Member joined','<@'+m.id+'> — '+(result?'invite attributed to <@'+result+'>':'invite source unknown')).catch(()=>{});}catch{}}
 }
 async function leave(id,m){const d=get(id,m.guild.id,'welcomer');if(d.enabled&&d.leaveEnabled&&d.leaveChannel)await send(m.guild,d.leaveChannel,'Goodbye',fill(d.leaveMessage||'{member} left {server}.',{member:m.user.username,server:m.guild.name})).catch(()=>{});}
 async function reaction(id,r,u,added){
  if(u.bot)return;if(r.partial)await r.fetch();if(r.message.partial)await r.message.fetch();const m=r.message,g=m.guild;if(!g)return;
  const d=get(id,g.id,'reactionroles');if(d.enabled){const mapping=d.maps.find(x=>x.message===m.id&&x.channel===m.channelId&&x.emoji===emojiKey(r.emoji));if(mapping&&roleSafe(g.roles.cache.get(mapping.role),g)){const member=await g.members.fetch(u.id).catch(()=>null);if(member)await (added?member.roles.add(mapping.role):member.roles.remove(mapping.role)).catch(()=>{});}}
  if(added&&emojiKey(r.emoji)===(get(id,g.id,'starboard').emoji||'⭐'))await star(id,g,m,r.count||0);
 }
 async function voice(id,old,next){
  const g=next.guild,gid=g.id,d=get(id,gid,'tempvc');
  if(d.enabled&&old.channelId!==next.channelId&&old.channelId&&d.rooms[old.channelId]&&old.channel?.members.size===0){const cid=old.channelId;await old.channel.delete('Empty temporary room').catch(()=>{});edit(id,gid,'tempvc',v=>delete v.rooms[cid]);}
  if(!d.enabled||!next.channel||next.channelId!==d.lobby||old.channelId===next.channelId||next.member?.user.bot)return;
  if(Object.keys(d.rooms).length>=100)return;
  const lobby=next.channel;
  // Preserve lobby access restrictions by copying overwrites; never grant new broad permissions.
  const c=await g.channels.create({name:limit(next.member.displayName+' room',100),type:ChannelType.GuildVoice,parent:lobby.parentId,permissionOverwrites:lobby.permissionOverwrites.cache.map(x=>({id:x.id,type:x.type,allow:x.allow.bitfield,deny:x.deny.bitfield}))});
  edit(id,gid,'tempvc',v=>{const original=lobby.permissionOverwrites.cache.get(g.id);v.rooms[c.id]={owner:next.member.id,originalConnect:original?.deny.has(P.Connect)?false:original?.allow.has(P.Connect)?true:null};});try{await next.member.voice.setChannel(c);}catch{await c.delete('Move failed').catch(()=>{});edit(id,gid,'tempvc',v=>delete v.rooms[c.id]);}
 }
 async function tick(id,instance,g){
  const now=Date.now(),gid=g.id;
  for(const [rid,r] of rows(get(id,gid,'giveaways').records))if(get(id,gid,'giveaways').enabled&&r.state==='open'&&r.end<=now)await draw(id,g,rid).catch(()=>{});
  const q=get(id,gid,'qotd');if(q.enabled&&q.questions.length&&q.channel&&now-(q.last||0)>=(q.hours||24)*3600000)await qPost(id,g).catch(()=>{});
  const birth=get(id,gid,'birthdays'),today=new Date(),day=today.toISOString().slice(0,10);
  if(birth.enabled&&birth.channel)for(const [uid,v] of rows(birth.dates)){if(v.month===today.getUTCMonth()+1&&v.day===today.getUTCDate()&&birth.sent[uid]!==day){try{await send(g,birth.channel,'Birthday',fill(birth.message||'Happy birthday {member}!',{member:'<@'+uid+'>'}));edit(id,gid,'birthdays',x=>{x.sent[uid]=day;});}catch{}}}
  for(const provider of ['youtube','twitch','kick'])if(get(id,gid,provider).enabled&&live(id,instance.client))await pollProvider(id,instance,g,provider).catch(()=>{});
 }
 return {
  status,
  start:id=>launchAction(id,()=>startInternal(id)),
  stop:id=>launchAction(id,()=>stopInternal(id)),
  async rotate(id,owner,token,privileged){return launchAction(id,async()=>{await stopInternal(id);if(!store.owned(owner,id))err('Bot not found.');store.replaceToken(id,owner,token,privileged);});},
  async remove(id,owner){if(!store.owned(owner,id))err('Bot not found.');deleting.add(id);try{await launchAction(id,async()=>{await stopInternal(id);store.delete(id,owner);statuses.delete(id);});}finally{deleting.delete(id);}},
  async sync(id,guildId){return launchAction(id,async()=>{const {instance,guild}=onlineGuild(id,guildId);return register(id,instance,guild);});},
  config(id,guild,key){if(!Object.hasOwn(byKey,key))err('Unknown module.');return get(id,guild,key);},
  guildModules(id,guildId){onlineGuild(id,guildId);return {modules:moduleOverview(store.state(id,guildId)),sync:syncView(id,guildId)};},
  setEnabled(id,guild,key,on){return changeModule(id,guild,key,on);},
  setSelection(id,guild,key,on,commands){return changeModule(id,guild,key,on,commands);},
  async restore(){for(const b of store.activeBots())try{await launchAction(b.id,()=>startInternal(b.id));}catch{}},
  async shutdown(){for(const id of [...running.keys()])await launchAction(id,()=>stopInternal(id,true));}
 };
}
