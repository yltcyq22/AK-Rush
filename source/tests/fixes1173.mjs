import {loseDuel} from './preaim-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {beginPlan,schedule,recommend,weakLabel} from '../src/plan.js';
import {roundData} from '../src/analysis.js';
import {actions} from '../src/diary.js';
import {resultTitle} from '../src/training.js';
import {angle,dist} from '../src/arena.js';
import {eye} from '../src/physics.js';
import {checkLock} from '../src/flash.js';

function start(opts,seed=0){
  const g=new Match(undefined,seed);g.configure({prep:0,...opts});g.reset();return g;
}
function ticks(g,n){while(n-->0)g.step()}
for(const [seed,old,next] of [[8,1,2],[256,2,1]]){
  test('advanced flash B restores '+old+' after auto-start with '+next,()=>{
    const g=start({classicFlash:true,flashMode:true,advancedFlash:true,flashRandom:true,prep:3},seed);
    for(let j=0;j<26000&&!g.ended;j++)g.step();
    assert(g.death);assert.equal(g.count,old);
    const prior=g.roundSeed;
    g.reset('auto');assert.equal(g.count,next);assert(g.freeze>0);
    g.emit=type=>{if(type==='reset')assert.equal(g.count,g.bots.length)};
    assert(g.rewind());assert.equal(g.count,old);
    assert.equal(g.roundSeed,prior);assert.equal(g.actors.length,old+1);
    assert.equal(g.bots[g.duel.index].id,g.duel.index+1);
    assert(g.rewind());assert.equal(g.count,old);
    assert.equal(roundData(g),null);assert.equal(g.session.rounds,1);
  });
}
for(const minutes of [5,15,30]){
  test(minutes+' min plan: T on expired final block restores free training',()=>{
    const g=start({}),base={practice:4,prep:0,infinite:true,primary:'ak'};
    const slots=schedule(minutes);beginPlan(g,base,slots);g.reset();
    const plan=g.plan;
    for(let i=0;i<slots.length;i++){
      assert.equal(g.plan.i,i);g.plan.left=2;ticks(g,3);
      assert.equal(g.plan.left,0);assert(!g.ended);
      if(i!==slots.length-1)g.finish(true);
      g.reset('manual');
    }
    assert.equal(g.plan,null);assert.equal(g.practice,4);
    assert.equal(g.primary,'awp');assert.equal(g.bots.length,1);
    assert.equal(plan.rounds,slots.length-1);assert.equal(g.session.rounds,0);
  });
}
function retry(){
  const g=start({prep:3,primary:'awp',practice:2},77);
  ticks(g,3000);g.input.jump=true;g.step();assert(!g.ended);loseDuel(g);assert(g.drill.fault);
  assert(g.rewind());assert.equal(g.freeze,3000);return g;
}
test('B section prep: switch to knife then draw AWP, scope and settle',()=>{
  const g=retry(),p=g.player;
  g.weaponKey('Digit3');ticks(g,1000);g.weaponKey('Digit1');ticks(g,1900);
  g.scope();ticks(g,100);
  assert.equal(p.draw,0);assert.equal(p.zoom,1);assert.equal(p.focus,0);
  assert.equal(g.clock,0);assert.equal(g.stats.shots,0);
});
test('B section prep: scope alone has the standard 100 ms focus time',()=>{
  const g=retry();ticks(g,2900);g.scope();ticks(g,99);
  assert(Math.abs(g.player.focus-.001)<1e-9);
  g.step();assert.equal(g.player.focus,0);
});
test('late draws do not become instant when prep ends',()=>{
  const g=retry();g.weaponKey('Digit3');ticks(g,2900);
  g.weaponKey('Digit1');ticks(g,100);
  assert(Math.abs(g.player.draw-1.166667)<1e-8);g.scope();assert.equal(g.player.zoom,0);
});
test('B checkpoint keeps original timers until the user actually changes weapon',()=>{
  const g=start({prep:3,primary:'awp'});
  g.freeze=0;g.think=()=>{};const bot=g.bots[0];
  Object.assign(g.player,{x:6,z:6,hp:1});Object.assign(bot,{x:6,z:-8,yaw:Math.PI});
  for(const other of g.bots)other.hidden=other!==bot;
  g.scope();ticks(g,20);g.botRandom=()=>0;g.shoot(bot);
  assert(g.death);assert(g.rewind());
  const p=g.player,focus=p.focus;
  ticks(g,600);assert.equal(p.focus,focus);assert(focus>0);
  g.weaponKey('Digit3');ticks(g,700);g.weaponKey('Digit1');ticks(g,1500);
  g.scope();ticks(g,200);assert.equal(p.zoom,1);assert.equal(p.focus,0);
  assert.equal(g.clock,g.checkpoint.clock);assert.equal(g.checkpoint.player.focus,focus);
});
for(const delay of [.06,.6]){
  test('lock and grade independently, return after '+delay+' s',()=>{
    const g=start({flashMode:true,classicFlash:true,flashRandom:true,level:0});
    const p=g.player,d=g.duel,b=g.bots[0];Object.assign(p,{x:6,z:6,yaw:0,pitch:0});
    let firstLock=null,firstGrade=null;
    for(let i=0;i<6500&&!g.ended;i++){
      if(d.phase==='flight'&&g.clock>d.cast+.14)p.yaw=1.9;
      if(d.pop!=null&&g.clock-d.pop>delay){
        p.yaw=angle(p,b);p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b));
      }
      g.step();firstLock??=d.lockMS;
      if(d.grade)firstGrade??=g.clock;
      if(d.lockMS!=null&&g.clock-d.pop>.94){g.rng=()=>0;g.triggerDown();g.input.shoot=false}
    }
    assert(g.win&&d.dodged);assert.equal(d.lockMS,firstLock);
    assert.equal(d.grade,'S');assert(firstGrade>=d.pop+d.returnMS/1000+.08-1e-8);
    const m=roundData(g).m;assert.equal(m.graded,1);assert.equal(m.locks,1);assert.equal(m.accurate,1);
  });
}
test('a pending grade waits for visibility and never overwrites the lock',()=>{
  const g=start({flashMode:true}),p=g.player,d=g.duel,b=g.bots[0];
  Object.assign(p,{x:6,z:6,yaw:0,pitch:0});Object.assign(b,{x:6,z:-6,hidden:false});
  Object.assign(d,{pop:0,returnMS:80,lockMS:32,visibleAt:.048,blind:0});
  g.clock=.159;checkLock(g);assert(!d.grade);
  g.clock=.161;b.hidden=true;checkLock(g);assert(!d.grade);
  b.hidden=false;b.hp=0;checkLock(g);assert(!d.grade);
  b.hp=100;checkLock(g);assert.equal(d.grade,'S');
  p.yaw=1;checkLock(g);assert.equal(d.grade,'S');assert.equal(d.lockMS,32);
});
test('preaim: 148 misses exhaust both guns without inventing a route error',()=>{
  const g=start({practice:2,infinite:false},1),p=g.player;p.pitch=1.3;g.bots[0].ai.wake=Infinity;
  for(let i=0;i<42000&&!g.ended;i++){
    if(p.weapon==='ak')g.input.shoot=true;
    else{g.input.shoot=false;if(!p.reload&&!p.draw&&!p.cool)g.triggerDown()}
    g.step();
  }
  assert(g.ended);assert.equal(g.stats.shots,148);assert.equal(resultTitle(g),'弹药耗尽');
  const record=roundData(g),row=actions(record);
  assert(!record.m.walkFail&&!record.m.pathFail);
  assert.deepEqual(row.preaim,[0,1,'ammo',8,0]);
  const label=weakLabel(recommend([row,row,row]));
  assert.match(label,/弹药耗尽/);assert.doesNotMatch(label,/路线错误/);
});
