import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {STEP,DEG,person,accelerate,speed,steady,speedLimit,spread,fire,updateGun,guns,turnView} from '../src/physics.js';
import {FlatScene} from '../src/flat.js';
import {readMovement,emptyInput} from '../src/match.js';
const near=(a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps,[a,b].join(' vs '));
const player=(gun='ak')=>person(0,'player',0,0,0,gun);
for(const [x,z] of [[1,0],[-1,0],[0,-1],[0,1],[1,-1],[-1,1]]){
  const p=player();
  for(let ms=1;ms<=336;ms++){
    accelerate(p,x,z,false,STEP);
    if(ms===100)near(speed(p),95.65400928);
    if(ms===130)near(speed(p),120.08990728);
    if(ms===335)assert(speed(p)<215);
  }
  near(speed(p),215);
  for(const [dir,expect] of [[0,207],[-1,75]]){
    const v={...p};let t=0;
    while(!steady(v)&&t<400){accelerate(v,x*dir,z*dir,false,STEP);t++}
    assert.equal(t,expect);near(spread(v),.00701);
  }
}
const i=emptyInput();
readMovement(i,new Set(['KeyA','KeyD','KeyW','KeyS']));assert.equal(i.f,0);assert.equal(i.s,0);
for(const name of ['ak','usp','deagle','awp']){
  for(const zoom of name==='awp'?[0,1,2]:[0]){
    const p=player(name);p.zoom=zoom;
    const full=zoom?100:guns[name].speed,base=spread(p),limit=speedLimit(p);
    let prior=base;
    for(let j=0;j<=Math.ceil(full*10);j++){
      p.vx=j/10;
      const cone=spread(p);
      assert(cone+1e-10>=prior&&cone-prior<.00045);
      if(p.vx<=limit+1e-8)near(cone,base);
      p.walk=true;near(spread(p),cone);p.walk=false;prior=cone;
    }
    near(prior,base+guns[name].move);
    p.vx=limit+.1;assert(!steady(p));assert(spread(p)-base<.000002);
  }
}
console.log('PASS symmetric ground launch, coast vs brake, velocity-only spread across four weapons and scopes');
for(const duck of [0,1]){
  const p=player();p.duck=duck;
  for(let j=0;j<18;j++){
    if(j)for(let k=0;k<100;k++)updateGun(p,STEP);
    assert(fire(p,()=>0));
  }
  for(let j=1;j<=540;j++){
    const prev=p.camY;
    updateGun(p,STEP);
    if(j===96)near(p.ry/DEG,7.805);
    if(j>122)assert(p.camY<=prev);
    if(j>=(duck?390:475))assert(Math.abs(prev-p.camY)/DEG<.01);
  }
  assert.equal(p.ry,0);assert.equal(p.camY,0);
}
const scene=new FlatScene(),p=player();
turnView(p,300,-130,{sensitivity:1.2},scene);
near(p.yaw/DEG,7.92);near(p.pitch/DEG,3.432);
const sx=scene.sx;for(let i=0;i<10;i++)scene.relaxSway(.01);
assert(scene.sx/sx<.07);near(p.yaw/DEG,7.92);
console.log('PASS recoil tail and viewmodel settling without affecting camera gain');
// Feed the actual bundled native core the same timestamped events at
// different render rates, including a shot between opposite mouse movements.
const ctx=vm.createContext({});vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core,snapshot=()=>JSON.parse(c.state());
for(const rate of [30,60,120,144,240,360]){
  c.start(JSON.stringify({prep:0,practice:1,level:0,sensitivity:1.2,cross:5,volume:0}),true,true,0);
  const s=Math.sign(snapshot().player.x);
  const keys=s>0?['KeyD','KeyA']:['KeyA','KeyD'];
  let frame=1;
  const until=t=>{while(frame/rate<t){c.tick(frame/rate,1280,720,rate);frame++}};
  c.input('key',keys[0],1,0);
  until(.4);c.input('key',keys[0],0,.4);c.input('key',keys[1],1,.4);
  until(.474);c.input('move',11,0,.474);
  until(.475);c.input('click',1,0,.475);c.input('click',0,0,.475);
  const g=snapshot();assert.equal(g.stats.shots,1);
  near(g.player.yaw/DEG,.022*1.2*11);
  assert(g.lastShot.ok);assert.equal(g.lastShot.ms,75);assert.equal(g.lastShot.offset,0);
  c.input('move',-11,0,.475);near(snapshot().player.yaw,0);
}
console.log('PASS native core precise 75 ms counter-strafe and shot at 30/60/120/144/240/360 Hz');
