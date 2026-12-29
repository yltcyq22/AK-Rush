import {loseDuel} from './preaim-fixture.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {updateCourse,guardDown} from '../src/course.js';
import {roundData} from '../src/analysis.js';
import {describeDeath} from '../src/practice.js';
import {canSee} from '../src/arena.js';
import {eye} from '../src/physics.js';
import {actions} from '../src/diary.js';
import {recommend,weakLabel} from '../src/plan.js';

function setup(count=5){
  const g=new Match(undefined,0);g.configure({prep:0,count,behavior:2});g.reset();
  const p=g.player,b=g.bots.at(-1);
  Object.assign(p,{x:6,z:5,yaw:0,pitch:0});
  for(const a of g.bots)a.hidden=a!==b;
  Object.assign(b,{x:6,z:-8,yaw:Math.PI,pitch:0});
  Object.assign(b.ai,{wake:0,lane:null,midPeek:false});
  return {g,p,b,flank:g.bots[0]};
}
function die(g,b){
  g.lastEnemy=b;g.death=describeDeath(g,b,'body');g.finish(false);
  assert(g.tape.ready);return g.tape;
}
function twice(fire=false){
  const {g,p,b}=setup();
  for(let ms=0;ms<1700;ms++){
    g.clock=ms/1000;
    // Leave cover twice. The first time the player sees the bot first.
    // In the second duel the bot sees the player first.
    p.x=ms<100||ms>=300&&ms<1300?1:6;p.z=10.97;
    p.yaw=ms>=1300&&ms<1350?Math.PI:0;
    if(ms>=150)g.think(b,0);else if(ms>=100)g.observe(b);
    if(ms===210||fire&&ms===1450)g.contacts[b.id].fire=g.clock;
    if(ms%20===0)g.tape.take(g);
  }
  assert.equal(g.contacts[b.id].first,1.35);
  return {g,t:die(g,b)};
}
test('a second peek uses the latest player and bot contact and pauses there',()=>{
  const {g,t}=twice();
  assert.equal(Math.round(t.mark*1000),1350);
  assert.equal(t.lead,'对手先发现 50 ms');
  assert.equal(g.death.seen,1350);
  assert.equal(t.event,'再次接敌');
  t.key(g,'KeyK');t.advance(g,3.2);assert(t.paused);assert.equal(t.at,t.mark);
});
test('the first shot of the latest exchange takes priority',()=>{
  const {t}=twice(true);assert.equal(t.event,'首枪');assert.equal(t.mark,1.45);
});
test('an expired exchange must not supply a shot or first sighting',()=>{
  const {g,b}=setup();g.observe(b);g.contacts[b.id].fire=.12;g.tape.take(g);
  g.clock=.55;const t=die(g,b);assert.equal(t.event,'阵亡');assert.equal(t.mark,t.duration);
  assert.equal(g.death.seen,null);
});
function coverCase(x,z,state='',start=0,count=5){
  const {g,b,p,flank}=setup(count);
  Object.assign(flank,{hidden:state==='hidden',hp:state==='dead'?0:100,x,z});
  p.z=10.97;
  for(let ms=0;ms<=start+900;ms+=20){
    g.clock=ms/1000;p.x=ms<start?1:ms<start+250?2:ms<start+550?3:6;
    if(ms>=start+560)g.observe(b);
    g.tape.take(g);
  }
  return {t:die(g,b),flank,b,g};
}
test('a point covered from only the killer must be skipped',()=>{
  for(const n of [3,4,5]){
    const {t,flank,b}=coverCase(10,-8,'',2400,n);
    assert(t.ref);assert.equal(t.ref.x,2);
    for(const a of [flank,b])assert(!canSee(a,eye(a),t.ref,eye(t.ref)));
  }
});
test('no green marker with an unblocked second angle',()=>{
  const {t}=coverCase(6,9);assert.equal(t.ref,null);
});
test('dead and hidden opponents cannot veto a valid point',()=>{
  for(const state of ['dead','hidden'])assert.equal(coverCase(6,9,state).t.ref.x,3);
});
const attempt=(gates,reason='skipFail')=>actions({mode:'preaim',m:{course:1,rounds:1,gates,wins:+(gates===8),[reason]:1}});
test('preaim counts only attempted sections, distinguishes 0/8 and 7/8',()=>{
  const early=recommend(Array(3).fill(attempt(0,'pathFail')));
  const late=recommend(Array(3).fill(attempt(7,'runFail')));
  assert.deepEqual([early.success,early.n,late.success,late.n],[0,3,21,24]);
  assert.match(weakLabel(late),/回程.*移动开火/);
  const result=recommend([attempt(1),attempt(1),attempt(2,'stanceFail'),attempt(8)]);
  assert.deepEqual([result.success,result.n],[12,15]);assert.match(weakLabel(result),/去程.*近箱侧口.*漏停/);
  assert.equal(recommend(Array(3).fill(attempt(8))),undefined);
  const mixed=gates=>recommend(Array(3).fill({...attempt(gates),stop:[2,3]}));
  assert.equal(mixed(0).id,'preaim');assert.equal(mixed(7).id,'stop');
});
test('old whole-run records remain readable but are not mixed with section scores',()=>{
  const old=Array(8).fill({preaim:[0,1]});
  assert.match(weakLabel(recommend(old)),/通关/);
  const r=recommend([...old,attempt(7,'stanceFail')]);
  assert.deepEqual([r.success,r.n],[7,8]);assert.match(weakLabel(r),/站蹲/);
});
test('the 280 ms contact boundary is consistent in observation and review',()=>{
  for(const [gap,restarted] of [[.28,false],[.281,true]]){
    const {g,b}=setup();g.observe(b);g.clock=gap;
    assert.equal(describeDeath(g,b,'body').seen,restarted?null:0);
    g.observe(b);assert.equal(g.contacts[b.id].first,restarted?gap:0);
  }
});
test('the actual round summary retains the completed route and excludes B retries',()=>{
  const g=new Match(undefined,77);g.configure({practice:2,prep:0});g.reset();
  const d=g.drill;
  for(const b of g.bots){b.hp=0;guardDown(g,b)}
  Object.assign(g.player,d.exit);updateCourse(g);
  Object.assign(g.player,d.exit);updateCourse(g);
  for(const b of g.bots.slice(0,3)){b.hp=0;guardDown(g,b)}
  g.input.jump=true;g.step();assert(!g.ended);loseDuel(g);
  const record=roundData(g);
  assert.equal(record.m.wins,0);assert.deepEqual(actions(record).preaim,[7,8,'fight',8,4]);
  assert(g.rewind());g.input.jump=true;g.step();assert.equal(roundData(g),null);
});
test('only opponents present at the cue affect the reference, even if they die later',()=>{
  const {g,b,p,flank}=setup();Object.assign(flank,{hidden:false,x:6,z:9});
  for(let ms=0;ms<900;ms+=20){
    g.clock=ms/1000;p.x=ms<660?2:6;p.z=10.97;
    if(ms>=660)g.observe(b);
    if(ms>=780)flank.hp=0;
    g.tape.take(g);
  }
  const t=die(g,b);assert.equal(t.event,'初见');assert.equal(t.ref,null);
});
