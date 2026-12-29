import recordings from './src/recordings.js';
import {build} from 'esbuild';
import {soundBank,clipNames} from './src/audio.js';
import fs from 'node:fs';
const bundle=await build({entryPoints:['src/native.js'],bundle:true,minify:true,platform:'neutral',mainFields:['module','main'],legalComments:'inline',format:'iife',write:false,target:['safari16.4']});
fs.writeFileSync('mac/core.js',bundle.outputFiles[0].text+'\n/*'+fs.readFileSync('node_modules/gl-matrix/LICENSE.md','utf8')+'*/');
const bank=soundBank({createBuffer(channels,size){
  const planes=Array.from({length:channels},()=>new Float32Array(size));
  return {planes,getChannelData:(ch=0)=>planes[ch]};
}},recordings);
const clips=clipNames.map(name=>bank[name].planes);
// Positive lengths are mono. A negative length encodes two planar channels.
const lengths=clips.map(c=>c[0].length*(c.length===2?-1:1));
const audio=Buffer.concat([Buffer.from(new Int32Array([clips.length,...lengths]).buffer),...clips.flat().map(b=>Buffer.from(b.buffer))]);
fs.writeFileSync('mac/clips.raw',audio);
await import('./mac/core.js');
const g=globalThis.core;
const options=JSON.stringify({level:0,best:[0,0,0],sensitivity:1.2,autoNext:true,follow:false,marker:true,volume:.52,cross:5,color:0,coach:true,fps:true});
g.start(options,true,true,-3);
for(let i=1;i<=90;i++)g.tick(-3+i/30,1920,1080,360);
if(JSON.parse(g.state()).freeze!==0)throw Error("countdown duration");
g.input('key','KeyA',1,0);
g.input('key','Tab',1,.01);
let n=0,peak=0,probe;
for(let j=0;j<5*360;j++){
  if(j===232){g.input('key','KeyA',0,j/360);g.input('key','KeyD',1,j/360)}
  if(j===262){g.input('click',1,0,j/360);g.input('key','KeyD',0,j/360)}
  if(j===264)probe=JSON.parse(g.state()).lastShot;
  if(j===273)g.input('click',0,0,j/360);
  n=g.tick(j/360,1920,1080,360);
  peak=Math.max(n,peak);g.clearSounds();
}
console.log('Triangle count',g.indices.length/3,'Unique vertices',g.mesh.length/7,'HUD vertices',peak,'Matrices',g.mats.length/16,'SFX samples',audio.byteLength,'Shot',probe);
if(!probe?.ok||probe.ms!==75)throw Error('timing regression');
if(!g.ui.every(isFinite)||!g.mats.every(isFinite)||!n)throw Error('frame format');

