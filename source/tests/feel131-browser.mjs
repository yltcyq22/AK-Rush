import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
  await page.waitForFunction(()=>window.D?.t>4);
  await page.click('#settingsBtn');await page.selectOption('#prep','0');await page.check('#rawInput');await page.click('#apply');
  await page.click('[data-drill="2"]');await page.click('[data-kind="1"]');
  await page.evaluate(()=>{
    const canvas=document.querySelector('#game'),native=canvas.requestPointerLock.bind(canvas);
    canvas.requestPointerLock=options=>{
      if(!options.unadjustedMovement)throw Error('raw request expected');
      return native();
    };
  });
  await page.click('#start');await page.waitForFunction(()=>D.owned()&&D.running);
  const result=await page.evaluate(()=>{
    const p=D.user,g=D.game,s=.022*Math.PI/180*D.prefs.sensitivity;
    const raw=(x,y)=>new PointerEvent('pointerrawupdate',{pointerType:'mouse',movementX:x,movementY:y});
    const deliver=(dx,dy,events)=>{
      const e=raw(dx,dy);Object.defineProperty(e,'getCoalescedEvents',{value:()=>events});
      document.dispatchEvent(e);
      document.dispatchEvent(new MouseEvent('mousemove',{movementX:dx,movementY:dy}));
    };
    const yaw=p.yaw,pitch=p.pitch;
    deliver(0,0,[raw(9,-4)]);
    deliver(8,3,[raw(0,0),raw(0,0)]);
    deliver(4,0,[raw(-3,2),raw(7,-2)]);
    const before=[(p.yaw-yaw)/s,(pitch-p.pitch)/s];
    let axis;
    const emit=g.emit;
    g.emit=(...args)=>{
      if(args[0]==='shot')axis=Math.atan2(args[3].dx,-args[3].dz);
      emit(...args);
    };
    g.rng=()=>0;
    const button=type=>document.querySelector('#game').dispatchEvent(new MouseEvent(type,{button:0,bubbles:true}));
    button('mousedown');button('mouseup');
    deliver(-21,1,[raw(-21,1)]);
    return [...before,(axis-yaw)/s,(p.yaw-yaw)/s,(pitch-p.pitch)/s,g.stats.shots];
  });
  assert.deepEqual(result.map(x=>Math.round(x)||0),[21,-1,21,0,0,1]);
  const original=await page.evaluate(()=>[D.user.yaw,D.user.pitch]);
  await page.waitForTimeout(560);
  assert.deepEqual(await page.evaluate(()=>[D.user.yaw,D.user.pitch]),original);
  await page.keyboard.down('d');await page.waitForFunction(()=>D.user.vx>73);
  await page.keyboard.down('a');assert.equal(await page.evaluate(()=>D.game.input.s),0);
  await page.keyboard.up('d');assert.equal(await page.evaluate(()=>D.game.input.s),-1);
  await page.keyboard.up('a');await page.waitForFunction(()=>D.user.vx===0);
  assert.deepEqual(errors,[]);
  console.log('PASS Chrome single and batched deltas, envelope fallback, exact shot yaw, no drift, A+D and release');
}finally{await browser.close()}
