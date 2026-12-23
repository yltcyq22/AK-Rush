import assert from 'node:assert/strict';
import {U,X,Z,EYE,ROOM,cover,rayWorld,randomStream,isFree} from '../src/arena.js';
import {pose,person,trace,eye,hitBody} from '../src/physics.js';
const eps=1e-6;
const close=(a,b)=>assert(Math.abs(a-b)<eps,JSON.stringify([a,b]));
for(const sign of [-1,1]){
  for(const y of [1,1.166,EYE,1.9,2.3,2.49,3.05,4,6]){
    const hit=rayWorld(sign*7,y,0,sign,0,0);
    close(hit.x,sign*(y>96*U?X:424*U+ROOM.slopeWidth*(y-ROOM.toe)/(ROOM.slopeHeight-ROOM.toe)));
    assert(hit.normal[0]*sign<0);
    if(y<ROOM.slopeHeight)assert(hit.normal[1]>0);
    const end=rayWorld(-6.47,y,0,0,0,sign);
    close(end.z,sign*Z);assert(end.normal[2]*sign<0)
  }
}
const rr=rayWorld(0,EYE,12.8,0,1,0);
close(rr.y,ROOM.ridge);
for(const sign of [-1,1]){
  const x=sign*6.53,hit=rayWorld(x,EYE,-1,0,1,0);
  close(hit.y,ROOM.ridge-Math.abs(x)/X*(ROOM.ridge-ROOM.eave));
  assert(hit.normal[1]<0);
}
const rng=randomStream(984);
for(let j=0;j<6000;j++){
 let x,z;do{x=2*X*(rng()-.5);z=2*Z*(rng()-.5)}while(!isFree(x,z));
 const dx=rng()-.5,dy=rng()-.5,dz=rng()-.5;
 const hit=rayWorld(x,EYE,z,dx,dy,dz),[a,b,c]=hit.normal;
 assert(hit.t>0&&Number.isFinite(hit.t));close(Math.hypot(a,b,c),1);assert(a*dx+b*dy+c*dz<0,JSON.stringify({x,z,dx,dy,dz,hit}));
}
for(const duck of [0,.4,1])for(const yaw of [Math.PI,0,-.78,.78]){
 const b=person(1,'test',-6.44,1,yaw);b.duck=duck;
 const [x,y,z]=pose(b).head;
 const rx=b.x+x*Math.cos(yaw)-z*Math.sin(yaw);
 const ray={x:rx,y,z:10,dx:0,dy:0,dz:-1};
 assert.equal(trace(ray,[b]).zone,'head');
 if(duck===1){ray.y=EYE;assert.equal(trace(ray,[b]).target,undefined)}
}
const a=person(1,'near',-5,7,Math.PI),b=person(2,'far',-5,-6,Math.PI);
const aim={x:-5,y:EYE,z:13.5,dx:0,dy:0,dz:-1};
assert.equal(trace(aim,[b,a]).target,a);
a.hp=0;assert.equal(trace(aim,[a,b]).target,b);
const gate=cover.find(c=>c.label==='gate'&&c.x>0&&c.z>0);
const centreRay=rayWorld(0,EYE,11,0,0,-1);
close(centreRay.z,-560*U-(EYE-ROOM.toe)*ROOM.slopeWidth/(ROOM.slopeHeight-ROOM.toe));
for(const side of [-1,1]){
  close(rayWorld(side*6.55,EYE,11,0,0,-1).z,-Z);
  const outer=rayWorld(side*9.32,EYE,11,0,0,-1);
  assert.equal(outer.object.label,'outer');close(outer.t,11+464*U);
}
const e=gate.edges.find(e=>e.nz>.9);
close(rayWorld(e.x+e.dx*.5,EYE,gate.z1+4,0,0,-1).z,e.z+e.dz*.5);
b.z=-432*U;aim.z=432*U;
const inside=Math.min(...cover.filter(c=>c.x>0).map(c=>c.x0));
aim.x=inside+.006;b.x=aim.x;assert.equal(trace(aim,[b]).target,undefined);
aim.x=inside-.006;b.x=aim.x;assert.equal(trace(aim,[b]).target,b);
console.log('PASS 6000 impacts, sloped banks, rear bays, crouching, head line, nearest target and 6 mm edge clipping');
