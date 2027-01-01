import {resumePlacement} from './placement.js';
import {autoAdvance,keepReview} from './series.js';
import {exerciseOptions,startExercise} from './scenarios.js';
import {attachCoach} from './adaptive.js';
import {beginPlan,planOptions} from './plan.js';
import {trainingRecord} from './analysis.js';
import {InputMeter,FrameMeter,mergeBest,recordCount,roundDelay} from './training.js';
const meter=new FrameMeter(),timing=new InputMeter();
import {Match,AUTO_RELOAD_IDLE,emptyInput,weaponKeys,readMovement} from './match.js';
import {FlatScene,vertices,indexScene} from './flat.js';
import {Sound,foregroundSound,clipNames as clips} from './audio.js';
import {clamp} from './arena.js';
import {STEP,turnView} from './physics.js';
import {HUD} from './nativeHUD.js';
import {crossShape,setViewport} from './view.js';

const {mesh,indices,groups,leanCount}=indexScene(vertices(true)),commands=new Uint32Array(32);
const scene=new FlatScene(),sound=new Sound(),hud=new HUD();
scene.project=globalThis.projectMatrices;
const channels=new Float32Array(1+7*96);
let prefs={},started=false,previous=0,cursor=0,residual=0,active=false;
const held=new Set();
sound.initialized=true;
sound.play=(id,vol=1,rate=1,pan=0,delay=0,cut=0)=>{
  if(!prefs.volume||channels[0]>=96)return;
  const base=1+7*channels[0]++;
  channels[base]=clips.indexOf(id);channels[base+1]=vol*prefs.volume*.78;
  channels[base+2]=rate;channels[base+3]=pan;channels[base+4]=delay;channels[base+5]=cut;channels[base+6]=sound.reloading?1:foregroundSound(id,cut)?2:0;
};
sound.cancelReload=()=>{
  if(channels[0]<96)channels[1+7*channels[0]++]=-2;
};
function emit(type,a,b,c,d,passes,detail){
  if(!started)return;
  if(type==='reset'){scene.clear();hud.clear();channels[0]=0;channels[1]=-1;channels[0]=1;if(!game.ballMode)sound.draw(game.player.weapon);return}
  if(type==='placementCount'){prefs.placementCount=a;return}
  if(type==='shot')scene.shot(a,b,c,prefs.tracers,prefs.leftHand);
  hud.event(game,prefs,type,a,b,c,d,passes,detail);
  if(type==='end'){
    const record=trainingRecord(game);
    if(record){
      // Persist a new best at round end, even when the next round starts
      // automatically and the player never returns to the pause menu.
      if(hud.record)record.best=[game.recordIndex,prefs.best[game.recordIndex]];
      globalThis.pushSummary?.(JSON.stringify(record));
    }
  }
  sound.event(type,game.player,a,b,c,d,passes,detail);
}
const game=new Match(emit);
game.stamp=()=>globalThis.frameClock?.()??Date.now();
let cpuCost=0,inputCost=0,heldReplay=false;
function restart(repeat=false){
  game.reset(repeat);readMovement(game.input,held);
}
// A single native wake-up may service the next automatic shot even when
// no drawable or mouse packet arrives. Only advance() can decide to fire.
function nextBurst(){
  const p=game.player;
  if(!active||game.ended||game.ballMode||game.loopFlash||!game.input.shoot||p.weapon!=='ak'||(!p.mag&&!p.reload&&!p.reserve))return 0;
  const prep=game.freeze*STEP;
  const empty=!p.mag&&!p.reload?Math.max(STEP,AUTO_RELOAD_IDLE+STEP-p.idle):0;
  const delay=Math.max(STEP,p.cool,p.reload,empty,p.draw-(game.preserveWeaponTimers?0:prep));
  return cursor-residual+prep+Math.ceil((delay-1e-10)/STEP)*STEP;
}
function advance(now){
  if(!active||now<=cursor)return;
  residual+=Math.min(.134,now-cursor);cursor=now;
  if(residual+1e-10<STEP)return;
  const start=prefs.frameGraph?game.stamp():0;
  while(residual+1e-10>=STEP){
    game.step();residual-=STEP;
    if(game.ended&&!game.pinned&&!game.tape.playing&&autoAdvance(game,prefs)&&game.after>=roundDelay(game))restart('auto');
  }
  if(start)cpuCost+=game.stamp()-start;
}
function begin(json,reset,newSession,now){
  inputCost=cpuCost=game.aiCost=0;
  const prior=prefs;
  prefs=JSON.parse(json);sound.custom.awp=prefs.customAWP;sound.custom.rifle=prefs.customAK;
  prefs.viewMode=prefs.viewMode===0?0:1;
  prefs.reticle=crossShape(prefs);scene.setLean(prefs.leanMode);meter.reset();timing.reset();
  if(newSession&&prefs.task&&startExercise(game,prefs,prefs.task)){reset=true}
  else if(newSession&&prefs.slots){
    beginPlan(game,prefs,prefs.slots);attachCoach(game,prefs.personal);reset=true;
  }else{
    if(newSession)game.resetSession();
    if(game.plan)game.planBase=prefs;
    const options=game.exercise?exerciseOptions(game,prefs):planOptions(game.plan,prefs);
    if(game.plan?.coach)options.level=game.level;
    if(started&&!newSession&&options.practice===5)resumePlacement(game,options.placementCount);
    if(game.configure(options)||newSession||!started){
      game.resetSession();reset=true;
    }
  }
  prefs.best??=[];
  if(prior.best)for(let j=0;j<recordCount;j++)mergeBest(prefs.best,j,prior.best[j]);
  cursor=previous=now;residual=0;active=true;held.clear();game.input=emptyInput();
  hud.tab=false;heldReplay=false;
  started=true;channels[0]=0;
  if(reset||game.ended&&!keepReview(game))restart(prefs.manualStart?'manual':false);
  // Batches suppress optional effects. Practice targets and ball geometry
  // live past the warehouse's lean span, even after a mid-plan switch.
  return prefs.leanMode&&!game.ballMode&&game.practice!==5&&!game.plan?leanCount:indices.length;
}
function input(kind,x,y,time){
  if(!prefs.frameGraph)return applyInput(kind,x,y,time);
  const before=cpuCost,t=game.stamp();
  applyInput(kind,x,y,time);
  inputCost+=Math.max(0,game.stamp()-t-(cpuCost-before));
}
function applyInput(kind,x,y,time){
  if(!active)return;
  advance(time);
  if(kind==='move'){
    if(game.tape.playing){game.tape.scrub(x);return}
    if(game.ended)return;
    turnView(game.player,x,y,prefs,scene);
    if(game.flick||game.practice===2||game.practice>=6)game.trackLook();
  }else if(kind==='wheel'){
    if(prefs.wheelJump&&game.player.ground&&!game.freeze&&!game.ended)game.input.jump=true;
  }else if(kind==='scope'){game.scope();
  }else if(kind==='click'){
    if(!x)game.input.shoot=false;
    if(game.tape.playing){game.tape.drag(x);return}
    if(x&&!game.input.shoot)game.triggerDown();
  }else if(kind==='key'){
    if(x==='Tab'){hud.tab=!!y;return}
    if(y&&game.ended&&game.tape.key(game,x)){hud.tab=false;return}
    if(y&&x==='KeyB'&&game.canRetry){game.rewind();readMovement(game.input,held);residual=0;return}
    if(y&&x==='KeyY'){restart(true);return}
    if(y&&game.ended&&(x==='ArrowUp'||x==='ArrowDown'||x==='KeyR')){
      if(prefs.review)game.splitReview(x==='KeyR'?0:x==='ArrowUp'?1:-1);
      return;
    }
    if(y&&(x==='ArrowLeft'||x==='ArrowRight')){
      if(prefs.review)game.browseReview(x==='ArrowRight'?1:-1);
      return;
    }
    if(y&&x==='Enter'&&(game.settlePlacement()||game.settleBalls()))return;
    if(y&&x==='KeyH'&&game.ended){game.pinned=!game.pinned;return}
    if(y&&(x==='KeyT'||x==='Enter'&&game.ended)){restart(x==='KeyT'?'manual':false);return}
    if(y&&x==='KeyV'){game.scope();return}
    if(y&&weaponKeys.includes(x)){game.weaponKey(x);return}
    if(y){held.add(x);if(x==='Space')game.input.jump=true;if(x==='KeyR')game.input.reload=true}
    else held.delete(x);
    readMovement(game.input,held);
  }
}
const packets=new Float64Array(256*3);
function motionBatch(n){
  const before=cpuCost,t=prefs.frameGraph?game.stamp():0;
  for(let i=0;i<n;i++)applyInput('move',packets[3*i],packets[3*i+1],packets[3*i+2]);
  if(t)inputCost+=Math.max(0,game.stamp()-t-(cpuCost-before));
}
function tick(now,width,height,fps,wait,submit,gpuMS=0){
  if(heldReplay){
    previous=now;heldReplay=false;meter.reset();timing.reset();
  }
  if(prefs.frameGraph)meter.gpu=gpuMS;
  setViewport(game,width/height,prefs.viewMode);
  if(prefs.inputMeter&&submit>0)timing.add(wait,submit,now*1000);
  advance(now);
  const drawStart=prefs.frameGraph?game.stamp():0;
  const replay=game.tape.frame();
  scene.update(replay?.camera||game.player,replay?.others||game.field||game.bots,width/height,clamp(now-previous,0,.134),now,prefs.leftHand,false,prefs.viewMode,!!replay,game.ended||game.freeze?0:residual);
  commands.set(groups(scene.mask,scene.held)[scene.mask]);
  // Words 1..30 hold up to 15 draw ranges. The last word is the
  // active transform prefix, in bytes, for the same frame.
  commands[31]=scene.uploadFloats*4;
  previous=now;
  const fpsText=prefs.fps||prefs.frameGraph?meter.tick(now*1000):'';
  const count=hud.paint(game,prefs,width,height,fpsText,scene.world,timing.label,meter);
  if(drawStart){meter.cost(cpuCost,game.aiCost||0,game.stamp()-drawStart,inputCost);inputCost=cpuCost=game.aiCost=0}
  if(game.tape.still&&globalThis.holdReplay){
    heldReplay=true;
    globalThis.holdReplay();
  }
  return count;
}
function state(stop=false){
  if(stop){active=false;game.tape.drag(false);held.clear();game.input=emptyInput()}
  const {clock,after,win,ended,level,stats,session,player,lastShot}=game;
  return JSON.stringify({clock,ally:game.ally,woundStart:game.woundStart,duelType:game.duelType,exercise:game.exercise,killerId:game.lastEnemy?.id??null,run:game.run,wave:game.wave,priorKills:game.priorKills,ballMode:game.ballMode,ballStop:game.ballStop,ballSize:game.ballSize,ballCount:game.ballCount,goal:game.goal,practice:game.practice,flashMode:game.flashMode,loopFlash:game.loopFlash,advanced:game.advanced,burst:game.burst,count:game.count,primary:game.primary,plan:game.plan,playing:game.tape.playing,metrics:game.metrics,flick:game.flick,freezeMax:game.freezeMax,freeze:game.freeze,retrying:game.retrying,drill:game.drill,duel:game.duel,death:game.death,summary:game.summary,lastBrake:game.lastBrake,pierce:game.pierce,pinned:game.pinned,after,win,ended,level,stats,session,player,lastShot,
    bots:game.bots.map(({ai,sightRay,allyRay,...rest})=>rest),best:prefs.best});
}
function prepareGraph(){
  if(prefs.frameGraph&&!prefs.minimal&&!game.ended&&hud.width)hud.prepareGraph(meter);
}
globalThis.core={advance,nextBurst,prepareGraph,packets,motionBatch,start:begin,input,tick,state,mesh,indices,commands,mats:scene.data,ui:hud.data,channels,
  clearSounds:()=>{channels[0]=0},best:()=>JSON.stringify(prefs.best)};
