import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
test('HTTP platform smoke test: health, landing, auth gate, OAuth state, unknown host',async()=>{
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const url='http://127.0.0.1:'+port,folder=mkdtempSync(join(tmpdir(),'hexo-test-'));
 const child=spawn(process.execPath,['src/server.js'],{env:{...process.env,PORT:String(port),PUBLIC_URL:url,DATA_DIR:folder,DISCORD_CLIENT_ID:'123456789012345678',DISCORD_CLIENT_SECRET:'test-only-secret',MASTER_KEY:randomBytes(32).toString('hex')},stdio:'pipe'});
 try{
  let health;
  for(let i=0;i<60;i++){try{health=await fetch(url+'/health');if(health.ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.equal(health?.status,200);assert.equal((await health.json()).service,'Hexo Studio');
  const landing=await fetch(url);assert.match(await landing.text(),/Build the bot/);assert.match(landing.headers.get('content-security-policy'),/script-src 'self'/);
  assert.equal((await fetch(url+'/api/me')).status,401);
  assert.equal((await fetch(url+'/api/bots',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
  assert.equal((await fetch(url+'/dashboard',{redirect:'manual'})).status,302);
  assert.equal((await fetch(url+'/auth/discord/callback?code=fake&state=wrong',{redirect:'manual'})).status,400);
  const oauth=await fetch(url+'/auth/discord',{redirect:'manual'});assert.equal(oauth.status,302);const redirect=new URL(oauth.headers.get('location'));assert.equal(redirect.hostname,'discord.com');assert.equal(redirect.searchParams.get('scope'),'identify');assert.equal(redirect.searchParams.get('redirect_uri'),url+'/auth/discord/callback');assert.ok(redirect.searchParams.get('state'));assert.match(oauth.headers.get('set-cookie'),/HttpOnly/i);
  assert.equal((await fetch(url+'/sites/no-such-website')).status,404);
 }finally{child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);setTimeout(()=>{child.kill('SIGKILL');resolve();},2000).unref();});rmSync(folder,{recursive:true,force:true});}
});
