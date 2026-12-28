// Plans live only in the current run. Persistent loadout preferences stay separate.
const labels={stop:'急停',preaim:'预瞄',flash:'背闪',return:'回拉',transfer:'转火',duel:'对枪',scope:'甩狙'};
const kinds={stop:1,preaim:2,transfer:3,scope:4};
const schedules={
  5:[['stop',1],['transfer',1],['duel',3]],
  15:[['stop',3],['preaim',5],['flash',3],['duel',4]],
  30:[['stop',4],['preaim',8],['return',3],['flash',4],['transfer',4],['duel',7]]
};
export function recommend(records){
  const counts={};
  for(const row of records.slice(-20)){
    for(const id of Object.keys(labels)){
      const pair=row?.[id];
      if(!Array.isArray(pair))continue;
      const [success,n]=pair;
      if(!Number.isFinite(success)||!Number.isFinite(n)||n<=0||success<0||success>n)continue;
      const c=counts[id]??={id,success:0,n:0};
      c.success+=success;c.n+=n;
    }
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
  return {...p,practice:kinds[id]||0,flashMode:id==='flash'||id==='return',
    flashRandom:true,loopFlash:id==='return',advancedFlash:false,stopBurst:false};
}
export function beginPlan(g,p,slots){
  g.resetSession();
  g.plan={slots,i:0,left:slots[0][1]*60000,rounds:0,wins:0};
  g.planBase=p;g.configure(planOptions(g.plan,p));
}
export function nextBlock(g){
  const a=g.plan,base=g.planBase;
  g.resetSession();
  if(!a.done){
    a.i++;a.left=a.slots[a.i][1]*60000;
    g.plan=a;g.planBase=base;
  }
  g.configure(planOptions(g.plan,base));
}
export function planLabel(a){
  if(!a)return '';
  if(a.done)return '计划完成 · '+a.rounds+' 局 / '+a.wins+' 胜';
  const n=Math.ceil(a.left/1000),num=x=>String(x).padStart(2,'0');
  return (a.i+1)+' / '+a.slots.length+'   '+labels[a.slots[a.i][0]]+'   '+(n?num(Math.floor(n/60))+':'+num(n):a.i+1<a.slots.length?'下项 · '+labels[a.slots[a.i+1][0]]:'本局结束后完成');
}
export function describePlan(slots){return slots.map(([id,m])=>labels[id]+' '+m+'′').join('  ·  ')}
export function weakLabel(c){return c?labels[c.id]+(['duel','scope','transfer'].includes(c.id)?'首发命中 ':c.id==='preaim'?'通关 ':'成功 ')+c.success+' / '+c.n:'暂无明确弱项'}
