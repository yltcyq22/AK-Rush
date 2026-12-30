import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {DEG,eye,steady,readyToAim,damage,fire,traceBullet} from '../src/physics.js';
import {angle,dist} from '../src/arena.js';
import {shotTip,shotColor,resultTitle} from '../src/training.js';
import {roundData} from '../src/analysis.js';
import {observation} from '../src/learning.js';
import {stopIndicator} from '../src/practice.js';

const tick=(g,n)=>{while(n-->0&&!g.ended)g.step()};
function start(delay=0,brake=true,opts={},seed=15){
  const events=[];
  const g=new Match((event,...data)=>{if(['hit','kill','end','accuracy'].includes(event))events.push([event,...data])},seed);
  g.configure({prep:0,practice:1,infinite:false,...opts});g.reset();
  g.events=events;
  assert.equal(g.bots[0].hp,100);
  const s=g.input.s=g.drill.side;
  tick(g,760);g.input.s=brake?-s:0;
  for(let n=0;n<400&&!steady(g.player);n++)g.step();
  assert(steady(g.player));g.input.s=0;tick(g,delay);
  return g;
}
function shoot(g,height=0){
  const p=g.player,b=g.bots[0];
  p.yaw=angle(p,b)-p.rx;p.pitch=Math.atan2(eye(b)-eye(p)-height,dist(p,b))-p.ry;
  g.rng=()=>0;
  const raw=traceBullet(fire(structuredClone(p),g.rng,0),[b],p.weapon,true,false).contacts[0];
  const before=b.hp,dmg=g.stats.dmg;
  g.triggerDown();g.input.shoot=false;
  const amount=raw&&(!g.headOnly||raw.zone==='head')?raw.penetratedDamage??damage(raw.zone,raw.t,true,p.weapon):0;
  assert.equal(g.stats.dmg-dmg,amount);assert.equal(b.hp,Math.max(0,before-amount));
  return amount;
}
const state=g=>stopIndicator(g,readyToAim(g.player))?.label;
for(const stopBurst of [false,true])for(const seed of [15,26])for(const [delay,brake] of [[0,true],[99,true],[100,true],[101,true],[268,true],[130,false],[700,false]]){
  const g=start(delay,brake,{stopBurst},seed),pass=brake&&delay<=100;
  assert.equal(state(g)==='可开火',pass);
  assert(shoot(g)>=100);
  assert(g.ended&&g.stats.hs===1&&g.stats.hits===1&&g.stats.kills===1&&g.session.kills===1);
  assert.equal(g.win,pass);assert.equal(g.session.wins,+pass);
  assert.equal(g.stats.braked,+pass);assert.equal(g.stats.moving,1);
  assert.equal(state(g),pass?'急停成功':'急停失败');
  assert.equal(shotColor(g.lastBrake),pass?0x74e3af:0xff7659);
  assert.equal(g.events.filter(e=>e[0]==='hit').length,1);
  assert.equal(g.events.filter(e=>e[0]==='kill').length,1);
  assert.equal(g.events.at(-1)[0],'end');
  if(!pass){
    assert.equal(resultTitle(g),'已击杀 · 急停失败');
    assert.match(shotTip(g.lastBrake),brake?/急停失败 · 停稳后 (101|268) ms/:/未反向急停/);
    assert.equal(g.session.best,Infinity);
  }
  const {m,mode}=roundData(g);
  assert.deepEqual([m.stops,m.stopsReady||0,m.stopsHit||0,m.openHits,m.kills,m.wins],[1,+pass,+pass,1,1,+pass]);
  assert.deepEqual(observation(mode,m).stopFirst,[+pass,1]);
  assert.equal(roundData(g),null);
}
for(const stopBurst of [false,true])for(const delay of [25,268]){
  const g=start(delay,true,{stopBurst});
  for(const hp of [74,48,22,0]){
    assert.equal(shoot(g,.36),26);assert.equal(g.bots[0].hp,hp);
    assert.equal(g.ended,hp===0);tick(g,100);
  }
  assert.equal(g.win,delay===25);assert.equal(g.stats.hits,4);assert.equal(g.stats.dmg,104);
  assert.equal(g.metrics.stops,1);assert.equal(g.stats.moving,1);
  assert.equal(g.drill.burstHits,delay===25&&stopBurst?3:0);
  assert.equal(g.lastBrake.offset,delay);
}
for(const opts of [{primary:'awp'},{startPistol:true},{startPistol:true,secondary:'usp'}]){
  const g=start(268,true,opts);assert(shoot(g)>0);assert.equal(g.stats.hits,1);assert.equal(g.win,false);
  assert.equal(shotColor(g.lastShot),0xff7659);
}
{
  const g=start(101,true,{headOnly:true});assert.equal(shoot(g,.36),0);assert.equal(g.stats.hits,0);
  tick(g,100);shoot(g);assert.equal(g.stats.kills,1);assert(!g.win);
}
{
  const g=start();assert.equal(shoot(g,4),0);tick(g,100);shoot(g);
  assert.equal(g.stats.braked,1);assert.equal(g.stats.kills,1);assert(!g.win);
  assert.equal(resultTitle(g),'已击杀 · 首发未中');
}
{
  const g=start(268,true,{stopBurst:true});shoot(g,.36);
  g.input.s=-g.drill.side;tick(g,390);g.input.s*=-1;while(!steady(g.player))g.step();g.input.s=0;
  assert.equal(g.bots[0].hp,74);shoot(g,.36);assert.equal(g.bots[0].hp,48);
  tick(g,100);shoot(g,.36);tick(g,100);shoot(g,.36);assert(g.win);
  assert.equal(g.stats.braked,1);assert.equal(g.stats.moving,2);assert.equal(g.metrics.stopsHit,1);
  g.reset(true);assert.equal(g.bots[0].hp,100);assert(!g.drill.opener&&!g.lastBrake);
}
// A click before the speed gate can kill immediately, before an exact
// negative offset is available. A survivor gets the measured offset later.
for(const body of [false,true]){
  const g=new Match(undefined,15);g.configure({prep:0,practice:1});g.reset();
  g.input.s=g.drill.side;tick(g,760);g.input.s*=-1;tick(g,55);
  assert(shoot(g,body?.36:0)>0);
  if(body){
    assert.equal(g.bots[0].hp,74);tick(g,20);g.input.s=0;
    assert.equal(g.lastBrake.offset,-20);assert.match(shotTip(g.lastBrake),/提前 20 ms/);
    tick(g,80);shoot(g);
  }
  assert.equal(g.stats.kills,1);assert(!g.win&&!g.metrics.stopsReady&&!g.metrics.stopsHit);
  assert.equal(g.metrics.stops,1);assert.equal(g.stats.moving,1);assert.equal(state(g),'急停失败');
}
{
  const g=start(30);g.player.land=.05;shoot(g);
  assert.equal(g.stats.kills,1);assert(!g.win);assert.equal(shotColor(g.lastBrake),0xff7659);
  assert.match(shotTip(g.lastBrake),/落地恢复/);
}
{
  const g=start(20,true,{stopBurst:true});
  for(let i=0;i<6;i++){shoot(g,i===0?.36:4);tick(g,100)}
  assert.equal(g.drill.burstHits,1);shoot(g);
  assert.equal(resultTitle(g),'已击杀 · 连射未达标');
  assert(!g.win&&g.stats.kills===1&&g.stats.braked===1);
}
console.log('PASS 10.29.1 live damage, independent grading, timing boundaries, spray grouping, head-only, retries, session and coach');
// Exact timing via native input packets. Use an injected clock only to keep
// the engine seed fixed. The production weapon, spread and trace are intact.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx=vm.createContext({Date:class extends Date{static now(){return 15}}});
vm.runInContext(readFileSync(process.env.STOP_NATIVE_CORE||'mac/core.js','utf8'),ctx);
const core=ctx.core,read=()=>JSON.parse(core.state());
for(const [brake,delay] of [[true,100],[true,101],[true,268],[false,130]]){
  const records=[];
  ctx.pushSummary=json=>records.push(JSON.parse(json));
  core.start(JSON.stringify({prep:0,practice:1,stopSide:-1,volume:0,review:true,coach:true,sensitivity:1,autoNext:false,level:1,cross:5,best:[]}),true,true,0);
  const frame=ms=>core.tick(ms/1000,1280,720,144);
  core.input('key','KeyA',1,0);
  for(let t=100;t<760;t+=100)frame(t);
  core.input('key','KeyA',0,.760);
  if(brake)core.input('key','KeyD',1,.760);
  const ready=760+(brake?75:207);
  frame(830);
  if(!brake)frame(930);
  core.input('key','KeyD',0,ready/1000);
  for(let t=ready+100;t<ready+delay;t+=100)frame(t);
  frame(ready+delay);
  const {player:p,bots:[b]}=read(),at=(ready+delay)/1000;
  core.input('move',angle(p,b)/(.022*DEG),0,at);
  core.input('click',1,0,at);core.input('click',0,0,at);
  const n=frame(ready+delay+2),g=read();
  assert.equal(g.lastBrake.offset,delay);
  assert(g.ended&&g.stats.kills===1&&g.stats.hs===1&&g.stats.dmg>100);
  assert.equal(g.win,brake&&delay<=100);
  assert.equal(g.stats.braked,+g.win);
  assert.equal(records.length,1);assert.equal(records[0].m.kills,1);
  assert.equal(records[0].m.wins,+g.win);
  assert(n>0&&core.ui.every(Number.isFinite));
}
console.log('PASS native core input, HUD buffers, damage and summary at 100/101/268 ms and coasting at 130 ms');
