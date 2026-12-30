import {sectionName} from './course.js';
// A finished plan retains the schedule and aggregate results only.
const labels={staticBall:'静态点球',brakeBall:'急停点球',placement:'站桩定位',slice:'切割枪线',support:'跟进补枪',sound:'听声辨位',near:'近点',far:'远点',double:'手撕双架',antiTrade:'防补枪',hold:'架点',wounded:'残血残局',stop:'急停',preaim:'预瞄',flash:'背闪',return:'回拉',transfer:'转火',duel:'对枪',scope:'甩狙'};
const kinds={placement:5,near:12,far:12,hold:6,antiTrade:7,double:8,slice:9,support:10,sound:11,stop:1,preaim:2,transfer:3,scope:4};
const schedules={
  5:[['stop',1],['transfer',1],['duel',3]],
  15:[['stop',3],['preaim',5],['flash',3],['duel',4]],
  30:[['stop',4],['preaim',8],['return',3],['flash',4],['transfer',4],['duel',7]]
};
const goals={
  staticBall:['点球命中','ballHits','ballClicks'],brakeBall:['急停并命中','brakeHits','brakeClicks'],
  placement:['定位首发','rangeOpen','rangeFirst'],
  stop:['停稳命中','stopsHit','stops'],preaim:['清点','gates','guards'],flash:['成功背闪','dodges','flashes'],
  return:['背闪并回正','loopDone','loopTries'],hold:['架点首枪','duelOpenHits','duelOpen'],
  near:['近点首枪','nearHits','near'],far:['远点首枪','farHits','far'],antiTrade:['首杀回掩体','tradeCovered','tradeFirst'],
  double:['转火首枪','switchHits','switchShots'],slice:['逐条清线','isolated','slices'],support:['跟进补枪','assists','supports'],
  sound:['脚步预判','predictions','cues'],wounded:['残局取胜','wins','rounds']
};
const nonCombat=id=>id==='staticBall'||id==='brakeBall'||id==='placement';
const opener=['首发命中','openHits','first'];
const goal=id=>goals[id]||opener;
export const slotName=([id,,side])=>(side?(side<0?'左拉':'右拉'):'')+labels[id];
// Called after roundData excludes retries and duplicate end events.
export function collectPlan(plan,m){
  const results=plan.results??=plan.slots.map(()=>({rounds:0,wins:0,hit:0,total:0}));
  const row=results[plan.i],[,num,den]=goal(plan.slots[plan.i][0]);
  if(m.empty){
    if(plan.done)return {slots:plan.slots,results};
    return;
  }
  row.rounds++;row.wins+=m.wins||0;
  row.hit+=m[num]||0;row.total+=m[den]||0;
  if(plan.done)return {slots:plan.slots,results};
}
export function planRecap(data){
  const {day,slots,results}=data||{};
  if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||!Array.isArray(slots)||slots.length<3||slots.length>7||
     !Array.isArray(results)||results.length!==slots.length)return null;
  let minutes=0,rounds=0,wins=0,combat=0;
  const rows=[];
  for(const [i,slot] of slots.entries()){
    if(!Array.isArray(slot)||slot.length<2||slot.length>3)return null;
    const [id,n,side=0]=slot,{rounds:r,wins:w,hit,total}=results[i]||{};
    if(typeof id!=='string'||!Object.hasOwn(labels,id)||!Number.isInteger(n)||n<1||n>30||
       ![0,-1,1].includes(side)||side&&id!=='stop'||![r,w,hit,total].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1e7)||
       w>r||hit>total||!r&&total)return null;
    minutes+=n;rounds+=r;wins+=w;if(!nonCombat(id))combat+=r;
    rows.push({title:slotName(slot),minutes:n,rounds:r,metric:goal(id)[0],hit,total});
  }
  if(![5,15,30].includes(minutes)||!rounds)return null;
  return {day,slots,minutes,rounds,wins,combat,rows};
}
const faults={jump:'跳起暴露或空中开火',cross:'同时暴露多条枪线',skip:'漏停',stance:'站蹲错误',run:'移动开火',path:'路线错误',ammo:'弹药耗尽',fight:'对枪落败'};
export function recommend(records){
  const counts={},issues=new Map();
  let legacy=null;
  for(const row of records.slice(-20)){
    for(const id of Object.keys(labels)){
      const pair=row?.[id];
      if(!Array.isArray(pair))continue;
      const [success,n,issue]=pair;
      if(!Number.isInteger(success)||!Number.isInteger(n)||n<=0||success<0||success>n)continue;
      if(id==='preaim'){
        if(pair.length===2){
          legacy??={id,success:0,n:0,legacy:true};
          legacy.success+=success;legacy.n+=n;continue;
        }
        const total=pair[3]??8,area=pair[4]??success;
        if(![8,10,12].includes(total)||n>total||n!==Math.min(success+1,total))continue;
        if(pair.length>3)(counts.preaim??={id,success:0,n:0}).guards=true;
        if(success<total){
          if(!Number.isInteger(area)||area<0||area>7)continue;
          if(!Object.hasOwn(faults,issue))continue;
          const key=sectionName(area)+' · '+faults[issue];
          issues.set(key,(issues.get(key)||0)+1);
        }
      }
      const c=counts[id]??={id,success:0,n:0};
      c.success+=success;c.n+=n;
    }
  }
  // Older totals are useful until the first section record arrives.
  if(!counts.preaim&&legacy)counts.preaim=legacy;
  if(issues.size){
    const [label,times]=[...issues].sort((a,b)=>b[1]-a[1])[0];
    counts.preaim.focus=label+' ×'+times;
  }
  return Object.values(counts).filter(c=>c.n>=3&&c.success<c.n)
    .sort((a,b)=>(a.success+1)/(a.n+2)-(b.success+1)/(b.n+2))[0];
}
export function schedule(minutes,weak){
  const slots=schedules[minutes]||schedules[5];
  if(!weak)return slots;
  // Reserve the first block for the weak action. Keep all other activities.
  const rest=slots.filter(([id])=>id!==weak.id),total=rest.reduce((n,[,m])=>n+m,0);
  const first=Math.max(Math.ceil(minutes*.4),minutes-total);
  let left=minutes-first,weight=total;
  return [[weak.id,first],...rest.map(([id,m],i)=>{
    const n=Math.min(left-(rest.length-i-1),Math.max(1,Math.round(left*m/weight)));
    left-=n;weight-=m;return [id,n];
  })];
}
export function planOptions(plan,p){
  if(!plan)return p;
  const id=plan.slots[plan.i][0];
  let layout;
  if(id==='near'||id==='far'){
    const z=id==='near'?2:-10;
    layout=[-1,1].map(s=>({x:s*6.2,z,yaw:180,duck:false,delay:0}));
  }
  const balls=id==='staticBall'||id==='brakeBall';
  return {...p,layout,placementRun:0,placementGoal:0,ballStop:id==='brakeBall',duelType:id==='wounded'?1:0,specialRun:0,duelRun:0,courseRun:0,ballRun:0,practiceRun:0,flashRun:0,ballMode:balls,practice:kinds[id]||0,flashMode:id==='flash'||id==='return',
    flashRandom:true,loopFlash:id==='return',advancedFlash:false,stopBurst:false,stopSide:id==='stop'?plan.slots[plan.i][2]||0:0};
}
export function beginPlan(g,p,slots){
  g.resetSession();
  g.plan={slots,i:0,left:slots[0][1]*60000,rounds:0,wins:0};
  g.planBase=p;g.configure(planOptions(g.plan,p));
}
export function nextBlock(g){
  const a=g.plan,base=g.planBase;
  g.resetSession();
  // T can end an expired final block before finish() sets done.
  // A skipped round has no result. Restore the free loadout at the end.
  if(!a.done&&a.i+1<a.slots.length){
    a.i++;a.left=a.slots[a.i][1]*60000;
    g.plan=a;g.planBase=base;
  }
  g.configure(planOptions(g.plan,base));
}
export function rangeTitle(g){
  const id=g.plan?.slots[g.plan.i]?.[0];
  return id==='near'||id==='far'?labels[id]+'首枪':'自定义布点';
}
export function planLabel(a){
  if(!a)return '';
  if(a.done)return '计划完成 · '+a.rounds+' 局'+(a.slots.some(([id])=>nonCombat(id))?'':' / '+a.wins+' 胜');
  const side=a.slots[a.i][2];
  const direction=side?(side<0?'左拉':'右拉'):'';
  const n=Math.ceil(a.left/1000),num=x=>String(x).padStart(2,'0');
  const tier=a.coach?.dynamic&&!nonCombat(a.slots[a.i][0])?' · '+['热身','标准','挑战'][a.coach.current]:'';
  return (a.i+1)+' / '+a.slots.length+'   '+direction+labels[a.slots[a.i][0]]+'   '+(n?num(Math.floor(n/60))+':'+num(n%60):a.i+1<a.slots.length?'下项 · '+labels[a.slots[a.i+1][0]]:'本局结束后完成')+tier+(a.coach?.adjusted&&!a.i?' · 补练':'');
}
export function describePlan(slots){return slots.map(slot=>slotName(slot)+' '+slot[1]+'′').join('  ·  ')}
export function weakLabel(c){
  if(!c)return '暂无明确弱项';
  const rate=c.success+' / '+c.n;
  if(c.id==='preaim')return c.legacy?'预瞄通关 '+rate:'预瞄清点 '+rate+(c.guards?' 人':' 段')+'\n常见失误　'+c.focus;
  return labels[c.id]+(['duel','scope','transfer'].includes(c.id)?'首发命中 ':'成功 ')+rate;
}
