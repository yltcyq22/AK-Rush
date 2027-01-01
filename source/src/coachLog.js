// Keep short, grouped observations. No mouse traces, layouts, shot positions or names.
import {observation} from './learning.js';
import {drills} from './records.js';
const key='akRush.form.v1';
const fields=['first','openHits','responses','responseSum','stops','stopsReady','multiFire','guardDeaths','wideEarly','wideLead','rightEarly','rightLead','leftEarly','leftLead','crouchSeen','crouchBias','adSeen','adAligned','standSeen','standAligned','brakeClicks','brakeValid','ballClicks','ballHits','rangeFirst','rangeOpen'];
const valid=r=>r&&Number.isSafeInteger(r.t)&&drills.has(r.mode)&&r.m&&typeof r.m==='object'&&r.a&&typeof r.a==='object'&&[0,1,2].includes(r.level);
function readSamples(raw){
  try{
    const rows=JSON.parse(raw);
    if(Array.isArray(rows))return rows.slice(-320).filter(valid);
  }catch{}
  return [];
}
export function sessionLog(){
  try{return readSamples(localStorage.getItem(key))}catch{return []}
}
// Only cache text from a successful write. Readers get independent rows,
// and another window, a reset or a failed write cannot leave a stale log.
let lastWrite=null,encoded=[];
function appendSample(row){
  const raw=localStorage.getItem(key);
  const previous=raw&&raw===lastWrite?encoded:readSamples(raw).map(r=>JSON.stringify(r));
  const next=previous.slice(-319);
  next.push(JSON.stringify(row));
  const body='['+next.join(',')+']';
  localStorage.setItem(key,body);
  lastWrite=valid(row)?body:null;
  encoded=lastWrite?next:[];
}
export function watchForm(g,{mode,m,context:c}){
  g.restHint=false;
  if(m.empty||c.repeat||g.retrying||g.exercise?.variant?.spent)return;
  const t=Date.now();
  const history=g.session.form??=[];
  const row={t,mode,level:c.level,gun:c.gun,seconds:c.seconds,mixed:c.mixed,m:{}};
  for(const k of fields)if(m[k])row.m[k]=m[k];
  history.push(row);
  if(history.length>80)history.shift();
  if(history.length>=10&&t>=(g.session.nextRest||0)&&fatigue(history,t)){
    g.restHint=true;g.session.nextRest=t+300000;
  }
}
export function saveSessionSample({mode,m,context:c,scenario},now){
  if(!c||m.empty||!m.rounds||scenario?.variant?.spent||c.repeat)return;
  try{
    const a=observation(mode,m)||{};
    const row={t:+now,mode,level:c.level,gun:c.gun,seconds:c.seconds,mixed:!!c.mixed,
      win:+!!m.wins,block:c.block,side:c.side,coached:!!c.coached,a,m:{}};
    for(const k of fields)if(Number.isFinite(m[k])&&m[k])row.m[k]=m[k];
    appendSample(row);
  }catch{} // The long-term diary still works when this optional cache is full.
}
export function total(rows,key){
  return rows.reduce((sum,r)=>sum+(Number.isFinite(r.m[key])?r.m[key]:0),0);
}
const cohort=r=>[r.mode,r.level,r.gun,r.mixed].join('/');
function form(rows){
  const rates=[];
  for(const [den,num] of [['first','openHits'],['stops','stopsReady'],['brakeClicks','brakeValid'],['ballClicks','ballHits'],['rangeFirst','rangeOpen'],['responses','responseSum']]){
    const n=total(rows,den);
    rates.push(n>=6?total(rows,num)/n:null);
  }
  return rates;
}
export function fatigue(rows,now=Date.now()){
  const last=rows.at(-1);
  if(!last||now-last.t>300000||now<last.t)return null;
  const same=[];
  for(let i=rows.length-1;i>=0;i--){
    const r=rows[i],end=rows[i+1];
    if(now-r.t>3600000||end&&end.t-r.t-end.seconds*1000>300000)break;
    if(cohort(r)===cohort(last))same.unshift(r);
  }
  if(same.length<10||same.reduce((n,r)=>n+(r.seconds||0),0)<240)return null;
  const k=Math.min(8,Math.floor(same.length/2)),early=form(same.slice(0,k)),late=form(same.slice(-k));
  const drops=early.flatMap((x,i)=>{
    const y=late[i];
    if(x==null||y==null)return [];
    if(i===5)return y-x>Math.max(45,x*.15)?['反应慢了 '+Math.round(y-x)+' ms']:[];
    return x-y>=.12?[['首发','急停','停稳点击','点球','站桩首发'][i]+'下降 '+Math.round((x-y)*100)+' 个百分点']:[];
  });
  return drops.length>=2?drops.slice(0,2).join('，')+'。建议休息两分钟再练。':null;
}
