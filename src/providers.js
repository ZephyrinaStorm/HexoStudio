// All outbound API destinations are fixed. Keys never appear in returned errors or logs.
async function json(url,options={}){
 const response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Provider rejected the request ('+response.status+').');
 return response.json();
}
const params=o=>new URLSearchParams(o).toString();
export const providerFields={youtube:['apiKey'],twitch:['clientId','clientSecret'],kick:['clientId','clientSecret']};
export function validateCreator(provider,x){
 x=String(x||'').trim();
 if(provider==='youtube'&&!/^UC[A-Za-z0-9_-]{22}$/.test(x))throw Error('Use a YouTube channel ID beginning with UC.');
 if(provider==='twitch'&&!/^[a-zA-Z0-9_]{1,25}$/.test(x))throw Error('Use a Twitch channel login.');
 if(provider==='kick'&&!/^\d{1,20}$/.test(x))throw Error('Use the numeric Kick broadcaster user ID.');
 return provider==='twitch'?x.toLowerCase():x;
}
export async function fetchActivity(provider,cred,creators){
 if(!cred)throw Error('Configure your own provider credentials in the dashboard.');
 const out=[];
 if(provider==='youtube'){
  for(const creator of creators){
   const channel=await json('https://www.googleapis.com/youtube/v3/channels?'+params({part:'contentDetails',id:creator,key:cred.apiKey}));const uploads=channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;if(!uploads)continue;const x=await json('https://www.googleapis.com/youtube/v3/playlistItems?'+params({part:'snippet',playlistId:uploads,maxResults:'1',key:cred.apiKey}));
   const s=x.items?.[0]?.snippet;if(s?.resourceId?.videoId)out.push({creator,id:s.resourceId.videoId,title:s.title,url:'https://www.youtube.com/watch?v='+encodeURIComponent(s.resourceId.videoId)});
  }
 }else if(provider==='twitch'){
  const token=await json('https://id.twitch.tv/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params({client_id:cred.clientId,client_secret:cred.clientSecret,grant_type:'client_credentials'})});
  const p=new URLSearchParams();for(const c of creators)p.append('user_login',c);
  const x=await json('https://api.twitch.tv/helix/streams?'+p,{headers:{'Client-Id':cred.clientId,Authorization:'Bearer '+token.access_token}});
  for(const v of x.data||[])out.push({creator:v.user_login.toLowerCase(),id:v.id,title:v.title,url:'https://www.twitch.tv/'+encodeURIComponent(v.user_login)});
 }else if(provider==='kick'){
  const token=await json('https://id.kick.com/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params({client_id:cred.clientId,client_secret:cred.clientSecret,grant_type:'client_credentials'})});
  const p=new URLSearchParams();for(const c of creators)p.append('user_id',c);
  const x=await json('https://api.kick.com/public/v1/users/livestreams?'+p,{headers:{Authorization:'Bearer '+token.access_token}});
  for(const v of x.data||[]){const creator=String(v.broadcaster_user?.id);if(creators.includes(creator)&&v.channel?.slug&&v.id)out.push({creator,id:String(v.id),title:v.title||'Live now',url:'https://kick.com/'+encodeURIComponent(v.channel.slug)});}
 }
 return out;
}
