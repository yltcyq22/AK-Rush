import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Match} from '../src/match.js';
import {DEG,steady,eye} from '../src/physics.js';
import {angle,dist} from '../src/arena.js';
import {roundData} from '../src/analysis.js';
import {resultNotes,resultTitle,transferRecord,recordCount,statRows} from '../src/training.js';
import {summarize} from '../src/diary.js';
import {setViewport} from '../src/view.js';

function start(practice,seed,extra={}){
  const g=new Match(undefined,seed);
  g.configure({prep:0,infinite:true,practice,...extra});g.reset();
  setViewport(g,16/9,1);
  return g;
}
const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
const fire=g=>{g.triggerDown();g.input.shoot=false};
function aim(g,b=g.bots[0]){
  const p=g.player;p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p),dist(p,b))-p.ry;
}
for(const zoomAt of [74,75]){
  for(let i=0;i<100;i++){
    const g=start(1,i*91,{primary:'awp'});
    g.input.s=g.drill.side;tick(g,650);g.input.s*=-1;tick(g,zoomAt);
    const a=g.attempt;g.scope();assert.equal(g.attempt,a);assert(!a.reached);
    tick(g,82-zoomAt);g.input.s=0;tick(g,118);aim(g);g.rng=()=>0;fire(g);
    assert(g.win&&g.stats.braked===1&&g.lastShot.ok);
    assert.equal(g.lastShot.offset,zoomAt===74?54:56);
  }
}
console.log('PASS 200 scoped brakes across the 74/75 ms boundary');
for(const stopBurst of [false,true])for(let i=0;i<50;i++){
  const g=start(1,i,{stopBurst});g.rng=()=>0;
  g.input.s=g.drill.side;tick(g,660);g.input.s=0;tick(g,1000);
  g.input.f=1;tick(g,410);g.input.f=-1;
  while(!steady(g.player))g.step();g.input.f=0;
  for(let j=0;j<3&&!g.ended;j++){aim(g);fire(g);tick(g,100)}
  assert(!g.win&&g.stats.hits===1&&g.stats.kills===1&&g.stats.braked===0&&g.metrics.stops===1&&!g.metrics.stopsReady);
}
console.log('PASS 100 W/S attempts rejected in single and burst drills');
const keys=new Set();
for(const level of [0,1,2])for(const headOnly of [true,false]){
  for(const gun of ['ak','awp','deagle','mixed']){
    const primary=gun==='ak'?'ak':'awp',g=start(3,3,{primary,prep:3,level,headOnly});
    g.rng=()=>0;
    if(gun==='deagle')g.weaponKey('Digit2');
    tick(g,3000);
    for(const [i,b] of g.bots.entries()){
      if(i===1&&gun==='mixed'){g.weaponKey('Digit2');tick(g,1000)}
      aim(g,b);fire(g);tick(g,g.player.weapon==='ak'?100:g.player.weapon==='awp'?1455:225);
    }
    assert(g.win);assert.equal(g.recordIndex,transferRecord(g,gun));keys.add(g.recordIndex);
    assert.equal(g.transferGun,gun);assert.equal(roundData(g).mode,'transfer_'+gun);
    assert.equal(g.session.transferBest[gun],g.scoredSeconds);
    if(primary!==gun)assert(!Number.isFinite(g.session.best));
    if(gun==='deagle'){assert.equal(statRows(g)[2][0],'沙鹰 最佳');assert(Math.abs(g.scoredSeconds-.675)<1e-6)}
  }
}
assert.equal(keys.size,24);assert(Math.min(...keys)>=234&&Math.max(...keys)<recordCount);
const day=[['2026-12-27',{transfer:{rounds:2},transfer_ak:{rounds:3},transfer_deagle:{rounds:1}}]];
for(const [key,n] of [['transfer',6],['transfer_ak',3],['',6]])assert.equal(summarize(day,0,key,new Date(2026,11,28)).curr.rounds,n);
console.log('PASS 24 new transfer records, mixed weapons, legacy aggregate');
for(const duration of [0,1,4])for(let i=0;i<80;i++){
  const g=start(4,i*7919);while(!g.flick.exposed)g.step();tick(g,135+i%8);
  const p=g.player,b=g.bots[0],a=angle(p,b);
  p.yaw=a+Math.sign(a)*DEG*1.5;
  if(duration===0)g.trackLook();
  tick(g,duration);aim(g);g.rng=()=>0;fire(g);
  assert(g.win&&g.flick.reversals===1&&g.flick.over>=1.49);
  assert(g.flick.path.some(v=>Math.abs(v.x-v.tx)>=1.49)&&g.flick.path.length<=192);
  assert.equal(g.flick.entryMS,null);
}
console.log('PASS 240 short corrections including two inputs within a tick');
let natural=0;
for(let i=0;i<500;i++){
  const g=start(4,i);g.scope();g.scope();
  while(!g.flick.exposed)g.step();
  const f=g.flick;
  assert.equal(f.entered,null);
  while(f.entered==null&&g.scoredSeconds<1.9)g.step();
  if(f.entered==null){aim(g);g.trackLook()}else natural++;
  assert(f.entered>f.exposed&&f.entryMS>0);
  tick(g,83);aim(g);g.rng=()=>0;fire(g);
  assert(g.win);assert.equal(f.entryShotMS,83);assert.equal(f.firstShot,f.entryMS+83);
  assert.equal(roundData(g).m.entrySum,f.entryMS);
}
assert(natural>100);
console.log('PASS 500 second-zoom entries, natural crossings',natural);
for(let i=0;i<3;i++){
  const g=start(1,i+7,{stopBurst:true,infinite:false});
  g.triggerDown();tick(g,24000);assert(g.ended&&!g.win&&g.stats.shots===120);
  assert.equal(resultTitle(g),'弹药耗尽');assert.equal(g.session.rounds,1);
  g.reset(true);assert.equal(g.player.mag,30);assert.equal(g.player.reserve,3);
}
{
  const g=start(1,5,{stopBurst:true,infinite:false});g.rng=()=>0;
  g.player.mag=3;g.player.reserve=0;g.input.s=g.drill.side;tick(g,520);g.input.s*=-1;
  while(!steady(g.player))g.step();g.input.s=0;
  for(let k=0;k<3;k++){aim(g);if(k<2)g.player.pitch=1;fire(g);tick(g,100)}
  assert(g.win&&g.player.mag===0);
}
console.log('PASS 120 rounds exhausted and a last-bullet win');
let deaths=0;
for(let i=0;i<500&&deaths<33;i++){
  const g=start(0,i*7919,{classicFlash:true,flashMode:true,advancedFlash:true,flashSide:i%2?1:-1});
  if(g.duel.type!=='double')continue;
  const p=g.player;g.rng=()=>0;g.input.s=g.flashSide;tick(g,490);g.input.s=0;
  for(let j=0;j<17500&&!g.ended;j++){
    const d=g.duel,b=g.bots[d.index];
    if(d.phase==='flight'&&g.clock-d.cast>.16)p.yaw=g.flashSide*1.9;
    if(d.pop!=null&&g.clock-d.pop>.07)p.yaw=0;
    if(d.visibleAt!=null&&g.clock-d.visibleAt>.19){
      aim(g,b);if(!d.index&&g.clock-d.visibleAt>.205)fire(g);
    }
    g.step();
  }
  if(g.stats.kills===1&&g.player.hp===0&&g.duel.previous?.dodged&&g.duel.dodged){
    deaths++;
    assert.equal(resultTitle(g),'第二个出口阵亡');
    const notes=resultNotes(g);assert.match(notes[0],/背闪成功.*击杀/);assert.match(notes[1],/背闪成功.*阵亡/);
    const m=roundData(g).m;assert.equal(m.dodges,2);assert.equal(m.flashKills,1);
  }
}
assert.equal(deaths,33);
console.log('PASS 33 double flash deaths with both exits scored');
for(let k=0;k<30;k++){
  const g=start(0,k*7919+7,{prep:3,count:5});tick(g,2850);aim(g,g.bots[2]);
  g.triggerDown();tick(g,151);g.input.shoot=false;
  assert.equal(g.metrics.prefires,1);assert(!g.metrics.reactions);
  const m=roundData(g).m;assert.equal(m.contactsScored,1);assert.equal(m.responses,0);
}
{
  const g=start(0,7,{count:3});g.think=()=>{};g.rng=()=>0;
  const b=g.bots[0];Object.assign(g.player,{x:6,z:6,yaw:0});
  Object.assign(b,{x:6,z:-6});tick(g,240);g.observe(b);tick(g,200);aim(g,b);fire(g);
  const m=roundData(g).m;assert.equal(m.responses,1);assert.equal(m.responseSum,200);assert(!m.prefires);
}
{
  const g=start(0,11,{count:3});g.think=()=>{};g.rng=()=>0;
  const b=g.bots[0];Object.assign(g.player,{x:6,z:6,yaw:0});
  Object.assign(b,{x:6,z:-6});tick(g,240);aim(g,b);g.observe(b);fire(g);
  const m=roundData(g).m;assert.equal(m.sameTick,1);assert.equal(m.responses,0);assert(!m.prefires);
}
console.log('PASS 30 prefires excluded, same-tick click separated, 200 ms response retained');
const ctx=vm.createContext({});vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core;
c.start(JSON.stringify({prep:0,sensitivity:1,practice:4,level:0,volume:0,cross:5}),true,true,0);
for(let t=1;t<=10;t++)c.tick(t/10,1440,900,144);
const before=JSON.parse(c.state()),a=angle(before.player,before.bots[0]);
const v=a/(.022*DEG),extra=Math.sign(v)*78;
c.packets.set([v+extra,0,1.0001,-extra,0,1.0002]);c.motionBatch(2);c.input('click',1,0,1.0003);
const f=JSON.parse(c.state()).flick;assert.equal(f.reversals,1);assert(f.over>=1.7);
console.log('PASS native submillisecond reversal');
