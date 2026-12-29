import {Match} from '../src/match.js';
import {isFree} from '../src/arena.js';
import {guardSight} from '../src/course.js';
import assert from 'node:assert/strict';
import {engagementNotes} from '../src/engagement.js';
for(const practice of [9,10,11,12,0,-1]){
 let min=Infinity,max=-Infinity,style=new Set();
 for(let i=1;i<=40;i++){
  const g=new Match(undefined,i);g.configure({practice,level:2,duelType:practice===0?1:2,layout:[{x:6,z:3,yaw:180,delay:.2,duck:true}],infinite:true,prep:0});g.reset();
  const p=g.player,d=g.drill,b=g.bots[0];
  assert.ok(isFree(p.x,p.z)&&g.bots.every(b=>isFree(b.x,b.z)),[practice,p.x,p.z,b.x,b.z].join());
  if(practice===9){
    let n=0;
    for(let j=0;j<350;j++){
      const a=g.bots.map(b=>guardSight(p,b));
      if(a[0]&&!a[1])n++;
      p.x-=d.side*.01;
    }
    min=Math.min(min,n);max=Math.max(max,n);
    assert(n>25,n);
  }else if(practice===10||practice===11){
    assert(!guardSight(p,b),'visible '+[practice,b.x,b.z]);
    for(let j=0;j<30000&&!g.ended&&!d.allyDown;j++)g.step();
    if(practice===11){style.add(d.cue.style);assert(!b.peeking&&d.appear,[b.x,b.z,JSON.stringify(d.cue),d.appear].join())}
    else{assert(d.allyDown&&p.hp===100,[g.ally.hp,d.go,d.allyAt,d.fired,p.hp,g.ally.x,b.x,b.yaw,b.ai.target,b.ai.contact,b.ai.shots].join());assert.equal(g.stats.taken,0)}
    engagementNotes(g);
  }else if(practice===0){
    assert(p.hp>=27&&p.hp<=40&&!p.infinite&&g.bots.length===g.count);
    const before=[p.hp,p.mag,g.count];g.reset(true);assert.deepEqual([g.player.hp,g.player.mag,g.count],before);
  }else if(practice===-1){
    b.hp=0;g.stats.kills=10;g.recordKill();for(let j=0;j<700;j++)g.step();
    assert(b.hp&&g.bots.length===3&&!g.ended);
  }else{assert(b.hidden);for(let j=0;j<202;j++)g.step();assert(!b.hidden)}
 }
 if(practice===9)console.log('PASS single angle clearance',min,max,'cm');
 if(practice===11)assert.equal(style.size,4)
}
import {angle,dist} from '../src/arena.js';
import {eye,damage} from '../src/physics.js';
import {daily,encode,decode,startExercise,editorCode,journal,validLayout} from '../src/scenarios.js';
import {roundData} from '../src/analysis.js';
import {saveRound} from '../src/diary.js';
import {weaknesses,smartPlan} from '../src/learning.js';
import {beginPlan} from '../src/plan.js';
import {resultNotes} from '../src/training.js';
const memory=new Map();
globalThis.localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
function create(opts={},seed=888){
  const g=new Match(undefined,seed);
  g.configure({prep:0,level:2,infinite:true,...opts});g.reset();return g;
}
function tick(g,n){while(n-->0&&!g.ended)g.step()}
function kill(g,b){
  const p=g.player;
  p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;
  g.rng=()=>0;g.triggerDown();g.input.shoot=false;
  assert.equal(b.hp,0,'hit '+g.practice+' '+b.name);
}
for(let i=1;i<=20;i++){
  const g=create({practice:9},i);
  g.player.x=g.drill.side*8.3;
  tick(g,4);kill(g,g.bots[0]);tick(g,250);
  g.player.x=g.drill.side*7;tick(g,3);kill(g,g.bots[1]);assert(g.win);
  assert.equal(roundData(g).m.isolated,1);
  g.reset(true);g.player.x=7*g.drill.side;tick(g,80);
  kill(g,g.bots[0]);tick(g,120);kill(g,g.bots[1]);assert(!g.win);
  const f=create({practice:10},i);
  tick(f,500);while(!f.drill.allyAt&&f.clock<3)tick(f,5);
  f.player.x=f.drill.side*7;tick(f,5);kill(f,f.bots[0]);
  assert(f.win&&f.ally.hp>0&&f.drill.spacing>0);
  f.reset(true);
  while(!f.drill.allyDown&&f.clock<30)tick(f,10);
  assert(f.drill.allyDown&&f.player.hp===100);
  f.player.x=f.drill.side*7;tick(f,70);kill(f,f.bots[0]);
  assert(f.win&&roundData(f).m.tradeMS>=69);
  const h=create({practice:11},i);
  while(h.drill.appear==null&&h.clock<4)tick(h,5);
  tick(h,60);kill(h,h.bots[0]);assert(h.win);
}
console.log('PASS 10.26 isolated and multi-exposure outcomes, live ally trades and audio exits');
const layout=[{x:6.1,z:1.9,yaw:178,duck:true,delay:1.5},{x:-6.9,z:5.1,yaw:191,duck:false,delay:0}];
assert(!validLayout([...layout,layout[0]]));assert(!validLayout([{...layout[0],x:0,z:10}]));
assert.deepEqual(decode(editorCode(layout,{level:0})).opts.layout,layout);
for(let i=0;i<110;i++){
  const opt=[{practice:9},{practice:10},{practice:11},{practice:12,layout},{duelType:1},{duelType:2},{practice:2,preaimCount:6},{behavior:2,count:4},{flashMode:true,flashRandom:true,advancedFlash:true,flashSide:-1},{practice:1,stopBurst:true},{practice:8}][i%11];
  const g=create({...opt,level:i%3,primary:i%2?'awp':'ak'},i+12);
  if(i%3===0)g.reset('manual');
  const c=encode(g);
  assert(!decode(c+'X'));assert(decode(c));
  const b=create({},i+3);
  assert(startExercise(b,{prep:0},{kind:'friend',codes:[c]}));b.reset();
  const view=g=>[g.practice,g.count,g.level,g.primary,g.player.x,g.player.z,g.player.hp,g.player.mag,g.bots.map(b=>[b.x,b.z,b.yaw,b.hidden]),g.duel?.cast,g.drill?.spots];
  assert.deepEqual(view(g),view(b));assert.equal(encode(b),c);
  if(g.duelType===1){
    for(const d of [1,20]){
      assert(g.player.hp>damage('chest',d,false)&&g.player.hp<=2*damage('chest',d,false));
    }
  }
}
console.log('PASS 10.26 challenge reproduction 110 deterministic layouts, 1-hit survival and code validation');
const g=create({practice:9});
const save=(g,ok)=>{g.finish(ok);assert(saveRound(roundData(g)))};
const c=encode(g);save(g,false);
assert.equal(journal().book[0].code,c);
assert(startExercise(g,{prep:0},{kind:'book',codes:[c]}));g.reset();
save(g,false);
for(let j=0;j<2;j++){g.reset('auto');assert(g.exercise.filler&&encode(g)!==c);save(g,false)}
assert.equal(journal().book.length,1);g.reset('auto');assert.equal(encode(g),c);
g.drill.isolated=true;save(g,true);assert(g.exercise.done&&g.pinned&&!journal().book.length);
const today=daily();assert(startExercise(g,{}, {kind:'daily',codes:[today.code]}));g.reset();
assert.equal(g.count,5);assert.equal(g.practice,2);
g.clock=12.345;g.drill.rounds=[];save(g,true);assert.equal(journal().best,12345);
assert.notEqual(daily(new Date('2026-01-03')).code,daily(new Date('2026-01-04')).code);
for(const minutes of [5,15,30]){
  const list=weaknesses([{left:[0,7],near:[2,5],far:[2,4]}]);
  const slots=smartPlan(minutes,list);assert.equal(slots.reduce((n,r)=>n+r[1],0),minutes);
  beginPlan(g,{prep:0,duelType:1},slots);g.reset();assert.equal(g.duelType,0);assert.equal(g.drill.side,-1);
  g.plan.left=0;g.reset();assert.equal(g.practice,12);assert.equal(g.bots.length,2);
  tick(g,40);assert(g.plan.left===slots[1][1]*60000-40);
  g.plan.left=0;g.reset();assert.equal(g.practice,12);assert(g.bots[0].z<0);
}
console.log('PASS 10.26 spaced retries and mastery, daily time, smart 5/15/30, side and distance targeting');
for(const method of ['underAim','onAim','overAim']){
  const g=create({practice:9}),p=g.player;
  p.x=g.drill.side*8.3;tick(g,70);
  const b=g.bots[0],dir=angle(p,b);
  p.yaw=dir+(method==='onAim'?0:Math.sign(dir)*(method==='underAim'?-.025:.025));
  p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b));g.rng=()=>0;g.triggerDown();
  assert.equal(g.metrics[method],1,method);assert.equal(g.metrics.near,1);
  assert(g.tape.events.some(e=>e&&!e.to&&!e.stop));
}
{
  const g=create({practice:2});
  g.drill.rounds=[-40,-26,-14,3,17,25,42].map(y=>({error:{x:0,y},direct:false}));
  const {m}=roundData(g);
  for(let i=0;i<7;i++)assert.equal(m['height'+i],1,'heat '+i);
}
{
  const g=create({duelType:2,level:0});
  for(let i=0;i<31;i++){
    const b=g.bots[i%3];g.player.hp=70;
    b.x=g.player.x=6.6;g.player.z=5;b.z=-3;
    for(const a of g.bots)a.ai.wake=g.clock+5;
    kill(g,b);assert(!g.ended&&g.player.hp===82);
    tick(g,751);assert(b.hp===100&&dist(g.player,b)>=7);
  }
  assert.equal(g.stats.kills,31);assert(!g.ended);
}
console.log('PASS 10.26 over, under, centered aim, seven height bands, replay point and 31 consecutive live respawns');
