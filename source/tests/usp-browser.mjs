import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6500);
const selector='[data-secondary="usp"]',P='#startPistol';
try{
 await page.waitForFunction(()=>window.D?.t>3);
 assert.equal(await page.locator('[data-secondary=deagle]').getAttribute('aria-pressed'),'true');
 await page.click(selector);await page.click(P);await page.waitForTimeout(500);await shot('usp-home');
 assert.deepEqual(await page.evaluate(()=>[D.game.secondary,D.game.player.weapon,D.game.player.mag]),['usp','usp',12]);
 for(const [width,height]of [[960,540],[1366,768],[1280,720]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(240);
  assert(await page.evaluate(()=>[...document.querySelectorAll('.sidegun button')].every(b=>{
    const r=b.getBoundingClientRect(),next=document.getElementById('loadout').getBoundingClientRect();
    return r.width>5&&r.x>0&&r.right<innerWidth&&r.bottom<=next.y+1&&b.scrollWidth<=b.clientWidth+1;
  })),width+' sidearm picker');
 }
 await page.click('[data-drill="2"]');await page.click('[data-kind="4"]');
 assert(await page.isHidden('.sidegun'));assert.equal(await page.evaluate(()=>D.game.player.weapon),'awp');
 await page.click('[data-kind="5"]');assert(await page.isVisible('.sidegun'));
 await page.click('[data-drill="3"]');assert(await page.isHidden('.sidegun'));
 await page.click('[data-drill="2"]');await page.evaluate(()=>{D.prefs.infinite=false;D.prefs.prep=0;D.ui.refresh()});
 await page.click('#start');await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
 await page.waitForTimeout(220);await shot('usp-range');
 await page.mouse.down();await page.waitForTimeout(510);await page.mouse.up();
 assert.deepEqual(await page.evaluate(()=>[D.game.player.weapon,D.game.player.mag,D.game.stats.shots]),['usp',11,1]);
 await page.keyboard.press('1');await page.keyboard.press('q');await page.waitForTimeout(480);
 assert.deepEqual(await page.evaluate(()=>[D.game.player.weapon,D.game.player.mag]),['usp',11]);
 await page.keyboard.press('y');await page.waitForTimeout(120);
 assert.deepEqual(await page.evaluate(()=>[D.game.player.weapon,D.game.player.mag]),['usp',12]);
 await page.keyboard.press('p');await page.waitForSelector('#pauseTitle');await page.click('[data-secondary="deagle"]');
 assert.equal(await page.evaluate(()=>D.game.player.weapon),'deagle');
 await page.click(selector);await page.click('#start');await page.waitForFunction(()=>D.owned());
 await page.keyboard.press('p');await page.waitForSelector('#pauseTitle');
 await page.reload();await page.waitForFunction(()=>window.D?.t>3);
 assert.deepEqual(await page.evaluate(()=>[D.prefs.secondary,D.prefs.startPistol]),['usp',true]);
 assert.deepEqual(errors,[]);console.log('PASS USP-S picker, modes, HUD, hold, Q, Y, pause and persistence');
}finally{await browser.close()}
