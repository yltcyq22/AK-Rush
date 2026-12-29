import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
for (const scale of [1,2]){
 const {browser,page}=await visit(1280,720,false,{deviceScaleFactor:scale});
 try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.evaluate(()=>{D.game.think=()=>{};D.game.prep=0;D.prefs.sensitivity=1});
  for(const raw of [true,false]){
   await page.evaluate(raw=>{D.prefs.rawInput=raw},raw)
   await page.click('#start');await page.waitForFunction(()=>D.running&&D.owned());
   await page.mouse.move(640,360);await page.waitForTimeout(50);
   await page.evaluate(()=>{
    window.events=[];
    if(!window.watching)for(const type of ['pointerrawupdate','mousemove'])document.addEventListener(type,e=>{
     if(e.isTrusted)events.push([type==='mousemove'?0:1,e.movementX,e.movementY]);
    });
    window.watching=true;
    window.first=D.user.yaw;
   });
   const cdp=await page.context().newCDPSession(page);
   for(let i=1;i<=12;i++)await Promise.all(Array.from({length:12},(_,j)=>cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:640+((i-1)*12+j+1)*140,y:360})));
   await page.waitForTimeout(260);
   const state=await page.evaluate(()=>{
    const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
    const k=.022*D.prefs.sensitivity*Math.PI/180;
    const groups=[0,1].map(j=>events.filter(e=>e[0]===j).reduce((sum,e)=>sum+e[1],0));
    const source=document.querySelector('#rawState').dataset.source;
    const expected=source==='raw'&&groups[1]?groups[1]:groups[0];
    return {source,packets:events.length,groups,expected,actual:D.user.yaw,miss:Math.abs(wrap(D.user.yaw-first-expected*k)/k)};
   });
   console.log(scale,raw,JSON.stringify(state));assert(Math.abs(state.expected)===20160);assert(state.miss<.001);
   await page.waitForTimeout(650);assert.equal(await page.evaluate(()=>D.user.yaw),state.actual);
   await page.keyboard.press('KeyP');await page.waitForFunction(()=>!D.running&&!D.owned());
  }
 } finally{await browser.close()}
}
console.log('PASS 10.23.2 4 rapid turns past screen boundary, raw and standard, scaling 1 and 2, 650ms idle each');
