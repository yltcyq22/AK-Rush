import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {FlatScene} from '../src/flat.js';
import {crossShape} from '../src/view.js';
import {FEED_LIMIT} from '../src/training.js';

const bundle=await build({entryPoints:['src/nativeHUD.js'],platform:'node',bundle:true,format:'esm',write:false});
const {HUD}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const s={practice:0,count:5,prep:0,color:0,level:1,coach:true,marker:true,cross:5,best:[],review:true,infinite:true};
s.reticle=crossShape(s);
const hud=new HUD(),scene=new FlatScene();
const g=new Match(()=>{},9518);
g.configure(s);g.reset();
function mark(i){
  const shooter={...g.player,weapon:['ak','deagle','usp','knife','awp'][i%5]},bot=g.bots[i%5];
  hud.event(g,s,'kill',i%3?shooter:bot,i%3?bot:shooter,i%2?'head':'body',i%3);
}
let peak=0,hits=0;
function check(frame){
  const w=frame%80<50?1920:1280,h=w===1920?1080:960;
  hud.tab=frame%35<29;
  const draw=()=>hud.paint(g,s,w,h,'',scene.world,'');
  const prior=hud.layers.result;
  const n=draw(),copy=hud.data.slice(0,n*8);
  peak=Math.max(peak,n);
  if(prior&&prior===hud.layers.result)hits++;
  hud.layers={};
  assert.equal(draw(),n);
  assert.deepEqual(hud.data.subarray(0,n*8),copy,'frame '+frame);
  assert(hud.feed.length<=FEED_LIMIT);
  assert(Object.keys(hud.layers).filter(key=>key.startsWith('kill')).length<=FEED_LIMIT);
}
for(let i=0;i<180;i++){
  g.clock=i/25;
  if(i%11===0&&i<90){mark(i);g.stats.kills++}
  if(i%3===0)g.stats.shots++;
  check(i);
}
assert(!hud.feed.length);
for(let i=1;i<=50;i++){
  g.review.add({...g.player,yaw:.5+i*.00012,rx:.003*i,ry:.004*i,seq:i},
    {dx:.32+i*.001,dy:.01*i,dz:-1},i%4===0);
}
g.finish(false);g.pinned=true;
for(let i=0;i<5;i++)mark(i);
for(let i=180;i<360;i++){
  g.after=(i-180)/40;
  if(i%20===0)g.browseReview(1);
  if(i%13===0)g.splitReview(i%2?1:-1);
  s.review=i%29<24;s.coach=i%37<30;s.marker=i%10<8;
  g.restHint=true;g.pinned=i%12<7;
  check(i);
}
assert(hits>50);assert(peak<hud.data.length/8);
hud.clear();assert.equal(Object.keys(hud.layers).length,0);
console.log('PASS 360 HUD frames with kill rollover, fade, Tab, review, split, resize and reset',peak);
