import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});
vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
const e=ctx.core;
const opts=JSON.stringify({level:0,best:[0,0,0],sensitivity:1.2,autoNext:true,follow:false,marker:true,volume:0,cross:5,color:0,coach:true,fps:true});
const results=[];
for(const fps of [30,60,90,120,144,165,180,240,360,500,997]){
 for(const [mode,ms,success] of [['reverse',74,false],['reverse',75,true],['reverse',100,true],['both',93,false],['coast',206,false],['coast',207,true]]){
  const b=33.013;
  e.start(opts,true,true,b-3);
  for(let i=1;i<=90;i++)e.input("move",0,0,b-3+i/30);
  e.input('key','KeyD',1,b);
  const lift=.651,delay=ms/1000,fire=lift+delay;
  let i=1;
  while(i/fps<lift)e.tick(b+i++/fps,2560,1440,fps);
  if(mode!=='both')e.input('key','KeyD',0,b+lift);
  if(mode!=='coast')e.input('key','KeyA',1,b+lift);
  while(i/fps<fire)e.tick(b+i++/fps,2560,1440,fps);
  e.input('click',1,0,b+fire);
  e.input('move',405,61,b+fire+.0001);
  e.input('click',0,0,b+fire+.001);
  const g=JSON.parse(e.state());
  const s=g.lastShot;
  assert.equal(g.player.mag,29);
  assert.equal(s.ok,success,JSON.stringify({mode,ms,fps,s}));
  assert.equal(s.opposite,mode==='reverse');
  if(success)assert.equal(s.ms,mode==='reverse'?75:207);
  results.push([fps,mode,ms,s.v,s.ms,s.ok]);
 }
}
for(let i=6;i<results.length;i++)assert.deepEqual(results[i].slice(1),results[i%6].slice(1));
console.log('PASS fixed-input 30 to 997 FPS',results.length,'probes',results.slice(0,6));
