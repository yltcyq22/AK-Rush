import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser}=await visit(1280,720);
try{
  await page.waitForFunction(()=>window.D?.t>=6);
  await page.evaluate(()=>{D.display.canvas.requestPointerLock=()=>Promise.reject(new DOMException('denied','NotAllowedError'))});
  await page.click('#start');await page.click('#windowPlay');
  await page.waitForFunction(()=>D.running&&D.free);
  const result=await page.evaluate(()=>{
    const g=D.game,c=D.display.canvas;
    const down=()=>c.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
    const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,code,metaKey:code.startsWith('Meta')}));
    const cancel=pointerType=>c.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerType}));
    const pointer=()=>[g.input.shoot,g.tape.dragging,g.input.s,document.body.classList.contains('clutch')];
    const phases=[];
    g.freeze=0;g.think=()=>{};
    key('KeyA');down();cancel('touch');phases.push(pointer());
    cancel('mouse');phases.push(pointer());
    down();key('MetaLeft');phases.push(pointer());
    key('KeyG');key('MetaRight');phases.push(pointer());
    g.tape.playing=true;down();phases.push(pointer());
    cancel('mouse');phases.push(pointer());
    g.tape.playing=false;down();phases.push(pointer());
    return phases;
  });
  console.log(result);
  assert.deepEqual(result,[
    [true,false,-1,false],[false,false,-1,false],[false,false,0,false],
    [false,false,0,false],[false,true,0,false],[false,false,0,false],[true,false,0,false]
  ]);
}finally{await browser.close()}
