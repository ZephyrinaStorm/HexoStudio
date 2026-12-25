import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,createCipheriv,createDecipheriv} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
export const uid=()=>randomUUID();
export const nonce=()=>randomBytes(32).toString('hex');
export function createStore(file,keyHex){
 if(!/^[a-f0-9]{64}$/i.test(keyHex||''))throw Error('MASTER_KEY must be exactly 64 hex characters.');
 const key=Buffer.from(keyHex,'hex');
 if(file!==':memory:')mkdirSync(dirname(file),{recursive:true,mode:0o700});
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS bots(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, app TEXT NOT NULL UNIQUE, name TEXT NOT NULL, secret TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0, privileged INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS states(bot TEXT REFERENCES bots(id) ON DELETE CASCADE, guild TEXT, data TEXT NOT NULL, PRIMARY KEY(bot,guild));
 CREATE TABLE IF NOT EXISTS credentials(bot TEXT REFERENCES bots(id) ON DELETE CASCADE, provider TEXT, secret TEXT NOT NULL, PRIMARY KEY(bot,provider));
 CREATE TABLE IF NOT EXISTS sites(bot TEXT PRIMARY KEY REFERENCES bots(id) ON DELETE CASCADE, slug TEXT NOT NULL UNIQUE, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS domains(host TEXT PRIMARY KEY, bot TEXT UNIQUE NOT NULL REFERENCES bots(id) ON DELETE CASCADE, challenge TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0);`);
 const run=(q,...p)=>db.prepare(q).run(...p),get=(q,...p)=>db.prepare(q).get(...p),all=(q,...p)=>db.prepare(q).all(...p);
 function encrypt(value,aad){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(aad));return [iv,c.update(JSON.stringify(value),'utf8'),c.final(),c.getAuthTag()].map(x=>x.toString('base64url')).join('.');}
 function decrypt(value,aad){const [iv,body,end,tag]=value.split('.').map(x=>Buffer.from(x,'base64url'));const d=createDecipheriv('aes-256-gcm',key,iv);d.setAAD(Buffer.from(aad));d.setAuthTag(tag);return JSON.parse(Buffer.concat([d.update(Buffer.concat([body,end])),d.final()]).toString());}
 const exists=id=>Boolean(get('SELECT id FROM bots WHERE id=?',id));
 const checkpoint=()=>{try{db.exec('PRAGMA wal_checkpoint(TRUNCATE)');}catch{}};
 return {
  account(id,name){run('INSERT INTO accounts(id,name) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name',id,name);},
  accountExists:id=>Boolean(get('SELECT id FROM accounts WHERE id=?',id)),
  list(owner){return all('SELECT id,app,name,active,privileged FROM bots WHERE owner=? ORDER BY name',owner);},
  owned(owner,id){return get('SELECT id,owner,app,name,active,privileged FROM bots WHERE owner=? AND id=?',owner,id);},
  bot(id){return get('SELECT id,owner,app,name,active,privileged FROM bots WHERE id=?',id);},
  activeBots(){return all('SELECT id,owner,app,name,active,privileged FROM bots WHERE active=1');},
  createBot(owner,app,name,token,privileged){const id=uid();run('INSERT INTO bots VALUES(?,?,?,?,?,0,?)',id,owner,app,name,encrypt(token,'bot:'+id+':'+owner),Number(privileged));return id;},
  token(id){const b=get('SELECT owner,secret FROM bots WHERE id=?',id);return b?decrypt(b.secret,'bot:'+id+':'+b.owner):null;},
  active(id,on){run('UPDATE bots SET active=? WHERE id=?',Number(on),id);},
  replaceToken(id,owner,token,privileged){run('UPDATE bots SET secret=?,privileged=? WHERE id=? AND owner=?',encrypt(token,'bot:'+id+':'+owner),Number(privileged),id,owner);},
  delete(id,owner){run('DELETE FROM bots WHERE id=? AND owner=?',id,owner);checkpoint();},
  deleteAccount(owner){run('DELETE FROM accounts WHERE id=?',owner);checkpoint();},
  exists,
  state(id,guild){const row=get('SELECT data FROM states WHERE bot=? AND guild=?',id,guild);return row?JSON.parse(row.data):{};},
  // All mutations are synchronous and cannot resurrect a deleted bot.
  mutate(id,guild,fn){if(!exists(id))throw Error('Bot no longer exists.');const row=get('SELECT data FROM states WHERE bot=? AND guild=?',id,guild);const data=row?JSON.parse(row.data):{};const result=fn(data);run('INSERT INTO states VALUES (?,?,?) ON CONFLICT(bot,guild) DO UPDATE SET data=excluded.data',id,guild,JSON.stringify(data));return result;},
  clearGuild(id,guild){run('DELETE FROM states WHERE bot=? AND guild=?',id,guild);checkpoint();},
  guilds(id){return all('SELECT guild FROM states WHERE bot=?',id).map(x=>x.guild);},
  credential(id,p,value){if(!exists(id))throw Error('Bot no longer exists.');if(value===null){run('DELETE FROM credentials WHERE bot=? AND provider=?',id,p);checkpoint();}else run('INSERT INTO credentials VALUES(?,?,?) ON CONFLICT(bot,provider) DO UPDATE SET secret=excluded.secret',id,p,encrypt(value,'api:'+id+':'+p));},
  getCredential(id,p){const r=get('SELECT secret FROM credentials WHERE bot=? AND provider=?',id,p);return r?decrypt(r.secret,'api:'+id+':'+p):null;},
  providers(id){return all('SELECT provider FROM credentials WHERE bot=?',id).map(x=>x.provider);},
  site(id){const r=get('SELECT slug,data FROM sites WHERE bot=?',id);return r?{slug:r.slug,...JSON.parse(r.data)}:null;},
  siteForSlug(slug){const r=get('SELECT slug,data FROM sites WHERE slug=?',slug);return r?{slug:r.slug,...JSON.parse(r.data)}:null;},
  saveSite(id,slug,data){if(!exists(id))throw Error('Bot no longer exists.');run('INSERT INTO sites VALUES(?,?,?) ON CONFLICT(bot) DO UPDATE SET slug=excluded.slug,data=excluded.data',id,slug,JSON.stringify(data));},
  removeSite(id){run('DELETE FROM domains WHERE bot=?',id);run('DELETE FROM sites WHERE bot=?',id);checkpoint();},
  domain(id){return get('SELECT host,challenge,verified FROM domains WHERE bot=?',id);},
  domainForHost(host){return get('SELECT host,bot,challenge,verified FROM domains WHERE host=?',host);},
  domains(){return all('SELECT host,bot,challenge,verified FROM domains');},
  claimDomain(id,host){if(!exists(id)||!get('SELECT bot FROM sites WHERE bot=?',id))throw Error('Create your website first.');const old=get('SELECT host,challenge,verified FROM domains WHERE bot=?',id);if(old?.host===host)return old;const challenge=nonce();db.exec('BEGIN');try{run('DELETE FROM domains WHERE bot=?',id);run('INSERT INTO domains VALUES(?,?,?,0)',host,id,challenge);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return {host,challenge,verified:0};},
  verifyDomain(id,host,challenge,ok){run('UPDATE domains SET verified=? WHERE bot=? AND host=? AND challenge=?',Number(ok),id,host,challenge);},
  removeDomain(id){run('DELETE FROM domains WHERE bot=?',id);checkpoint();},
  close(){db.close();}
 };
}
