// Recent combat records only. Store numerators and denominators, not mouse
// samples, and require evidence before labelling a particular action weak.
const dimensions=[
  ['左拉急停','leftReady','left','stop',-1],['右拉急停','rightReady','right','stop',1],
  ['近点首枪','nearHits','near','near'],['远点首枪','farHits','far','far'],
  ['初见头线','height3','heights','preaim'],['水平甩枪','onAim','aimTurns','transfer'],
  ['闪光回避','dodges','flashes','flash'],['背闪回正','accurate','graded','return'],['限时回正','loopDone','returnChances','return'],
  ['转火首枪','switchHits','switchShots','double'],['首杀后回掩体','tradeCovered','tradeFirst','antiTrade'],
  ['逐条清线','isolated','slices','slice'],['跟进补枪','assists','supports','support'],
  ['脚步预判','predictions','cues','sound'],['预瞄走位','walkPass','course','preaim'],
  ['架点首枪','heldHit','held','hold'],['残血取胜','clutched','clutches','wounded'],
  ['甩狙首枪','sniperHit','sniper','scope'],['对枪首发','duelHit','duelFirst','duel']
];
const key='akRush.learning.v1';
export function samples(){
  try{
    const a=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(a))return a.slice(-40);
  }catch{}
  return [];
}
export function learn({mode,m}){
  if(!m.rounds||mode==='placement'||m.ballRounds)return;
  const data={...m,heights:m.preSeen,walkPass:m.course&&!m.walkFail?1:0};
  if(mode==='return')data.returnChances=m.dodges;
  if(mode==='hold'){data.held=m.duelOpen;data.heldHit=m.duelOpenHits}
  if(mode==='wounded'){data.clutches=1;data.clutched=m.wins}
  if(mode==='scope'||mode==='blind'){data.sniper=m.first;data.sniperHit=m.openHits}
  if(mode==='duel'){data.duelFirst=m.first;data.duelHit=m.openHits}
  const row={};
  for(const [,num,den] of dimensions)if(data[den]>0)row[den]=[data[num]||0,data[den]];
  if(Object.keys(row).length)localStorage.setItem(key,JSON.stringify([...samples().slice(-39),row]));
}
export function weaknesses(history=samples()){
  const result=[];
  for(const [label,num,den,id,side=0] of dimensions){
    let success=0,n=0;
    for(const r of history){
      const v=r?.[den];
      if(Array.isArray(v)&&v.length===2&&v.every(Number.isSafeInteger)&&v[0]>=0&&v[1]>=v[0]){
        success+=v[0];n+=v[1];
      }
    }
    if(n>=3&&success<n)result.push({label,success,n,id,side,score:(n-success)/(n+3)});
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
export function smartPlan(minutes,ranked=weaknesses()){
  const list=priorities([...ranked,{id:'stop'},{id:'preaim'},{id:'duel'}]);
  const lengths=minutes===30?[15,9,6]:minutes===15?[8,4,3]:[2,2,1];
  return list.map(({id,side},i)=>[id,lengths[i],side||0]);
}
