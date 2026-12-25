import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {randomBytes} from 'node:crypto';
import {createStore} from '../src/store.js';
import {makeEngine} from '../src/engine.js';
import {readPlan,writeModule,allowedCommand,deployedCount,reconcileGuild} from '../src/command-plan.js';
import {commandPayload,modules} from '../src/registry.js';
const flatten=p=>p.flatMap(x=>x.options.map(o=>x.name+' '+o.name));
function guild(id,initial=[]){
 const g={id,name:'Test guild '+id,available:true,memberCount:10,createdTimestamp:1600000000000,calls:[],fail:false,current:structuredClone(initial)};
 g.members={fetch:async()=>({joinedTimestamp:1650000000000})};
 g.commands={fetch:async()=>new Map(g.current.map(x=>[x.name,x])),set:async payload=>{g.calls.push(structuredClone(payload));if(g.fail)throw Error('Mock Discord unavailable');g.current=structuredClone(payload);return new Map(g.current.map(x=>[x.name,x]));}};
 return g;
}
class MockClient extends EventEmitter{
 constructor(guilds){super();this.guilds={cache:new Map(guilds.map(g=>[g.id,g]))};this.user={id:'bot',username:'Example bot'};this.ws={ping:23};this.ready=false;this.application={commands:{set:()=>{throw Error('Global registration must never be used');}}};}
 isReady(){return this.ready;}
 async login(){this.ready=true;this.emit('clientReady',this);return 'mock';}
 async destroy(){this.ready=false;}
}
function setup(guilds){
 const db=createStore(':memory:',randomBytes(32).toString('hex'));db.account('owner','Owner');const id=db.createBot('owner','app','Bot','mock-token',false);const clients=[];
 const engine=makeEngine(db,{clientFactory:()=>{const c=new MockClient(guilds);clients.push(c);return c;}});
 return {db,id,engine,clients};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
async function interaction(client,g,key,name,{global=false}={}){
 const messages=[];let deferred=false;
 const i={inGuild:()=>true,isChatInputCommand:()=>true,commandGuildId:global?null:g.id,commandName:key,guild:g,user:{id:'member',username:'Member',createdTimestamp:1600000000000},client,options:{getSubcommand:()=>name,getUser:()=>null},reply:async m=>messages.push(m),deferReply:async()=>{deferred=true;},editReply:async m=>messages.push(m)};
 client.emit('interactionCreate',i);await flush();await flush();return {messages,deferred};
}
test('legacy settings never deploy commands and full catalog is strictly opt-in',()=>{
 const state={automod:{enabled:true,words:['a']}};assert.equal(deployedCount(readPlan(state)),0);assert.deepEqual(commandPayload(readPlan(state)),[]);
 writeModule(state,'moderation',true,['ban','kick']);writeModule(state,'info',false,['ping']);
 assert.deepEqual(flatten(commandPayload(readPlan(state))),['moderation ban','moderation kick']);
 assert.equal(allowedCommand(state,'moderation','ban'),true);assert.equal(allowedCommand(state,'moderation','mute'),false);assert.equal(allowedCommand(state,'info','ping'),false);
 writeModule(state,'moderation',false,['ban','kick']);assert.deepEqual(commandPayload(readPlan(state)),[]);assert.deepEqual(readPlan(state).moderation.commands,['ban','kick']);
 assert.throws(()=>writeModule(state,'__proto__',true,[]));assert.throws(()=>writeModule(state,'info',true,['ban']));assert.throws(()=>writeModule(state,'info',true,['ping','ping']));assert.throws(()=>writeModule(state,'info','true',['ping']));
});
test('guild reconciliation removes root and subcommands, including old full registrations, without needless overwrites',async()=>{
 const full=Object.fromEntries(modules.map(m=>[m.key,{enabled:true,commands:m.commands.map(c=>c.name)}]));const g=guild('g',commandPayload(full));
 const state={};assert.equal((await reconcileGuild(g,readPlan(state))).count,0);assert.deepEqual(g.current,[]);assert.equal(g.calls.length,1);
 await reconcileGuild(g,readPlan(state));assert.equal(g.calls.length,1);
 writeModule(state,'info',true,['help','ping']);await reconcileGuild(g,readPlan(state));assert.deepEqual(flatten(g.current),['info help','info ping']);
 await reconcileGuild(g,readPlan(state));assert.equal(g.calls.length,2);
 writeModule(state,'info',true,['ping']);await reconcileGuild(g,readPlan(state));assert.deepEqual(flatten(g.current),['info ping']);
 writeModule(state,'info',false,['ping']);await reconcileGuild(g,readPlan(state));assert.deepEqual(g.current,[]);
});
test('mock running worker: clean startup, guild isolation, selective deploy, disable, restart, new guild, stale interaction denial',async()=>{
 const allInfo=commandPayload({info:{enabled:true,commands:['ping','help','botinfo','userinfo','serverinfo']}});
 const a=guild('a',allInfo),b=guild('b',allInfo);const {db,id,engine,clients}=setup([a,b]);
 try{
  await engine.start(id);await engine.sync(id,'a');assert.deepEqual(a.current,[]);assert.deepEqual(b.current,[]);
  assert.equal(engine.guildModules(id,'a').sync.count,0);assert.equal(engine.guildModules(id,'a').modules.length,20);
  await engine.setEnabled(id,'a','moderation',true);assert.deepEqual(a.current,[]);
  assert.equal((await engine.setSelection(id,'a','moderation',true,['kick','warn'])).synced,true);
  await engine.setSelection(id,'a','info',true,['ping','help']);await engine.setSelection(id,'b','info',true,['serverinfo']);
  assert.deepEqual(flatten(a.current),['moderation kick','moderation warn','info help','info ping']);assert.deepEqual(flatten(b.current),['info serverinfo']);
  const ping=await interaction(clients[0],a,'info','ping');assert.ok(ping.deferred);assert.match(ping.messages[0].embeds[0].description,/23 ms/);
  const help=await interaction(clients[0],a,'info','help');assert.match(help.messages[0].embeds[0].description,/help, ping/);
  await engine.setSelection(id,'a','info',true,['help','ping','botinfo','serverinfo','userinfo']);
  const botinfo=await interaction(clients[0],a,'info','botinfo');assert.match(botinfo.messages[0].embeds[0].description,/Example bot/);
  const serverinfo=await interaction(clients[0],a,'info','serverinfo');assert.match(serverinfo.messages[0].embeds[0].description,/Test guild a/);
  const userinfo=await interaction(clients[0],a,'info','userinfo');assert.match(userinfo.messages[0].embeds[0].description,/Joined server/);
  const global=await interaction(clients[0],a,'info','ping',{global:true});assert.match(global.messages[0].embeds[0].title,/not enabled/);
  await engine.setSelection(id,'a','info',true,['help']);assert.deepEqual(flatten(a.current),['moderation kick','moderation warn','info help']);
  const stale=await interaction(clients[0],a,'info','ping');assert.equal(stale.deferred,false);assert.match(stale.messages[0].embeds[0].title,/not enabled/);
  await engine.setEnabled(id,'a','moderation',false);assert.deepEqual(flatten(a.current),['info help']);assert.deepEqual(readPlan(db.state(id,'a')).moderation.commands,['kick','warn']);
  await engine.stop(id);await engine.start(id);await engine.sync(id,'a');assert.deepEqual(flatten(a.current),['info help']);assert.deepEqual(flatten(b.current),['info serverinfo']);
  await engine.setEnabled(id,'a','moderation',true);assert.deepEqual(flatten(a.current),['moderation kick','moderation warn','info help']);
  const c=guild('c',allInfo);clients.at(-1).guilds.cache.set('c',c);clients.at(-1).emit('guildCreate',c);await engine.sync(id,'c');assert.deepEqual(c.current,[]);
  await assert.rejects(engine.setSelection(id,'other','info',true,['ping']));
 }finally{await engine.shutdown();db.close();}
});
test('failed Discord synchronization retains safe desired plan; retry clears stale commands',async()=>{
 const g=guild('g');const {db,id,engine,clients}=setup([g]);
 try{
  await engine.start(id);await engine.sync(id,'g');await engine.setSelection(id,'g','info',true,['ping']);
  g.fail=true;const result=await engine.setEnabled(id,'g','info',false);assert.equal(result.synced,false);assert.equal(result.desired,0);assert.equal(result.count,1);assert.ok(result.error);assert.deepEqual(flatten(g.current),['info ping']);
  const stale=await interaction(clients[0],g,'info','ping');assert.match(stale.messages[0].embeds[0].title,/not enabled/);
  g.fail=false;const retried=await engine.sync(id,'g');assert.equal(retried.synced,true);assert.equal(retried.count,0);assert.deepEqual(g.current,[]);
 }finally{await engine.shutdown();db.close();}
});
