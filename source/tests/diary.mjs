import {loseDuel} from './preaim-fixture.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Match} from '../src/match.js';
import {angle,dist,canSee,isFree,R} from '../src/arena.js';
import {eye,steady,DEG} from '../src/physics.js';
import {resultNotes,InputMeter,FrameMeter} from '../src/training.js';
import {roundData} from '../src/analysis.js';
import {summarize} from '../src/diary.js';
const start=(practice=0,seed=38,extras={})=>{const g=new Match(undefined,seed);g.configure({practice,infinite:true,prep:0,...extras});g.reset();return g};
const tick=(g,n)=>{for(let j=0;j<n&&!g.ended;j++)g.step()};
const fire=g=>{g.triggerDown();g.input.shoot=false};
for(const prep of [0,1,2,3]){
  const g=start(0,14,{prep});assert.equal(g.freeze,prep*1000);tick(g,g.freeze);assert.equal(g.clock,0);
  tick(g,1);assert.equal(g.clock,.001);g.reset(true);assert.equal(g.freeze,prep*1000);
}
const flashes={};
for(let i=0;i<300;i++){
  const g=start(0,i*7919,{classicFlash:true,flashMode:true,advancedFlash:true,flashSide:i%2?1:-1});
  const p=g.player,variant=g.duel.type;flashes[variant]=(flashes[variant]||0)+1;g.rng=()=>0;
  if(g.duel.next)assert.notEqual(g.duel.next.idx,g.duel.idx);
  g.input.s=g.flashSide;tick(g,490);g.input.s=0;
  for(let j=0;j<12000&&!g.ended;j++){
    const d=g.duel,b=g.bots[d.index];
    if(d.phase==='flight'&&g.clock-d.cast>.34)p.yaw=g.flashSide*1.9;
    if(d.pop!=null&&g.clock-d.pop>.1)p.yaw=0;
    if(d.visibleAt!=null&&g.clock-d.visibleAt>.20){
      p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b));if(g.clock-d.visibleAt>.205)fire(g);
    }
    assert(!(g.bots.length===2&&g.bots.every(x=>!x.hidden&&x.hp>0)));
    g.step();
  }
  assert(g.win&&!g.ranked);
  assert.equal(g.stats.flashes,['dry','fake'].includes(variant)?0:variant==='double'?2:1);
  assert.equal(g.stats.kills,variant==='double'?2:1);
  assert(g.duel.lockMS!=null&&g.duel.lockMS>=0);
  assert.equal(roundData(g).mode,'mixed');
  g.reset(true);assert.equal(g.duel.type,variant);
}
assert.equal(Object.keys(flashes).length,5);
console.log('PASS 300 advanced flash rounds',flashes);
const orders=new Set();
for(let seed=0;seed<1000;seed++){
  const g=start(3,seed);
  orders.add(g.bots.map(b=>[-5.4,-6.8,-10.55,-2.5].findIndex(z=>Math.abs(b.z-z)<.27)).join(''));
  for(const b of g.bots)assert(isFree(b.x,b.z,R)&&canSee(g.player,1.6,b,1.6));
}
assert.equal(orders.size,24);
for(let level=0;level<3;level++){
  const g=start(3,3,{level});g.rng=()=>0;
  for(const b of g.bots){
    assert(!b.hidden);const p=g.player;p.yaw=angle(p,b)-p.rx;p.pitch=-p.ry;fire(g);tick(g,100);
  }
  assert(g.win&&g.stats.shots===4);
}
console.log('PASS all 24 orders, 4000 visible marks and every 100ms transfer');
for(const side of [-1,1]){
  for(const burst of [false,true]){
    const g=start(1,side===1?26:15,{stopBurst:burst}),p=g.player,b=g.bots[0];
    g.input.s=g.drill.side;tick(g,520);g.input.s*=-1;
    while(!steady(p))g.step();g.input.s=0;g.rng=()=>0;
    for(let i=0;i<4&&!g.ended;i++){p.yaw=angle(p,b)-p.rx;p.pitch=(burst?-.016:0)-p.ry;fire(g);tick(g,100)}
    assert(g.win);assert.equal(g.stats.hits,burst?4:1);if(burst)assert.equal(g.drill.burstHits,3);
    assert.equal(g.metrics.wideReady,1);assert.equal(g.metrics.perfect,1);
    assert.equal(g.metrics[g.drill.side>0?'rightHit':'leftHit'],1);
    assert.equal(roundData(g).mode,burst?'burst':'stop');assert.equal(roundData(g),null);
  }
}
{
  const g=start(1),p=g.player;g.input.s=g.drill.side;tick(g,520);g.input.s*=-1;tick(g,55);
  fire(g);tick(g,50);assert.equal(g.metrics.early,1);assert(!g.win);
  tick(g,240);g.input.s*=-1;while(!steady(p))g.step();g.input.s=0;tick(g,110);fire(g);
  assert.equal(g.metrics.chain,1);assert.equal(g.metrics.late,1);assert.equal(g.metrics.stops,2);
}
{
  const g=start(2);g.input.jump=true;tick(g,2);assert(!g.ended);loseDuel(g);assert(g.ended&&!g.win);
  assert.equal(roundData(g).mode,'preaim');assert.equal(roundData(g),null);
}
console.log('PASS brake bins and burst, preaim archived once');
const arrange=(roll)=>{
 const g=start(0,206,{count:3});
 Object.assign(g.player,{x:6.9,z:6,yaw:0});
 g.peekRandom=()=>roll;
 for(const [i,b] of g.bots.entries()){
   if(i===2){b.hidden=true;continue}
   Object.assign(b,{x:i?8.8:5.4,z:-6,yaw:Math.PI});
   Object.assign(b.ai,{lane:null,wake:0,seen:-2,midPeek:false,contact:false});
 }
 return g;
};
{
  const g=arrange(.8),[a,b]=g.bots;
  g.input.duck=true;tick(g,202);
  assert.equal(a.ai.pair,b.ai.pair);assert(a.ai.pair>0&&a.vx*b.vx<0);
  const y=eye(g.player);assert.equal(a.ai.remember.y,y);
  Object.assign(g.player,{x:0,z:11});g.input.duck=false;tick(g,150);
  assert(!a.ai.contact&&a.pitch<-.025);assert.equal(a.ai.remember.y,y);assert(eye(g.player)>y+.4);
}
{
  const g=arrange(.1),a=g.bots[0];tick(g,180);const v=a.vx;
  assert(a.ai.flipped&&a.ai.repeek>g.clock);tick(g,255);
  assert(a.vx*v<0&&a.ai.repeek===0);
}
{
  const g=arrange(.8),[a,b]=g.bots;b.ai.lane=0;b.ai.wait=.4;
  g.lanes=[Infinity,Infinity];g.clock=1;g.think(b,0);g.think(a,0);
  assert(!a.ai.pair&&!b.ai.pair&&!b.ai.contact);assert.equal(b.ai.lane,0);
}
console.log('PASS synchronized peeks, waiting reserve, bait and repeek, last visible eye height');
for(const reason of ['stopMiss','aimMiss','centerMiss']){
  const g=start(1),p=g.player,b=g.bots[0];g.input.s=g.drill.side;tick(g,520);g.input.s*=-1;
  tick(g,reason==='stopMiss'?45:76);
  p.yaw=angle(p,b)+(reason==='aimMiss'?.1:0);p.pitch=reason==='centerMiss'?.005:0;
  let i=0;g.rng=()=>i++%2?.98:.25;
  fire(g);tick(g,80);assert.equal(g.metrics[reason],1);assert(!g.win);
}
console.log('PASS separated aim, timing and spread misses');
const scoreKeys=new Set();let waits=new Set(),stops=0,turns=0;
for(let seed=0;seed<200;seed++){
  const g=start(4,seed),b=g.bots[0],p=g.player;
  if(seed%2)g.scope();
  while(b.hidden)g.step();
  waits.add(g.flick.exposed);
  tick(g,50);p.yaw=angle(p,b)*1.65;tick(g,150);p.yaw=angle(p,b);p.pitch=-.014;g.rng=()=>0;fire(g);
  assert(g.win);assert(Math.abs(g.scoredSeconds-.2)<1e-6);assert.equal(g.flick.firstHit,200);
  assert.equal(g.flick.scoped,!!(seed%2));assert(g.flick.path.length>4&&g.flick.over>0&&g.flick.reversals>0);
  scoreKeys.add(g.recordIndex);
  g.reset(true);tick(g,2300);
  const d=g.drill;for(let n=0;n<1000;n++){const before=d.dir;g.step();if(d.pause>g.clock)stops++;if(d.dir!==before)turns++}
}
assert(stops&&turns&&scoreKeys.size===2&&waits.size>50);
console.log('PASS 200 flicks, 200ms regardless of wait, scope split, path, stops and reversals');
{
  const g=start(0,77,{count:3}),[a,b,c]=g.bots,p=g.player;
  g.think=()=>{};g.rng=()=>0;g.botRandom=()=>0;
  Object.assign(p,{x:6,z:6});Object.assign(a,{x:6,z:-7,yaw:Math.PI});Object.assign(b,{x:9,z:-7,yaw:Math.PI});c.hidden=true;
  tick(g,200);g.observe(a);g.observe(b);tick(g,140);fire(g);
  assert(!a.hp&&b.hp===100);tick(g,100);p.hp=1;b.yaw=angle(b,p);g.shoot(b);
  assert(g.ended&&g.death.error===null&&g.death.reaction===null);assert(!resultNotes(g).join('').includes('瞄准偏左'));
  assert(g.rewind());g.finish(true);assert.equal(roundData(g),null);
}
const today=new Date(2026,11,28);
const days=[['2026-11-10',{stop:{rounds:4}}],['2026-12-21',{stop:{rounds:2}}],['2026-12-22',{stop:{rounds:3}}],['2026-12-28',{stop:{rounds:5},scope:{rounds:8}}]];
for(const [n,cur,pre] of [[7,8,2],[30,10,4],[0,14,undefined]]){
  const {curr,prev}=summarize(days,n,'stop',today);assert.equal(curr.rounds,cur);assert.equal(prev.rounds,pre)
}
assert.equal(summarize(days,0,'',today).curr.rounds,22);
const im=new InputMeter(),fm=new FrameMeter();for(let i=1;i<=100;i++){im.add(0,i,i*300);fm.cost(3,1,2,.15)}
assert.match(im.label,/P95 95.0.*P99 99.0/);assert.match(fm.costs,/物理 2.00.*AI 1.00.*渲染 2.00.*输入 0.15/);
const ctx=vm.createContext({});vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core;c.start(JSON.stringify({prep:3,sensitivity:1.2,frameGraph:true,primary:'awp',cross:5,volume:0}),true,true,0);
for(let hz of [1000,2000,4000,8000]){
  c.start(JSON.stringify({prep:3,sensitivity:1.2,frameGraph:true,primary:'awp',cross:5,volume:0}),true,true,0);
  let sum=0;
  for(let i=0;i<hz;){
    const cnt=Math.min(hz-i,256);
    for(let j=0;j<cnt;j++){const x=i%2?6:-5;sum+=x;c.packets.set([x,0,++i/hz],3*j)}
    c.motionBatch(cnt);
  }
  assert(Math.abs(JSON.parse(c.state()).player.yaw-sum*.022*1.2*DEG)<1e-7)
}
console.log('PASS one target per shot, diary 7/30/all, P95/P99 and 1-8kHz packet batches');
