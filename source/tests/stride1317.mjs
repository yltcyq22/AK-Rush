import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {FlatScene} from '../src/flat.js';
import {person,move,STEP,speedLimit} from '../src/physics.js';
import {U,R,MAX,isFree} from '../src/arena.js';
import {ballFloor} from '../src/balls.js';

const scene=new FlatScene(),p=person(0,'',-1,12,0);
p.range=true;
const draw=(time,menu=false,replay=false)=>{
  scene.update(p,[],16/9,1/360,.1,false,menu,1,replay,time);
  return scene.camera[12];
};
const f=Math.fround;
const unchanged=()=>assert.equal(draw(.0009),f(p.x));
for(const fps of [60,120,144,165,180,240,360]){
  Object.assign(p,{vx:MAX,x:-1});
  let total=0,last=draw(0),raw=p.x,min=Infinity,max=0,err=0;
  for(let i=1;i<=Math.floor(.4*fps);i++){
    const time=i/fps;
    while((total+1)*STEP<=time+1e-12){move(p,1,0,false,false,false,STEP);total++}
    const saved=JSON.stringify(p),x=draw(time-total*STEP);
    assert.equal(JSON.stringify(p),saved);
    const delta=(p.x-raw)*1000;
    min=Math.min(min,delta);max=Math.max(max,delta);
    err=Math.max(err,Math.abs(x-last-MAX*U/fps)*1000);
    last=x;raw=p.x;
  }
  assert(err<.002);
  console.log(fps,'FPS, whole-step range',min.toFixed(3),max.toFixed(3),'mm, max render error',err.toFixed(5),'mm');
}
p.x=0;p.vx=MAX;
assert(draw(.0008)>0);
assert.equal(draw(.0008,true),0);assert.equal(draw(.0008,false,true),0);
for(const [key,value] of [['zoom',1],['zoomTime',.03],['ground',false],['dead',.12],['vx',0],['vx',speedLimit(p)],['vx',-speedLimit(p)]]){
  const before=p[key];p[key]=value;unchanged();p[key]=before;
}
p.x=2.499;assert.equal(draw(.0009),2.5);
p.x=-2.499;p.vx=-MAX;assert.equal(draw(.0009),-2.5);
p.range=false;p.half=1;p.x=R+.001;unchanged();
p.half=0;
let walls=0;
for(let z=-15;z<=15;z+=.55)for(let i=-1200;i<1200;i++){
  const x=i*.01;
  if(!isFree(x,z)||isFree(x-.004,z))continue;
  p.x=x;p.z=z;unchanged();walls++;
}
assert(walls>=10);
Object.assign(p,{x:ballFloor.halfWidth-.0002,z:0,vx:MAX,balls:{free:true,targets:[],r:.34}});
assert.equal(draw(.0009),f(ballFloor.halfWidth));
p.balls.free=false;unchanged();
console.log('PASS exact steady origin, scope, landing, replay, room edges, divider, ball and target bounds,',walls,'wall contacts');

// The packaged Metal entry point must pass the fractional tick through,
// without moving the authoritative player or the aim axis.
const ctx=vm.createContext({});
vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const c=ctx.core;
c.start(JSON.stringify({prep:0,practice:5,volume:0,best:[],sensitivity:.8,cross:5,color:0}),true,true,0);
c.input('key','KeyD',1,0);
c.tick(.240,1920,1080,360);
const a=JSON.parse(c.state()).player;
const m=c.mats.slice(0,16);
c.tick(.2408,1920,1080,360);
assert.deepEqual(JSON.parse(c.state()).player,a);
assert(a.vx>100);
assert.deepEqual(c.mats.slice(0,12),m.slice(0,12));
assert.notEqual(c.mats[12],m[12]);
console.log('PASS sub-tick Metal camera motion, simulation and aim rotation unchanged');
