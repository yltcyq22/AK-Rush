import assert from 'node:assert/strict';
import {FlatScene,SLOTS} from '../src/flat.js';
import {TRAILS} from '../src/trails.js';
import {Match} from '../src/match.js';
import {speed,trace,person,fire,eye} from '../src/physics.js';
import {vec3} from 'gl-matrix';
const tick=(m,n)=>{for(let j=0;j<n;j++)m.step()};
const shot=(m)=>{m.triggerDown();m.input.shoot=false};
function setup(){
 const g=new Match(()=>{},261);
 for(const bot of g.bots)bot.ai.wake=100;
 return g;
}
{
 const g=setup(),p=g.player;
 g.weaponKey('Digit3');shot(g);g.input.f=1;tick(g,2999);
 assert(p.weapon==='knife'&&!p.draw&&!p.slash&&p.z===10.9728);
 tick(g,620);assert.equal(speed(p),250);
 g.weaponKey('KeyQ');assert.equal(p.weapon,'ak');tick(g,500);shot(g);
 assert.equal(p.mag,30);assert(speed(p)<=215);
 tick(g,500);shot(g);assert.equal(p.mag,29);
 g.input.reload=true;tick(g,120);assert(p.reload>2);
 g.weaponKey('Digit3');assert.equal(p.reload,0);
 assert.equal(p.reserve,3);tick(g,450);shot(g);
 assert(p.slash>0);assert.equal(p.mag,29);
 g.weaponKey('Digit1');tick(g,1000);shot(g);
 assert.equal(p.mag,28);assert.equal(g.stats.shots,2);
 g.reset();assert.equal(g.player.weapon,'ak');assert.equal(g.player.mag,30);
}
for(const which of ['normal','behind','far','switch']){
 const g=setup();g.think=()=>{};g.weaponKey('Digit3');tick(g,3000);
 const a=g.player,b=g.bots[0];
 for(const bot of g.bots.slice(1))bot.hp=0;
 a.x=b.x=6.55;a.z=4;b.z=which==='far'?1:which==='behind'?5:2.92;b.yaw=Math.PI;
 for(let j=0;j<3;j++){
    shot(g);tick(g,50);assert.equal(b.hp,which==='normal'?100-40*j:100);
    if(which==='switch')g.weaponKey('Digit1');
    tick(g,400);
    if(which==='switch')break;
 }
 assert.equal(g.stats.shots,0);assert.equal(g.stats.hits,0);
 assert.equal(g.stats.kills,which==='normal'?1:0);
 assert.equal(b.hp,which==='normal'?0:100);
}
console.log('PASS freeze, speed, draw, slash, contact, range, cancelled strike, reload and ammo conservation');
for(const left of [false,true])for(const aspect of [16/9,1.6])for(const mode of [0,1]){
 const g=setup(),p=g.player,scene=new FlatScene(),first=SLOTS-TRAILS;
 const paint=(dt=.005)=>scene.update(p,g.bots,aspect,dt,.01,left,false,mode);
 p.x=6.55;p.yaw=.09;p.pitch=-.025;
 paint();const muzzle=vec3.transformMat4(vec3.create(),[0,.012,-.586],scene.m[121]);
 const ray=fire(p,()=>0),hit=trace(ray,[]);
 scene.shot(p,hit,ray,true,left);
 const tr=scene.trails.pool[0];
 assert.equal(Math.sign(tr.from[0]-p.x),left?-1:1);
 const start=vec3.transformMat4(vec3.create(),tr.from,scene.world);
 const end=vec3.transformMat4(vec3.create(),tr.to,scene.world);
 const close=(a,b)=>assert(Math.abs(a-b)<.00001,JSON.stringify([a,b]));
 close(start[0],muzzle[0]);close(start[1],muzzle[1]);
 close(tr.to[0],hit.x);close(tr.to[2],hit.z);
 let last=2;
 for(let j=0;j<50;j++){
   paint();const m=scene.m[first];if(!m[15])continue;
   const d=Math.hypot(m[12]+m[4]-end[0],m[13]+m[5]-end[1]);
   assert(d<=last+.00001);last=d;
 }
 close(last,0);assert.equal(tr.age,-1);
 assert(!scene.m[first].some(Boolean));
 for(let j=0;j<30;j++)scene.shot(p,hit,ray,true,left);
 assert.equal(scene.trails.own,31);
 scene.clear();scene.shot(p,hit,ray,false,left);paint();assert.equal(scene.trails.own,0);assert(scene.mark===1);
 // Stand near a box and shoot into it. Do not start the tracer behind the box.
 const wall=person(0,'test',1.11,8.76,0);
 const short=fire(wall,()=>0),edge=trace(short,[]);
 assert(edge.t<.5&&edge.object.label==='gate');
 scene.update(wall,g.bots,aspect,.005,.02,left,false,mode);
 scene.shot(wall,edge,short,true,left);
 const line=scene.trails.pool[0];
 assert(line.from[2]>line.to[2]&&line.from[2]<wall.z);
 close(line.to[2],edge.z);
 // An incoming shot. The enemy track has a separate pool.
 const q=person(1,'b',6.55,-14,Math.PI);
 const incoming=fire(q,()=>0);
 scene.shot(q,trace(incoming,[p]),incoming);
 paint();assert(scene.data.every(Number.isFinite));assert.equal(scene.trails.other,1);
 p.weapon='knife';paint();
 assert(!scene.m[121].some(Boolean)&&scene.m[126].some(Boolean));
 p.weapon='ak';paint();
 assert(scene.m[121].some(Boolean)&&!scene.m[126].some(Boolean));
}
console.log('PASS near/far projection, tracking every bullet, both hands, view modes, tracer expiry and weapon mesh visibility');
