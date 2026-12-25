import {modules,byKey,commandPayload} from './registry.js';
const FIELD='_commandPlan';
function invalid(message){throw Object.assign(Error(message),{public:true,status:400});}
// Legacy enabled flags do not implicitly grant deployment: every guild starts opt-in.
export function readPlan(state={}){
 const source=state?.[FIELD]||{};
 return Object.fromEntries(modules.map(m=>{
  const entry=source[m.key]||{};
  return [m.key,{enabled:entry.enabled===true,commands:m.commands.filter(c=>Array.isArray(entry.commands)&&entry.commands.includes(c.name)).map(c=>c.name)}];
 }));
}
export function writeModule(state,key,enabled,commands){
 if(!Object.hasOwn(byKey,key))invalid('Unknown module.');
 if(typeof enabled!=='boolean'||!Array.isArray(commands))invalid('Specify module enabled state and command names.');
 const valid=byKey[key].commands.map(c=>c.name);
 if(commands.length>valid.length||commands.some(c=>typeof c!=='string'||!valid.includes(c))||new Set(commands).size!==commands.length)invalid('Invalid or duplicate command selection.');
 const plan=readPlan(state);
 plan[key]={enabled,commands:valid.filter(c=>commands.includes(c))};
 state[FIELD]=plan;
 return plan[key];
}
export function allowedCommand(state,key,name){const plan=readPlan(state)[key];return plan?.enabled===true&&plan.commands.includes(name);}
export function deployedCount(plan){return Object.values(plan).reduce((n,m)=>n+(m.enabled?m.commands.length:0),0);}
export function moduleOverview(state){return Object.entries(readPlan(state)).map(([key,p])=>({key,enabled:p.enabled,commands:p.commands,active:p.enabled?p.commands.length:0}));}
// Fetch and overwrite only the guild command collection. Empty means remove every guild root.
function shape(o){
 return {name:o.name,description:o.description,type:o.type,required:o.required??false,min_value:o.min_value??o.minValue,max_value:o.max_value??o.maxValue,max_length:o.max_length??o.maxLength,options:(o.options||[]).map(shape)};
}
const hash=list=>JSON.stringify(list.map(x=>({...shape(x),type:x.type??1})).sort((a,b)=>a.name.localeCompare(b.name)));
export async function reconcileGuild(guild,plan){
 const desired=commandPayload(plan);
 const existing=await guild.commands.fetch();
 if(hash([...existing.values()])!==hash(desired))await guild.commands.set(desired);
 return {synced:true,count:deployedCount(plan)};
}
