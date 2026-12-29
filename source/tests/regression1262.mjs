import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {beginPlan,planLabel,schedule} from '../src/plan.js';
import {smartPlan} from '../src/learning.js';
import {keepReview} from '../src/series.js';
import {roundData} from '../src/analysis.js';
import {endNote,resultNotes} from '../src/training.js';
import {angle,dist} from '../src/arena.js';
import {eye} from '../src/physics.js';
import {encode,startExercise} from '../src/scenarios.js';
import {loseDuel} from './preaim-fixture.mjs';
function make(opts={},seed=9000){
  const g=new Match(undefined,seed);
  g.configure({prep:0,level:2,...opts});g.reset();return g;
}
function run(g,ms){while(ms-->0&&!g.ended)g.step()}
function shoot(g,index){
  const p=g.player,b=g.bots[index];
  p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;
  g.rng=()=>0;g.triggerDown();g.input.shoot=false;assert(!b.hp);
}
for(const min of [5,15,30])for(const slots of [schedule(min),smartPlan(min,[])]){
  const g=make();beginPlan(g,{prep:1},slots);g.reset();
  for(const [i,[,minutes]] of slots.entries()){
    assert.equal(g.plan.i,i);
    const length=minutes*60000;
    run(g,1000);assert.equal(g.plan.left,length);
    for(const left of [length,length-999,length-1000,60001,60000,59999,59000,1]){
      if(left>length)continue;
      const label=planLabel({...g.plan,left});
      const mmss=new Date(Math.ceil(left/1000)*1000).toISOString().slice(14,19);
      assert.equal(label.slice(-5),mmss,label);
    }
    g.plan.left=1;g.step();assert.equal(g.plan.left,0);
    assert.match(planLabel(g.plan),/下项|本局结束后完成/);
    g.finish(true);g.reset('auto');
  }
  assert(!g.plan);
}
console.log('PASS 10.26.2 standard and smart clock boundaries, all 6 plans');
for(const seed of [18,31,255,9000]){
  const g=make({practice:9},seed),d=g.drill;
  g.player.x=d.side*8.3;run(g,30);shoot(g,0);run(g,160);
  g.player.x=d.side*7;run(g,30000);
  assert(g.ended&&g.death&&!g.win&&d.isolated&&g.stats.kills===1);
  assert.match(resultNotes(g)[0],/第二人未清/);
  assert.equal(g.tape.tip,resultNotes(g)[1]);assert.equal(roundData(g).m.isolated,0);
  g.reset(true);g.player.x=d.side*7;run(g,61);
  g.player.x=d.side*8.3;run(g,2);shoot(g,0);run(g,120);
  g.player.x=d.side*7;run(g,2);shoot(g,1);
  assert.equal(g.win,false);assert.match(resultNotes(g)[1],/超过 60 ms/);
  g.reset(true);g.player.x=d.side*7;run(g,1);shoot(g,0);
  g.player.x=d.side*8.3;run(g,120);g.player.x=d.side*7;run(g,1);shoot(g,1);
  assert.equal(g.win,false);assert.match(resultNotes(g)[1],/首杀没有隔开/);
}
console.log('PASS 10.26.2 slice first kill then real death, over limit and unisolated, replay and diary');
for(const repeat of [false,'auto','manual']){
  const g=make({practice:2,infinite:true}),code=encode(g);
  const other=encode(make({practice:10}));
  for(const codes of [[code],[code,other]]){
    assert(startExercise(g,{prep:0},{kind:'book',codes}));g.reset();
    loseDuel(g);assert(g.rewind());assert(g.retrying);
    loseDuel(g);assert.equal(roundData(g),null);
    assert(g.rewind());assert(g.retrying);g.finish(true);
    assert.equal(roundData(g),null);assert(!g.exercise.done);assert.equal(g.exercise.turn,1);
    g.reset(repeat);assert(!g.retrying);assert.notEqual(encode(g),code);
    if(codes.length>1){assert.equal(encode(g),other);assert(g.ally)}
    else assert(g.exercise.filler);
    g.finish(false);g.reset(repeat);
    assert(g.exercise.filler);assert.notEqual(encode(g),code);
    g.finish(false);g.reset(repeat);assert.equal(encode(g),code);assert(!g.exercise.filler);
    loseDuel(g);assert(g.rewind());g.finish(true);g.reset(true);
    assert.equal(encode(g),code);assert(!g.retrying);
  }
}
console.log('PASS 10.26.2 book B twice, Enter, auto, T, Y, two gaps and mixed modes');
{
  const g=make();
  beginPlan(g,{prep:0},[['preaim',1]]);g.reset();g.plan.left=2;
  loseDuel(g);assert(g.plan.done&&g.pinned&&g.tape.ready);
  assert(!keepReview(g));assert.match(endNote(g,{}),/K 回放/);
  assert(g.tape.key(g,'KeyK'));assert(keepReview(g));
  assert(keepReview({ended:true,pinned:true,playing:true,plan:g.plan}));
  g.tape.key(g,'KeyK');assert(!keepReview(g));
  g.reset('manual');assert(!g.plan&&!g.ended);
}
for(const from of [false,true]){
  const g=make({infinite:from});
  g.setRecoil(.57);g.player.mag=from?30:13;g.think=()=>{};
  run(g,300);g.lastEnemy=g.bots[0];g.death={reason:'测试'};g.finish(false);
  assert(g.canRetry);g.setInfinite(!from);g.setRecoil(.4);
  for(let i=0;i<2;i++){
    if(i)g.finish(false);
    assert(g.rewind());assert.equal(g.player.infinite,!from);assert.equal(g.player.recoil,.4);
    assert.equal(g.player.mag,30);g.triggerDown();assert.equal(g.player.mag,from?29:30);
  }
  g.finish(false);g.setInfinite(from);g.setRecoil(.57);assert(g.rewind());
  assert.equal(g.player.mag,from?30:13);
  g.stats.kills=2;g.stats.shots=6;g.retrying=false;
  g.configure({prep:0,duelRun:3});g.resetSession();g.reset('manual');
  assert.equal(g.session.shots,0);assert.equal(g.session.kills,0);
  g.stats.shots=3;g.reset('manual');assert.equal(g.session.shots,3);
}
console.log('PASS 10.26.2 final replay, B preferences and new vs same endless session');
