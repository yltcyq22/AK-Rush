import {visit} from './visit.mjs';
import assert from 'node:assert/strict';

const {browser,page}=await visit(1472,828);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const quiet=()=>page.evaluate(async()=>{
  const turn=()=>new Promise(r=>requestAnimationFrame(r));
  for(let n=0;n<3;n++)await turn();
  const frames=D.t,calls=globalThis.frameCalls;
  for(let n=0;n<7;n++)await turn();
  return [D.t-frames,globalThis.frameCalls-calls];
});
try {
  // Only count the game frame callback, not the test or menu animations.
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame;
    globalThis.frameCalls=0;
    globalThis.requestAnimationFrame=fn=>{
      if(fn.name==='frame')frameCalls++;
      return raf(fn);
    };
  });
  await page.reload();
  await page.waitForFunction(()=>window.D?.t>=6);
  const idle=await quiet();
  await page.evaluate(()=>{document.getElementById('game').requestPointerLock=()=>Promise.reject(new DOMException('blocked','NotAllowedError'))});
  await page.click('#start');await page.click('#windowPlay');
  await page.waitForFunction(()=>D.free&&D.running);
  const mouse=await page.evaluate(()=>{
    const g=D.game,c=D.display.canvas,t=g.tape;
    g.freeze=0;g.think=()=>{};
    const send=(kind,button=0)=>c.dispatchEvent(new MouseEvent(kind,{bubbles:true,button,movementX:16}));
    const clutch=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'KeyG',bubbles:true}));
    send('mousedown');const shot=g.input.shoot;
    clutch(true);const reposition=g.input.shoot;
    clutch(false);const held=g.input.shoot;
    send('mouseup');
    t.playing=true;t.at=0;t.duration=2;
    send('mousedown');send('mousemove');const drag=t.at;
    clutch(true);send('mousemove');const afterG=t.at;clutch(false);
    send('mouseup');send('mousedown');send('mouseleave');send('mousemove');
    const left=t.dragging;
    send('mouseup');t.playing=false;
    return {shot,reposition,held,drag,afterG,left};
  });
  await page.keyboard.press('KeyP');
  await page.waitForFunction(()=>!D.running&&D.mode==='paused');
  const paused=await quiet();
  const redraw=await page.evaluate(async()=>{
    const change=async(q,a)=>{
      const frames=D.t;
      D.display.setQuality(q,a);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return [D.display.canvas.width,D.t-frames];
    };
    return [await change(0,4),await change(2,4),await change(2,0)];
  });
  const resize=await page.evaluate(()=>D.t);
  await page.setViewportSize({width:1200,height:700});
  await page.waitForFunction(n=>D.t>n,resize,{timeout:3000});
  await page.click('#start');await page.click('#windowPlay');
  await page.waitForFunction(()=>D.free&&D.running);
  const resume=await quiet();
  console.log(JSON.stringify({idle,mouse,paused,redraw,resume,errors}));
  assert.deepEqual(errors,[]);
  assert.deepEqual(idle,[0,0]);assert.deepEqual(paused,[0,0]);
  assert(mouse.shot&&!mouse.reposition&&!mouse.held);
  assert(mouse.drag>0&&mouse.drag===mouse.afterG&&!mouse.left);
  assert.deepEqual(redraw,[[1280,1],[1472,1],[1472,1]]);
  assert(resume[0]>0&&resume[1]>0);
}finally {await browser.close()}
