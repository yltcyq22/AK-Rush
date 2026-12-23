import {Match,emptyInput} from './match.js';
import {FlatScene,vertices} from './flat.js';
import {Sound,clipNames as clips} from './audio.js';
import {clamp,wrap} from './arena.js';
import {STEP,DEG,zoomScale} from './physics.js';
import {HUD} from './nativeHUD.js';
import {crossShape} from './view.js';

const scene=new FlatScene(),sound=new Sound(),hud=new HUD();
const channels=new Float32Array(1+7*96);
let prefs={},started=false,previous=0,cursor=0,residual=0,active=false;
const held=new Set();
sound.initialized=true;
sound.play=(id,vol=1,rate=1,pan=0,delay=0,cut=0)=>{
  if(!prefs.volume||channels[0]>=96)return;
  const base=1+7*channels[0]++;
  channels[base]=clips.indexOf(id);channels[base+1]=vol*prefs.volume*.78;
  channels[base+2]=rate;channels[base+3]=pan;channels[base+4]=delay;channels[base+5]=cut;channels[base+6]=sound.reloading?1:0;
};
sound.cancelReload=()=>{
  if(channels[0]<96)channels[1+7*channels[0]++]=-2;
};
function emit(type,a,b,c,d){
  if(!started)return;
  if(type==='reset'){scene.clear();hud.clear();channels[0]=0;channels[1]=-1;channels[0]=1;sound.play('rack',.188,1.075);return}
  if(type==='shot')scene.shot(a,b,c,prefs.tracers,prefs.leftHand);
  hud.event(game,prefs,type,a,b,c,d);
  sound.event(type,game.player,a,b,c,d);
}
const game=new Match(emit);
function read(){
  const i=game.input;
  i.s=+held.has('KeyD')- +held.has('KeyA');i.f=+held.has('KeyW')- +held.has('KeyS');
  i.walk=held.has('ShiftLeft')||held.has('ShiftRight');
  i.duck=held.has('KeyC')||held.has('ControlLeft')||held.has('ControlRight');
}
function restart(){
  game.reset();read();
}
function advance(now){
  if(!active||now<=cursor)return;
  residual+=Math.min(.134,now-cursor);cursor=now;
  while(residual+1e-10>=STEP){
    game.step();residual-=STEP;
    if(game.ended&&prefs.autoNext&&game.after>=(game.win?2.15:1.79))restart();
  }
}
function begin(json,reset,newSession,now){
  const prior=prefs;
  prefs=JSON.parse(json);sound.custom.awp=prefs.customAWP;sound.custom.rifle=prefs.customAK;
  prefs.viewMode=prefs.viewMode===0?0:1;
  prefs.reticle=crossShape(prefs);
  game.setRecoil(prefs.recoil);
  if(game.configure(prefs)||newSession||!started){
    game.resetSession();reset=true;
  }
  prefs.best??=[];
  if(prior.best)for(let j=0;j<18;j++){
    const t=+prior.best[j];
    if(t>0&&(!prefs.best[j]||t<prefs.best[j]))prefs.best[j]=t;
  }
  cursor=previous=now;residual=0;active=true;held.clear();game.input=emptyInput();
  hud.tab=false;
  started=true;channels[0]=0;
  if(reset||game.ended)restart();
}
function input(kind,x,y,time){
  if(!active)return;
  advance(time);
  if(kind==='move'){
    if(game.ended)return;
    const scale=.022*DEG*prefs.sensitivity/zoomScale(game.player);
    const p=game.player;
    p.yaw=wrap(p.yaw+x*scale);p.pitch=clamp(p.pitch-y*scale,-1.547,1.547);scene.sway(x*scale,y*scale);
  }else if(kind==='scope'){game.scope();
  }else if(kind==='click'){
    if(x)game.triggerDown();else game.input.shoot=false;
  }else if(kind==='key'){
    if(x==='Tab'){hud.tab=!!y;return}
    if(y&&(x==='KeyT'||x==='Enter'&&game.ended)){restart();return}
    if(y&&x==='KeyV'){game.scope();return}
    if(y&&(x==='Digit2'||x==='Digit3'||x==='Digit1'||x==='KeyQ')){game.weaponKey(x);return}
    if(y){held.add(x);if(x==='Space')game.input.jump=true;if(x==='KeyR')game.input.reload=true}
    else held.delete(x);
    read();
  }
}
function tick(now,width,height,fps){
  advance(now);
  scene.update(game.player,game.bots,width/height,clamp(now-previous,0,.134),now,prefs.leftHand,false,prefs.viewMode);
  previous=now;
  const count=hud.paint(game,prefs,width,height,fps);
  return count;
}
function state(stop=false){
  if(stop){active=false;held.clear();game.input=emptyInput()}
  const {clock,after,win,ended,level,stats,session,player,lastShot}=game;
  return JSON.stringify({clock,freeze:game.freeze,after,win,ended,level,stats,session,player,lastShot,
    bots:game.bots.map(({ai,...rest})=>rest),best:prefs.best});
}
globalThis.core={start:begin,input,tick,state,mesh:vertices(),mats:scene.data,ui:hud.data,channels,
  clearSounds:()=>{channels[0]=0},best:()=>JSON.stringify(prefs.best)};
