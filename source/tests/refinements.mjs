import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Match} from '../src/match.js';
import {R,X,Z,canSee,randomStream,slab,starts,opponents,hulls,isFree,circleBox,pathFree} from '../src/arena.js';
import {DEG,pose,trace,eye,speed,fire,updateGun,centerRatio,mouseGain,zoomScale,boltProgress,readyToAim} from '../src/physics.js';
import {turnTip,shotTip,reviewText,plotReview} from '../src/training.js';

const tick=(g,n)=>{while(n-->0)g.step()};
function arena(opt={},seed=162){
  const g=new Match(()=>{},seed);
  g.configure({infinite:true,...opt});g.reset();g.freeze=0;
  g.think=()=>{};
  return g;
}
const near=(a,b,e=1e-7)=>assert(Math.abs(a-b)<e,JSON.stringify([a,b]));
const mark=g=>starts.findIndex(t=>t.x===g.player.x&&t.z===g.player.z);
const signature=g=>JSON.stringify([g.roundSeed,g.origin,g.bots.map(b=>[b.x,b.z,b.ai.wake,b.ai.wait,b.ai.route])]);
{
  const g=new Match(()=>{},112);
  assert.equal(mark(g),0);
  const seen=new Set();
  for(let i=0;i<180;i++){
    const last=mark(g);
    g.reset('manual');
    const id=mark(g),s=signature(g);seen.add(id);
    assert.notEqual(id,last);assert.equal(g.freeze,3000);
    g.input.s=-1;tick(g,2999);
    assert.equal(mark(g),id);assert.equal(g.clock,0);
    g.reset(true);assert.equal(signature(g),s);
    if(i%6===0){g.finish(false);g.reset('auto');g.reset(true);assert.equal(signature(g),s)}
  }
  assert.equal(seen.size,6);
  assert.equal(g.session.rounds,30);
}
console.log('PASS manual T, replay Y and previous round during the 3 s freeze');

for(const behavior of [0,1])for(const count of [3,4,5]){
  const seen=new Set();
  for(let seed=151;seed<550;seed++){
    const g=new Match(()=>{},seed);g.configure({count,behavior});g.session.rounds=1;g.reset();
    const n=mark(g);seen.add(n);
    const reserve=g.bots.find(b=>b.ai.slot===(n===4?3:1));
    assert(g.bots.filter(b=>[0,4].includes(b.ai.slot)).every(b=>b.ai.lane===null));
    if(reserve&&n===4)assert.equal(reserve.x,opponents[3][0].x);
    if(reserve&&n===1)assert.equal(reserve.x,opponents[1][1].x);
  }
  assert.equal(seen.size,6);
}
{
  const g=new Match(()=>{},162);g.session.rounds=1;g.reset();
  assert.equal(mark(g),4);
  const b=g.bots[3],p=g.player;
  // Brake behind the outer box, just before the reinforcement sightline.
  g.input.s=-1;tick(g,3257);g.input.s=1;tick(g,75);g.input.s=0;tick(g,235);
  assert.equal(speed(p),0);assert.equal(g.lanes[1],Infinity);assert.equal(b.ai.lane,1);
  for(const [x,y,z] of pose(b).arms.flat()){
    const dx=b.x-x-p.x,dy=b.y+y-eye(p),dz=b.z-z-p.z,len=Math.hypot(dx,dy,dz);
    const h=trace({x:p.x,y:eye(p),z:p.z,dx:dx/len,dy:dy/len,dz:dz/len},g.bots);
    assert.notEqual(h.target,b);
  }
}
console.log('PASS covered reserves in 3/4/5 modes and the right rear arm sightline');

for(const duration of [95,100,130,160,200,220,240,260,280,300,315,320,325,330,350]){
  const g=arena(),p=g.player,messages=[];
  g.emit=(key,r)=>{if(key==='accuracy')messages.push(shotTip(r))};
  g.triggerDown();g.input.shoot=false;g.input.s=1;tick(g,duration);
  g.input.s=-1;for(let i=0;i<100&&!readyToAim(p);i++)g.step();
  g.input.s=0;tick(g,12);g.triggerDown();tick(g,320);
  assert.equal(messages.length,2);
  assert.match(messages[1],/急停 · 开火晚 12 ms/);
  assert.equal(g.stats.moving,1);assert.equal(g.stats.braked,1);
}
console.log('PASS every new brake triggers once, even in a continuing AK burst');

const opts={scope1:centerRatio(40),scope2:centerRatio(10)};
for(const gaps of [[100,100,100],[9,21,46],[0,7,0],[13,31,50]]){
  const g=arena({primary:'awp'}),p=g.player;
  for(const count of gaps){
    g.scope();
    for(let i=0;i<=count;i++){
      near(mouseGain(p,opts)*zoomScale(p),1);
      g.step();
    }
  }
}
for(const z of [1,2]){
  const g=arena({primary:'awp'}),p=g.player;
  for(let i=0;i<z;i++){g.scope();tick(g,100)}
  assert.equal(boltProgress(p),-1);
  g.triggerDown();g.input.shoot=false;
  for(let t=0;t<1455;t++){
    near(boltProgress(p),t/1455);
    near(mouseGain(p,opts)*zoomScale(p),1);
    g.step();
  }
  assert.equal(boltProgress(p),-1);assert.equal(p.zoom,z);
  tick(g,99);assert(!readyToAim(p));g.step();assert(readyToAim(p));
  assert.equal(p.mag,5);
}
console.log('PASS projection during interrupted zooms, 1455 ms bolt and 100 ms recovery');

