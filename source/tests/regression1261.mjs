import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {angle,dist} from '../src/arena.js';
import {eye} from '../src/physics.js';
import {startExercise,encode,editorCode,journal} from '../src/scenarios.js';
import {resultTitle,resultNotes,endNote} from '../src/training.js';
import {roundData} from '../src/analysis.js';
import {summarize,saveRound} from '../src/diary.js';
import {guardSight} from '../src/course.js';
import {priorities,smartPlan,weaknesses} from '../src/learning.js';
import {beginPlan,planLabel} from '../src/plan.js';
import {replenish} from '../src/tactics.js';
const mem=new Map();
globalThis.localStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
function game(practice,seed=255,duelType=0){
  const g=new Match(undefined,seed);
  g.configure({practice,duelType,prep:0,infinite:true,level:2});
  g.reset();return g;
}
function tick(g,n){while(n-->0&&!g.ended)g.step()}
function kill(g,i){
  const p=g.player,b=g.bots[i];
  p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;
  g.rng=()=>0;g.triggerDown();g.input.shoot=false;assert.equal(b.hp,0);
}
function book(g,codes){assert(startExercise(g,{prep:0},{kind:'book',codes}));g.reset()}
function save(g,win){g.finish(win);assert(saveRound(roundData(g)))}
for(const seed of [11,255,81,108]){
  for(const n of [59,60,61]){
    const g=game(9,seed),d=g.drill;
    g.player.x=d.side*7;tick(g,n);
    g.player.x=d.side*8.3;tick(g,2);kill(g,0);tick(g,120);
    g.player.x=d.side*7;tick(g,2);kill(g,1);
    assert.equal(Math.round(d.overlap*1000),n);assert(d.isolated);
    assert.equal(g.win,n<=60);
    assert.equal(resultNotes(g)[0].includes('成功切割'),g.win);
    assert.equal(roundData(g).m.isolated,+g.win);
  }
}
for(let seed=0;seed<50;seed++){
  const g=game(9,seed),p=g.player,d=g.drill;
  let edgeTicks=0;
  for(let j=0;j<160;j++){
    p.x=d.side*(8.4-j*.01);const old=d.overlap;g.step();
    if(g.bots[1].vision.them!=null&&!guardSight(p,g.bots[1])){
      edgeTicks++;assert(d.overlap>old);
    }
  }
  assert(edgeTicks>0);
}
console.log('PASS 10.26.1 slice 59/60/61 and 50 head-edge crossings');
for(const kind of [1,2,3,4,6,7,8,9,10,11]){
  const g=game(0),next=encode(game(kind));
  book(g,[encode(g),next]);tick(g,530);
  g.lastEnemy=g.bots[0];g.death={enemy:g.lastEnemy.name,reason:'测试'};g.finish(false);
  assert(g.canRetry);g.prep=1;g.reset('auto');
  assert.equal(encode(g),next);assert.equal(g.canRetry,false);
  assert(!g.rewind());assert.equal(g.practice,kind);
  assert.equal(g.actors.length,g.bots.length+1+Number(kind===10));
  tick(g,1200);assert.equal(g.practice,kind);
}
{
  const g=game(0),c=encode(g);
  book(g,[c,c.toLowerCase()]);save(g,true);assert(g.exercise.done);
  g.reset();save(g,false);assert(!g.exercise.done);assert(!resultTitle(g).includes('全部通过'));
  assert(journal().book.some(r=>r.code===c));assert.equal(g.exercise.queue.length,1);
  for(let i=0;i<2;i++){g.reset('auto');assert(g.exercise.filler);save(g,false)}
  g.reset('auto');assert.equal(encode(g),c);save(g,true);assert(g.exercise.done);
  assert(!journal().book.some(r=>r.code===c));
  const layout=[{x:6.1,z:1.9,yaw:178,duck:true,delay:1.5}];
  const custom=editorCode(layout,{level:1});
  book(g,[custom]);save(g,false);
  for(let i=0;i<2;i++){g.reset();assert(g.exercise.filler);assert.notEqual(g.practice,12);save(g,true)}
  g.reset();assert.equal(encode(g),custom);assert.deepEqual(g.layout,layout);
}
console.log('PASS 10.26.1 mixed-mode checkpoints, completed book replay and spaced custom layout recovery');
{
  const g=game(0,51,2),b=g.bots[0],t=g.tape;
  const names=g.bots.map(a=>a.name),before={x:b.x,z:b.z};
  g.clock=.2;t.take(g);b.hp=0;g.clock=.84;t.take(g);
  replenish(g,b);assert.deepEqual(g.bots.map(a=>a.name),names);
  assert(dist(b,before)>.5);
  g.clock=.86;t.take(g);g.clock=1.32;g.lastEnemy=b;g.death={enemy:b.name,reason:'测试'};g.finish(false);
  assert(t.ready);t.key(g,'KeyK');t.sample(.85);
  assert.equal(t.id,0);assert(dist(t.people[1],before)<1e-4);
  t.sample(.87);assert.equal(t.id,1);assert(dist(t.people[1],b)<1e-4);
  t.seek(.4);t.frame();assert.equal(t.id,0);
  const days=[['2026-12-26',{duel:{rounds:1,wins:1},survival:{rounds:4,wins:0,kills:42}}]];
  const {curr:m}=summarize(days,0,'',new Date(2026,11,26));
  assert.deepEqual([m.rounds,m.wins,m.combatRounds,m.survivalRounds,m.survivalKills],[5,1,1,4,42]);
}
console.log('PASS 10.26.1 survival names, respawn replay, individual lives and archive denominators');
{
  const ranked=weaknesses([{left:[1,12],right:[2,12],near:[3,12],far:[4,12]}]);
  for(const min of [5,15,30]){
    const slots=smartPlan(min,ranked);
    assert.deepEqual(priorities(ranked).map(q=>[q.id,q.side]),slots.map(([id,,side])=>[id,side]));
    const g=game(1);beginPlan(g,{prep:0},slots);g.reset();
    assert(planLabel(g.plan).includes('左拉'));assert.equal(g.drill.side,-1);
    g.plan.left=0;g.reset();assert.equal(g.practice,12);assert(g.bots[0].z>0);
    g.plan.left=0;g.reset();assert.equal(g.practice,12);assert(g.bots[0].z<0);
    g.plan.left=0;g.finish(true);assert(endNote(g,{}).includes('计划完成'));
  }
}
console.log('PASS 10.26.1 priority deduplication, direction and end of smart plan');
