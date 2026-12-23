import assert from 'node:assert/strict';
import {X,Z,R,EYE,spawn,cover,pathFree,isFree,canSee} from '../src/arena.js';
import {person,move,STEP,updateGun,spread,reload,damage} from '../src/physics.js';
import {Match} from '../src/match.js';
const outer=cover.filter(c=>c.label==='outer');
assert.equal(outer.length,4);
assert.equal(2*Z,32.512);
for(const end of [-1,1])for(const side of [-1,1]){
  const b=outer.find(o=>o.x*side>0&&o.z*end>0);
  assert(b&&X-Math.abs(b.x)-b.w/2>2*R);
  const back=end*15.44,front=end*10.99;
  assert(pathFree({x:side*7,z:back},{x:side*11.8,z:back}));
  assert(!canSee({x:b.x,z:back},EYE,{x:b.x,z:front},EYE));
  for(const x of [side*7,side*11.8])for(const [start,stop] of [[back,front],[front,back]]){
    assert(pathFree({x,z:start},{x,z:stop}));
    const p=person(0,'YOU',x,start,0),dir=Math.sign(stop-start);
    for(let n=0;n<2000&&dir*(stop-p.z)>0;n++)move(p,0,dir,false,false,false,STEP);
    assert(isFree(p.x,p.z)&&Math.abs(p.z-stop)<.01&&p.x===x);
  }
}
console.log('PASS 4 mirrored outer covers, 16 traversals, 4 back passages, sight blocking');
const rec=new Set();
for(const primary of ['ak','awp'])for(const count of [3,4,5])for(const level of [0,1,2]){
  const g=new Match(()=>{},count+level);
  g.configure({count,primary,level});g.reset();rec.add(g.recordIndex);
  const p=g.player;
  assert.equal(g.bots.length,count);
  assert.equal(g.bots.at(0).ai.slot,0);assert.equal(g.bots.at(-1).ai.slot,4);
  assert(g.bots.every((b,i)=>b.id===i+1&&b.weapon==='ak'));
  assert.equal(p.weapon,primary);
  if(primary==='awp')g.scope();
  g.input.f=1;g.triggerDown();g.input.shoot=false;
  for(let i=0;i<3000;i++)g.step();
  assert.equal(g.freeze,0);assert.equal(g.stats.shots,0);assert.equal(p.z,spawn.z);
  assert.equal(p.focus,0);
  p.x=6.55;p.pitch=-.034;
  for(let i=0;i<count;i++){
    const bot=g.bots[i];
    bot.x=p.x;bot.z=p.z-10;
    for(let j=0;j<(primary==='ak'?4:1);j++){
      g.triggerDown();g.input.shoot=false;
      for(let k=0;k<1750;k++)updateGun(p,STEP);
    }
    assert.equal(bot.hp,0);assert.equal(g.stats.kills,i+1);assert.equal(g.ended,i===count-1);
  }
  assert(g.win);assert.equal(g.session.wins,1);
}
assert.equal(rec.size,18);
console.log('PASS 18 loadout, count & difficulty combinations, full rounds and records');
const g=new Match(()=>{},48);g.configure({primary:'awp',count:3});g.reset();g.freeze=0;
for(const b of g.bots)b.ai.wake=100;
const p=g.player;
const wait=n=>{for(let i=0;i<n;i++)g.step()};
const loose=spread(p);g.scope();const justScoped=spread(p);wait(155);
assert(loose>justScoped&&justScoped>spread(p)*20);
p.vx=100;assert(spread(p)>justScoped);p.vx=0;
g.scope();wait(160);g.triggerDown();assert.equal(p.zoom,0);wait(1600);
assert.equal(p.zoom,2);assert.equal(p.mag,9);assert.equal(g.stats.shots,1);
g.triggerDown();g.weaponKey('Digit2');wait(450);assert.equal(p.zoom,0);
g.triggerDown();wait(460);assert.equal(p.mag,6);assert.equal(g.stats.shots,3);
assert(reload(p));wait(850);g.weaponKey('KeyQ');assert.equal(p.mag,8);assert.equal(p.reload,0);
wait(999);g.weaponKey('Digit2');wait(455);assert.equal(p.mag,6);
assert(reload(p));wait(2200);assert.equal(p.mag,7);assert.equal(p.reserve,2);
g.weaponKey('Digit1');wait(1000);assert.equal(p.mag,8);assert.equal(p.reserve,3);
assert(reload(p));wait(3700);assert.equal(p.mag,10);assert.equal(p.reserve,2);
g.triggerDown();assert(p.cool>1.4);g.weaponKey('Digit3');g.weaponKey('Digit1');wait(1000);
assert(!p.draw&&p.cool>0);g.triggerDown();assert.equal(p.mag,9);
assert(damage('chest',30,true,'awp')>=100&&damage('leg',8,true,'awp')<100);
assert(damage('head',30,true,'deagle')>100);
console.log('PASS zoom, cooldown, held trigger, reload interruption and independent ammo');
// The tenth shot empties the AWP. Only this shot should trigger an
// automatic reload. The pistol and earlier rounds keep their own state.
const ten=new Match(()=>{},161);
ten.configure({primary:'awp',count:3});ten.reset();ten.freeze=0;
for(const bot of ten.bots)bot.ai.wake=99;
const awp=ten.player;
awp.pitch=.4;
for(let i=0;i<10;i++){
  assert.equal(awp.mag,10-i);assert.equal(awp.reload,0);
  assert.equal(awp.reserve,3);ten.triggerDown();ten.input.shoot=false;
  assert.equal(ten.stats.shots,i+1);
  assert.equal(awp.mag,9-i);
  for(let tick=0;tick<1500;tick++)ten.step();
}
assert(awp.reload>0);assert.equal(awp.mag,0);
for(let tick=0;tick<2400;tick++)ten.step();
assert.equal(awp.mag,10);assert.equal(awp.reserve,2);
assert.equal(awp.holster.deagle.mag,7);
ten.reset();assert.equal(ten.player.mag,10);assert.equal(ten.player.reserve,3);
console.log('PASS AWP 10 shots, automatic reload to 10, full new round');
await import('../mac/core.js');
const c=globalThis.core;
let high=0;
for(const count of [3,4,5]){
  c.start(JSON.stringify({count,primary:'awp',level:0,best:Array(18).fill(0),sensitivity:1.2,viewMode:1,autoNext:false,cross:5,follow:false,marker:true,volume:.5,coach:true,color:0}),true,true,0);
  for(let i=0;i<=262;i++){
    const t=i/60;
    if(i===25)c.input('scope',1,0,t);
    if(i===65)c.input('key','Tab',1,t);
    if(i===181)c.input('click',1,0,t);
    if(i===183)c.input('key','Digit2',1,t);
    if(i===229)c.input('click',1,0,t);
    const n=c.tick(t,1680,1050,60);
    assert(n>0&&n<8192);high=Math.max(high,n);
    if(i%10===0){
      assert(c.ui.subarray(0,n*8).every(Number.isFinite));
      assert(c.mats.every(Number.isFinite));
    }
    if(i===180)assert.equal(JSON.parse(c.state()).player.zoom,1);
    c.clearSounds();
  }
  const record=JSON.parse(c.state());
  assert.equal(record.bots.length,count);assert.equal(record.player.mag,6);
  assert.equal(record.player.holster.awp.mag,9);assert.equal(record.stats.shots,2);
}
console.log('PASS native core, all counts, HUD high water mark',high);

