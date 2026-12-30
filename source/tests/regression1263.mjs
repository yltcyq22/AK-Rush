import assert from 'node:assert/strict';
import {decode,encode,startExercise} from '../src/scenarios.js';
import {lastPlan,saveRound} from '../src/diary.js';
import {schedule,planRecap,rangeTitle} from '../src/plan.js';
import {smartPlan} from '../src/learning.js';
import {Match} from '../src/match.js';
import {angle,dist} from '../src/arena.js';
import {steady,eye} from '../src/physics.js';
import {roundData} from '../src/analysis.js';
import {shotTip} from '../src/training.js';
import {beginPlan} from '../src/plan.js';
import {weaknesses,samples,learn} from '../src/learning.js';
const mem=new Map();globalThis.localStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
function make(o={}){let g=new Match(undefined,15);g.configure({prep:0,infinite:true,...o});g.reset();return g}
function tick(g,n){while(n-->0&&!g.ended)g.step()}
function hit(g){
 const p=g.player,b=g.bots[0];p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;g.rng=()=>0;g.triggerDown();g.input.shoot=false;
}
for(let dir of [-1,1]) {
 const g=make();beginPlan(g,{prep:0,infinite:true},[['stop',2,dir]]);g.reset();
 g.input.s=dir;tick(g,930);g.input.s=-dir;tick(g,336);g.input.s=dir;
 while(!steady(g.player))g.step();
 g.input.s=0;hit(g);
 assert(!g.win&&g.stats.kills===1&&g.stats.hits===1&&!g.metrics.stopsHit&&!g.metrics.aimMiss&&!g.metrics.stopsReady);
 assert.match(shotTip(g.lastBrake),dir<0?/请左拉/:/请右拉/);
 const code=encode(g);assert.equal(decode(code).opts.stopSide,dir);
 assert(startExercise(g,{prep:0},{kind:'book',codes:[code]}));g.reset();
 assert.equal(g.stopSide,dir);assert.equal(g.drill.side,dir);assert.equal(encode(g),code);
 g.input.s=dir;tick(g,480);g.input.s=-dir;
 while(!steady(g.player))g.step();
 g.input.s=0;hit(g);assert(g.win&&g.metrics.stopsHit);
 const h=make({practice:1});h.sideOverride=dir;h.reset(true);
 assert.equal(decode(encode(h)).opts.stopSide,0);
 h.input.s=dir;tick(h,930);h.input.s=-dir;tick(h,336);h.input.s=dir;
 while(!steady(h.player))h.step();
 h.input.s=0;hit(h);assert(h.win&&h.metrics.stopsHit);
}
for(const burst of [false,true]){
 const g=make({practice:1,stopBurst:burst});const s=g.input.s=g.drill.side;tick(g,390);g.player.pitch=1;g.triggerDown();g.input.shoot=false;tick(g,130);g.input.s=-s;
 while(!steady(g.player))g.step();
 g.input.s=0;hit(g);
 assert.equal(g.stats.hits,1);assert.equal(g.stats.kills,1);assert(!g.win&&!g.metrics.stopsReady);
 assert(!g.metrics.stopsHit&&!g.metrics.centerMiss&&!g.metrics.aimMiss);
 assert.match(shotTip(g.lastBrake),/等待后坐恢复/);
}
{
 const g=make({flashMode:true,flashRandom:true,loopFlash:true});
 g.input.s=1;tick(g,490);g.input.s=0;
 for(let i=0;i<30000&&!g.ended;i++){
  const d=g.duel;
  if(d.phase==='waiting')g.player.yaw=0;
  if(d.phase==='flight'&&g.clock-d.cast>.25)g.player.yaw=1.8;
  g.step();
 }
 const r=roundData(g);learn(r);assert(!g.win);assert.equal(r.m.dodges,5);
 assert.deepEqual(samples()[0].returnChances,[0,5]);assert.equal(weaknesses()[0].label,'限时回正');
 assert.equal(smartPlan(5)[0][0],'return');
 learn({mode:'return',m:{rounds:1,flashes:5,dodges:0}});
 assert(!samples()[1].returnChances);
 learn({mode:'return',m:{rounds:1,flashes:5,dodges:3,loopDone:2}});
 assert.deepEqual(samples()[2].returnChances,[2,3]);
}

console.log('PASS 10.26.3 directional stops, R1, recoil rejects and flash return timeouts');
const key='akRush.lastPlan.v1',date=new Date(2026,10,4);
for(const raw of ['null','{','[]','{"day":"2030-01-01","slots":{}}']){
 mem.set(key,raw);assert.equal(lastPlan(),null);
}
for(const minutes of [5,15,30]){
 for(const slots of [schedule(minutes),schedule(minutes,{id:'sound'}),smartPlan(minutes,[{id:'near'},{id:'far'},{id:'return'}]),smartPlan(minutes,[{id:'stop',side:-1},{id:'far'},{id:'duel'}])]){
  const prev=mem.get(key),g=make();beginPlan(g,{prep:0},slots);g.reset();
  for(let i=0;i<slots.length;i++){
   assert.equal(g.plan.i,i);assert.equal(g.stopSide,slots[i][2]||0);
   if(g.practice===12)assert.equal(rangeTitle(g),slots[i][0]==='near'?'近点首枪':'远点首枪');
   if(!i){
    g.finish(false);const rec=roundData(g);assert(saveRound(rec,date));assert.equal(roundData(g),null);
    assert(!rec.planSummary);g.reset();
    g.retrying=true;assert.equal(roundData(g),null);g.retrying=false;
   }
   g.plan.left=0;g.finish(false);const rec=roundData(g);
   assert.equal(!!rec.planSummary,i===slots.length-1);assert(saveRound(rec,date));
   if(i<slots.length-1){assert.equal(mem.get(key),prev);g.reset()}
  }
  const v=lastPlan();
  assert.deepEqual(v.slots,slots);assert.equal(v.minutes,minutes);
  assert.equal(v.rounds,slots.length+1);assert.equal(v.rows[0].rounds,2);assert.equal(v.day,'2026-11-04');
  for(const what of [a=>a.slots[0][0]='__proto__',a=>a.results[0].hit=99,a=>a.slots[0][2]=3,a=>a.slots[0][1]=0]){
    const a=JSON.parse(mem.get(key));what(a);assert.equal(planRecap(a),null);
  }
 }
}
console.log('PASS 10.26.3 completed plans, skipped retries, denoms and storage validation');
