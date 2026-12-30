import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser}=await visit(1440,900);
try{
 const ready=()=>page.waitForFunction(()=>window.D?.t>3);
 await ready();
 await page.evaluate(()=>localStorage.setItem('akRush.warehouse.01',JSON.stringify({recoil:.5,weaponMode:0,sensitivity:1.41,prep:0,practice:5})));
 await page.reload();await ready();
 assert.equal(await page.evaluate(()=>D.prefs.sensitivity),1.41);
 assert(await page.evaluate(()=>!('recoil' in D.prefs)&&!('weaponMode' in D.prefs)));
 await page.click('#start');await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
 await page.mouse.down();await page.waitForFunction(()=>D.user.seq>=7);
 await page.mouse.up();await page.keyboard.press('KeyP');await page.waitForFunction(()=>D.mode==='paused');
 const snap=()=>page.evaluate(()=>[D.user.ry,D.user.camY,D.user.seq,D.user.mag,D.user.bloom]);
 const before=await snap();assert(before[0]>4.2*Math.PI/180&&before[0]<8.1*Math.PI/180);
 await page.click('#settingsBtn');assert.equal(await page.locator('#recoil').count(),0);
 await page.click('#apply');assert.deepEqual(await snap(),before);
 console.log('PASS legacy preference migration, 70% recoil and pause');
}finally{await browser.close()}
