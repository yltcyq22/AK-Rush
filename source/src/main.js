import {resumePlacement} from './placement.js';
import {autoAdvance,keepReview} from './series.js';
import {bindLab} from './lab.js';
import {startExercise} from './scenarios.js';
import {attachCoach} from './adaptive.js';
import {bindCoach} from './coachUI.js';
import {profile,smartPlan} from './learning.js';
import {beginPlan,schedule,describePlan,recommend,weakLabel} from './plan.js';
import {recent,saveRound,lastPlan} from './diary.js';
import {trainingRecord} from './analysis.js';
import {FrameMeter,InputMeter,mergeBest} from './training.js';
import recordings from './recordings.js';
import {setViewport} from './view.js';
import {Display} from './display.js';
import {Match,emptyInput,weaponKeys,readMovement} from './match.js';
import {Sound} from './audio.js';
import {UI,load,save,$,see,notice,delay,winHost} from './interface.js';
import {clamp} from './arena.js';
import {STEP,turnView} from './physics.js';

const meter=new FrameMeter(!!winHost),timing=new InputMeter();
let sampleAt=0,sampleWait=0;
const canvas=$('game'),prefs=load(),sound=new Sound(recordings),held=new Set();
let display,ui,mode='loading',ready=false,running=false,asking=false,epoch=0,free=false,dragging=false;
let simTime=0,budget=0,prev=0,lastPaint=-300,refresh=true,nextPaint=0,heldReplay=false;
const host=location.protocol==='file:'&&window.webkit?.messageHandlers?.akRush;
let hostLocked=false,hostFull=false,metalPlaying=false,graphicsLost=false;
let pointerSource='system',rawPackets=false;
const embedded=window!==window.top&&window.origin==='null';
// Training selections stay tentative until mouse capture is accepted.
let pendingTraining=null;
function commitTraining(){
  const selection=pendingTraining;
  pendingTraining=null;
  if(selection?.task)startExercise(game,prefs,selection.task);
  else if(selection?.slots){beginPlan(game,prefs,selection.slots);attachCoach(game,selection.personal)}
}
let firstMotion=false,freeHint=0,clutch=false,pendingRestart=false;
const live=()=>mode==='active'||mode==='locked';
const owned=()=>hostLocked||document.pointerLockElement===canvas||document.webkitPointerLockElement===canvas;
function setMode(next){
  inputCost=cpuCost=game.aiCost=0;mode=next;ui.screen(next);see('openCoach',next==='menu');meter.reset();$('fpsValue').textContent='';refresh=true;see('fallback',live()&&free);
  if(free)freeHint=performance.now()+4250;
  if(ready&&!metalPlaying)wakeDisplay();
}
function emit(type,...args){
  if(!ui)return;
  if(type==='reset')display.reset();
  if(type==='shot')display.fx.shot(args[0],args[1],args[2],prefs.tracers,prefs.leftHand);
  ui.event(type,...args);
  if(type==='end')saveRound(trainingRecord(game));
  if(type!=='reset')sound.event(type,game.player,...args);
}
const game=new Match(emit);
game.stamp=()=>performance.now();
let cpuCost=0,inputCost=0;
game.configure(prefs);game.reset();
function clearInput(keepKeys=false){
  sampleAt=0;timing.reset();see('inputTime',false);
  game.tape.drag(false);game.input=emptyInput();if(!keepKeys)held.clear();dragging=false;clutch=false;
  document.body.classList.remove('clutch');
  ui?.tab(false);
}
function startRound(repeat=false){
  const keepStats=repeat==='auto'&&ui.openTab;
  sound.stop();clearInput(running);game.reset(repeat);
  if(keepStats)ui.tab(true);
  readMovement(game.input,held);
  if(!game.ballMode)sound.draw(game.player.weapon);
}
function advance(now){
  if(!running){simTime=now;budget=0;return}
  if(now<=simTime)return;
  budget+=Math.min(.134,(now-simTime)/1000);simTime=now;
  if(budget+1e-10<STEP)return;
  const start=prefs.frameGraph?performance.now():0;
  while(budget+1e-10>=STEP){
    game.step();budget-=STEP;
    if(game.ended&&!game.pinned&&!game.tape.playing&&autoAdvance(game,prefs)&&game.after>=delay(game)){
      startRound('auto');
    }
  }
  if(start)cpuCost+=performance.now()-start;
}
function clearLock(){
  if(host&&hostLocked){hostLocked=false;host.postMessage('release');return}
  if(owned()){
    const exit=document.exitPointerLock||document.webkitExitPointerLock;
    try{exit?.call(document)}catch{}
  }
}
function pause(){
  if(metalPlaying){host.postMessage("pause");return}
  if(!ready||(!live()&&!asking))return;
  if(asking&&mode==='menu'){
    epoch++;asking=false;pendingTraining=null;pendingRestart=false;clearLock();sound.pause();return;
  }
  epoch++;asking=false;pendingRestart=false;running=false;free=false;clearInput();
  sound.pause();setMode('paused');clearLock();
}
function menu(){
  pendingTraining=null;epoch++;asking=false;pendingRestart=false;running=false;free=false;clearInput();clearLock();
  sound.pause();game.resetSession();game.configure(prefs);game.reset();setMode('menu');ui.refresh();
}
function waitingForGraphics(){
  if(!graphicsLost&&!display.gl.isContextLost())return false;
  notice('图形设备连接中断，正在恢复');
  return true;
}
function resume(useFree=false){
  if(!ready)return;
  if(waitingForGraphics()){
    asking=false;pendingTraining=null;pendingRestart=false;
    clearLock();sound.pause();return;
  }
  if(useFree)ui.inputSource('unlocked');
  else if(!host)ui.inputSource(pointerSource);
  asking=false;
  if(mode==='menu')commitTraining();
  if(mode==='paused')resumePlacement(game,prefs.placementCount);
  if(pendingRestart&&mode==='paused')startRound('manual');
  else if(mode==='menu'||game.ended&&!keepReview(game))startRound();
  else clearInput();
  pendingRestart=false;
  firstMotion=useFree;free=useFree;simTime=prev=performance.now();nextPaint=0;budget=0;running=true;
  setMode(useFree?'active':'locked');document.activeElement?.blur?.();
}
// A raw request can fail even on a browser with ordinary pointer lock.
// Never start an unlocked round just because a request failed or was slow.
function lockHelp(reason){
  asking=false;ui.inputSource('unlocked',false);
  const missing=reason==='missing';
  const message=missing?'当前窗口不支持鼠标锁定。请用 Chrome 或 Edge 直接打开 HTML 文件。':
    embedded?'预览窗口没有锁定鼠标。请用 Chrome 或 Edge 打开独立 HTML 文件，或选择窗口试玩。':
    reason==='SecurityError'?'浏览器可能刚释放了鼠标。请稍等片刻再点重新锁定。':
    !prefs.rawInput?'浏览器未能锁定鼠标。请点重新锁定，成功后就能连续转动视角。':
    '请点重新锁定。如果浏览器不支持原始输入，可用系统输入锁定鼠标，视角仍能连续转动。';
  $('lockReason').textContent=message;
  see('retryLock',!missing);
  see('plainLock',!missing&&prefs.rawInput);
  if(!$('lockHelp').open)$('lockHelp').showModal();
}
async function captureMouse(lock,raw,serial){
  let read=false;
  pointerSource=raw?'unknown':prefs.rawInput?'compat':'standard';
  const result=raw?lock.call(canvas,{get unadjustedMovement(){read=true;return true}}):lock.call(canvas);
  if(typeof result?.then==='function'){
    await result;
    // Some engines accept but ignore the dictionary. Do not claim raw
    // input unless the engine read the option and confirmed the request.
    if(read&&serial===epoch){
      pointerSource='raw';
      if(owned())ui.inputSource(pointerSource);
    }
  }
  if(!owned()&&serial===epoch&&asking){
    // Older implementations report failures exclusively as DOM events.
    // A resolved promise alone is not proof that this canvas owns the lock.
    await new Promise((resolve,reject)=>{
      function finish(){
        clearTimeout(timer);
        for(const name of events)document.removeEventListener(name,finish);
        owned()?resolve():reject(new Error('Pointer lock failed'));
      }
      const events=['pointerlockchange','pointerlockerror','webkitpointerlockchange','webkitpointerlockerror'];
      const timer=setTimeout(finish,1200);
      for(const name of events)document.addEventListener(name,finish);
    });
  }
}
async function requestControl(restart=false,standardOnly=false,selection=null){
  if(!ready||asking||!$('prefs').hidden||$('lockHelp').open)return;
  if(!(host&&window.akMetal)&&waitingForGraphics())return;
  if(live()&&owned()){if(restart)startRound('manual');return}
  pendingTraining=mode==='menu'?selection:null;
  pendingRestart=restart&&mode==='paused'&&!(host&&window.akMetal);
  const serial=++epoch;
  rawPackets=false;
  asking=true;
  if(host&&window.akMetal){
    host.postMessage({action:'metal',customShots:sound.clipPayload()||null,options:JSON.stringify({...prefs,task:pendingTraining?.task??null,slots:pendingTraining?.slots??null,personal:pendingTraining?.personal??null,manualStart:restart,customAWP:!!sound.custom.awp,customAK:!!sound.custom.rifle}),reset:restart||mode==='menu'||(game.ended&&!keepReview(game))||!!game.nativeRestart,fresh:mode==='menu'||!!game.nativeRestart});
    setTimeout(()=>{if(asking&&epoch===serial){asking=false;pendingTraining=null;host.postMessage('release');notice('请点按游戏窗口后重试')}},2500);
    return;
  }
  if(host){
    sound.unlock();
    host.postMessage({action:'capture',rawInput:prefs.rawInput});
    setTimeout(()=>{if(asking&&epoch===serial){asking=false;pendingTraining=null;host.postMessage('release');notice('请点按游戏窗口后重试')}},950);
    return;
  }
  const lock=canvas.requestPointerLock||canvas.webkitRequestPointerLock;
  if(!lock){lockHelp('missing');return}
  const raw=prefs.rawInput&&!standardOnly;
  // Issue the request inside the user's gesture, before decoding any sound.
  const first=captureMouse(lock,raw,serial);
  sound.unlock();
  const timeout=setTimeout(()=>{
    if(serial!==epoch||!asking)return;
    if(owned()){resume();return}
    epoch++;lockHelp('timeout');
  },4000);
  try{
    try{await first}catch(error){
      if(serial!==epoch||!asking)return;
      if(!raw)throw error;
      if(!owned())await captureMouse(lock,false,serial);
    }
    if(serial!==epoch||!asking)return;
    if(owned())resume();
    else lockHelp('unlocked');
  }catch(error){
    if(serial!==epoch||!asking)return;
    if(owned())resume();
    else lockHelp(error?.name);
  }finally{clearTimeout(timeout)}
}
function syncLock(){
  if(!ready)return;
  if(owned()){
    if(asking)resume(false);
    else if(mode!=='locked')clearLock();
  }else if(mode==='locked'&&running)pause();
}
async function full(){
  if(host){host.postMessage('fullscreen');return}
  if(winHost){winHost.fullscreen();return}
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)await(document.exitFullscreen||document.webkitExitFullscreen).call(document);
    else await(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement);
  }catch{notice('此窗口不支持全屏，请使用浏览器的全屏功能')}
}
function fullscreenChanged(){
  const yes=hostFull||document.fullscreenElement||document.webkitFullscreenElement;
  $('fullBtn').querySelector('use').setAttribute('href',yes?'#compress':'#expand');
  $('fullBtn').title=yes?'退出全屏':'全屏';$('fullBtn').setAttribute('aria-label',$('fullBtn').title);
  display.resize();
}
const keys=new Set([...weaponKeys,'KeyV','KeyA','KeyW','KeyS','KeyD','ControlLeft','ControlRight','ShiftLeft','ShiftRight','KeyC','KeyR','KeyT','KeyY','KeyB','KeyK','KeyJ','KeyL','KeyH','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyP','Tab','Enter','Escape']);
// Input event timestamps can precede delivery by several ms on busy frames.
// Native host and synthetic events without a compatible clock use arrival time.
function advanceInput(e,motion=false,now=performance.now()){
  const t=e.timeStamp;
  if(motion&&prefs.inputMeter&&running&&t>0&&t<=now){sampleAt=t;sampleWait=now-t}
  advance(t>0&&t<=now&&now-t<134?Math.max(simTime,t):now);
}
// Allocate wrappers once. Exclude physics catch-up performed before an event.
function accountInput(fn){
  return function(e){
    if(!prefs.frameGraph||!running)return fn(e);
    const before=cpuCost,t=performance.now();
    fn(e);
    if(running)inputCost+=Math.max(0,performance.now()-t-(cpuCost-before));
  };
}
// In window mode the matching release can be delivered to another
// window. Stop held actions as of the boundary event, not the last frame.
function releasePointer(e){
  if(e&&(game.input.shoot||game.tape.dragging))advanceInput(e);
  game.input.shoot=false;
  game.tape.drag(false);
  dragging=false;
}
function keyDown(e){
  if(!ready||$('lockHelp').open)return;
  if(e.metaKey||e.altKey){
    // A browser shortcut may consume the matching key-up on macOS.
    if(live()&&!e.repeat&&(e.code==='MetaLeft'||e.code==='MetaRight')){
      advanceInput(e);releasePointer();
      clutch=false;document.body.classList.remove('clutch');
      for(const k of ['KeyW','KeyA','KeyS','KeyD','KeyC'])held.delete(k);
      readMovement(game.input,held);ui.tab(false);
    }
    return;
  }
  const k=e.code==='Numpad2'?'Digit2':e.code==='Numpad3'?'Digit3':e.code==='Numpad1'?'Digit1':e.code;
  if(!$('coachHub').hidden){if(k==='Escape')$('closeCoach').click();return}
  if(!$('lab').hidden){if(k==='Escape')$('closeLab').click();return}
  if(!$('plans').hidden){if(k==='Escape')$('closePlan').click();return}
  if(!$('archive').hidden){if(k==='Escape'){e.preventDefault();$('closeLog').click()}return}
  if(!$('prefs').hidden){
    if(k==='Escape'){e.preventDefault();if($('findSetting').value)ui.front.findReset();else ui.settings(false)}
    if(k==='Enter'&&e.target?.tagName==='INPUT'){e.preventDefault();e.target.blur();ui.settings(false)}
    return;
  }
  // F has no action. Block browser Find when pressing F while crouched.
  if(k==='KeyF'){if(live())e.preventDefault();return}
  if(!live()){
    if(e.target?.matches?.('select,input,textarea'))return;
    if(k==='Enter'&&(!e.target?.matches?.('button:focus-visible')||e.target?.id==='start')&&!e.repeat){e.preventDefault();requestControl();return}
    if(mode==='paused'&&k==='KeyT'&&!e.repeat){e.preventDefault();requestControl(true)}
    return;
  }
  if(free&&k==='KeyG'){
    e.preventDefault();if(clutch)return;
    releasePointer(e);clutch=true;document.body.classList.add('clutch');return;
  }
  if(!keys.has(k))return;
  e.preventDefault();if(e.repeat)return;
  advanceInput(e);
  if(k==='Escape'||k==='KeyP'){pause();return}
  if(game.tape.still)repaint();
  if(game.ended&&game.tape.key(game,k)){ui.tab(false);return}
  if(k==='KeyB'&&game.canRetry){
    // B, like Y, preserves physical movement but not the trigger or jump.
    sound.stop();clearInput(true);game.rewind();readMovement(game.input,held);budget=0;return;
  }
  if(k==='KeyY'){startRound(true);return}
  if(game.ended&&(k==='ArrowUp'||k==='ArrowDown'||k==='KeyR')){
    if(prefs.review)game.splitReview(k==='KeyR'?0:k==='ArrowUp'?1:-1);
    return;
  }
  if(k==='ArrowLeft'||k==='ArrowRight'){
    if(prefs.review)game.browseReview(k==='ArrowRight'?1:-1);
    return;
  }
  if(k==='Enter'&&(game.settlePlacement()||game.settleBalls()))return;
  if(k==='KeyH'&&game.ended){game.pinned=!game.pinned;return}
  if(k==='KeyT'||(k==='Enter'&&game.ended)){startRound(k==='KeyT'?'manual':false);return}
  if(k==='Tab'){ui.tab(true);return}
  if(k==='KeyV'){game.scope();return}
  if(weaponKeys.includes(k)){game.weaponKey(k);return}
  held.add(k);readMovement(game.input,held);
  if(k==='Space')game.input.jump=true;
  if(k==='KeyR')game.input.reload=true;
}
function keyUp(e){
  if(e.code==='KeyG'&&clutch){clutch=false;document.body.classList.remove('clutch');return}
  if(!ready||!live())return;
  if(e.code==='KeyF'){e.preventDefault();return}
  if(keys.has(e.code))e.preventDefault();
  advanceInput(e);
  if(e.code==='Tab')ui.tab(false);
  held.delete(e.code);readMovement(game.input,held);
}
function press(e){
  if(!live()||!ready||!running)return;
  if(clutch||(e.target!==canvas&&!owned()))return;
  e.preventDefault();
  if(game.tape.playing){
    if(e.button===0){
      // Grab the tape at the click, even between widely spaced draws.
      advanceInput(e);
      if(game.tape.playing)game.tape.drag(true);
      repaint();
    }
    return;
  }
  // Ctrl changes stance only. A secondary click can never own the trigger.
  if(e.button===2){
    if(game.player.weapon==='awp'){
      advanceInput(e);game.scope();
    }else if(free){
      dragging=true;
    }
    return;
  }
  if(e.button!==0)return;
  advanceInput(e);
  // Resolve the first click at its input orientation, before a later mouse event
  // can change the ray. Sustained fire stays on the fixed-rate simulation.
  if(!game.input.shoot)game.triggerDown();
}
function release(e){
  if(!live())return;
  if(e.button===2){dragging=false;return}
  if(e.button!==0)return;
  advanceInput(e);
  game.tape.drag(false);game.input.shoot=false;
}
function look(e,now){
  if(!running||!live()||(free&&(dragging||clutch)))return;
  if(game.tape.playing){game.tape.scrub(e.movementX||0);return}
  if(game.ended)return;
  if(free&&firstMotion){firstMotion=false;return}
  const x=e.movementX||0,y=e.movementY||0;
  if(!x&&!y)return;
  advanceInput(e,true,now);
  // Catch-up can end the round before this packet. Keep the final view.
  if(game.ended)return;
  turnView(game.player,x,y,prefs,display);
  if(game.flick||game.practice===2||game.practice>=6)game.trackLook();
}
// Raw samples precede their compatibility mousemove. Consume that copy
// once, so switching to a mousemove-only input path cannot freeze aim.
function rawMotion(e){
  if(hostLocked||pointerSource!=='raw'||!running||!owned()||e.pointerType!=='mouse'||game.ended)return;
  const samples=e.getCoalescedEvents?.();
  // Even a single coalesced sample can have an earlier timestamp
  // than the envelope. Use the envelope only if no usable delta exists.
  if(samples?.length){
    const now=performance.now();
    let moved=false;
    for(const sample of samples){
      if(!sample.movementX&&!sample.movementY)continue;
      moved=true;look(sample,now);
    }
    if(moved){rawPackets=true;return}
  }
  if(e.movementX||e.movementY){
    rawPackets=true;look(e);
  }
}
function wheel(e){
  if(!running||!live()||!prefs.wheelJump||e.deltaY<=0||game.ended)return;
  // A pinch can synthesize ctrl+wheel without a physical crouch key.
  if(e.ctrlKey&&(!owned()||!(held.has('ControlLeft')||held.has('ControlRight'))))return;
  e.preventDefault();advanceInput(e);
  if(!game.ended&&!game.freeze&&game.player.ground)game.input.jump=true;
}
// An early, empty rAF in the uncapped Windows compositor can leave the
// next request waiting an entire display refresh. Only capped matches use
// a deadline here. Deliver it as a task so repeated timers don't nest.
const winFrames=winHost?new MessageChannel():null;
if(winFrames)winFrames.port1.onmessage=frame;
function postFrame(){winFrames.port2.postMessage(0)}
let framePending=false;
function wakeDisplay(delay){
  if(framePending||metalPlaying)return;
  framePending=true;
  if(winFrames&&delay>0)setTimeout(postFrame,Math.max(1,delay));
  else if(winFrames&&delay===0)postFrame();
  else requestAnimationFrame(frame);
}
function repaint(){
  refresh=true;
  if(ready)wakeDisplay();
}
function frame(){
  framePending=false;
  if(metalPlaying||graphicsLost||document.hidden||!ready)return;
  const still=running&&game.tape.still;
  const now=performance.now();
  if(heldReplay){
    // A long pause is outside both animation time and frame statistics.
    prev=now;nextPaint=0;heldReplay=false;meter.reset();timing.reset();
    see('inputTime',false);
  }
  const desktop=winFrames&&running&&!still;
  const tracked=desktop&&!display.syncFailed;
  if(winFrames&&(!tracked||refresh)&&display.fences.length)display.clearFrames();
  const interval=desktop&&prefs.fpsCap>0?1000/prefs.fpsCap:0;
  const spacing=interval*.45;
  if(interval){
    // Preserve phase across small delays, but don't bunch two drawings
    // together after a late frame. Input still advances on arrival.
    const wait=Math.max(nextPaint-.08,lastPaint+spacing)-now;
    if(!refresh&&wait>0){wakeDisplay(wait);return}
  }
  // Even a capped clock can outpace a slow GPU. Retire a fence only
  // when the frame is due. A blocked frame never spends its deadline.
  if(tracked&&display.frameBusy()){
    // Keep a held trigger and movement running during backpressure.
    // Leave one tick for a late input packet.
    if(now-simTime>=2)advance(now-1);
    wakeDisplay(1);return;
  }
  if(interval){
    nextPaint=refresh||now-nextPaint>=interval?now+interval:nextPaint+interval;
    wakeDisplay(Math.max(spacing,nextPaint-now));
  }else if(tracked)wakeDisplay(0);
  else if(running&&!still||mode==='menu'&&display.frameCount<5)wakeDisplay();
  const dt=clamp((now-prev)/1000,0,.1);prev=now;
  if(free&&running&&freeHint&&(now>freeHint||still)){freeHint=0;see('fallback',false)}
  setViewport(game,display.aspect,prefs.viewMode);
  advance(now);
  // The light menu owns its preview. Let the WebGL pipeline warm up, then idle.
  const paint=running||refresh||mode==='menu'&&display.frameCount<6;
  if(paint){
    const drawStart=prefs.frameGraph&&running?performance.now():0;
    display.render(game,mode,running?dt:Math.min((now-lastPaint)/1000,.1),now*.001,prefs,running?budget:0);
    if(tracked&&!display.syncFailed)display.trackFrame();
    if(running)ui.render();
    if(drawStart){meter.cost(cpuCost,game.aiCost||0,performance.now()-drawStart,inputCost);inputCost=cpuCost=game.aiCost=0}
    if(prefs.inputMeter&&running&&sampleAt){
      const end=performance.now(),label=timing.add(sampleWait,end-sampleAt,end);
      sampleAt=0;
      if(label!==$('inputTime').textContent)$('inputTime').textContent=label;
      see('inputTime',true);
    }
    lastPaint=now;refresh=false;heldReplay=running&&game.tape.still;
    if((prefs.fps||prefs.frameGraph)&&running){
      const status=meter.tick(now);
      if(prefs.frameGraph&&now>=meter.nextPlot){ui.plotFrames(meter);meter.nextPlot=now+75}
      if(status!==$('fpsValue').textContent)$('fpsValue').textContent=status;
    }
  }
}
function bindPlans(){
  const coach=bindCoach(prefs,s=>requestControl(false,false,s));
  const panel=$('plans'),check=$('adaptive');
  let weak,smart=false,ranked=[],summary,history,recap=false;
  const show=on=>{
    panel.hidden=!on;$('front').inert=on;
    if(!on){$('openPlan').focus();return}
    summary=lastPlan();recap=false;$('lastPlan').hidden=!summary;
    $('planTabs').style.setProperty('--n',summary?3:2);
    const rows=recent();weak=recommend(rows);history=profile();ranked=coach.ranking();smart=history.rounds>0;
    check.disabled=!weak;check.checked=!!weak;
    $('weakDesc').textContent='最近 '+rows.length+' / 20 局 · '+weakLabel(weak);
    draw();$('closePlan').focus();
  };
  function draw(){
    $('advice').hidden=recap||!smart;check.closest('label').hidden=recap||smart;
    $('sessions').hidden=$('sessionHelp').hidden=recap;
    $('planRecap').hidden=!recap;
    for(const id of ['regularPlan','smartPlan','lastPlan']){
      const on=id===(recap?'lastPlan':smart?'smartPlan':'regularPlan');
      $(id).classList.toggle('on',on);$(id).setAttribute('aria-pressed',String(on));
    }
    if(recap){
      const {day,minutes,rounds,wins,combat,rows}=summary;
      $('planTotals').textContent=day+'  ·  '+minutes+' 分钟计划  ·  '+rounds+' 局'+(combat===rounds?' '+wins+' 胜':combat?' · 对战 '+wins+' / '+combat+' 胜':'');
      $('planRows').replaceChildren(...rows.map(row=>{
        const li=document.createElement('li');
        const title=document.createElement('strong'),metric=document.createElement('span'),bar=document.createElement('div');
        title.textContent=row.title+'  '+row.minutes+'′  ·  '+row.rounds+' 局';
        metric.textContent=row.metric+'  '+(row.total?row.hit+' / '+row.total:row.rounds?'暂无样本':'未结算');
        bar.style.setProperty('--rate',(row.total?100*row.hit/row.total:0)+'%');
        li.append(title,metric,bar);return li;
      }));
      return;
    }
    if(smart){
      const {rounds,groups}=history;
      const title='全模式记录'+(groups?'  ·  '+groups+' 种模式':'')+(rounds?'  ·  '+rounds+' 局':'');
      const outcomes=ranked.map(q=>q.label+' '+q.success+'/'+q.n).join('　');
      const help=!rounds?'平时练任意模式，结算后自动调整计划。现在就能开始。':
        !outcomes?'暂未发现明显弱项，已安排均衡练习。':
        ranked.some(q=>q.n<3)?'成功次数 / 尝试次数。少于 3 次的项目仅供参考。':'按日常表现排课，数字为成功次数 / 尝试次数。';
      $('advice').textContent=title+(outcomes?'\n'+outcomes:'')+'\n'+help;
    }
    $('sessions').replaceChildren(...[5,15,30].map((minutes,i)=>{
      const slots=smart?smartPlan(minutes,ranked):schedule(minutes,check.checked?weak:null);
      const b=document.createElement('button');
      b.innerHTML='<b>'+minutes+' <small>分钟</small></b><span>'+['热身','基础','强化'][i]+'<small>'+describePlan(slots)+'</small></span><svg class="ic"><use href="#next"/></svg>';
      b.onclick=()=>{show(false);requestControl(false,false,{slots,personal:smart?coach.options():null})};
      return b;
    }));
  }
  $('regularPlan').onclick=()=>{recap=false;smart=false;draw()};
  $('smartPlan').onclick=()=>{recap=false;smart=true;draw()};
  $('lastPlan').onclick=()=>{recap=!!summary;draw()};
  $('repeatPlan').onclick=()=>{
    if(!recap||!summary)return;
    show(false);requestControl(false,false,{slots:summary.slots});
  };
  $('openPlan').onclick=()=>show(true);$('closePlan').onclick=()=>show(false);
  panel.onclick=e=>{if(e.target===panel)show(false)};check.onchange=draw;
}
function input(){
  bindPlans();bindLab(prefs,task=>requestControl(false,false,{task}));
  if(winHost)winHost.onWindow(data=>{
    if(data==='pause'){pause();return}
    if(data==='full'||data==='window'){
      hostFull=data==='full';fullscreenChanged();
    }
  });
  if(host){
    window.akHost=(type,a,b)=>{
      switch(type){
        case 'inputSource':
          if((asking||hostLocked)&&['raw','system','fallback'].includes(a))ui.inputSource(a);
          break;
        case 'metal':
          if(!asking){host.postMessage('release');return}
          if(mode==='menu')commitTraining();
          asking=false;metalPlaying=true;hostLocked=true;running=false;game.nativeRestart=false;
          setMode('locked');document.activeElement?.blur?.();break;
        case 'saveRound':
          if(a?.best&&mergeBest(prefs.best,a.best[0],a.best[1]))save(prefs);
          saveRound(a);break;
        case 'metalPause':{
          metalPlaying=false;hostLocked=false;asking=false;running=false;epoch++;
          if(a?.player){
            const {best,...g}=a;
            if(Array.isArray(best)){
              best.forEach((v,i)=>mergeBest(prefs.best,i,v));
              save(prefs);
            }
            Object.assign(game,g);game.field=game.ally?[...game.bots,game.ally]:null;
            game.actors=[game.player,...(game.field||game.bots)];
            game.lastEnemy=game.bots.find(b=>b.id===g.killerId)??null;
            if(game.session.best==null)game.session.best=Infinity;
          }
          display.reset();clearInput();setMode('paused');break;
        }
        case 'fallback':
          window.akMetal=false;see('limiter',false);metalPlaying=false;hostLocked=false;asking=false;
          running=false;clearInput();setMode('paused');notice('显示已切换到兼容模式，请点击继续');break;
        case 'captured':if(!asking){host.postMessage('release');return}hostLocked=true;resume(false);break;
        case 'unavailable':if(asking){sound.unlock();resume(true)}break;
        case 'pause':pause();break;
        case 'fullscreen':hostFull=!!a;fullscreenChanged();break;
        case 'move':if(hostLocked)look({movementX:a,movementY:b});break;
        case 'scope':if(hostLocked){advance(performance.now());game.scope()}break;
        case 'wheel':
          if(hostLocked&&prefs.wheelJump){
            advance(performance.now());
            if(!game.ended&&!game.freeze&&game.player.ground)game.input.jump=true;
          }
          break;
        case 'mouse':if(hostLocked)(a?press:release)({button:0,target:canvas,preventDefault(){}});break;
        case 'key':if(hostLocked)(b?keyDown:keyUp)({code:a,preventDefault(){}});break;
      }
    };
  }
  if(!host&&!winHost&&!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)see('fullBtn',false);
  if(embedded)document.body.classList.add('embedded');
  const help=$('lockHelp');
  help.oncancel=()=>{pendingTraining=null;pendingRestart=false};
  $('closeLock').onclick=()=>{pendingTraining=null;pendingRestart=false;help.close()};
  $('retryLock').onclick=()=>{help.close();requestControl(pendingRestart,false,pendingTraining)};
  $('plainLock').onclick=()=>{help.close();requestControl(pendingRestart,true,pendingTraining)};
  $('windowPlay').onclick=()=>{help.close();sound.unlock();resume(true)};
  $('start').onclick=()=>requestControl();
  $('restart').onclick=()=>requestControl(true);
  $('toMenu').onclick=menu;
  $('fullBtn').onclick=full;
  document.addEventListener('pointerlockchange',syncLock);
  document.addEventListener('webkitpointerlockchange',syncLock);
  document.addEventListener('fullscreenchange',fullscreenChanged);
  document.addEventListener('webkitfullscreenchange',fullscreenChanged);
  if('onpointerrawupdate' in window)document.addEventListener('pointerrawupdate',accountInput(rawMotion),{passive:true});
  document.addEventListener('mousemove',accountInput(e=>{
    if(hostLocked)return;
    // Opposing raw deltas can coalesce into a zero mousemove. Consume
    // its matching packet too, so the next ordinary motion is not lost.
    if(rawPackets){
      rawPackets=false;
      if(owned()&&!game.tape.playing)return;
    }
    look(e);
  }),{passive:true});
  window.addEventListener('wheel',accountInput(wheel),{passive:false});
  canvas.addEventListener('mouseleave',e=>{if(free){firstMotion=true;releasePointer(e)}});
  window.addEventListener('mousedown',accountInput(press));
  window.addEventListener('mouseup',accountInput(release));
  window.addEventListener('pointercancel',accountInput(e=>{
    if(running&&e.pointerType==='mouse')releasePointer(e);
  }));
  window.addEventListener('keydown',accountInput(keyDown));
  window.addEventListener('keyup',accountInput(keyUp));
  window.addEventListener('contextmenu',e=>{if(live())e.preventDefault()});
  window.addEventListener('resize',()=>{display.resize()});
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else repaint()});
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();graphicsLost=true;
    // The hidden menu canvas is independent of an active native match.
    if(metalPlaying||asking&&host&&window.akMetal)return;
    if($('lockHelp').open)$('lockHelp').close();
    pause();notice('图形设备连接中断，正在恢复');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    graphicsLost=false;
    if(!metalPlaying){repaint();notice('图形设备已恢复')}
  });
}
async function setup(){
  display=new Display(canvas);display.onResize=repaint;await display.prepare();
  ui=new UI(prefs,game,display,sound);ui.round();input();
  const now=performance.now();prev=now;
  // Warm both renders before exposing the start button.
  display.render(game,'menu',.016,now*.001,prefs);
  display.render(game,'locked',.016,now*.001,prefs);
  display.render(game,'menu',.016,now*.001,prefs);
  ready=true;setMode('menu');
  if(__TEST__){
    window.D={game,display,ui,sound,prefs,menu,pause,requestControl,advance,startRound,held,owned,get mode(){return mode},
      get user(){return game.player},get t(){return display.frameCount},get running(){return running},get free(){return free},
      freeze(){running=false;repaint()},thaw(){running=true;simTime=performance.now();repaint()},paint:repaint};
  }
}
setup().catch(e=>{
  console.error(e.stack||e);
  $('loadText').textContent='无法启动 3D 场景。请检查显卡驱动和硬件加速，或用 Edge、Chrome、Safari 打开离线版。';
  document.querySelector('.loadtrack').hidden=true;
});
