import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {History} from '../src/practice.js';

const tick=(g,n)=>{for(let i=0;i<n;i++)g.step()};
const make=(seed,options={})=>{
  const g=new Match(()=>{},seed);
  g.configure({count:5,level:1,prep:0,...options});
  g.reset();
  return g;
};

// Save in the middle of a 3 ms reversal. Releasing it is ordinary coasting
// in both the original fight and each B retry. The previous code left the
// provisional brake attached to a detached copy of the shot.
{
  const g=make(53317);
  g.input.s=1;tick(g,197);
  g.input.s=-1;g.triggerDown();tick(g,3);
  assert(g.attempt.early.opposite&&g.lastBrake===g.attempt.early);
  g.input.s=0;g.input.shoot=false;tick(g,2000);
  assert.equal(g.lastBrake,null);assert.equal(g.stats.moving,0);
  g.death={};g.finish(false);
  const original=g.checkpoint;
  assert(Math.abs(original.clock-.2)<1e-8);
  for(let i=0;i<3;i++){
    assert(g.rewind());
    assert.equal(g.attempt,g.pendingStop);
    assert.equal(g.lastBrake,g.lastShot);
    assert.equal(g.lastBrake,g.attempt.early);
    assert.notEqual(g.lastBrake,original.lastBrake);
    tick(g,150);
    assert.equal(g.lastBrake,null);assert.equal(g.stats.moving,0);
    assert(original.lastBrake.opposite);
    g.finish(false);
  }
}

// B can be pressed on the death screen or in the following countdown.
// Neither the former killer nor a pending Y replay belongs to this roster.
for(const auto of [false,true]){
  const g=make(53401,{prep:1});
  tick(g,g.freeze+300);
  const enemy=g.bots[1];
  g.lastEnemy=enemy;g.death={reason:'开火偏晚'};g.finish(false);
  assert(g.checkpoint);
  if(auto){
    g.reset('auto');
    assert(g.freeze>0&&g.previousRound);
  }else assert.equal(g.lastEnemy,enemy);
  assert(g.rewind());
  assert.equal(g.lastEnemy,null);
  assert.equal(g.previousRound,null);
  assert(!g.actors.includes(enemy));
  assert(g.retrying&&!g.tape.ready);
}

// Ring reuse must handle both joining and splitting references. Equal
// timestamps alone never make two separate shots the same shot.
{
  const g=make(2046),h=new History();
  let first;
  for(let i=0;i<100;i++){
    const shot={time:i,offset:null},separate={...shot},link=i%3!==0;
    g.clock=i/10;
    g.contacts=[null,{shot},{shot:link?shot:separate}];
    g.attempt={start:0,early:shot};
    g.pendingStop=i%2?g.attempt:{start:0,early:separate};
    g.lastShot=separate;g.lastBrake=shot;
    g.bots[0].ai.plan=[{x:i,z:4}];
    if(i%2)g.bots[0].ai.trade={until:1};else delete g.bots[0].ai.trade;
    h.take(g);
    const snap=h.before(g.clock+2);
    if(!i)first=snap;
    assert.equal(snap.contacts[1].shot,snap.attempt.early);
    assert.equal(snap.contacts[2].shot===snap.lastBrake,link);
    assert.equal(snap.pendingStop===snap.attempt,!!(i%2));
    assert.equal('trade' in snap.bots[0].ai,!!(i%2));
    assert.notEqual(snap.lastShot,snap.attempt.early);
    h.restore(g,snap);
    g.attempt.early.offset=-11;g.bots[0].ai.plan[0].x=-1;
    assert.equal(g.contacts[1].shot.offset,-11);
    assert.equal(g.contacts[2].shot.offset,link?-11:null);
    assert.equal(g.lastShot.offset,null);
    assert.equal(snap.lastBrake.offset,null);assert.equal(shot.offset,null);
    assert.equal(h.before(g.clock+2).bots[0].ai.plan[0].x,i);
  }
  assert.equal(h.pool.length,22);
  assert.equal(first.clock,0);assert.equal(first.bots[0].ai.plan[0].x,0);
  h.start();assert.equal(h.before(10),null);
}

// A real flash drill where a navigation waypoint is also the bot's memory.
// Repeat the same walk, including a jump and weapon changes.
{
  const move=(g,t)=>{
    if(t%9===1)g.player.yaw+=.003*Math.sin(t*.003);
    if(t%397===125)g.scope();
    if(t%809===661)g.weaponKey('Digit3');
    if(t%809===41)g.weaponKey('Digit1');
    if(t%289===25)g.triggerDown();
    g.input.s=t%920<440?1:-1;
    g.input.shoot=t%289>=25&&t%289<185;
    g.input.f=t<2150?1:t%320>200?-1:0;
    g.input.jump=t%713===50;g.input.duck=t%498>420;
    g.step();
  };
  const start=()=>make(99939446,{flashMode:true,classicFlash:true,count:4,flashSide:1});
  const a=start(),b=start();
  for(let t=0;t<3301;t++){move(a,t);move(b,t)}
  b.checkpoint=b.history.before(5.30);
  const ai=b.checkpoint.bots[0].ai;
  assert(ai.remember);assert.equal(ai.goal,ai.remember);assert.equal(ai.plan.at(-1),ai.remember);
  b.ended=true;assert(b.rewind());
  move(b,3300);
  for(let t=3301;t<5500;t++){
    move(a,t);move(b,t);
    if(t%100===99){
      assert.deepEqual(b.bots,a.bots);
      assert.deepEqual(b.player,a.player);
      for(const k of ['rng','botRandom','aiRandom','peekRandom'])assert.equal(b[k].state(),a[k].state());
    }
  }
}
console.log('PASS B preserves linked shots and AI plans, separates unrelated shots and survives ring reuse');
