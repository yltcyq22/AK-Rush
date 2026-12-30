import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {person,move,STEP,equip,updateGun,scopeBlur,spread,steady,readyToAim,stanceLabel,setScope,fire} from '../src/physics.js';
import {Match} from '../src/match.js';
const wait=(p,n)=>{while(n-->0)updateGun(p,STEP)};
const tick=(g,n)=>{while(n-->0)g.step()};
function land(w,duck){
  const side=['usp','deagle'].includes(w);
  const p=person(0,'test',6,6,0,side?'ak':w,side?w:'usp');
  if(side){equip(p,w);wait(p,1000)}
  if(w==='awp'){setScope(p,1);wait(p,100)}
  p.duck=duck;p.y=.05;p.vy=-280;p.ground=false;
  for(let i=0;!p.ground&&i<50;i++){
    updateGun(p,STEP);move(p,0,0,false,!!duck,false,STEP);
  }
  assert(p.ground&&p.land>0&&p.impact>0&&steady(p));
  return p;
}
for(const name of ['ak','awp','deagle','usp']){
  for(const duck of [0,1]){
    const p=land(name,duck),initial=p.impact;
    let frames=0;
    while(p.land&&frames<1200){
      assert(!readyToAim(p)&&stanceLabel(p)==='落地恢复');
      assert(p.impact>initial*.1-1e-10);
      if(name==='awp')assert(Math.abs(scopeBlur(p)-(1+Math.log10(p.impact/initial)))<1e-9);
      updateGun(p,STEP);move(p,0,0,false,!duck,false,STEP);frames++;
    }
    assert.equal(p.duck,1-duck);
    assert(readyToAim(p));
    assert(p.impact<=.1*initial+1e-10&&p.impact>.098*initial);
    if(name==='deagle')assert(duck?frames>650:frames<550);
  }
  const p=land(name,0);
  equip(p,'knife');wait(p,10000);
  assert.equal(p.impact,0);assert.equal(p.land,0);
  equip(p,name);assert.equal(stanceLabel(p),'切枪中');assert(!readyToAim(p)&&steady(p));
  wait(p,1300);assert(readyToAim(p));
  assert.equal(spread(p),spread({...p,impact:0,bloom:0}));
}
{
  const p=land('ak',0),initial=p.impact;
  for(let t=0;t<500&&p.land;t++){
    if(t%100===0)assert(fire(p,()=>0));
    updateGun(p,STEP);
  }
  assert(!p.land&&p.impact<=.1*initial&&p.impact>.098*initial);
}
for(const last of [false,true]){
  const g=new Match(()=>{},42);g.configure({practice:5,prep:0,infinite:false,primary:'awp'});g.reset();
  const p=g.player;p.mag=last?1:2;p.pitch=.6;g.scope();tick(g,100);
  g.triggerDown();g.input.shoot=false;
  assert.equal(stanceLabel(p),last?'空弹匣':'拉栓中');
  tick(g,155);assert(steady(p)&&!readyToAim(p));
  assert.equal(stanceLabel(p),last?'换弹中':'拉栓中');
  if(last){
    tick(g,3662);assert.equal(p.mag,5);assert.equal(p.reserve,1);
  }else{
    tick(g,1300);assert.equal(stanceLabel(p),'开镜恢复');
    tick(g,99);assert(!readyToAim(p));tick(g,1);assert.equal(p.zoom,1);
  }
  assert.equal(stanceLabel(p),'已停稳');assert(readyToAim(p));
}
console.log('PASS 10.27.2 landing and stance transitions, scope blur, knife, spray, chamber and reload readiness');
// Feed the native input adapter duplicate presses after a full cooldown.
// A released and pressed mouse must still fire, and holding AK stays automatic.
{
  const ctx=vm.createContext({});
  vm.runInContext(readFileSync('mac/core.js','utf8'),ctx);
  const e=ctx.core;
  for(const name of ['ak','usp','deagle','awp']){
    const side=name==='usp'||name==='deagle';
    const options={practice:5,prep:0,primary:name==='awp'?'awp':'ak',secondary:name,startPistol:side,infinite:false,best:[],volume:0};
    e.start(JSON.stringify(options),true,true,0);
    const read=()=>JSON.parse(e.state()).player;
    const p=read();assert.equal(p.weapon,name);
    const delay=name==='awp'?1500:260;
    e.input('click',1,0,0);
    for(let t=10;t<=delay;t+=10)e.input('move',0,0,t/1000);
    e.input('click',1,0,delay/1000);
    assert.equal(read().mag,p.mag-(name==='ak'?3:1));
    e.input('click',0,0,(delay+1)/1000);
    e.input('click',1,0,(delay+51)/1000);
    assert.equal(read().mag,p.mag-(name==='ak'?4:2));
  }
}
console.log('PASS native input duplicate down, release and automatic fire');
