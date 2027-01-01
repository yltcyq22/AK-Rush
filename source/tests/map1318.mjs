import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {FlatScene} from '../src/flat.js';
import {crossShape} from '../src/view.js';
import {constrain} from '../src/physics.js';
import {randomStream} from '../src/arena.js';

const c=await build({entryPoints:['src/nativeHUD.js'],platform:'node',bundle:true,format:'esm',write:false});
const {HUD}=await import('data:text/javascript;base64,'+Buffer.from(c.outputFiles[0].contents).toString('base64'));
const prefs={practice:2,preaimCount:6,prep:0,color:0,level:1,coach:true,marker:true,cross:5,best:[]};
prefs.reticle=crossShape(prefs);
const g=new Match(()=>{},3108);
g.configure(prefs);g.reset();
const hud=new HUD(),scene=new FlatScene(),rng=randomStream(500);
const path=g.drill.path;
function append(){
  if(path.length>=280)path.shift();
  path.push({x:rng()*10,z:rng()*30-15});
}
for(let j=0;j<270;j++)append();
for(let n=1;n<=96;n++){
  const w=n%32<16?1920:1440;
  if(n%3===0)append();
  if(n%8===0)g.drill.turn=!g.drill.turn;
  g.player.yaw+=.042;
  g.player.z-=.018;
  const draw=()=>hud.paint(g,prefs,w,1080,'',scene.world,'');
  const count=draw(),expected=hud.data.slice(0,count*8);
  const slot=g.drill.turn?'turnMap':'laneMap';
  assert.equal(hud.layers[slot].key,path.at(-1));
  hud.layers={};
  assert.equal(draw(),count);
  assert.deepEqual(hud.data.subarray(0,count*8),expected);
}
console.log('PASS 96 cached and rebuilt HUD frames, rolling route, half switch, heading and resize');

// Approach the same funnel with slightly different velocities. Revisit
// old states in reverse, including changes to elevation and the divider.
const states=[];
for(let j=0;j<160;j++){
  const input={x:.0010078778+(j%60)*1e-10,z:5.76704765,vx:-.9722,vz:-.9722,y:0};
  for(const v of [input,{...input,y:3},{...input,half:1},{...input,vz:.12},{...input,half:-1}]){
    const result={...v};constrain(result);
    if(v.y===3)assert.deepEqual(v,result);
    else if(v.half)assert(result.x*v.half>0);
    else assert(result.z>v.z);
    states.push({v,result});
  }
}
for(const {v,result} of states.reverse()){
  const q={...v};constrain(q);assert.deepEqual(q,result);
}
console.log('PASS repeated funnel contacts, full-state check, half and elevation isolation');
