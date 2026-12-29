import assert from 'node:assert/strict';
import {visit} from './visit.mjs';

const {page,browser}=await visit(1280,720);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>3);
const source=()=>page.getAttribute('#rawState','data-source');
const start=async()=>{
  await page.click('#start');
  await page.waitForFunction(()=>D.owned()&&D.running);
  await page.evaluate(()=>{D.game.think=()=>{}});
};
const pause=async()=>{
  await page.keyboard.press('KeyP');
  await page.waitForFunction(()=>!D.owned()&&!D.running&&D.mode==='paused');
};
async function install(mode){
  await page.evaluate(mode=>{
    const canvas=document.getElementById('game');
    window.nativeLock??=canvas.requestPointerLock.bind(canvas);
    window.calls=[];
    canvas.requestPointerLock=options=>{
      calls.push(options?'requestRaw':'requestStandard');
      if(mode==='blocked')return Promise.reject(new DOMException('denied','NotAllowedError'));
      if(mode==='eventOnly'&&options){
        setTimeout(()=>document.dispatchEvent(new Event('pointerlockerror')),10);
        return;
      }
      if(mode==='pending')return new Promise(()=>{});
      if(mode==='late'){
        void options?.unadjustedMovement;
        setTimeout(()=>nativeLock(),50);
        return Promise.resolve();
      }
      if(options){
        if(mode==='reject')return Promise.reject(new DOMException('Unsupported','NotSupportedError'));
        if(mode==='ignore')return nativeLock();
        if(mode==='simulate'){
          if(!options.unadjustedMovement)throw Error('missing raw flag');
          return nativeLock();
        }
      }
      return nativeLock(options);
    };
  },mode);
}
// Duplicate compatibility packets must not double a turn. The alternative
// packets deliberately disagree, so routing can be checked independently.
const sample=async (raw,lag=0)=>{
  const r=await page.evaluate(lag=>{
    const movement=(x,y,t)=>{
      const e=new PointerEvent('pointerrawupdate',{pointerType:'mouse',movementX:x,movementY:y});
      Object.defineProperty(e,'timeStamp',{value:t});
      return e;
    };
    const t=performance.now();
    const rawEvent=movement(30,8,t);
    Object.defineProperty(rawEvent,'getCoalescedEvents',{value:()=>[movement(12,3,t-.1),movement(18,5,t)]});
    const systemEvent=new MouseEvent('mousemove',{movementX:8,movementY:-3});
    Object.defineProperty(systemEvent,'timeStamp',{value:t+lag});
    const x=D.user.yaw,y=D.user.pitch;
    document.dispatchEvent(rawEvent);
    document.dispatchEvent(systemEvent);
    const scale=.022*D.prefs.sensitivity*Math.PI/180;
    return [Math.round(Math.atan2(Math.sin(D.user.yaw-x),Math.cos(D.user.yaw-x))/scale),Math.round((y-D.user.pitch)/scale)];
  },lag);
  assert.deepEqual(r,raw?[30,8]:[8,-3],'compatibility packet delayed '+lag+' ms');
};
try{
  await ready();
  assert(await page.isChecked('#rawInput'));
  await page.evaluate(()=>localStorage.setItem('akRush.warehouse.01',JSON.stringify({sensitivity:1.76,scope1:.95})));
  await page.reload();await ready();
  assert.deepEqual(await page.evaluate(()=>[D.prefs.rawInput,D.prefs.sensitivity,D.prefs.scope1]),[true,1.76,.95]);
  await install('native');
  await start();
  const actual=await source();console.log('Chrome native pointer lock',actual,await page.evaluate(()=>calls));
  assert(['raw','compat','unknown'].includes(actual));
  assert.equal(await page.evaluate(()=>calls[0]),'requestRaw');
  for(const lag of [0,.25,.3,1,8,48])await sample(actual==='raw',lag);
  await pause();
  await page.click('#settingsBtn');
  assert.equal(await source(),actual);
  await page.screenshot({path:'shots/raw111.png',animations:'disabled'});
  await page.uncheck('#rawInput');await page.click('#apply');
  await install('native');await start();
  assert.deepEqual(await page.evaluate(()=>calls),['requestStandard']);assert.equal(await source(),'standard');
  await sample(false);await pause();
  await page.reload();await ready();
  assert.equal(await page.isChecked('#rawInput'),false);
  await page.click('#settingsBtn');await page.click('#restore');
  assert(await page.isChecked('#rawInput'));assert.equal(await source(),'ready');
  await page.click('#apply');
  console.log('PASS default and migrated preferences, no double movement, off, saved off, restore');
  for(const [kind,state,attempts] of [
    ['reject','compat',['requestRaw','requestStandard']],
    ['eventOnly','compat',['requestRaw','requestStandard']],
    ['late','raw',['requestRaw']],
    ['ignore','unknown',['requestRaw']],
    ['simulate','raw',['requestRaw']]
  ]){
    await install(kind);await start();
    assert.equal(await source(),state);assert.deepEqual(await page.evaluate(()=>calls),attempts);
    await sample(state==='raw');
    await pause();await page.click('#settingsBtn');
    assert.equal(await source(),state);assert(await page.isChecked('#rawInput'));
    await page.click('#apply');
  }
  // After a raw + compatibility pair, a mousemove-only stream must
  // keep turning. There must be no permanent suppression after one packet.
  await install('simulate');await start();await sample(true);
  assert.equal(await page.evaluate(()=>{
    const x=D.user.yaw;
    for(const movementX of [11,-3,6])document.dispatchEvent(new MouseEvent('mousemove',{movementX}));
    return Math.round((D.user.yaw-x)/(.022*D.prefs.sensitivity*Math.PI/180));
  }),14);
  const [movement,stop]=await page.evaluate(()=>{
    const x=D.user.yaw,scale=.022*D.prefs.sensitivity*Math.PI/180;
    for(const movementX of [12,-12])document.dispatchEvent(new PointerEvent('pointerrawupdate',{pointerType:'mouse',movementX}));
    document.dispatchEvent(new MouseEvent('mousemove',{movementX:0}));
    document.dispatchEvent(new MouseEvent('mousemove',{movementX:7}));
    const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,metaKey:code==='MetaLeft',cancelable:true,bubbles:true}));
    key('KeyD');key('KeyC');key('Tab');
    const prior=[D.game.input.s,D.game.input.duck,D.ui.openTab];key('MetaLeft');
    return [Math.round((D.user.yaw-x)/scale),[...prior,D.game.input.s,D.game.input.duck,D.ui.openTab]];
  });
  assert.equal(movement,7);
  assert.deepEqual(stop,[1,true,true,0,false,false]);
  console.log('PASS 10.24.3 zero coalesced motion, next movement and shortcut release');
  await pause();
  const pose=()=>page.evaluate(()=>[D.user.yaw,D.user.pitch]);
  const progress=()=>page.evaluate(()=>[D.game.roundSeed,D.game.clock,D.user.hp,D.user.mag,D.game.stats.shots]);
  const stopped=await progress();
  await install('blocked');await page.click('#start');await page.waitForSelector('#lockHelp');
  assert.equal(await source(),'unlocked');
  assert.deepEqual(await page.evaluate(()=>calls),['requestRaw','requestStandard']);
  await page.waitForTimeout(540);
  assert.deepEqual(await progress(),stopped);assert(!await page.evaluate(()=>D.running));
  await page.screenshot({path:'shots/lock125.jpg',quality:94});
  await install('native');await page.click('#plainLock');
  await page.waitForFunction(()=>D.running&&D.owned());
  assert.deepEqual(await page.evaluate(()=>calls),['requestStandard']);
  assert.equal(await source(),'compat');assert(await page.isChecked('#rawInput'));
  assert.equal((await progress())[0],stopped[0]);await pause();
  // The paused game must survive cancelling a restart at the lock prompt.
  const before=await progress();
  await install('blocked');await page.click('#restart');await page.waitForSelector('#lockHelp');
  await page.keyboard.press('Escape');await page.waitForSelector('#lockHelp',{state:'hidden'});
  assert.deepEqual(await progress(),before);assert.equal(await page.evaluate(()=>D.mode),'paused');
  await page.click('#start');await page.waitForSelector('#lockHelp');
  await page.click('#windowPlay');await page.waitForFunction(()=>D.free&&D.running);
  await page.mouse.move(700,351);
  // Use real pointer positions close to all four edges. With zero new
  // input, unlocked mode must never synthesize another change in view.
  for(const [x,y] of [[1276,360],[640,4],[4,360],[640,716]]){
    await page.mouse.move(x,y);await page.waitForTimeout(50);
    const atEdge=await pose();
    await page.waitForTimeout(220);assert.deepEqual(await pose(),atEdge);
    await page.keyboard.down('KeyG');await page.mouse.move(640,360,{steps:4});await page.keyboard.up('KeyG');
    assert.deepEqual(await pose(),atEdge);
    await page.mouse.move(655,360);assert.notEqual((await pose())[0],atEdge[0]);
  }
  await pause();await page.click('#start');await page.waitForSelector('#lockHelp');
  await install('simulate');await page.click('#retryLock');await page.waitForFunction(()=>D.running&&D.owned());
  assert.equal(await source(),'raw');assert.deepEqual(await page.evaluate(()=>calls),['requestRaw']);
  await sample(true);await pause();
  assert.equal(await page.getAttribute('#lastInput','data-source'),'raw');
  await page.waitForTimeout(340);
  await page.screenshot({path:'shots/input126.jpg',quality:93});
  await page.click('#lastInput');await page.waitForSelector('#rawInput');
  assert.equal(await page.inputValue('#findSetting'),'原始输入');
  assert(!await page.isVisible('#sensitivity'));
  await page.uncheck('#rawInput');await page.click('#apply');
  assert.equal(await page.getAttribute('#lastInput','data-source'),'raw');
  await install('native');await start();await pause();
  assert.equal(await page.getAttribute('#lastInput','data-source'),'standard');
  await page.click('#lastInput');await page.check('#rawInput');await page.click('#apply');
  console.log('PASS 10.23.3 last capture and settings shortcut');
  await install('pending');await page.click('#start');await page.waitForSelector('#lockHelp',{timeout:6500});
  assert(!await page.evaluate(()=>D.running));await page.click('#closeLock');
  await install('native');await start();
  assert.deepEqual(errors,[]);
  console.log('PASS 10.23.2 rejected lock, retry, delayed lock, event error, timeout, fallback, 4 edges, G and mouse stream');
  console.log('PASS rejected, ignored, supported options, paused resume, split/raw movement and standard fallback');
} finally{await browser.close()}
