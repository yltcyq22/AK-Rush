import {readDays,drills,modes,ballModes} from './records.js';
// Compare like actions across modes. Clicks on a moving player are timing
// errors and are deliberately absent from the stationary aim denominator.
export const dimensions=[
  ['静态点球','staticHits','staticClicks','staticBall'],
  ['点球急停','brakeValid','brakeClicks','brakeBall'],['停稳点球','brakeHits','brakeValid','brakeBall'],
  ['站桩首发','rangeOpen','rangeFirst','placement'],['站桩命中','rangeHits','rangeAttempts','placement'],
  ['转火首发','transferHit','transferFirst','transfer'],['急停首发','stopHit','stopFirst','stop'],
  ['自定义首发','customHit','customFirst','placement'],['生存首发','survivalHit','survivalFirst','duel'],
  ['左拉急停','leftReady','left','stop',-1],['右拉急停','rightReady','right','stop',1],
  ['近点首枪','nearHits','near','near'],['远点首枪','farHits','far','far'],
  ['初见头线','height3','heights','preaim'],['水平甩枪','onAim','aimTurns','transfer'],
  ['闪光回避','dodges','flashes','flash'],['背闪回正','accurate','graded','return'],['限时回正','loopDone','returnChances','return'],
  ['转火首枪','switchHits','switchShots','double'],['首杀后回掩体','tradeCovered','tradeFirst','antiTrade'],
  ['逐条清线','isolated','slices','slice'],['跟进补枪','assists','supports','support'],
  ['脚步预判','predictions','cues','sound'],['预瞄走位','walkPass','course','preaim'],
  ['架点首枪','heldHit','held','hold'],['残血取胜','clutched','clutches','wounded'],
  ['甩狙首枪','sniperHit','sniperFirst','scope'],['对枪首发','duelHit','duelFirst','duel']
];
const extraKey='akRush.unrated.v1';
const count=n=>Number.isSafeInteger(n)&&n>=0;
const valid=v=>Array.isArray(v)&&v.length===2&&v.every(count)&&v[1]>0&&v[0]<=v[1];
const family=mode=>mode.startsWith('transfer_')?'transfer':mode.split('_')[0];
export function observation(mode,m){
  if(!drills.has(mode)||!count(m?.rounds)||!m.rounds)return;
  const kind=family(mode);
  const data={...m,walkPass:m.course-(m.walkFail??0)};
  // Some older archive days have preSeen but no height histogram.
  const heights=Array.from({length:7},(_,i)=>m['height'+i]??0);
  if(heights.every(count))data.heights=heights.reduce((a,b)=>a+b,0);
  if(kind==='staticBall'){data.staticHits=m.ballHits;data.staticClicks=m.ballClicks}
  if(kind==='placement'&&!m.rangeFirst)data.rangeAttempts=m.rangeShots;
  if(kind==='return')data.returnChances=m.dodges;
  if(kind==='hold'){data.held=m.duelOpen;data.heldHit=m.duelOpenHits}
  if(kind==='wounded'){data.clutches=m.rounds;data.clutched=m.wins}
  const first={scope:'sniper',blind:'sniper',transfer:'transfer',stop:'stop',burst:'stop',
    survival:'survival',custom:'custom',duel:'duel'}[kind];
  if(first==='stop'&&m.stops){data.stopFirst=m.stops;data.stopHit=m.stopsHit||0}
  else if(first){data[first+'First']=m.first;data[first+'Hit']=m.openHits}
  const row={};
  for(const [,num,den] of dimensions){
    const pair=[data[num]??0,data[den]];
    if(valid(pair))row[den]=pair;
  }
  if(Object.keys(row).length)return {...row,mode:kind,rounds:m.rounds};
}
function getList(key){
  try{
    const list=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(list))return list;
  }catch{}
  return [];
}
// Keep a short per-mode history for unranked waves and unlimited balls.
// These rows never enter the diary, personal bests or the scenario book.
export function learn({mode,m}){
  const row=observation(mode,m);
  if(!row)return;
  const rows=getList(extraKey).filter(r=>r&&count(r.rounds));
  let seen=0;
  const next=[...rows,row].reverse().filter(r=>r.mode!==row.mode||++seen<=40);
  localStorage.setItem(extraKey,JSON.stringify(next.reverse()));
}
export function samples(){
  const rows=[];
  for(const [day,groups] of readDays()){
    if(!/^\d{4}-\d\d-\d\d$/.test(day)||!groups||typeof groups!=='object')continue;
    for(const [mode,m] of Object.entries(groups)){
      const row=observation(mode,m);
      if(row)rows.push(row);
    }
  }
  // The legacy 40-round cache duplicates the diary. Only fall back when
  // a full archive is unavailable, never add it on top of those rounds.
  if(!rows.length){
    for(const item of getList('akRush.learning.v1').slice(-40)){
      if(!item)continue;
      const row={...item,sniperFirst:item.sniperFirst??item.sniper,rounds:1,mode:null};
      if(dimensions.some(([,,den])=>valid(row[den])))rows.push(row);
    }
  }
  for(const row of getList(extraKey)){
    if(row&&count(row.rounds)&&(Object.hasOwn(modes,row.mode)||Object.hasOwn(ballModes,row.mode))&&
       dimensions.some(([,,den])=>valid(row[den])))rows.push(row);
  }
  return rows;
}
export function weaknesses(history=samples(),minimum=3){
  const result=[];
  for(const [label,num,den,id,side=0] of dimensions){
    let success=0,n=0;
    for(const r of history){
      const v=r?.[den];
      if(valid(v)){
        success+=v[0];n+=v[1];
      }
    }
    if(n>=minimum&&success<n)result.push({label,success,n,id,side,score:(n-success)/(n+3)});
  }
  return result.sort((a,b)=>b.score-a.score);
}
export function priorities(ranked){
  const list=[];
  for(const q of ranked){
    if(list.every(t=>t.id!==q.id))list.push(q);
    if(list.length===3)break;
  }
  return list;
}
export function profile(history=samples()){
  const groups=new Set(history.map(r=>r.mode).filter(Boolean));
  const rounds=history.reduce((n,r)=>n+r.rounds,0);
  // Prioritise supported weaknesses. Single attempts can guide a first
  // session but are never presented as a confirmed weakness.
  const candidates=weaknesses(history,1);
  const ranked=priorities([...candidates.filter(q=>q.n>=3),...candidates.filter(q=>q.n<3)]);
  return {rounds,groups:groups.size,ranked};
}
export function smartPlan(minutes,ranked=profile().ranked){
  const list=priorities([...ranked,{id:'stop'},{id:'preaim'},{id:'duel'}]);
  const lengths=minutes===30?[15,9,6]:minutes===15?[8,4,3]:[2,2,1];
  return list.map(({id,side},i)=>[id,lengths[i],side||0]);
}
