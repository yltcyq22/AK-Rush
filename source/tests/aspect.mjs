import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {vec3} from 'gl-matrix';
import {eye} from '../src/physics.js';

const make=vm.compileFunction(readFileSync('mac/core.js','utf8'),['globalThis','Date']);
function replay(mode,w,h,split=false){
  const scope={};make(scope,{now:()=>34865});
  const e=scope.core;
  const opts={viewMode:mode,linkCross:!split,crossY:9,crossBase:5,level:0,best:[0,0,0],sensitivity:1.2,autoNext:true,follow:true,marker:true,volume:0,cross:5,color:0,coach:true,fps:true};
  e.start(JSON.stringify(opts),true,true,-3);
  for(let i=1;i<=90;i++)e.input('move',0,0,i/30-3);
  e.tick(0,w,h,144);
  const fx=e.mats[0],fy=e.mats[5];
  e.input('key','KeyD',1,0);
  for(let j=1;j<26;j++)e.input('move',0,0,j/50);
  e.input('click',1,0,.52);
  for(let j=1;j<91;j++){
    const t=.52+j*.01;
    if(j===62){e.input('key','KeyD',0,t);e.input('key','KeyA',1,t)}
    if(j===74)e.input('key','KeyA',0,t);
    e.input('move',j%3===0?2:-2,3,t);
  }
  const count=e.tick(1.421,w,h,144),state=JSON.parse(e.state());
  const p=state.player;
  assert(p.seq===10&&state.lastShot.ok&&state.lastShot.ms===75);
  const yaw=p.yaw+p.rx,pitch=p.pitch+p.ry;
  const world=[p.x+Math.sin(yaw)*Math.cos(pitch)*20,eye(p)+Math.sin(pitch)*20,p.z-Math.cos(yaw)*Math.cos(pitch)*20];
  const projected=vec3.transformMat4(vec3.create(),world,e.mats);
  // Inspect the actual screen vertices for the green crosshair strokes.
  const xs=[],ys=[];
  for(let i=0;i<count*8;i+=8){
    if(Math.round(255*e.ui[i+4])===120&&Math.round(255*e.ui[i+5])===255&&Math.round(255*e.ui[i+6])===121){
      xs.push(e.ui[i]);ys.push(e.ui[i+1]);
    }
  }
  assert.equal(xs.length,24);
  const scale=Math.min(h/870,w/1210);
  for(let k=0;k<4;k++){
    const span=(a,sz)=>{const b=a.slice(6*k,6*k+6);return (Math.max(...b)-Math.min(...b))*sz*.5/scale};
    assert(Math.abs(span(xs,w)-(k%2?2:5))<.001);
    assert(Math.abs(span(ys,h)-(k%2?(split?9:5):2))<.001);
  }
  const centre=a=>(Math.min(...a)+Math.max(...a))/2;
  const err=Math.hypot((centre(xs)-projected[0])*w/2,(centre(ys)-projected[1])*h/2);
  assert(err<.002,'reticle error '+err);
  const prior=e.state(true);opts.viewMode=mode===0?1:0;
  e.start(JSON.stringify(opts),false,false,2.0);
  e.tick(2.0,w,h,144);
  assert.equal(e.state(),prior,'mode change disturbed the active round');
  return {fx,fy,state};
}
for(const [w,h] of [[1920,1080],[2560,1440],[1280,800],[1920,1200],[2520,1080],[1280,960]]){
  const native=replay(0,w,h),stretch=replay(1,w,h);
  assert(Math.abs(stretch.fx/stretch.fy*w/h-4/3)<1e-6);
  assert(Math.abs(native.fx/native.fy*w/h-1)<1e-6);
  if(w/h===16/9){
    assert(Math.abs(stretch.fx-1)<1e-6&&stretch.fy===native.fy);
    assert(Math.abs(stretch.fx/native.fx-4/3)<1e-6);
  }
  assert.deepEqual(stretch.state,native.state);
  assert.deepEqual(replay(1,w,h,true).state,stretch.state);
  console.log(w,h,'HFOV native, stretched',...[native,stretch].map(v=>(Math.atan(1/v.fx)*360/Math.PI).toFixed(3)));
}
assert.equal(replay(undefined,1920,1080).fx,1);
console.log('PASS native output, FOV, unchanged simulation, switch while paused, reticle projection, square and custom arms');
