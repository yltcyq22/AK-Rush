import assert from 'node:assert/strict';
import {STEP,person,move,accelerate,speed,steady,trace,damage,fire,updateGun,spread,reload,RELOAD} from '../src/physics.js';
import {R,MAX,LIMIT,entries,cover,isFree,findPath,canSee,spawn,pathFree,randomStream} from '../src/arena.js';
let p=person(0,'p',0,10,0);
const dt=STEP;
for(let i=0;i<1/dt;i++)accelerate(p,1,0,false,dt);
assert.equal(speed(p),215);
for(const [label,key] of [['松键',0],['反向',-1]]){
  const v={...p};let ticks=0,total=0;
  while(!steady(v)&&ticks<.35/dt){ticks++;accelerate(v,key,0,false,dt);total+=speed(v)*dt;}
  console.log(label,'首次进入精度区间',ticks*dt*1000,'ms,',speed(v).toFixed(2),'u/s, 位移',total.toFixed(2),'u');
  if(key)assert(ticks===75);else assert(ticks===207);
  let lim=ticks;
  while(v.vx>0&&lim<.5/dt){accelerate(v,key,0,false,dt);lim++}
  console.log('过零时间',lim*dt*1000,'ms');
  for(let i=0;i<1/dt;i++)accelerate(v,key,0,false,dt);
  assert.equal(v.vx,key*215);
}
for(const dir of [[1,1],[.4,1],[-1,0]]){
  for(let i=0;i<1/dt;i++)accelerate(p,...dir,false,dt);
  assert(Math.abs(speed(p)-MAX)<.00001);
}
console.log('路径检查');
for(const [x,z,...points] of entries){
  assert(isFree(x,z));
  let a={x,z};
  for(const [vx,vz] of points){
    const b={x:vx,z:vz};
    if(!isFree(vx,vz))throw new Error('blocked at '+vx+' '+vz);
    const pts=findPath(a,b);
    for(const n of pts){assert(pathFree(a,n,R-.01));a=n}
  }
  for(const n of findPath(a,spawn)){assert(pathFree(a,n,R-.01));a=n}
}
const rng=randomStream(32);
p=person(0,'p',0,spawn.z,0);
const enemy=person(1,'bot',0,0,Math.PI);
for(const [y,h] of [[1.625,'head'],[1.23,'chest'],[.92,'gut'],[2.2,undefined]]){
  const t=trace({x:0,y,z:p.z,dx:0,dy:0,dz:-1},[enemy]);assert.equal(t.zone,h);
}
enemy.z=-14;
assert.equal(trace({x:0,y:1.625,z:spawn.z,dx:0,dy:0,dz:-1},[enemy]).target,enemy);
enemy.x=2;
assert.equal(trace({x:2,y:1.625,z:spawn.z,dx:0,dy:0,dz:-1},[enemy]).target,undefined);
assert(damage('head',30)>100&&damage('chest',10)===27);
for(let i=0;i<30;i++){
  const r=fire(p,rng);assert(r);assert.equal(p.mag,29-i);assert(!fire(p,rng));
  for(let j=0;j<Math.ceil(.1/dt);j++)updateGun(p,dt);
}
assert.equal(p.mag,0);assert(reload(p));assert(!fire(p,rng));
for(let j=0;j<Math.ceil(RELOAD/dt);j++)updateGun(p,dt);
assert.equal(p.mag,30);assert.equal(p.reserve,2);assert.equal(p.seq,0);
let peak=0;p.x=0;p.z=spawn.z;
for(let i=0;i<1.1/dt;i++){move(p,0,0,false,false,i===0,dt);peak=Math.max(peak,p.y)}
assert(peak>1.44&&peak<1.46);assert(p.ground);
for(let i=0;i<4/dt;i++){move(p,0,-1,false,false,false,dt)}
assert(Math.abs(p.z-7.87785)<.01&&isFree(p.x,p.z,R-1e-5));
console.log('PASS', {maxSpeed:MAX,limit:LIMIT,jumpHeight:peak});
