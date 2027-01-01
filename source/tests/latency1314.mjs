import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mat4} from 'gl-matrix';
import {FlatScene} from '../src/flat.js';
import {Match} from '../src/match.js';
import {FrameMeter} from '../src/training.js';
import {person} from '../src/physics.js';
import {crossShape} from '../src/view.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Compare packed groups to the WebGL path, including shadows that disappear
// on death, standing targets 7–10, and the wrap of the impact pool.
const normal=new FlatScene(),batch=new FlatScene();
let calls=0;
batch.project=(a,parent,first,count)=>{
  calls++;
  const matrix=n=>a.subarray(n*16,n*16+16);
  const root=matrix(parent);
  for(let n=first;n<first+count;n++)mat4.multiply(matrix(n),root,matrix(n));
  return true;
};
const p=person(0,'',0,10,0);
const targets=Array.from({length:10},(_,i)=>person(i+1,'',i-4.5,0,3));
for(let j=0;j<180;j++){
  p.yaw=Math.sin(j*.042)*.72;
  p.range=j%12<6;p.rangeCount=10;
  const roster=targets.slice(0,p.range?10:5);
  for(const [i,b] of roster.entries()){
    b.hurt=(i+j)%4?.2:0;b.dead=(j*i%20)*.017;
    b.duck=(i+j)%2;b.headHit=j%2===1;b.flash=j%5?.5:0;
    b.pitch=.04*Math.sin(j+i);b.bob=j*.03;
  }
  for(const s of [normal,batch]){
    s.setLean(j>151&&j<170);
    s.shot(p,{x:j/50,y:.2,z:-3,normal:[0,0,1],t:13},{},false,false);
    s.update(p,roster,16/9,.004,j*.004);
  }
  const k=batch.data.findIndex((v,i)=>!Object.is(v,normal.data[i]));
  if(k>=0)throw Error('frame '+j+' matrix '+(k>>4)+' item '+k+' '+batch.data[k]+' vs '+normal.data[k]);
}
assert(calls>500);
console.log('PASS batched transforms match individual transforms on moving and static rigs, lean and impact wrap');

const bundle=await build({entryPoints:['src/nativeHUD.js'],platform:'node',bundle:true,format:'esm',write:false});
const {HUD}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const prefs={volume:.5,marker:true,level:1,best:[],color:0,coach:true,cross:5,prep:0,frameGraph:true,inputMeter:true};
prefs.reticle=crossShape(prefs);
const g=new Match(()=>{},298);g.configure(prefs);g.reset();
const hud=new HUD(),meter=new FrameMeter();
let n=0;
const draw=(w=1920,txt='a')=>n=hud.paint(g,prefs,w,1080,'fps',normal.world,txt,meter);
for(let i=1;i<=400;i++){meter.cost(1,.2,.7,.02);meter.tick(i*3)}
draw();const first=hud.layers.graph.key,buf=hud.data;
meter.tick(1203);draw();assert.equal(hud.layers.graph.key,first);
const prior=buf.slice(0,n*8);
hud.prepareGraph(meter);
assert.equal(hud.data,buf);assert.deepEqual(buf.subarray(0,n*8),prior);
assert.equal(hud.layers.graph.key,1203);
meter.tick(1230);draw(1920,'b');
assert.equal(hud.layers.graph.key,1230);assert.equal(hud.layers.timing.key,'b');
meter.tick(1233);draw(1440);assert.equal(hud.layers.graph.key,1233);
meter.reset();meter.tick(4);draw();assert.equal(hud.layers.graph.key,4);
console.log('PASS after-submit graph leaves HUD intact, refreshes on spike, resize and restart');

const make=()=>{
  const v=vm.createContext({});
  vm.runInContext('Date.now=()=>13833;Math.random=()=>.341',v);
  vm.runInContext(readFileSync('mac/core.js','utf8'),v);
  const c=v.core;
  c.start(JSON.stringify({...prefs,primary:'awp',sensitivity:.8}),true,true,0);
  return c;
};
const a=make(),b=make();
// Splitting motion at a second sample boundary must not move a click across
// any earlier/later yaw delta, even during a scope transition.
for(let i=0;i<240;i++){
  const t=i*.005;
  for(const c of [a,b]){
    if(i===8)c.input('scope',1,0,t);
    if(i===17)c.input('key','KeyA',1,t);
    if(i===65)c.input('key','KeyA',0,t);
  }
  for(let j=0;j<40;j++){
    const x=j<20?5:-4,y=j%3-1,at=t+(j+1)*.000125;
    a.input('move',x,y,at);
    const pos=j%10;
    b.packets.set([x,y,at],pos*3);
    if(pos===9)b.motionBatch(10);
    if(j===19&&i===75)for(const c of [a,b])c.input('click',1,0,at);
    if(j===29&&i===75)for(const c of [a,b])c.input('click',0,0,at);
  }
  for(const c of [a,b]){c.tick(t+.005,1920,1080,200);c.clearSounds()}
  if(i%15===0)b.prepareGraph();
  assert.equal(a.state(),b.state());
}
assert.equal(JSON.parse(b.state()).stats.shots,1);
console.log('PASS 9600 packets, alternate direction, AWP zoom and click ordering with split late batches');
