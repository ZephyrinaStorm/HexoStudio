import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createStore} from '../src/store.js';
import {modules,count,commandPayload,permitted} from '../src/registry.js';
import {verifyApp,equal,cookies} from '../src/auth.js';
import {validateSite,siteHtml,cleanDomain,safeUrl} from '../src/sites.js';
import {makeEngine,embed} from '../src/engine.js';
import {validateCreator} from '../src/providers.js';
import {PermissionFlagsBits,PermissionsBitField} from 'discord.js';
const make=()=>createStore(':memory:',randomBytes(32).toString('hex'));
test('exactly 20 guild command groups and 205 unique slash subcommands',()=>{
 assert.equal(modules.length,20);assert.equal(count,205);
 assert.deepEqual(commandPayload(),[]);const all=Object.fromEntries(modules.map(m=>[m.key,{enabled:true,commands:m.commands.map(c=>c.name)}]));
 const payload=commandPayload(all);assert.equal(payload.length,20);assert.equal(payload.reduce((n,x)=>n+x.options.length,0),205);
 for(const m of payload){assert.ok(m.options.length<=25);assert.equal(new Set(m.options.map(o=>o.name)).size,m.options.length);for(const s of m.options){assert.equal(s.type,1);assert.ok(s.description.length<=100);}}
});
test('moderation command permissions are checked on subcommand',()=>{const ban=modules[0].commands[0];assert.equal(permitted({memberPermissions:new PermissionsBitField(0n)},ban),false);assert.equal(permitted({memberPermissions:new PermissionsBitField(PermissionFlagsBits.BanMembers)},ban),true);});
test('credentials encrypted and unique application; tenant isolation and cascade',async()=>{
 const db=make();db.account('a','A');db.account('b','B');const one=db.createBot('a','app1','One','tokenOne',true),two=db.createBot('b','app2','Two','tokenTwo',false);
 assert.equal(db.owned('b',one),undefined);assert.equal(db.list('a').length,1);assert.equal(db.token(one),'tokenOne');assert.throws(()=>db.createBot('b','app1','Duplicate','token',false));
 db.credential(one,'youtube',{apiKey:'secret'});assert.deepEqual(db.getCredential(one,'youtube'),{apiKey:'secret'});db.mutate(one,'g',s=>s.foo=1);db.mutate(two,'g',s=>s.foo=2);
 db.saveSite(one,'one',{published:true,title:'One'});db.claimDomain(one,'one.example.org');assert.ok(db.domain(one));
 const engine=makeEngine(db);await assert.rejects(engine.remove(one,'b'));await engine.remove(one,'a');
 assert.equal(db.token(one),null);assert.equal(db.site(one),null);assert.equal(db.domain(one),undefined);assert.equal(db.getCredential(one,'youtube'),null);assert.deepEqual(db.state(one,'g'),{});assert.throws(()=>db.mutate(one,'g',s=>s.foo=3));assert.equal(db.state(two,'g').foo,2);assert.equal(db.token(two),'tokenTwo');
 db.deleteAccount('b');assert.equal(db.exists(two),false);db.close();
});
test('domain claim uniqueness, challenge and removal',()=>{const db=make();db.account('a','A');db.account('b','B');const a=db.createBot('a','1','A','token',0),b=db.createBot('b','2','B','token',0);db.saveSite(a,'site-a',{});db.saveSite(b,'site-b',{});const d=db.claimDomain(a,'a.example.org');assert.throws(()=>db.claimDomain(b,d.host));db.verifyDomain(a,d.host,'wrong',true);assert.equal(db.domain(a).verified,0);db.verifyDomain(a,d.host,d.challenge,true);assert.equal(db.domainForHost(d.host).verified,1);db.removeSite(a);assert.equal(db.domainForHost(d.host),undefined);db.close();});
test('owner validation is fail closed for individual and team applications',()=>{const id='123456789012345678';assert.equal(verifyApp({id,owner:{id:'a'}},'a').id,id);assert.throws(()=>verifyApp({id,owner:{id:'a'}},'b'));assert.throws(()=>verifyApp({id},'a'));assert.throws(()=>verifyApp({id,owner:{id:'a'},team:{owner_user_id:'b'}},'a'));assert.equal(verifyApp({id,team:{owner_user_id:'a'}},'a').id,id);assert.ok(equal('abc','abc'));assert.ok(!equal('',''));assert.ok(!equal('abc','abd'));assert.deepEqual(cookies('a=abc; b=def'),{a:'abc',b:'def'});});
test('website escaping, HTTPS only, no injected platform image',()=>{const s=validateSite({slug:'my-site',title:'<script>bad</script>',headline:'"><img src=x>',description:'<svg onload=x>',image:'https://example.org/image.png',assets:[{name:'<b>asset</b>',url:'https://example.org/pic.png',alt:'"><script>'}]});const html=siteHtml(s);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<svg'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('https://example.org/image.png'));assert.ok(!html.includes('Hexo'));assert.throws(()=>validateSite({slug:'my-site',image:'javascript:alert(1)'}));assert.equal(safeUrl('https://user:password@example.org/'),'');assert.equal(cleanDomain('My.Site.com','studio.site.com'),'my.site.com');assert.throws(()=>cleanDomain('https://bad.site','studio.site.com'));assert.throws(()=>cleanDomain('foo.studio.site.com','studio.site.com'));assert.throws(()=>cleanDomain('127.0.0.1','studio.site.com'));});
test('provider identifiers validated and embeds do not ping',()=>{assert.equal(validateCreator('twitch','MyChannel'),'mychannel');assert.throws(()=>validateCreator('kick','https://evil.example'));assert.throws(()=>validateCreator('youtube','https://youtube.com'));const x=embed('Test','@everyone');assert.equal(x.embeds[0].description,'@everyone');assert.deepEqual(x.allowedMentions.parse,[]);});
test('alert providers use official fixed endpoints and per-bot API credentials',async()=>{
 const {fetchActivity}=await import('../src/providers.js');const real=globalThis.fetch;const calls=[];
 globalThis.fetch=async(url,opts={})=>{const u=new URL(url);calls.push([u,opts]);
 let data;
 if(u.hostname==='www.googleapis.com'&&u.pathname.endsWith('/channels'))data={items:[{contentDetails:{relatedPlaylists:{uploads:'UPLOADS'}}}]};
 else if(u.hostname==='www.googleapis.com')data={items:[{snippet:{title:'Video',resourceId:{videoId:'abc'}}}]};
 else if(u.hostname==='id.kick.com'||u.hostname==='id.twitch.tv')data={access_token:'mock-provider-access-token'};
 else if(u.hostname==='api.kick.com')data={data:[{id:'kick-live',broadcaster_user:{id:123},channel:{slug:'creator'},title:'Kick stream'}]};
 else if(u.hostname==='api.twitch.tv')data={data:[{id:'tw-live',user_login:'creator',title:'Twitch stream'}]};
 else throw Error('Unexpected endpoint');
 return {ok:true,json:async()=>data};};
 try{
 const y=await fetchActivity('youtube',{apiKey:'owner-key'},['UCabcdefghijklmnopqrstuv']);assert.equal(y[0].id,'abc');assert.equal(calls[0][0].searchParams.get('key'),'owner-key');
 const t=await fetchActivity('twitch',{clientId:'a',clientSecret:'b'},['creator']);assert.equal(t[0].id,'tw-live');
 const k=await fetchActivity('kick',{clientId:'c',clientSecret:'d'},['123']);assert.equal(k[0].url,'https://kick.com/creator');assert.ok(calls.some(([u])=>u.pathname==='/public/v1/users/livestreams'));
 }finally{globalThis.fetch=real;}
});
