import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Match} from '../src/match.js';
import {angle,dist} from '../src/arena.js';
import {eye,guns} from '../src/physics.js';
import {setViewport} from '../src/view.js';
import {roundData} from '../src/analysis.js';
import {drillHint,drillReview} from '../src/flash.js';
import {engagementShot,engagementDown,engagementNotes} from '../src/engagement.js';

function start(options,seed=53){
  const g=new Match(undefined,seed);
  g.configure({prep:0,level:0,...options});g.reset();setViewport(g,16/9,1);
  return g;
}
function tick(g,n){while(n-->0)g.step()}
function aim(g){
  const p=g.player,b=g.bots[0];
  p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-.22-eye(p),dist(p,b))-p.ry;
  g.trackLook();
}
function fire(g){g.triggerDown();g.input.shoot=false}
for(let seed=1;seed<=32;seed++){
  const g=start({practice:4,infinite:seed%2===0,startPistol:true,secondary:'usp'},seed);
  const p=g.player;
  g.rng=()=>0;
  while(!g.flick.exposed&&g.clock<2)g.step();
  assert(g.flick.exposed!=null);assert.equal(p.weapon,'awp');
  g.scope();p.pitch=.55;fire(g);
  assert(p.rescope&&p.cool>1.45&&!g.ended);
  const mag=p.mag;
  assert.equal(mag,guns.awp.size-seed%2);
  g.weaponKey('Digit3');g.weaponKey('Digit2');
  assert.equal(p.weapon,'knife');assert(p.holster.awp.cool>1.45);
  assert(!p.zoom&&!p.rescope&&!g.input.shoot&&!g.input.tap);
  g.scope();fire(g);assert.equal(g.stats.shots,1);
  g.weaponKey(seed%2?'KeyQ':'Digit1');
  tick(g,1267);assert.equal(p.weapon,'awp');assert.equal(p.mag,mag);
  assert(!p.draw&&p.cool>0);fire(g);assert.equal(g.stats.shots,1);
  tick(g,188);assert(!p.cool&&!p.zoom);
  g.scope();aim(g);tick(g,100);aim(g);fire(g);
  assert(g.win&&g.ended);assert.equal(g.stats.shots,2);
  assert.equal(g.flick.scopeMS,100);
  const score=()=>JSON.stringify([g.recordIndex,g.stats,g.flick,g.metrics,g.session]);
  const result=score();
  g.pinned=seed%2===1;g.weaponKey('Digit3');tick(g,500);assert.equal(p.weapon,'knife');
  assert(!p.draw);g.weaponKey('KeyQ');tick(g,1500);assert.equal(p.weapon,'awp');
  assert(!p.zoom&&!p.rescope);assert.equal(score(),result);
  g.reset(true);assert.equal(g.player.weapon,'awp');assert.equal(g.stats.shots,0);
}
for(const key of ['Digit3','KeyQ','zoom']){
  const g=start({practice:4});const p=g.player;g.rng=()=>0;
  while(!g.flick.exposed&&g.clock<2)g.step();
  g.scope();aim(g);const entry=g.flick.entryMS;assert(entry!=null);
  if(key==='zoom'){g.scope();g.scope()}
  else{g.weaponKey(key);g.weaponKey('Digit1')}
  assert.equal(g.flick.entered,null);
  tick(g,1300);g.scope();aim(g);tick(g,104);aim(g);fire(g);
  assert(g.win);assert.equal(g.flick.entryMS,entry);
  assert.equal(g.flick.entryShotMS,104);assert.equal(g.flick.scopeMS,104);
  tick(g,1550);assert(!p.zoom&&!p.rescope);
}
console.log('PASS flick holster, manual scope, cooldown, ammo, score, retry, re-entry and no post-round zoom');
{
  const g=start({flashMode:true,flashSide:1});
  g.player.yaw=Math.PI;g.input.s=-1;tick(g,490);g.input.s=0;
  for(let n=0;n<5000&&g.duel.pop==null;n++)g.step();
  const d=g.duel;
  assert(g.flashFive&&d.pop!=null&&!d.wasFacing&&!d.covered&&!d.dodged);
  assert.match(drillHint(g),/提前背身/);assert.match(drillReview(g)[0],/提前背身/);
  for(const [flags,expected] of [[{covered:true},'遮挡'],[{covered:false,wasFacing:true},'中闪'],[{dodged:true},'背闪成功'],[{real:false,type:'fake'},'假闪'],[{type:'dry'},'干拉']]){
    Object.assign(d,flags);assert(drillReview(g)[0].includes(expected));
  }
}
for(const groups of [[1,2],[2,1],[3],[1,1,1]]){
  const g=start({practice:8,angleCount:3,primary:'awp'});let id=0,t=.25;
  for(const size of groups){
    const hits=g.bots.slice(id,id+size).map(target=>({target}));
    engagementShot(g,hits,t,true);
    for(const {target} of hits){target.hp=0;engagementDown(g,target,t);id++;g.stats.kills++}
    t+=.25;
  }
  const m=roundData(g).m;
  assert.equal(!!m.pairCollateral,groups.length<3);
  assert.equal(!!m.pairTransfers,groups.length>1);
  if(groups.length>1)assert.equal(m.pairTime,250);
  if(groups.length<3)assert.match(engagementNotes(g).join(' '),groups.length===1?/一枪三杀/:/一枪双杀/);
}
console.log('PASS flash outcomes and triple crossfire collateral combinations');
const ctx=vm.createContext({});vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core,read=()=>JSON.parse(c.state());
c.start(JSON.stringify({prep:0,sensitivity:1,practice:4,level:0,volume:0,cross:5}),true,true,0);
c.input('scope',1,0,.01);c.input('click',1,0,.02);c.input('click',0,0,.021);
c.input('key','Digit3',1,.022);assert.equal(read().player.weapon,'knife');
c.input('key','KeyQ',1,.023);assert.equal(read().player.weapon,'awp');
assert.equal(read().stats.shots,1);assert(!read().player.rescope);
console.log('PASS native core scope, shot and quick switch input packets');
