import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,800);
try{
 await page.waitForFunction(()=>window.D?.t>4,null,{timeout:11000});
 await page.click('#difficulty button:first-child');
 await page.click('#start');
 await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
 const status=()=>page.evaluate(()=>[D.mode,D.user.yaw,D.user.pitch,D.user.mag,D.game.clock,D.user.x,D.user.z]);
 console.log('start',await status());
 await page.evaluate(()=>{window.arr=[];document.addEventListener('mousemove',(e)=>arr.push([e.clientX,e.clientY,e.movementX,e.movementY]))});
 await page.mouse.move(570,333);await page.waitForTimeout(80);
 console.log('mouse1',await status(),await page.evaluate(()=>arr));
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:642,y:378,movementX:99,movementY:-120});
 console.log('mouse2',await status(),await page.evaluate(()=>arr));
 await page.mouse.down();await page.waitForTimeout(540);await page.mouse.up();
 console.log('shoot',await status());
 await page.keyboard.press('KeyT');await page.waitForFunction(()=>!D.game.freeze);console.log('reset',await status());
 await page.keyboard.down('Space');await page.waitForTimeout(255);console.log('jump',await page.evaluate(()=>[D.user.y,D.user.vy,D.user.ground]));await page.keyboard.up('Space');
 await page.keyboard.press('Escape');
 await page.waitForTimeout(120);
 console.log('esc',await status(),await page.evaluate(()=>[D.owned(),D.running,D.sound.ctx?.state]));
 await page.click('#start');await page.waitForTimeout(520);
 console.log('resume',await status(),await page.evaluate(()=>[D.owned(),D.running,D.sound.ctx?.state]));
 await page.keyboard.press('KeyP');await page.waitForTimeout(100);
 await page.click('#toMenu');await page.waitForTimeout(235);
 console.log('menu',await status());
 await page.keyboard.press('Enter');await page.waitForTimeout(325);console.log('enter',await status());
 await page.waitForFunction(()=>D.owned());
 for(const key of ['KeyF','Control+KeyF']){
   await page.keyboard.press(key);
   await page.waitForTimeout(100);
   assert.deepEqual(await page.evaluate(()=>[!!document.fullscreenElement,D.owned(),D.mode,D.held.has('KeyF')]),[false,true,'locked',false]);
 }
}finally{await browser.close()}
