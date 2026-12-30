import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {trainingRecord,roundData} from '../src/analysis.js';
import {profile,samples,smartPlan,weaknesses} from '../src/learning.js';
import {beginPlan} from '../src/plan.js';
import {drills} from '../src/records.js';
import {lastPlan,saveRound,readDays,recent} from '../src/diary.js';
const db=new Map();
globalThis.localStorage={get length(){return db.size},key:i=>[...db.keys()][i],getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
const day='akRush.days.v1.2026-02-03', date=new Date(2026,1,3,12);
function make(o={}){
 const g=new Match(undefined,120);g.configure({prep:0,infinite:true,...o});g.reset();return g;
}
const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
const fire=g=>{g.triggerDown();g.input.shoot=false};
const commit=g=>{const r=trainingRecord(g);assert(r);assert(saveRound(r,date));assert.equal(trainingRecord(g),null);return r};
const legacy='akRush.learning.v1';
db.set(legacy,JSON.stringify([{left:[1,12]}]));assert.equal(profile().ranked[0].side,-1);
db.set(day,JSON.stringify({duel:{rounds:5,left:12,leftReady:1},preaim:{rounds:7,course:7,walkFail:2,preSeen:80}}));
assert.equal(profile().rounds,12);assert.equal(profile().groups,2);
assert.deepEqual(weaknesses().map(q=>[q.label,q.success,q.n]),[['左拉急停',1,12],['预瞄走位',5,7]]);
db.set('akRush.days.v1.2026-02-04',JSON.stringify({survival:{rounds:9,left:4,leftReady:3}}));
assert.equal(weaknesses()[0].n,16);assert.equal(weaknesses()[0].success,4);
db.set('akRush.days.v1.2026-02-05','{');db.set('akRush.days.v1.2026-02-06',JSON.stringify({duel:{rounds:2,left:3,leftReady:6},garbage:{rounds:90,left:90}}));
assert.equal(profile().rounds,21);
const first={first:10,openHits:2};
const map={duel:first,wounded:{wins:2},survival:first,custom:first,stop:first,burst:first,
 preaim:{course:10,walkFail:4},scope:first,blind:first,hold:{duelOpen:9,duelOpenHits:2},
 double:{switchShots:7,switchHits:2},antiTrade:{tradeFirst:10,tradeCovered:3},
 slice:{slices:10,isolated:3},support:{supports:10,assists:3},sound:{cues:10,predictions:3},
 placement:{rangeFirst:30,rangeOpen:9},flash:{flashes:10,dodges:3},mixed:{flashes:10,dodges:3},
 return:{flashes:10,dodges:10,loopDone:4}};
for(const mode of drills){
 db.clear();
 const values=mode.startsWith('transfer')?first:mode.startsWith('staticBall')?{ballRounds:10,ballClicks:70,ballHits:20}:
   mode.startsWith('brakeBall')?{ballRounds:10,brakeClicks:36,brakeValid:11,brakeHits:8}:map[mode];
 assert(values,mode);
 db.set(day,JSON.stringify({[mode]:{rounds:10,...values}}));
 const q=profile();assert.equal(q.rounds,10,mode);assert.equal(q.groups,1,mode);
 assert(q.ranked.length,mode);
 for(const minutes of [5,15,30]){
  const slots=smartPlan(minutes);assert.equal(slots[0][0],q.ranked[0].id);
  assert.equal(new Set(slots.map(s=>s[0])).size,3);
  assert.equal(slots.reduce((n,x)=>n+x[1],0),minutes);
 }
}
console.log('PASS 10.26.4 archive-only recommendations for',drills.size,'mode keys, legacy cache dedup, cross-mode totals and three durations');
db.clear();
for(const ballStop of [false,true]){
 const g=make({ballStop,ballMode:true});for(let i=0;i<5;i++)fire(g);
 tick(g,30000);commit(g);
}
const h=make({practice:5});h.player.pitch=1;fire(h);assert(h.settlePlacement());commit(h);
assert.equal(profile().groups,3);assert.deepEqual(smartPlan(5).map(q=>q[0]),['staticBall','brakeBall','placement']);
assert.equal(recent().length,0);
assert(!weaknesses().some(r=>r.label==='停稳点球'));
const before=readDays();
for(const ballStop of [true,false]){
 const g=make({ballMode:true,ballStop,ballRun:3});
 fire(g);assert(g.settleBalls());assert.equal(roundData(g),null);assert(commit(g).learningOnly);
}
for(const practice of [0,2]){
 const g=make({practice,duelRun:3,courseRun:3});fire(g);g.finish(false);
 assert(commit(g).learningOnly);
}
assert.deepEqual(readDays(),before);assert.equal(profile().rounds,7);
for(let i=0;i<45;i++)saveRound({mode:'duel',learningOnly:true,m:{rounds:1,...first}});
assert.equal(profile().rounds,46);assert.equal(profile().groups,5);
assert.equal(samples().filter(r=>r.mode==='duel').length,40);
assert.equal(recent().length,0);assert.deepEqual(readDays(),before);
console.log('PASS 10.26.4 live clicks, range, unlimited balls and waves, separate diary and no eviction across modes');
for(const order of [['staticBall','brakeBall','placement'],['placement','staticBall','brakeBall']]){
 db.clear();
 const g=make(),prefs={prep:1,ballRun:3,ballMode:true,ballCount:1,ballSize:2,placementGoal:100,placementRun:2,placementCount:3};
 const slots=order.map((id,i)=>[id,i===0?1:2,0]);
 beginPlan(g,prefs,slots);g.reset();
 for(const [i,[id,n]] of slots.entries()){
  const balls=id!=='placement';
  assert.equal(g.ballMode,balls);assert.equal(g.run,0);assert.equal(g.plan.i,i);
  assert.equal(g.practice,balls?0:5);
  if(balls){assert.equal(g.ballStop,id==='brakeBall');assert.equal(g.ballSize,2)}
  else{assert.equal(g.goal,0);assert.equal(g.count,3)}
  for(let j=0;j<(balls?n*2:1);j++){
   const left=g.plan.left;tick(g,1000);assert.equal(g.plan.left,left);
   if(!balls)g.player.pitch=1;
   fire(g);tick(g,balls?30000:left);
   assert(g.ended);commit(g);
   if(!g.plan.done){assert.equal(lastPlan(),null);g.reset()}
  }
 }
 const report=lastPlan();assert.equal(report.rounds,order[0]==='placement'?9:7);
 assert.deepEqual(report.slots,slots);assert.equal(report.combat,0);
 assert(report.rows.every(r=>r.rounds===r.total&&r.rounds>0));
 g.reset();assert(!g.plan&&g.ballMode&&g.run===3);
}
console.log('PASS 10.26.4 full simulated 5-minute plans, freeze, switching, range cutoff, plan recap and free settings');