// On lower-quality Metal drawables a subpixel stroke between rows can
// disappear. Verify both solid diameters and the zero-spread shot axis.
const {vec3}=await import('gl-matrix');
const {fire}=await import('../src/physics.js');
for(const viewMode of [0,1]){
  c.start(JSON.stringify({primary:'awp',count:3,viewMode,sensitivity:1.2,volume:0,cross:5,follow:true,color:0}),true,true,0);
  c.input('move',430,78,.01);
  for(const zoom of [1,2]){
    const start=zoom*.5;
    c.input('scope',1,0,start);
    c.tick(start+.09,1280,720,60);
    for(const [w,h] of [[854,480],[1280,720],[1366,768],[1440,810],[1920,1080],[2560,1440],[3840,2160]]){
      const n=c.tick(start+.2,w,h,60);
      const {player}=JSON.parse(c.state());
      assert.equal(player.zoom,zoom);
      assert.equal(player.focus,0);
      const ray=fire(player,()=>0);
      const center=vec3.transformMat4(vec3.create(),[ray.x+ray.dx*30,ray.y+ray.dy*30,ray.z+ray.dz*30],c.mats);
      assert(Math.hypot(center[0]*w/2,center[1]*h/2)<.01);
      const spans=[];
      for(let i=0;i<n*8;i+=48){
        const v=c.ui;
        if(Math.round(v[i+4]*255)!==4||v[i+7]!==1)continue;
        const x=v[i]*w/2,y=v[i+1]*h/2,dx=(v[i+8]-v[i])*w/2,dy=(v[i+1]-v[i+17])*h/2;
        if(Math.abs(x+dx/2)<.001&&Math.abs(y-dy/2)<.001)spans.push([dx,dy]);
      }
      assert.equal(spans.length,2);
      const [[wide,thin],[narrow,tall]]=spans;
      assert(thin>=1.999&&Math.abs(thin-narrow)<.001);
      assert(Math.abs(wide-h*.93)<.001&&Math.abs(tall-wide)<.001);
    }
  }
}
console.log('PASS AWP cross, 2 view modes, 2 zoom levels, 7 render sizes, shot axis centered');

// Test the event stream that is actually consumed by the Mac audio mixer.
for(const customAWP of [false,true]){
  c.start(JSON.stringify({primary:'awp',count:3,level:0,volume:.5,customAWP,cross:5,sensitivity:1.2,color:0}),true,true,-3);
  for(let i=1;i<=90;i++)c.input('move',0,0,i/30-3);
  const voices=()=>Array.from({length:c.channels[0]},(_,i)=>c.channels[7*i+1]);
  c.clearSounds();c.input('click',1,0,.002);
  assert(voices().includes(14));assert.equal(voices().includes(16),!customAWP);
  if(!customAWP)assert.equal(c.channels[7*voices().indexOf(16)+7],1);
  c.clearSounds();c.input('key','Digit2',1,.05);
  assert(voices().includes(-2));
  for(let i=1;i<=6;i++)c.input('move',0,0,.05+i*.1);
  c.clearSounds();c.input('click',1,0,.65);assert(voices().includes(15));
}
console.log('PASS AWP shot and bolt, cancel on swap, no double bolt with custom recording');
