import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
vm.runInContext('Date.now=()=>13833;Math.random=()=>.341',context);
vm.runInContext(readFileSync('mac/core.js','utf8'),context);
const c=context.core;
const initial=369056.00129;
const current=()=>JSON.parse(c.state());
let time,settings;
function start(options={}){
  time=initial;
  settings=JSON.stringify({prep:0,volume:.5,level:1,practice:5,placementCount:5,best:[],sensitivity:1,cross:5,infinite:true,...options});
  c.start(settings,true,true,time);
  assert.equal(c.nextBurst(),0);
}
function to(dest){
  assert(dest>=time);
  while(dest-time>.014){
    time+=.013;
    c.advance(time);
  }
  time=dest;c.advance(time);c.clearSounds();
}
function click(on,offset=.00017){time+=offset;c.input('click',+on,0,time)}
const shots=()=>current().stats.shots;
const key=k=>{c.input('key',k,1,time);c.input('key',k,0,time)};
start();click(true);assert.equal(shots(),1);
for(let i=1;i<=140;i++){
  const due=c.nextBurst();
  assert(Math.abs(due-initial-.1*i)<1e-8,'shot '+i+' '+(due-initial));
  to(due-.00001);assert.equal(shots(),i);
  to(due);assert.equal(shots(),i+1);
}
click(false);assert.equal(c.nextBurst(),0);to(time+.25);assert.equal(shots(),141);
for(const stop of ['release','knife','pause','Y']){
  start();click(true);
  const due=c.nextBurst();
  to(due-.00098);
  if(stop==='release')click(false);
  if(stop==='knife')key('Digit3');
  if(stop==='pause')c.state(true);
  if(stop==='Y')key('KeyY');
  assert.equal(c.nextBurst(),0,stop);
  to(due+.035);assert.equal(shots(),stop==='Y'?0:1,stop);
}
for(const options of [{ballMode:true},{flashMode:true,loopFlash:true},{primary:'awp'},{startPistol:true,secondary:'usp'},{startPistol:true,secondary:'deagle'}]){
  start(options);click(true);
  assert.equal(c.nextBurst(),0,'non-automatic weapon');
}
start({prep:3});click(true);assert.equal(shots(),0);
const begin=c.nextBurst();
to(begin-.0001);assert.equal(shots(),0);to(begin);assert.equal(shots(),1);
start({infinite:false});click(true);
for(let i=1;i<30;i++)to(c.nextBurst());
assert.equal(shots(),30);
to(c.nextBurst());assert(current().player.reload>0);
const reloaded=c.nextBurst();to(reloaded-.00001);assert.equal(shots(),30);
to(reloaded);assert.equal(shots(),31);
console.log('PASS AK 100 ms cadence, trigger release, knife, pause, retry, prep, reload and non-automatic weapons');
