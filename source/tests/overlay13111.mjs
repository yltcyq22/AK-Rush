import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {Match} from '../src/match.js';
import {FlatScene} from '../src/flat.js';
import {crossShape} from '../src/view.js';

const bundle=await build({entryPoints:['src/nativeHUD.js'],platform:'node',bundle:true,format:'esm',write:false});
const {HUD}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const cached=new HUD(),plain=new HUD(),scene=new FlatScene();
plain.layer=(name,key,paint)=>paint();
const sizes=[[1920,1080],[1280,960],[1439,821]];
const s={count:5,level:1,prep:0,coach:true,marker:true,cross:5,color:0,review:true,best:[],infinite:true};
const g=new Match(()=>{},179);
let count=0,copies=0;
const layer=cached.layer;
cached.layer=function(name,key,paint,variant){
  let hit=true;
  layer.call(this,name,key,()=>{hit=false;paint()},variant);
  if(hit&&(name==='cross'||name==='hint'||name==='velocity'))copies++;
};
function compare(i){
  const [w,h]=sizes[Math.floor(i/99)%sizes.length];
  const n=cached.paint(g,s,w,h,'',scene.world,''),m=plain.paint(g,s,w,h,'',scene.world,'');
  assert.equal(n,m);
  const data=hud=>Buffer.from(hud.data.buffer,0,n*32);
  assert(data(cached).equals(data(plain)),'geometry changed at frame '+count);
  count++;
}
for(const opt of [{},{practice:2},{practice:5,placementCount:10},{practice:8},{ballMode:true,ballStop:true},{flashMode:true},{primary:'awp'}]){
  g.configure({...s,...opt});g.reset();
  cached.clear();plain.clear();
  const p=g.player;
  for(let i=0;i<320;i++){
    g.freeze=i<30?3000-100*i:0;g.freezeMax=3000;
    s.viewMode=(i>>6)%2;s.follow=i%32>=12;
    s.reticle=crossShape({...s,cross:3+i%2,crossY:6,crossBase:4,linkCross:i%3===0});
    s.color=Math.floor(i/14)%5;
    g.input.s=Math.floor(i/8)%3-1;g.input.f=Math.floor(i/12)%3-1;
    p.vx=i<90?80.025+i*.002:i<170?0:110;
    p.vz=i%85<55?0:30;
    p.rx=i%12===0?0:.01;p.ry=i%12===0?0:-.014;
    p.reload=!p.balls&&i%40<5?.16:0;
    if(g.practice===2){
      g.noGuide=i%13<3;
      p.x+=.001;p.yaw+=.005;
    }
    g.clock+=.004;
    compare(i);
    // Repeat the exact state, then change just one dependency.
    compare(i);
    s.reticle.gap+=1;
    compare(i);
  }
  assert(Object.keys(cached.layers).length<60);
}
assert(copies>2000);
console.log('PASS cached and uncached HUD match',count,'frames',copies,'layer hits');
