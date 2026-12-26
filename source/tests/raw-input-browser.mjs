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
  assert(['raw','fallback','unknown'].includes(actual));
  assert.equal(await page.evaluate(()=>calls[0]),'requestRaw');
  for(const lag of [0,.25,.3,1,8,48])await sample(actual==='raw',lag);
  await pause();
  await page.click('#settingsBtn');
  assert.equal(await source(),actual);
  await page.screenshot({path:'shots/raw111.png',animations:'disabled'});
  await page.uncheck('#rawInput');await page.click('#apply');
  await install('native');await start();
  assert.deepEqual(await page.evaluate(()=>calls),['requestStandard']);assert.equal(await source(),'system');
  await sample(false);await pause();
  await page.reload();await ready();
  assert.equal(await page.isChecked('#rawInput'),false);
  await page.click('#settingsBtn');await page.click('#restore');
  assert(await page.isChecked('#rawInput'));assert.equal(await source(),'ready');
  await page.click('#apply');
  console.log('PASS default and migrated preferences, no double movement, off, saved off, restore');
  for(const [kind,state,attempts] of [
    ['reject','fallback',['requestRaw','requestStandard']],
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
  assert.deepEqual(errors,[]);
  console.log('PASS rejected, ignored, supported options, paused resume, split/raw movement and standard fallback');
} finally{await browser.close()}
