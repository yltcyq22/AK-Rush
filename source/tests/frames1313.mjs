import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {FlatScene,vertices,indexScene} from '../src/flat.js';
import {Match} from '../src/match.js';
import {pose,poseBuffer,person} from '../src/physics.js';
import {crossShape} from '../src/view.js';
import {Sound} from '../src/audio.js';
import {ReplayTape} from '../src/replay.js';

const prefs={volume:.5,marker:true,level:1,best:[],color:0,coach:true,cross:5,prep:0};
prefs.reticle=crossShape(prefs);
const g=new Match(()=>{},298);g.configure(prefs);g.reset();
const scene=new FlatScene(),p=g.player;
const source=vertices(true);
const {indices,batches,groups}=indexScene(source,true);
assert(indices instanceof Uint16Array);
assert.deepEqual(new Uint32Array(indices),indexScene(source).indices);
const lengths=c=>{let n=0;for(let j=0;j<c[0];j++)n+=c[2*j+2];return n};
for(const w of ['ak','awp','deagle','usp','knife','scope']){
  for(const [i,orig] of batches.entries()){
    const b=groups(i,w)[i];
    assert(b[0]<=15&&b[0]>0&&lengths(b)<=lengths(orig));
    for(let j=1;j<=2*b[0];j+=2){
      assert(b[j]%3===0&&b[j+1]%3===0&&b[j]+b[j+1]<=indices.length);
      if(j>1)assert(b[j]>=b[j-2]+b[j-1]);
    }
  }
  const sniper=w==='scope';
  const cam=person(0,'',0,11,0,sniper?'awp':w);
  cam.zoom=sniper?1:0;
  const targets=Array.from({length:5},(_,i)=>person(i+1,'',i-2,0,Math.PI));
  scene.update(cam,targets,16/9,.01,0);
  const base=batches[scene.mask],calls=groups(scene.mask,scene.held)[scene.mask];
  assert(lengths(calls)<lengths(base)*.80);
  const visible=new Set();
  for(let j=1;j<=2*calls[0];j+=2)
    for(let k=calls[j];k<calls[j]+calls[j+1];k++)visible.add(source[k*7+6]);
  for(let i=121;i<138;i++)if(i!==125)
    assert.equal(visible.has(i),scene.m[i].some(Boolean),w+' '+i);
}
const victim=person(0,'',0,0,0,'ak','usp');victim.weapon='usp';
scene.update(person(2,'',0,6,0),[victim],16/9,.01,0,false,false,0,true);
assert(scene.m[137].some(Boolean)&&groups(scene.mask,scene.held)===batches);
console.log('PASS compact WebGL indices, held parts and all visibility groups, replay USP');

const scratch=poseBuffer(),b=g.bots[0];
Object.assign(b,{x:1,z:1,yaw:3,hp:100});Object.assign(p,{x:0,z:10,yaw:0});
for(const [key,v] of Object.entries({duck:1,facing:.34,stride:.5,bob:.65,lean:-.22,ground:false,weapon:'usp',kick:.7,pitch:.05,reload:.25,hurt:.81,headHit:true,dead:.11})){
  b[key]=v;
  assert.deepEqual(pose(b,scratch),pose(b));
  for(const yaw of [0,.015]){
    p.yaw=yaw;scene.update(p,[b],16/9,.01,0);
    const ref=new FlatScene();ref.update(p,[b],16/9,.01,0);
    assert.deepEqual(scene.data.subarray(16,19*16),ref.data.subarray(16,19*16),key);
  }
}
const tape=new ReplayTape();
const actors=[p,b];b.headHit=false;tape.take({actors,clock:0});
b.headHit=true;tape.take({actors,clock:.02});
tape.cursor=0;tape.end=.02;tape.people=[{id:0},{id:1}];
assert(!tape.sample(.01).others[0].headHit);
assert(tape.sample(.02).others[0].headHit);
console.log('PASS animated pose cache invalidation, isolated hit poses and replay headshot');

const bundle=await build({entryPoints:['src/nativeHUD.js'],platform:'node',bundle:true,format:'esm',write:false});
const {HUD}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const hud=new HUD(),fresh=new HUD();
p.weapon='ak';p.zoom=0;
for(let i=0;i<200;i++){
  g.clock=i*.049;
  p.mag=i%31;p.hp=100-i%100;p.reserve=i%3;p.infinite=i%4===0;
  p.weapon=['ak','deagle','awp','usp','knife'][Math.floor(i/7)%5];
  p.zoom=p.weapon==='awp'?1:0;p.focus=i%5*.018;
  g.bots[1].hp=i%10===1?0:100;
  prefs.minimal=i%14===0;prefs.fps=true;
  const args=[g,prefs,i%9?1440:1920,i%9?900:1080,'fps '+(i%5),scene.world,'',null];
  fresh.layers={};const n=fresh.paint(...args);assert.equal(hud.paint(...args),n);
  assert.deepEqual(hud.data.subarray(0,n*8),fresh.data.subarray(0,n*8));
}
console.log('PASS HUD buffer equivalence on switch, scope, kill, ammo, health, layout and size changes');

const s=new Sound();s.initialized=true;s.buffers={headBreak:{},rifle:{},close:{}};
s.ctx={currentTime:0,createGain:()=>({gain:{},connect(){}}),createBufferSource:()=>({playbackRate:{},connect(){},start(){},stop(){this.stopped=true}})};
s.play('rifle');const first=[...s.live][0];
for(let i=0;i<170;i++)s.play('close');
s.play('headBreak');assert(!first.stopped);
assert.equal(s.live.size,72);assert.equal([...s.live].at(-1).buffer,s.buffers.headBreak);
console.log('PASS busy browser mixer preserves player shots and headshot cue');
