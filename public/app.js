'use strict';
const $=s=>document.querySelector(s), content=$('#content'), notice=$('#notice'), select=$('#bot-select'), dialog=$('#create-dialog');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={me:null,bots:[],modules:[],count:0,selected:'',bot:null,view:'overview',guild:'',moduleState:[],sync:null,planLoaded:false,commandModule:'moderation',draft:null,query:'',assets:[]};
const glyph={moderation:'◈',giveaways:'◇',automod:'▣',autoroles:'♙',reactionroles:'✦',leveling:'▥',polls:'☷',tempvc:'◉',invites:'↗',welcomer:'✋',qotd:'?',birthdays:'✧',starboard:'★',counting:'#',economy:'◌',tickets:'▤',youtube:'▶',twitch:'▣',kick:'▰',info:'ⓘ'};
let generation=0;
const api=async(path,method='GET',body)=>{
 const headers={};if(method!=='GET'){headers['Content-Type']='application/json';headers['X-CSRF-Token']=state.me?.csrf||'';}
 const response=await fetch('/api'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 if(response.status===401){location.href='/';throw Error('Sign in again.');}
 const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed.');return data;
};
function show(message,error=false){notice.hidden=false;notice.className='notice'+(error?' error':'');notice.textContent=message;}
function clear(){notice.hidden=true;}
function path(s=''){if(!state.selected)throw Error('Select a bot first.');return '/bots/'+encodeURIComponent(state.selected)+s;}
const button=(label,action,cls='secondary',extra='')=>`<button type="button" class="button ${cls}" data-action="${action}" ${extra}>${esc(label)}</button>`;
const field=(label,name,value='',type='text',placeholder='')=>`<label>${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
const area=(label,name,value='')=>`<label class="full">${esc(label)}<textarea name="${name}">${esc(value)}</textarea></label>`;
const card=(heading,body)=>`<section class="card"><h2>${esc(heading)}</h2>${body}</section>`;
const empty=(text='Connect a bot to begin.')=>`<div class="empty"><h2>No bot selected</h2><p>${esc(text)}</p>${button('Connect a bot','new','primary')}</div>`;
function selectedGuild(){return state.bot?.status.guilds.find(g=>g.id===state.guild);}
function guildBox(){return state.bot?.status.guilds.length?`<label class="guild-select">Discord server<select id="guild-select">${state.bot.status.guilds.map(g=>`<option value="${esc(g.id)}" ${state.guild===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>`:'<p>Start your bot and invite it into a Discord server to manage modules.</p>';}
async function refresh(){
 const version=++generation;const bots=await api('/bots');if(version!==generation)return;state.bots=bots;
 if(!bots.some(b=>b.id===state.selected))state.selected=bots[0]?.id||'';
 select.innerHTML='<option value="">Choose a bot</option>'+bots.map(b=>`<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');select.value=state.selected;
 const bot=state.selected?await api(path()):null;if(version!==generation)return;state.bot=bot;
 if(!bot?.status.guilds.some(g=>g.id===state.guild))state.guild=bot?.status.guilds[0]?.id||'';
 state.moduleState=[];state.sync=null;state.planLoaded=false;state.draft=null;if(state.guild&&['overview','modules','commands'].includes(state.view)){try{const values=await api(path('/guilds/'+state.guild+'/modules'));if(version!==generation)return;state.moduleState=values.modules;state.sync=values.sync;state.planLoaded=true;}catch(e){if(version===generation)show(e.message,true);}}
 if(version===generation)render();
}
function render(){
 const titles={overview:'Overview',modules:'Modules',commands:'Slash commands',website:'Website builder',credentials:'API credentials',settings:'Settings'};
 $('#page-title').textContent=titles[state.view];document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view));
 switch(state.view){
 case 'overview':renderOverview();break;case 'modules':renderModules();break;case 'commands':renderCommands();break;case 'website':renderWebsite();break;case 'credentials':renderCredentials();break;case 'settings':renderSettings();break;
 }
}
function renderOverview(){
 const b=state.bot;
 const bots=state.bots.map(bot=>`<div class="bot-item"><div class="bot-icon">◈</div><div><strong>${esc(bot.name)}</strong><div class="small muted">${esc(bot.app)}</div></div><span class="pill ${bot.status.state==='online'?'online':''}">${esc(bot.status.state)}</span><div class="spacer-flex"></div>${button('Manage','select','secondary','data-id="'+esc(bot.id)+'"')}</div>`).join('');
 content.innerHTML=`<div class="card"><div class="row between"><div><h2>Welcome, ${esc(state.me.user.name)}.</h2><p>Manage your own Discord applications and community websites.</p></div>${button('+ Connect a bot','new','primary')}</div></div><div class="stat-grid"><div class="stat"><span class="muted">Connected bots</span><strong>${state.bots.length}</strong></div><div class="stat"><span class="muted">Available modules</span><strong>${state.modules.length}</strong></div><div class="stat"><span class="muted">Available subcommands</span><strong>${state.count}</strong></div></div><div class="grid">${card('Your bots',bots||'<p>No connected bots yet.</p>')}${b?card(b.name,`<div class="row"><span class="pill ${b.status.state==='online'?'online':''}">${esc(b.status.state)}</span><span class="muted">${b.status.guilds.length} servers</span></div><p>Start your bot, invite it to your server, and refresh to see live guilds.</p><div class="actions">${button('Start','start','primary')}${button('Stop','stop')}${button('Invite to Discord','invite')}</div>${b.status.registrationErrors?'<p class="warning">Some guild registrations failed. Check Discord permissions and sync manually.</p>':''}<hr class="divider">${guildBox()}${state.guild?'<div class="spaced">'+syncPanel()+'</div>':''}`):card('Get started','<p>Use a dedicated bot that you own. Enable required Discord intents and install it into your guild.</p>')}</div>`;
}
function syncPanel(){
 if(!state.guild||!state.planLoaded)return '<p class="small muted">Connect the bot and load a server to configure commands.</p>';
 const s=state.sync||{};return `<div class="row between command-sync"><div><strong>${s.desired??0} selected for deployment</strong><div class="small muted">${s.synced?'Discord synchronized • '+(s.count??0)+' registered subcommands':s.error?esc(s.error):'Awaiting synchronization'}${!s.synced&&s.count!==null&&s.count!==undefined?' • Last confirmed: '+s.count:''}</div></div>${button('Sync guild commands','sync','secondary')}</div>`;
}
function savedModule(key){return state.moduleState.find(x=>x.key===key)||{key,enabled:false,commands:[],active:0};}
function renderModules(){
 content.innerHTML=`<div class="section-top"><div><h2>${state.modules.length} community modules</h2><p>Nothing is deployed by default. Choose commands for each server, then enable the modules you want.</p></div>${guildBox()}</div>${state.guild?'<div class="card spaced">'+syncPanel()+'</div>':''}<div class="module-grid">${state.modules.map(m=>{const p=savedModule(m.key),enabled=p.enabled;return `<article class="card module-card"><div class="row between"><span class="tile-icon">${glyph[m.key]||'◈'}</span><span class="pill ${enabled?'online':''}">${enabled?'Enabled':'Disabled'}</span></div><h3>${esc(m.label)}</h3><p>${esc(m.summary)}</p><div class="small muted">${p.commands.length}/${m.commands.length} selected · ${p.active} deployed by plan</div><div class="row between">${button(enabled?'Disable module':'Enable module','module',enabled?'secondary':'primary','data-key="'+m.key+'" data-enabled="'+(!enabled)+'" '+(state.planLoaded?'':'disabled'))}${button('Choose commands','module-commands','secondary','data-key="'+m.key+'"')}</div></article>`;}).join('')}</div>`;
}
function commandDraft(){
 if(!state.draft||state.draft.key!==state.commandModule){const p=savedModule(state.commandModule);state.draft={key:state.commandModule,enabled:p.enabled,commands:new Set(p.commands)};}
 return state.draft;
}
function renderCommands(){
 const m=state.modules.find(m=>m.key===state.commandModule)||state.modules[0];if(!m){content.innerHTML='<p>No modules loaded.</p>';return;}
 state.commandModule=m.key;const d=commandDraft(),q=state.query.toLowerCase();
 const filtered=m.commands.filter(c=>('/'+m.key+' '+c.name+' '+c.description+' '+m.label).toLowerCase().includes(q));
 const saved=savedModule(m.key),dirty=d.enabled!==saved.enabled||d.commands.size!==saved.commands.length||[...d.commands].some(c=>!saved.commands.includes(c));
 const locked=!state.planLoaded;
 content.innerHTML=`<div class="section-top"><div><h2>Choose guild slash commands</h2><p>${state.count} available commands across ${state.modules.length} modules. Only the commands you choose are registered.</p></div>${guildBox()}</div>${state.guild?'<div class="card spaced">'+syncPanel()+'</div>':''}<section class="card spaced"><div class="row between command-controls"><label>Module<select id="command-module">${state.modules.map(x=>`<option value="${esc(x.key)}" ${x.key===m.key?'selected':''}>${esc(x.label)} (${savedModule(x.key).commands.length}/${x.commands.length})</option>`).join('')}</select></label><label>Search this module<input type="search" id="command-search" placeholder="Search commands…" value="${esc(state.query)}"></label></div><div class="row between spaced"><div><h3>${esc(m.label)}</h3><p class="small muted">${d.commands.size} of ${m.commands.length} selected · ${d.enabled?d.commands.size:0} will be registered</p></div><label class="check"><input type="checkbox" id="command-enable" ${d.enabled?'checked':''} ${locked?'disabled':''}> Enable this module</label></div><div class="row spaced">${button('Select all','commands-all','secondary',locked?'disabled':'')}${button('Clear all','commands-clear','secondary',locked?'disabled':'')}${button('Save & synchronize','commands-save','primary',locked||!dirty?'disabled':'')}${button('Discard changes','commands-discard','secondary',!dirty?'disabled':'')}</div>${!state.planLoaded?'<p class="warning spaced">Start the bot and select a server to edit this catalog.</p>':!d.enabled?'<p class="small muted spaced">Module disabled. Selections are saved, but will not be deployed until you enable the module.</p>':''}<div class="command-list spaced">${filtered.map(c=>`<div class="command-row selectable-command"><label class="check command-choice"><input type="checkbox" data-command="${esc(c.name)}" ${d.commands.has(c.name)?'checked':''} ${locked?'disabled':''}><span><code>/${esc(m.key)} ${esc(c.name)}</code><span class="small muted command-options">${c.options.map(o=>esc(o.name)+(o.required?'':' (optional)')).join(' · ')}</span></span></label><small>${esc(c.description)}${c.permission?' • '+esc(c.permission):''}</small><span class="pill ${d.commands.has(c.name)&&d.enabled?'online':''}">${d.commands.has(c.name)?(d.enabled?'Selected':'Saved selection'):'Not selected'}</span></div>`).join('')||'<p class="muted">No matching commands.</p>'}</div></section>`;
}
function renderWebsite(){
 if(!state.bot){content.innerHTML=empty();return;}
 const s=state.bot.site||{},d=state.bot.domain;
 state.assets=structuredClone(s.assets||[]);
 content.innerHTML=`<div class="section-top"><div><h2>Your community website</h2><p>Choose your own images and logo. Nothing from Hexo branding is injected into your published site.</p></div>${s.published?`<a class="button primary" href="/sites/${esc(s.slug)}" target="_blank" rel="noopener">Open published website ↗</a>`:''}</div><div class="grid spaced"><section class="card"><h2>Website editor</h2><form id="site-form" class="stack"><div class="form-grid">${field('Website slug','slug',s.slug||'','text','your-community')}${field('Site title','title',s.title||'')}${field('Headline','headline',s.headline||'Welcome')}${field('Button label','button',s.button||'Learn more')}${area('Hero description','description',s.description)}${area('About your community','about',s.about)}${field('Logo HTTPS URL','logo',s.logo||'','url')}${field('Hero image HTTPS URL','image',s.image||'','url')}${field('Button destination URL','link',s.link||'','url')}</div><div class="form-grid color-row">${field('Accent color','accent',s.accent||'#7ee6ca','color')}${field('Background','background',s.background||'#0b1021','color')}${field('Text color','foreground',s.foreground||'#f4f6ff','color')}</div><hr class="divider"><div class="row between"><h3>Asset import</h3>${button('+ Add image URL','asset-add')}</div><p class="small">Use HTTPS image URLs you own or have permission to display. Images are loaded from your source, not uploaded to Studio.</p><div id="assets" class="asset-list"></div><label class="check"><input name="published" type="checkbox" ${s.published?'checked':''}> Publish publicly after saving</label><button class="button primary" type="submit">Save website & preview</button></form></section><div class="stack"><section class="card"><h2>Website preview</h2>${s.slug?`<iframe class="preview-frame" title="Website preview" sandbox="" src="/api/bots/${esc(state.selected)}/preview"></iframe>`:'<div class="empty">Save your first draft to preview it here.</div>'}<p class="small">Preview is private until you publish.</p></section><section class="card"><h2>Custom domain</h2><p>Verify DNS ownership and ask the host to route your domain with HTTPS.</p><form id="domain-form" class="stack">${field('Custom hostname','host',d?.host||'','text','community.example.com')}<button class="button secondary">Claim domain</button></form>${d?`<hr class="divider"><div class="row"><span class="pill ${d.verified?'online':''}">${d.verified?'TXT verified':'Pending verification'}</span></div><p>TXT record name</p><div class="code">_hexo-verify.${esc(d.host)}</div><p>TXT record value</p><div class="code">hexo-studio=${esc(d.challenge)}</div><p>CNAME target (or hosting-provider DNS instructions)</p><div class="code">${esc(state.me.domainTarget)}</div><div class="actions">${button('Verify TXT','domain-verify','primary')}${button('Remove domain','domain-remove','danger')}</div>`:''}</section></div></div>`;
 renderAssets();
}
function readAssets(){return Array.from(document.querySelectorAll('.asset')).map(row=>({name:row.querySelector('[name=assetName]').value,url:row.querySelector('[name=assetUrl]').value,alt:row.querySelector('[name=assetAlt]').value}));}
function renderAssets(){const node=$('#assets');if(!node)return;node.innerHTML=state.assets.map((a,j)=>`<div class="asset">${field('Name','assetName',a.name)}${field('HTTPS image URL','assetUrl',a.url,'url')}${field('Alt text','assetAlt',a.alt)}${button('Remove','asset-remove','secondary','data-index="'+j+'"')}</div>`).join('')||'<p class="small">No gallery images added.</p>';}
function renderCredentials(){
 if(!state.bot){content.innerHTML=empty();return;}
 const providers=[['youtube','YouTube','API key','apiKey'],['twitch','Twitch','Client ID','clientId','Client secret','clientSecret'],['kick','Kick','Client ID','clientId','Client secret','clientSecret']];
 content.innerHTML=`<div class="section-heading"><h2>Bring your own API credentials</h2><p>Credentials are stored encrypted for the selected bot only and never displayed again. No shared Hexo provider keys.</p></div><div class="module-grid">${providers.map(([key,label,l1,f1,l2,f2])=>`<section class="card"><div class="row between"><h3>${label}</h3><span class="pill ${state.bot.providers.includes(key)?'online':''}">${state.bot.providers.includes(key)?'Configured':'Not configured'}</span></div><form class="stack credential-form" data-provider="${key}">${field(l1,f1,'','password')}${f2?field(l2,f2,'','password'):''}<button class="button primary" type="submit">Save credentials</button>${button('Remove credentials','credential-remove','danger','data-provider="'+key+'"')}</form></section>`).join('')}</div>`;
}
function renderSettings(){
 const b=state.bot;content.innerHTML=`<div class="stack">${b?card('Bot settings',`<p>Application ID: <code>${esc(b.app)}</code></p><p>Rotate the token or change privileged intents. This stops the worker; start it again afterwards.</p><form id="rotate-form" class="stack">${field('Replacement bot token','token','','password')}<label class="check"><input type="checkbox" name="privileged" ${b.privileged?'checked':''}> Member and Message Content intents</label><button class="button secondary">Verify & replace token</button></form>`):''}${b?card('Delete this bot',`<p>Stops the worker and permanently removes stored credentials, module data, website, and domain claim. Existing Discord messages and commands are not removed.</p>${button('Delete bot & data','delete','danger')}${button('Delete only website','site-remove','danger')}`):''}${card('Account & privacy',`<p>Signed in as ${esc(state.me.user.name)}. Deleting your account also removes every bot and website connected to it.</p>${button('Delete account','account-delete','danger')}`)}${card('OAuth callback',`<div class="code">${esc(state.me.callback)}</div><p>The host must register this exact redirect URL in the Discord Developer Portal.</p>`)}</div>`;
}
function syncNotice(result){show(result.synced?'Selection saved. Discord synchronized ('+result.count+' subcommands).'+(result.warning?' '+result.warning:''):'Selection saved locally. '+(result.error||'Discord synchronization pending.')+' Removed commands are blocked by Studio while the menu updates.',!result.synced);}
function formData(form){return Object.fromEntries(new FormData(form));}
async function action(a,target){
 clear();
 switch(a){
 case 'new':dialog.showModal();return;
 case 'select':state.selected=target.dataset.id;state.guild='';await refresh();return;
 case 'start':show('Connecting to Discord…');await api(path('/start'),'POST',{});break;
 case 'stop':await api(path('/stop'),'POST',{});break;
 case 'sync':{if(!state.guild)throw Error('Choose a server.');if(!confirm('Synchronize only your selected commands in this server? Unselected guild commands for this application will be removed.'))return;const result=await api(path('/guilds/'+state.guild+'/sync'),'POST',{});await refresh();syncNotice(result);return;}
 case 'invite':{const params=new URLSearchParams({client_id:state.bot.app,scope:'bot applications.commands',integration_type:'0',permissions:'0'});window.open('https://discord.com/oauth2/authorize?'+params,'_blank','noopener,noreferrer');show('Invite requests no administrator permissions. Grant only the feature permissions needed in your server.');return;}
 case 'module':{const result=await api(path('/guilds/'+state.guild+'/modules/'+target.dataset.key),'POST',{enabled:target.dataset.enabled==='true'});await refresh();syncNotice(result);return;}
 case 'module-commands':state.commandModule=target.dataset.key;state.draft=null;state.query='';state.view='commands';render();return;
 case 'commands-all':{const d=commandDraft();d.commands=new Set(state.modules.find(m=>m.key===d.key).commands.map(c=>c.name));renderCommands();return;}
 case 'commands-clear':commandDraft().commands.clear();renderCommands();return;
 case 'commands-discard':state.draft=null;renderCommands();return;
 case 'commands-save':{const d=commandDraft();const result=await api(path('/guilds/'+state.guild+'/modules/'+d.key+'/commands'),'PUT',{enabled:d.enabled,commands:[...d.commands]});await refresh();syncNotice(result);return;}
 case 'asset-add':state.assets=readAssets();if(state.assets.length>=30)throw Error('Maximum 30 gallery images.');state.assets.push({name:'',url:'',alt:''});renderAssets();return;
 case 'asset-remove':state.assets=readAssets();state.assets.splice(Number(target.dataset.index),1);renderAssets();return;
 case 'domain-verify':{const r=await api(path('/domain/verify'),'POST',{});await refresh();show(r.verified?'DNS ownership verified. Configure host routing and TLS next.':'TXT record not found yet. Check DNS and retry.',!r.verified);return;}
 case 'domain-remove':await api(path('/domain'),'DELETE',{});break;
 case 'credential-remove':await api(path('/credentials/'+target.dataset.provider),'DELETE',{});break;
 case 'site-remove':if(!confirm('Delete the site and its domain claim?'))return;await api(path('/site'),'DELETE',{});break;
 case 'delete':{const c=prompt('Type DELETE to permanently delete this bot and its platform data.');if(c!=='DELETE')return;await api(path(),'DELETE',{confirm:c});state.selected='';break;}
 case 'account-delete':{const c=prompt('Type DELETE to remove your account and all your connected bots.');if(c!=='DELETE')return;await api('/account','DELETE',{confirm:c});location.href='/';return;}
 default:return;
 }
 await refresh();show('Updated successfully.');
}
document.addEventListener('click',async e=>{
 const t=e.target.closest('[data-action]');if(!t)return;t.disabled=true;try{await action(t.dataset.action,t);}catch(e){show(e.message,true);}finally{t.disabled=false;}
});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',async()=>{state.view=b.dataset.view;clear();try{await refresh();}catch(e){show(e.message,true);}}));
select.addEventListener('change',()=>{state.selected=select.value;state.guild='';refresh().catch(e=>show(e.message,true));});
$('#new-bot').addEventListener('click',()=>dialog.showModal());$('#close-dialog').addEventListener('click',()=>dialog.close());
$('#refresh').addEventListener('click',()=>refresh().then(()=>show('Workspace refreshed.')).catch(e=>show(e.message,true)));
$('#logout').addEventListener('click',()=>api('/logout','POST',{}).then(()=>location.href='/').catch(e=>show(e.message,true)));
content.addEventListener('change',e=>{
 const t=e.target;if(t.id==='guild-select'){state.guild=t.value;refresh().catch(e=>show(e.message,true));}
 else if(t.id==='command-module'){state.commandModule=t.value;state.query='';state.draft=null;renderCommands();}
 else if(t.id==='command-enable'){commandDraft().enabled=t.checked;renderCommands();}
 else if(t.matches('[data-command]')){const d=commandDraft();if(t.checked)d.commands.add(t.dataset.command);else d.commands.delete(t.dataset.command);renderCommands();}
});
content.addEventListener('input',e=>{if(e.target.id==='command-search'){const pos=e.target.selectionStart;state.query=e.target.value;renderCommands();$('#command-search').focus();try{$('#command-search').setSelectionRange(pos,pos);}catch{}}});
document.addEventListener('submit',async e=>{
 const form=e.target;if(!['create-form','site-form','domain-form','rotate-form'].includes(form.id)&&!form.classList.contains('credential-form'))return;e.preventDefault();const submit=form.querySelector('button[type=submit],button:not([type])');if(submit)submit.disabled=true;
 clear();try{
 const v=formData(form);
 if(form.id==='create-form'){const r=await api('/bots','POST',{token:v.token,privileged:!!v.privileged,confirm:!!v.confirm});form.reset();dialog.close();state.selected=r.id;state.view='overview';}
 else if(form.id==='site-form'){const assets=readAssets();await api(path('/site'),'PUT',{...v,assets,published:!!v.published});}
 else if(form.id==='domain-form')await api(path('/domain'),'POST',v);
 else if(form.id==='rotate-form'){await api(path('/token'),'POST',{token:v.token,privileged:!!v.privileged});form.reset();}
 else {await api(path('/credentials/'+form.dataset.provider),'PUT',v);form.reset();}
 await refresh();show('Saved successfully.');
 }catch(err){if(form.id==='create-form'){form.querySelector('[name=token]').value='';dialog.close();}else if(form.id==='rotate-form'||form.classList.contains('credential-form'))form.querySelectorAll('[type=password]').forEach(i=>i.value='');show(err.message,true);}
 finally{if(submit)submit.disabled=false;}
});
(async()=>{try{state.me=await api('/me');$('#account-name').textContent=state.me.user.name;const r=await api('/modules');state.modules=r.modules;state.count=r.count;await refresh();}catch(e){show(e.message,true);}})();
