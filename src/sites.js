import {isIP} from 'node:net';
import {domainToASCII} from 'node:url';
import {Resolver} from 'node:dns/promises';
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const safeUrl=x=>{if(!x)return '';try{const u=new URL(x);if(u.protocol!=='https:'||u.username||u.password||u.href.length>1500||isIP(u.hostname.replace(/^\[|\]$/g,''))||!u.hostname.includes('.')||/\.(local|localhost|internal|test|invalid)$/.test(u.hostname))return '';return u.href;}catch{return '';}};
const trim=(x,max)=>String(x??'').trim().slice(0,max);
const color=(x,fallback)=>/^#[0-9a-f]{6}$/i.test(x||'')?x:fallback;
export function validateSite(input){
 const slug=String(input.slug||'').toLowerCase();
 if(!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug))throw Error('Choose a 3–40 character slug using letters, numbers and hyphens.');
 let assets=Array.isArray(input.assets)?input.assets.slice(0,30).map(a=>({name:trim(a.name,80),url:safeUrl(a.url),alt:trim(a.alt,160)})):[];
 if(assets.some(a=>!a.url))throw Error('Asset URLs must use HTTPS.');
 const image=safeUrl(input.image),logo=safeUrl(input.logo);
 if((input.image&&!image)||(input.logo&&!logo))throw Error('Image and logo URLs must use HTTPS.');
 const link=safeUrl(input.link);if(input.link&&!link)throw Error('Button URLs must use HTTPS.');
 return {slug,title:trim(input.title,100)||'My community',headline:trim(input.headline,160)||'Welcome',description:trim(input.description,1000),about:trim(input.about,3000),image,logo,link,button:trim(input.button,50)||'Learn more',accent:color(input.accent,'#7ee6ca'),background:color(input.background,'#0b1021'),foreground:color(input.foreground,'#f4f6ff'),assets,published:input.published===true};
}
export function siteHtml(s){
 const gallery=s.assets.filter(a=>a.url).map(a=>`<figure><img src="${esc(a.url)}" alt="${esc(a.alt||a.name)}" loading="lazy" referrerpolicy="no-referrer"><figcaption>${esc(a.name)}</figcaption></figure>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${esc(s.title)}</title><style>*{box-sizing:border-box}body{margin:0;font:16px/1.7 system-ui,sans-serif;background:${s.background};color:${s.foreground}}header,main,footer{max-width:1100px;margin:auto;padding:28px}header{display:flex;align-items:center;gap:14px;border-bottom:1px solid #ffffff22}header img{width:48px;height:48px;object-fit:contain;border-radius:12px}h1{font-size:clamp(42px,7vw,86px);line-height:1.04;letter-spacing:-.05em;margin:30px 0}h2{font-size:30px}p{white-space:pre-wrap;overflow-wrap:anywhere}.hero{padding:48px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:42px;align-items:center}.hero img{width:100%;max-height:470px;object-fit:cover;border-radius:22px}.button{display:inline-block;padding:14px 24px;background:${s.accent};color:#101722;border-radius:12px;text-decoration:none;font-weight:700}.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}figure{margin:0}figure img{width:100%;height:180px;object-fit:cover;border-radius:12px}footer{opacity:.7;border-top:1px solid #ffffff22} </style></head><body><header>${s.logo?`<img src="${esc(s.logo)}" alt="" referrerpolicy="no-referrer">`:''}<strong>${esc(s.title)}</strong></header><main><section class="hero"><div><h1>${esc(s.headline)}</h1><p>${esc(s.description)}</p>${s.link?`<a class="button" href="${esc(s.link)}" rel="noopener noreferrer">${esc(s.button)}</a>`:''}</div>${s.image?`<img src="${esc(s.image)}" alt="" referrerpolicy="no-referrer">`:''}</section>${s.about?`<section><h2>About</h2><p>${esc(s.about)}</p></section>`:''}${gallery?`<section><h2>Gallery</h2><div class="gallery">${gallery}</div></section>`:''}</main><footer>${esc(s.title)}</footer></body></html>`;
}
export function cleanDomain(x,platform){
 const d=domainToASCII(String(x??'').trim().toLowerCase().replace(/\.$/,''));
 if(!d||d===platform||d.endsWith('.'+platform)||isIP(d)||d.length>253||!d.includes('.')||!d.split('.').every(l=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))||/\.(localhost|local|internal|invalid|test|example)$/.test(d))throw Error('Enter an external public hostname, without https:// or a path.');
 return d;
}
export async function verifyTxt(domain,challenge){
 const resolver=new Resolver({timeout:2500,tries:2});try{return (await resolver.resolveTxt('_hexo-verify.'+domain)).some(chunks=>chunks.join('')==='hexo-studio='+challenge);}catch{return false;}
}
export function siteHeaders(res,preview=false){res.set({'Content-Security-Policy':"default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors "+(preview?"'self'":"'none'"),'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});}
