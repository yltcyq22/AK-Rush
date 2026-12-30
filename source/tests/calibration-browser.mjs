import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,720);
const errs=[];page.on('pageerror',e=>errs.push(e.message));page.setDefaultTimeout(7500);
const ready=()=>page.waitForFunction(()=>window.D?.t>3);
try{
  await ready();await page.click('[data-primary=awp]');
  assert.deepEqual(await page.evaluate(()=>[D.user.weapon,D.user.mag,D.user.reserve]),['awp',5,2]);
  await page.click('#settingsBtn');
  assert.equal(await page.locator('#weaponMode,#recoil').count(),0);
  await page.uncheck('#infinite');await page.selectOption('#prep','0');
  await page.click('#weaponData summary');
  await page.locator('#weaponData').evaluate(x=>x.scrollIntoView({block:'center'}));
  await page.waitForTimeout(380);await shot('tuning');
  assert.equal(await page.locator('#gunRows tr').count(),4);
  for(const width of [1280,960,390]){
    await page.setViewportSize({width,height:720});await page.waitForTimeout(110);
    assert(await page.locator('#weaponData').evaluate(x=>x.scrollWidth<=x.clientWidth+1),'weapon table '+width);
  }
  await page.setViewportSize({width:1280,height:720});
  await page.click('#apply');await page.reload();await ready();
  await page.click('[data-drill="2"]');await page.click('[data-kind="5"]');
  await page.click('[data-secondary="usp"]');await page.click('#start');
  await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
  await page.waitForFunction(()=>document.getElementById('ammo').textContent==='5');
  assert.equal(await page.locator('#magTrack').evaluate(el=>el.style.getPropertyValue('--roundWidth')),'20%');
  await page.keyboard.press('2');await page.mouse.click(640,360);
  assert.equal(await page.evaluate(()=>D.user.mag),12);
  await page.waitForFunction(()=>!D.user.draw);await page.mouse.click(640,360);
  await page.waitForFunction(()=>D.user.mag===11&&D.user.bloom>0);
  await page.waitForFunction(()=>D.user.bloom<.0052);
  await page.keyboard.press('y');await page.waitForFunction(()=>D.user.weapon==='awp'&&D.user.mag===5);
  await page.keyboard.press('p');await page.waitForSelector('#pauseTitle');
  await page.click('[data-primary=ak]');await page.click('#start');
  await page.waitForFunction(()=>D.owned()&&D.user.mag===30);
  assert.deepEqual(errs,[]);console.log('PASS 10.27.1 single ruleset, table, ammo bar, deploy lock, USP-S recovery, Y and pause');
}finally{await browser.close()}
