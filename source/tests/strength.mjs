import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1440,900);
try{
  const ready=async()=>page.waitForFunction(()=>window.D?.t>3);
  await ready();await page.click('#settingsBtn');
  assert.equal(await page.inputValue('#recoil'),'0.5');
  await shot('settings8');
  await page.locator('#recoil').focus();
  await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
  assert.equal(await page.textContent('#recoilText'),'0.60×');
  await page.click('#apply');await page.reload();await ready();
  assert.equal(await page.evaluate(()=>D.prefs.recoil),.60);
  await page.click('#start');await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
  assert.equal(await page.evaluate(()=>D.user.recoil),.60);
  await page.mouse.down();await page.waitForTimeout(456);await page.mouse.up();
  await page.keyboard.press('KeyP');
  const snap=()=>page.evaluate(()=>[D.user.recoil,D.user.ry,D.user.camY,D.user.seq,D.user.mag,D.user.bloom]);
  const old=await snap();
  await page.click('#settingsBtn');await page.click('#restore');await page.click('#apply');
  const half=await snap();
  assert.equal(half[0],.5);assert(old[1]>0);
  for(const k of [1,2])assert(Math.abs(half[k]-old[k]*.5/.6)<1e-9);
  assert.deepEqual(half.slice(3),old.slice(3));
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  await page.keyboard.press('KeyT');
  assert.equal(await page.evaluate(()=>D.user.recoil),.5);
  console.log('PASS browser 0.50 default, 0.60 saved after reload, paused scaling, restore & restart');
}finally{await browser.close()}
