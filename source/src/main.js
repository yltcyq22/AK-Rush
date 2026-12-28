import {beginPlan,schedule,describePlan,recommend,weakLabel} from './plan.js';
import {recent,saveRound} from './diary.js';
import {roundData} from './analysis.js';
import {FrameMeter,InputMeter} from './training.js';
const meter=new FrameMeter(),timing=new InputMeter();
let sampleAt=0,sampleWait=0;
import recordings from './recordings.js';
import {setViewport} from './view.js';
import {Display} from './display.js';
import {Match,emptyInput} from './match.js';
import {Sound} from './audio.js';
import {UI,load,save,$,see,notice,delay,winHost} from './interface.js';
import {clamp,wrap} from './arena.js';
import {STEP,turnView} from './physics.js';

const canvas=$('game'),prefs=load(),sound=new Sound(recordings),held=new Set();
let display,ui,mode='loading',ready=false,running=false,asking=false,epoch=0,free=false,dragging=false;
let simTime=0,budget=0,prev=0,lastPaint=-300,refresh=true,nextPaint=0;
const host=location.protocol==='file:'&&window.webkit?.messageHandlers?.akRush;
let hostLocked=false,hostFull=false,metalPlaying=false;
let pointerSource='system',rawPackets=false;
const embedded=window!==window.top&&window.origin==='null';
let firstMotion=false,edgeX=0,edgeY=0,freeHint=0;
const live=()=>mode==='active'||mode==='locked';
const owned=()=>hostLocked||document.pointerLockElement===canvas||document.webkitPointerLockElement===canvas;
function setMode(next){
  inputCost=cpuCost=game.aiCost=0;mode=next;ui.screen(next);meter.reset();$('fpsValue').textContent='';refresh=true;see('fallback',live()&&free);
  if(free)freeHint=performance.now()+4250;
}
function emit(type,...args){
  if(!ui)return;
  if(type==='reset')display.reset();
  if(type==='shot')display.fx.shot(args[0],args[1],args[2],prefs.tracers,prefs.leftHand);
  ui.event(type,...args);
  if(type==='end')saveRound(roundData(game));
  if(type!=='reset')sound.event(type,game.player,...args);
}
const game=new Match(emit);
game.stamp=()=>performance.now();
let cpuCost=0,inputCost=0;
game.configure(prefs);game.reset();
function clearInput(){
  sampleAt=0;timing.reset();see('inputTime',false);
  game.input=emptyInput();held.clear();dragging=false;edgeX=edgeY=0;
  ui?.tab(false);
}
function startRound(repeat=false){
  const keysStillDown=running?[...held]:[];
  sound.stop();clearInput();game.reset(repeat);
  for(const k of keysStillDown)held.add(k);
  readKeys();
  if(!game.ballMode)sound.play('rack',.19,1.078);
}
function advance(now){
  if(!running){simTime=now;budget=0;return}
  if(now<=simTime)return;
  budget+=Math.min(.134,(now-simTime)/1000);simTime=now;
  if(budget+1e-10<STEP)return;
  const start=prefs.frameGraph?performance.now():0;
  while(budget+1e-10>=STEP){
    game.step();budget-=STEP;
    if(game.ended&&!game.pinned&&prefs.autoNext&&game.after>=delay(game)){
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
  epoch++;asking=false;running=false;free=false;clearInput();
  sound.pause();setMode('paused');clearLock();
}
function menu(){
  epoch++;asking=false;running=false;free=false;clearInput();clearLock();
  sound.pause();game.resetSession();game.configure(prefs);game.reset();setMode('menu');ui.refresh();
}
function resume(useFree=false){
  if(!ready)return;
  if(useFree)ui.inputSource(prefs.rawInput?'fallback':'system');
  else if(!host)ui.inputSource(pointerSource);
  asking=false;
  if(mode==='menu'||game.ended){startRound()}else clearInput();
  firstMotion=useFree;free=useFree;simTime=performance.now();budget=0;running=true;
  setMode(useFree?'active':'locked');document.activeElement?.blur?.();
}
async function requestControl(restart=false){
  if(!ready||asking||!$('prefs').hidden)return;
  if(live()&&owned()){if(restart)startRound('manual');return}
  if(restart&&mode==='paused'&&!(host&&window.akMetal))startRound('manual');
  const serial=++epoch;
  rawPackets=false;
  asking=true;
  if(host&&window.akMetal){
    host.postMessage({action:'metal',customShots:sound.clipPayload()||null,options:JSON.stringify({...prefs,slots:mode==='menu'?game.plan?.slots:null,manualStart:restart,customAWP:!!sound.custom.awp,customAK:!!sound.custom.rifle}),reset:restart||mode==='menu'||game.ended||!!game.nativeRestart,fresh:mode==='menu'||!!game.nativeRestart});
    setTimeout(()=>{if(asking&&epoch===serial){asking=false;host.postMessage('release');notice('请点按游戏窗口后重试')}},2500);
    return;
  }
  sound.unlock();
  if(host){
    host.postMessage({action:'capture',rawInput:prefs.rawInput});
    setTimeout(()=>{if(asking&&epoch===serial){asking=false;host.postMessage('release');notice('请点按游戏窗口后重试')}},950);
    return;
  }
  const lock=canvas.requestPointerLock||canvas.webkitRequestPointerLock;
  if(!lock||embedded){resume(true);return}
  const tryLock=async raw=>{
    // Older engines can silently ignore the options dictionary. Require
    // both a read of the option and a resolved lock promise to confirm it.
    let read=false;
    pointerSource=raw?'unknown':prefs.rawInput?'fallback':'system';
    const result=raw?lock.call(canvas,{get unadjustedMovement(){read=true;return true}}):lock.call(canvas);
    if(result&&typeof result.then==='function'){
      await result;
      if(read&&serial===epoch){
        pointerSource='raw';
        if(owned())ui.inputSource(pointerSource);
      }
    }
  };
  try{
    try{await tryLock(prefs.rawInput)}catch(e){
      if(serial!==epoch)return;
      if(!prefs.rawInput)throw e;
      if(!owned())await tryLock(false);
    }
    if(serial!==epoch)return;
    if(owned()&&asking)resume(false);
    else if(asking)setTimeout(()=>{if(serial===epoch&&asking)resume(!owned())},480);
  }catch(e){
    if(serial!==epoch)return;
    if(owned()){if(asking)resume(false);return}
    if(mode==='paused'&&e?.name==='SecurityError'){
      asking=false;notice('浏览器刚释放鼠标，请稍后再点继续');return;
    }
    resume(true);
  }
}
function syncLock(){
  if(!ready)return;
  if(owned()){
    if(asking)resume(false);
    else if(free&&live()){free=false;ui.inputSource(pointerSource);setMode('locked')}
    else if(!live())clearLock();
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
  display.resize();refresh=true;
}
function readKeys(){
  const i=game.input;
  i.s=Number(held.has('KeyD'))-Number(held.has('KeyA'));
  i.f=Number(held.has('KeyW'))-Number(held.has('KeyS'));
  i.walk=held.has('ShiftLeft')||held.has('ShiftRight');
  i.duck=held.has('KeyC')||held.has('ControlLeft')||held.has('ControlRight');
}
const keys=new Set(['Digit1','Digit2','Digit3','KeyV','KeyQ','KeyA','KeyW','KeyS','KeyD','ControlLeft','ControlRight','ShiftLeft','ShiftRight','KeyC','KeyR','KeyT','KeyY','KeyB','KeyK','KeyJ','KeyL','KeyH','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyP','Tab','Enter','Escape']);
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
function keyDown(e){
  if(!ready||e.metaKey||e.altKey)return;
  const k=e.code==='Numpad2'?'Digit2':e.code==='Numpad3'?'Digit3':e.code==='Numpad1'?'Digit1':e.code;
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
    if(k==='Enter'&&(!e.target?.matches?.('button:focus-visible')||e.target?.id==='start')&&!e.repeat){e.preventDefault();requestControl();return}
    if(mode==='paused'&&k==='KeyT'&&!e.repeat){e.preventDefault();requestControl(true)}
    return;
  }
  if(!keys.has(k))return;
  e.preventDefault();if(e.repeat)return;
  advanceInput(e);
  if(k==='Escape'||k==='KeyP'){pause();return}
  if(game.ended&&game.tape.key(game,k)){ui.tab(false);return}
  if(k==='KeyB'&&game.canRetry){
    sound.stop();clearInput();game.rewind();budget=0;return;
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
  if(k==='KeyH'&&game.ended){game.pinned=!game.pinned;return}
  if(k==='KeyT'||(k==='Enter'&&game.ended)){startRound(k==='KeyT'?'manual':false);return}
  if(k==='Tab'){ui.tab(true);return}
  if(k==='KeyV'){game.scope();return}
  if(k==='KeyQ'||k==='Digit2'||k==='Digit3'||k==='Digit1'){game.weaponKey(k);return}
  held.add(k);readKeys();
  if(k==='Space')game.input.jump=true;
  if(k==='KeyR')game.input.reload=true;
}
function keyUp(e){
  if(!ready||!live())return;
  if(e.code==='KeyF'){e.preventDefault();return}
  if(keys.has(e.code))e.preventDefault();
  advanceInput(e);
  if(e.code==='Tab')ui.tab(false);
  held.delete(e.code);readKeys();
}
function press(e){
  if(!live()||!ready||!running)return;
  if(e.target!==canvas&&!owned())return;
  e.preventDefault();
  // Ctrl changes stance only. A secondary click can never own the trigger.
  if(game.tape.playing){if(e.button===0)game.tape.drag(true);return}
  if(e.button===2){
    if(game.player.weapon==='awp'){
      advanceInput(e);game.scope();
    }else if(free){
      edgeX=edgeY=0;dragging=true;
    }
    return;
  }
  if(e.button!==0)return;
  advanceInput(e);
  // Resolve the first click at its input orientation, before a later mouse event
  // can change the ray. Sustained fire stays on the fixed-rate simulation.
  game.triggerDown();
}
function release(e){
  if(!live())return;
  if(e.button===2){dragging=false;return}
  if(e.button!==0)return;
  advanceInput(e);
  game.tape.drag(false);game.input.shoot=false;edgeX=edgeY=0;
}
function look(e,now){
  if(running&&game.tape.playing){game.tape.scrub(e.movementX||0);return}
  if(!running||game.ended||!live()||free&&dragging)return;
  if(free){
    if(firstMotion){firstMotion=false;return}
    const edge=(q,size)=>clamp((q-size+26)/26,0,1)-clamp((26-q)/26,0,1);
    edgeX=edge(e.clientX,innerWidth);edgeY=edge(e.clientY,innerHeight);
  }
  const x=e.movementX||0,y=e.movementY||0;
  if(!x&&!y)return;
  advanceInput(e,true,now);
  turnView(game.player,x,y,prefs,display);
  if(game.flick||game.practice===2)game.trackLook();
}
// Prefer one stream for the lifetime of this lock, even across round resets.
// A delayed compatibility event can carry a different timestamp. A zero
// first packet is common and must not suppress mousemove-only devices.
function rawMotion(e){
  if(hostLocked||pointerSource!=='raw'||!running||!owned()||e.pointerType!=='mouse'||game.ended)return;
  const samples=e.getCoalescedEvents?.();
  if(samples?.length>1){
    const now=performance.now();
    for(const sample of samples){
      if(!sample.movementX&&!sample.movementY)continue;
      rawPackets=true;look(sample,now);
    }
  }else if(e.movementX||e.movementY){
    rawPackets=true;look(e);
  }
}
function wheel(e){
  if(!running||!live()||!prefs.wheelJump||e.deltaY<=0||game.ended)return;
  // A pinch can synthesize ctrl+wheel without a physical crouch key.
  if(e.ctrlKey&&(!owned()||!(held.has('ControlLeft')||held.has('ControlRight'))))return;
  e.preventDefault();advanceInput(e);
  if(!game.freeze&&game.player.ground)game.input.jump=true;
}
function frame(time){
  if(winHost&&!running)setTimeout(()=>requestAnimationFrame(frame),mode==='menu'?20:34);
  else requestAnimationFrame(frame);
  if(document.hidden||!ready||metalPlaying)return;
  const now=performance.now();
  if(winHost&&running&&prefs.fpsCap>0){
    const interval=1000/prefs.fpsCap;
    if(!refresh&&now<nextPaint-.08)return;
    nextPaint=refresh||now-nextPaint>=interval?now+interval:nextPaint+interval;
  }
  const dt=clamp((now-prev)/1000,0,.1);prev=now;
  if(free&&running){
    if(!game.ballMode&&!game.ended&&!game.input.shoot){game.player.yaw=wrap(game.player.yaw+edgeX*dt*1.94);game.player.pitch=clamp(game.player.pitch-edgeY*dt*1.38,-1.547,1.547)}
    if(now>freeHint)see('fallback',false);
  }
  setViewport(game,display.aspect,prefs.viewMode);
  advance(now);
  // The light menu owns its preview. Let the WebGL pipeline warm up, then idle.
  const paint=running||refresh||mode==='menu'&&display.frameCount<6;
  if(paint){
    const drawStart=prefs.frameGraph&&running?performance.now():0;
    display.render(game,mode,running?dt:Math.min((now-lastPaint)/1000,.1),now*.001,prefs);
    if(running)ui.render();
    if(drawStart){meter.cost(cpuCost,game.aiCost||0,performance.now()-drawStart,inputCost);inputCost=cpuCost=game.aiCost=0}
    if(prefs.inputMeter&&running&&sampleAt){
      const end=performance.now(),label=timing.add(sampleWait,end-sampleAt,end);
      sampleAt=0;
      if(label!==$('inputTime').textContent)$('inputTime').textContent=label;
      see('inputTime',true);
    }
    lastPaint=now;refresh=false;
    if((prefs.fps||prefs.frameGraph)&&running){
      const status=meter.tick(now);
      if(prefs.frameGraph&&now>=meter.nextPlot){ui.plotFrames(meter);meter.nextPlot=now+75}
      if(status!==$('fpsValue').textContent)$('fpsValue').textContent=status;
    }
  }
}
function bindPlans(){
  const panel=$('plans'),check=$('adaptive');
  let weak;
  const show=on=>{
    panel.hidden=!on;$('front').inert=on;
    if(!on){$('openPlan').focus();return}
    const rows=recent();weak=recommend(rows);
    check.disabled=!weak;check.checked=!!weak;
    $('weakDesc').textContent='最近 '+rows.length+' / 20 局 · '+weakLabel(weak);
    draw();$('closePlan').focus();
  };
  function draw(){
    $('sessions').replaceChildren(...[5,15,30].map((minutes,i)=>{
      const slots=schedule(minutes,check.checked?weak:null);
      const b=document.createElement('button');
      b.innerHTML='<b>'+minutes+' <small>分钟</small></b><span>'+['热身','基础','强化'][i]+'<small>'+describePlan(slots)+'</small></span><svg class="ic"><use href="#next"/></svg>';
      b.onclick=()=>{show(false);beginPlan(game,prefs,slots);requestControl()};
      return b;
    }));
  }
  $('openPlan').onclick=()=>show(true);$('closePlan').onclick=()=>show(false);
  panel.onclick=e=>{if(e.target===panel)show(false)};check.onchange=draw;
}
function input(){
  bindPlans();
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
          asking=false;metalPlaying=true;hostLocked=true;running=false;game.nativeRestart=false;
          setMode('locked');document.activeElement?.blur?.();break;
        case 'saveRound':saveRound(a);break;
        case 'metalPause':{
          metalPlaying=false;hostLocked=false;asking=false;running=false;epoch++;
          if(a?.player){
            const {best,...g}=a;
            if(Array.isArray(best)){prefs.best=best;save(prefs)}
            Object.assign(game,g);game.actors=[game.player,...game.bots];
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
        case 'wheel':if(hostLocked&&prefs.wheelJump&&game.player.ground&&!game.freeze)game.input.jump=true;break;
        case 'mouse':if(hostLocked)(a?press:release)({button:0,target:canvas,preventDefault(){}});break;
        case 'key':if(hostLocked)(b?keyDown:keyUp)({code:a,preventDefault(){}});break;
      }
    };
  }
  if(!host&&!winHost&&!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)see('fullBtn',false);
  if(embedded)document.body.classList.add('embedded');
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
    if(!hostLocked&&(game.tape.playing||!rawPackets||!owned()))look(e);
  }),{passive:true});
  window.addEventListener('wheel',accountInput(wheel),{passive:false});
  canvas.addEventListener('mouseleave',()=>{edgeX=edgeY=0;if(free){firstMotion=true;game.input.shoot=false}});
  window.addEventListener('mousedown',accountInput(press));
  window.addEventListener('mouseup',accountInput(release));
  window.addEventListener('keydown',accountInput(keyDown));
  window.addEventListener('keyup',accountInput(keyUp));
  window.addEventListener('contextmenu',e=>{if(live())e.preventDefault()});
  window.addEventListener('resize',()=>{display.resize();refresh=true});
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else refresh=true});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();notice('图形设备连接中断，正在恢复')});
  canvas.addEventListener('webglcontextrestored',()=>{display.resize();refresh=true;notice('图形设备已恢复')});
}
async function setup(){
  display=new Display(canvas);await display.prepare();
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
      freeze(){running=false;refresh=true},thaw(){running=true;simTime=performance.now()},paint(){refresh=true}};
  }
  requestAnimationFrame(frame);
}
setup().catch(e=>{
  console.error(e.stack||e);
  $('loadText').textContent='无法启动 3D 场景。请检查显卡驱动和硬件加速，或用 Edge、Chrome、Safari 打开离线版。';
  document.querySelector('.loadtrack').hidden=true;
});
