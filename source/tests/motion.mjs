import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {vec3} from 'gl-matrix';
import {Match} from '../src/match.js';
import {FlatScene} from '../src/flat.js';
import {speed,DEG,mouseGain,centerRatio,zoomScale,turnView,spread,STEP} from '../src/physics.js';
import {turnTip} from '../src/training.js';
import {isFree,R} from '../src/arena.js';
const near=(x,y,e=1e-6)=>assert(Math.abs(x-y)<e,JSON.stringify({x,y,e}));
function arena(primary='ak'){
  const g=new Match(()=>{},333);
  g.configure({primary,infinite:true});g.reset();g.freeze=0;g.think=()=>{};
  return g;
}
function jump(side,deg,forward=0){
  const g=arena(),p=g.player;
  Object.assign(p,{x:side<0?-6:6,z:6,vz:-215});
  g.input.s=side;g.input.jump=true;g.input.f=forward;
  let n=0,max=0;
  do{
    p.yaw=deg*DEG*n/755;
    if(n===220)g.input.jump=true;
    g.step();n++;
    assert(isFree(p.x,p.z,R-.0001));
    max=Math.max(max,p.y);
  }while(!p.ground&&n<1200);
  assert.equal(n,755);near(max,1.4478,.002);
  return g;
}
{
  const left=jump(-1,-90),right=jump(1,90);
  const a=left.player,b=right.player;
  near(a.x,-b.x);near(a.z,b.z);near(a.vx,-b.vx);near(a.vz,b.vz);
  assert(turnTip(a).includes('左旋')&&turnTip(b).includes('右旋'));
  assert(b.airTurn.angle/DEG>90&&b.airTurn.angle/DEG<100&&b.airTurn.gain>40);
  const straight=jump(0,90).player;
  near(straight.vx,0);near(straight.vz,-215);assert(!turnTip(straight));
  near(jump(1,0).player.vx,30);
  assert(jump(1,90,1).player.airTurn.gain<b.airTurn.gain);
  assert(jump(1,-90).player.airTurn.gain<5);
  const half=jump(1,180).player;assert(half.vz>240);
  const end=speed(b);right.input.s=0;right.step();near(speed(b),end*(1-STEP*5.2));
  assert(speed(b)>215&&b.land>0&&spread(b)>.01);
  for(let n=0;n<750;n++)right.step();
  assert(!b.airTurn&&speed(b)<1);
  console.log('PASS left/right 90, 180, wrong input, release, friction, no double jump. Landing speed',end);
}
{
  const g=arena(),p=g.player;
  Object.assign(p,{x:6,z:8,vz:-215});
  g.input.jump=true;
  for(let i=0;i<755;i++){
    g.input.s=i<380?1:-1;p.yaw=(i<380?i:760-i)*DEG*.2;g.step();
    if(i===379)assert(p.vx>200);
  }
  assert(p.vx<0&&p.vz<-230&&p.ground);
  console.log('PASS switch A/D through a continuous S turn');
}
for(const zoom of [1,2]){
  const g=arena('awp'),p=g.player,scene=new FlatScene();
  const opts={sensitivity:1.2,scope1:centerRatio(40),scope2:centerRatio(10)};
  for(let z=0;z<zoom;z++){g.scope();for(let n=0;n<100;n++)g.step()}
  near(mouseGain(p,opts)*zoomScale(p),1);
  near(mouseGain(p,{}),zoom===1?40/90:10/90);
  p.hurt=.84;
  turnView(p,612,-123,opts,scene);
  const before=mouseGain(p,opts);
  scene.update(p,g.bots,16/9,.01,1,false,false,1);
  const expected=[p.yaw,p.pitch];let ray;
  g.emit=(evt,a,b,c)=>{if(evt==='shot')ray=c};
  g.rng=()=>0;g.triggerDown();
  assert(ray&&g.stats.shots===1&&g.lastShot.aim.zoom===zoom);
  const center=vec3.transformMat4(vec3.create(),[ray.x+ray.dx*15,ray.y+ray.dy*15,ray.z+ray.dz*15],scene.world);
  near(center[0],0,.00001);near(center[1],0,.00001);
  near(mouseGain(p,opts),before);
  turnView(p,-999,245,opts,scene);
  near(Math.atan2(ray.dx,-ray.dz),expected[0]);near(Math.asin(ray.dy),expected[1]);
  for(let n=0;n<50;n++){
    const other=zoom===1?{...opts,scope2:.05}:{...opts,scope1:3};
    near(mouseGain(p,opts),mouseGain(p,other));
    near(mouseGain(p,{}),1-(1-before/(zoom===1?opts.scope1:opts.scope2))*(1-n/50)**2*(1+2*n/50));
    g.step();
  }
  near(mouseGain(p,opts),1);near(zoomScale(p),1);assert.equal(p.mag,10);
}
console.log('PASS equal centre sensitivity, both zooms, flinch alignment, click ray and smooth unzoom');
// Shooting automatically unscopes the AWP. Score and time the stop against
// the scoped threshold at click time, even after returning to the hip.
for(const v of [34,35,50,68]){
  const g=arena('awp'),p=g.player;
  g.scope();for(let n=0;n<100;n++)g.step();
  Object.assign(p,{x:6,z:6,vx:v});
  g.input.s=-1;g.triggerDown();
  assert.equal(p.zoom,0);assert.equal(g.lastShot.ok,v===34);assert.equal(g.stats.good,+(v===34));
  if(v===34)continue;
  let ms=0;
  do{g.step();ms++}while(p.vx>34&&ms<100);
  assert.equal(g.lastShot.offset,-ms);
}
console.log('PASS AWP 34 u/s cutoff and brake feedback after firing');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core;
for(const zoom of [1,2])for(const hz of [30,60,90,144,240,360,997]){
  const o={primary:'awp',level:0,count:3,sensitivity:1.2,scope1:.75,scope2:1.25,volume:0,cross:5,color:0,coach:true,airCoach:true,wheelJump:true};
  c.start(JSON.stringify(o),true,true,0);
  for(let j=1;j<=90;j++)c.input('move',0,0,j/30);
  c.input('scope',1,0,3);if(zoom===2)c.input('scope',1,0,3.01);
  for(let f=1;f/hz<.119;f++)c.tick(3+f/hz,1280,720,hz);
  c.input('move',198,-17,3.119);
  c.input('move',23,-9,3.11915);
  c.input('click',1,0,3.1193);
  c.input('move',-340,68,3.1195);
  c.input('click',0,0,3.1196);
  const state=JSON.parse(c.state()),k=.022*DEG*1.2*(zoom===1?40*.75:10*1.25)/90;
  assert.equal(state.stats.shots,1);assert.equal(state.lastShot.remaining,0);
  near(state.lastShot.aim.yaw,221*k);near(state.lastShot.aim.pitch,26*k);
  c.input('wheel',1,0,3.12);c.tick(3.17,1280,720,hz);
  assert(JSON.parse(c.state()).player.y>0);
}
console.log('PASS 14 native flicks at 30–997 FPS, same-frame reversal after click and optional wheel jump');
