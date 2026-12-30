import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {dist,isFree,angle,canSee} from '../src/arena.js';
import {eye,person,fire,updateGun,STEP} from '../src/physics.js';
import {drillCount,sizes,survivalLevel} from '../src/drillOptions.js';
import {engagementDown} from '../src/engagement.js';
import {replenish,sliceTip} from '../src/tactics.js';
import {encode,decode,startExercise} from '../src/scenarios.js';
import {guardSight} from '../src/course.js';
import {roundData} from '../src/analysis.js';
import {resultNotes,modeName} from '../src/training.js';
import {orbAt,flashHistory} from '../src/flash.js';
import {seriesLabel} from '../src/series.js';
const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
function make(o,seed=0){
 const g=new Match(undefined,seed);g.configure({infinite:true,level:0,prep:0,...o});g.reset();return g;
}
function kill(g,b){
 const p=g.player;p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;
 g.rng=()=>0;g.triggerDown();g.input.shoot=false;
 assert.equal(b.hp,0,'missing '+[g.practice,b.id,b.x,b.z,p.x,p.z,g.clock]);
}
function replay(g){
 const code=encode(g),h=make({});
 assert(decode(code),code);
 assert(startExercise(h,{prep:0},{kind:'code',codes:[code]}));h.reset();
 assert.equal(encode(h),code);assert.equal(h.count,g.count);
 const layout=x=>x.bots.map(b=>[b.x,b.z,b.hidden]);
 assert.deepEqual(layout(h),layout(g));assert.deepEqual(h.duel,g.duel);
}
const p=person(0,'YOU',0,0,0),bot=person(1,'AI',0,0,0);
for(const b of [p,bot])b.infinite=true;
for(let i=0;i<240;i++){
 const a=fire(p,()=>0),b=fire(bot,()=>0);
 assert(Math.abs(Math.asin(a.dy)-Math.asin(b.dy)*.7)<1e-9);
 assert(Math.abs(Math.atan2(a.dx,-a.dz)-Math.atan2(b.dx,-b.dz)*.7)<1e-9);
 for(let j=0;j<100;j++){updateGun(p,STEP);updateGun(bot,STEP)}
}
for(const [kind,{key,min,max}] of Object.entries(sizes)){
 const practice=+kind;
 for(const bad of [NaN,8,0,-1,'3',2.5])assert.equal(drillCount({practice,[key]:bad}),min);
 for(let count=min;count<=max;count++)for(let i=0;i<20;i++){
   const g=make({practice,[key]:count},i*17999),p=g.player,s=g.drill.side,d=g.drill;
   assert.equal(g.bots.length,count);assert.equal(g.count,count);replay(g);
   assert(g.bots.every(b=>isFree(b.x,b.z)&& (b.hidden||!guardSight(p,b))));
   if(practice===10){
     assert.equal(g.ally.id,count+1);assert.equal(g.field.length,count+1);
     tick(g,1050);assert(d.allyAt!=null&&d.join==null);
   }
   if(practice===7){
     p.x=6.43*s;tick(g,1);
     for(let j=0;j<count;j++){
       const b=g.bots[j];assert(!b.hidden);
       assert.equal(g.bots.filter(x=>!x.hidden&&x.hp).length,1);kill(g,b);
       if(j<count-1){
         p.x=9.15*s;tick(g,80);assert(d.covered);
         for(let t=0;t<2000&&g.bots[j+1].peeking;t++)g.step();
         assert(!g.bots[j+1].peeking);p.x=6.43*s;tick(g,2);
       }
     }
     assert.equal(d.coveredCount,count-1);
   }else if(practice===9){
     // Move in 1 cm increments until a complete head is exposed. Verify
     // each additional defender can be isolated without overlap.
     while(!g.ended&&s*p.x>6.4){
       p.x-=s*.01;tick(g,1);
       const b=g.bots.find(b=>b.hp&&guardSight(p,b));
       if(b){p.x-=s*.045;tick(g,1);kill(g,b);tick(g,111)}
     }
     assert.equal(d.isolatedKills,count,JSON.stringify([i,p.x,d.order,d.overlap,d.isolated,g.bots.map(b=>[b.x,b.z,b.vision.them,b.hp])]));
   }else{
     p.x=6.72*s;tick(g,2);
     if(practice===8&&count===3){assert.match(modeName(g),/三架/);assert(d.overlap>0)}
     for(const b of g.bots.toSorted((a,b)=>dist(a,p)-dist(b,p))){
       if(b.hp)kill(g,b);tick(g,105);
     }
   }
   assert(g.ended&&g.win,JSON.stringify([count,i,g.practice,resultNotes(g)]));
   assert.equal(g.stats.kills,count);
   if(practice===7)assert.equal(roundData(g).m.tradeCovered,count-1);
   g.reset(true);assert.equal(g.bots.length,count);assert(g.bots.every(b=>b.hp===100));
 }
}
console.log('PASS every tactical size, real kills, isolated angles, serial trades, ally, retries and R1');
for(const level of [0,1,2]){
 const g=make({duelType:2,level});
 for(let n=0;n<400;n++){
   g.stats.kills=n;assert.equal(survivalLevel(n),n<10?0:n<20?1:2);
   assert(seriesLabel(g).includes(n<10?'热身':n<20?'标准':'挑战'));
   const b=g.bots[n%3];b.hp=0;replenish(g,b);
   assert(b.hp>0);assert(!(b.z>9.5&&Math.abs(b.x)>6.7));
 }
}
{
 const g=make({practice:10,supportCount:3}),d=g.drill;
 d.allyAt=.1;d.join=.15;
 engagementDown(g,g.bots[0],.3);
 d.allyDown=.5;engagementDown(g,g.bots[1],.65);
 engagementDown(g,g.bots[2],.94);
 assert.equal(d.tradeMS,150);
}
{
 const g=make({practice:9,sliceCount:5}),d=g.drill;
 const b=g.bots[0];g.player.x=d.side*6.65;
 d.firstKill=.5;d.order.push(g.bots[1].id);
 engagementDown(g,b,.7);
 assert.equal(d.failedAt,2);
 assert.match(sliceTip(d),/第 2 杀/);
 assert.match(resultNotes(g).join(' '),/第 2 杀/);
}
const angles=new Set();
for(let i=0;i<200;i++){
 const g=make({flashMode:true,flashRandom:i%4===0,advancedFlash:i%3===1,flashSide:i%2?-1:1},i*34179);
 const p=g.player;
 assert.equal(g.count,5);replay(g);
 for(let d=g.duel;d;d=d.next){
   angles.add([d.idx,d.hand,d.long].join('/'));
   if(d.next)assert.notEqual(d.idx,d.next.idx);
   let prev=orbAt(d,0);
   for(let n=1;n<=50;n++){
     const q=orbAt(d,n/50);assert(canSee(prev,prev.y,q,q.y));prev=q;
   }
 }
 g.input.s=g.flashSide;tick(g,490);g.input.s=0;
 for(let n=0;n<22000&&!g.ended;n++){
   const d=g.duel,b=g.bots[d.index];
   if(d.phase==='waiting'){p.yaw=p.pitch=0}
   if(d.phase==='flight'&&g.clock-d.cast>.08)p.yaw=g.flashSide*2.14;
   if(d.pop!=null){
     p.yaw=angle(p,b)-p.rx;p.pitch=-p.ry;
     if(d.visibleAt!=null&&g.clock-d.visibleAt>.17)kill(g,b);
   }
   assert(g.bots.filter(b=>!b.hidden&&b.hp>0).length<=1);
   g.step();
 }
 assert(g.ended&&g.win,JSON.stringify([i,g.clock,g.stats,resultNotes(g)]));
 assert.equal(g.stats.kills,5);assert.equal(flashHistory(g.duel).length,5);
 const m=roundData(g).m;assert.equal(m.flashKills||0,g.stats.flashes);
 assert.equal(m.dodges,g.stats.flashes);assert.equal(resultNotes(g).length,5);
}
assert.equal(angles.size,12);
console.log('PASS 240 AK shots, 1200 survival spawns, 1000 flash exits with trajectory sweeps, combat and reviews');