for(const sign of [-1,1]){
  const g=arena(),p=g.player;
  Object.assign(p,{x:sign*6,z:8,vz:-215});
  g.input.jump=true;
  for(let i=0;i<755;i++){
    g.input.s=sign*(i<380?1:-1);
    p.yaw=sign*(i<380?i:760-i)*.15*DEG;
    g.step();
  }
  const expect=sign===1?'右 64° → 左 69° · +57 u/s':'左 64° → 右 69° · +57 u/s';
  assert(p.ground&&Math.abs(p.airTurn.angle)<10*DEG);
  assert.equal(turnTip(p),expect);
  tick(g,670);assert.equal(turnTip(p),expect);tick(g,20);assert.equal(turnTip(p),'');
}
console.log('PASS mirrored S turns, net angle below 10 degrees, hold and expiry');

for(const primary of ['awp','ak'])for(const side of [false,true]){
  for(const type of ['empty','spare','win','ordinary','infinite']){
    const g=arena({headOnly:type!=='ordinary',infinite:type==='infinite',primary});
    const p=g.player;
    if(side){g.weaponKey('Digit2');tick(g,1000)}
    const other=side?primary:'deagle';
    if(type!=='infinite'){
      p.mag=1;p.reserve=0;
      Object.assign(p.holster[other],{mag:0,reserve:type==='spare'?1:0});
    }
    p.pitch=1;
    if(type==='win'){
      Object.assign(p,{x:6,z:6});g.rng=()=>0;
      for(const b of g.bots)b.hp=0;
      const foe=g.bots[1];Object.assign(foe,{x:6,z:0,yaw:Math.PI,hp:100});
      const [x,y,z]=pose(foe).head,dx=foe.x-x-p.x,dz=foe.z-z-p.z;
      p.yaw=Math.atan2(dx,-dz);p.pitch=Math.atan2(y-eye(p),Math.hypot(dx,dz));
      g.stats.kills=g.bots.length-1;
    }
    g.triggerDown();g.input.shoot=false;tick(g,1700);
    assert.equal(g.win,type==='win');
    assert.equal(g.ended,type==='empty'||type==='win');
    assert.equal(g.session.rounds,Number(g.ended));
    if(type==='ordinary')assert.equal(p.weapon,'knife');
    if(type==='spare')assert.equal(p.weapon,other);
    if(type==='infinite')assert(p.mag>0);
  }
}
console.log('PASS depletion on both slots, last-round victory, reserves, knife and infinite ammo');

for(const base of [0,177,-170]){
  const g=arena(),p=g.player,rng=randomStream(770);
  for(let j=0;j<10;j++){
    p.yaw=(base+(j<4?0:12))*DEG-p.rx;p.pitch=-p.ry;
    const ray=fire(p,rng);g.review.add(p,ray,true,j<4?1:2);
    for(let k=0;k<100;k++)updateGun(p,.001);
  }
  g.finish(false);const orig=JSON.stringify(g.summary);
  assert.equal(g.summary.mean,'7.20');
  g.splitReview(1);
  const a=g.summary;
  assert(g.pinned);assert.equal(a.cut,4);assert.equal(a.mean,'0.00');
  assert.equal(a.hits,10);assert.deepEqual(a.means,['0.00','0.00']);
  assert.match(reviewText(a)[1],/第 5 发/);
  assert(Math.hypot(a.points[4].x,a.points[4].y)>.00001);
  let lines=0,dots=0;
  plotReview(a,220,()=>{lines++},()=>{dots++});
  assert.deepEqual([lines,dots],[30,10]);
  g.splitReview(1);assert.equal(g.summary.cut,5);
  for(let j=0;j<23;j++)g.splitReview(-1);
  assert.equal(g.summary.cut,2);
  g.splitReview(0);assert.equal(JSON.stringify(g.summary),orig);
}
console.log('PASS target transfer, split plots, preserved spread, yaw wrap and exact reset');

{
  const rng=randomStream(814);
  for(let k=0;k<20000;k++){
    const at=()=>({x:(rng()*2-1)*X,z:(rng()*2-1)*Z});
    const a=at(),b=at(),ay=rng()*3.3,by=rng()*3.6,r=.09+rng()*.49;
    const clear=(y,dy,radius)=>hulls.every(h=>slab(a.x,y,a.z,b.x-a.x,dy,b.z-a.z,h,1,radius)===Infinity);
    assert.equal(canSee(a,ay,b,by),clear(ay,by-ay,0));
    assert.equal(pathFree(a,b,r),clear(.3,0,r));
    assert.equal(isFree(a.x,a.z,r),Math.abs(a.x)<=X-r&&Math.abs(a.z)<=Z-r&&hulls.every(h=>!circleBox(a.x,a.z,r,h)));
  }
  const g=arena(),p=g.player;g.input.f=1;tick(g,2200);
  const [x,z]=[p.x,p.z];tick(g,2700);
  near(p.x,x);near(p.z,z);assert(z>5);
  g.input.f=-1;tick(g,430);assert(p.z>z+1);
}
console.log('PASS 60,000 checks against unfiltered geometry, corner hold and release');

const ctx=vm.createContext({});
vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core,config={primary:'ak',count:5,recoil:.5,level:0,behavior:2,sensitivity:1.2,volume:0,autoNext:false,infinite:true,review:true,cross:5,color:0};
c.start(JSON.stringify(config),true,true,0);
const snap=()=>JSON.parse(c.state());
const pos=()=>[snap().player.x,snap().player.z];
const initial=pos();c.input('key','KeyT',1,0);
const changed=pos();assert.notDeepEqual(initial,changed);
c.input('key','KeyY',1,.001);assert.deepEqual(pos(),changed);
c.start(JSON.stringify({...config,manualStart:true}),true,false,.002);
assert.notDeepEqual(pos(),changed);
console.log('PASS Mac manual restart, pause restart and same-mark replay');
