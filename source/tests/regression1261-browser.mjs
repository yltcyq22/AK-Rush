import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6800);
const click=s=>page.click(s);
const dialog=()=>page.waitForFunction(()=>document.querySelector('#lockHelp').open);
const home=async()=>{await page.keyboard.press('p');await click('#toMenu');await page.waitForFunction(()=>D.mode==='menu')};
const initial=async()=>assert.deepEqual(await page.evaluate(()=>[D.mode,D.game.practice,D.game.exercise,D.game.plan]),['menu',0,null,null]);
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.evaluate(()=>{
    const canvas=document.querySelector('#game');
    window.restoreLock=()=>{delete canvas.requestPointerLock};
    canvas.requestPointerLock=()=>Promise.reject(new DOMException('blocked','SecurityError'));
    localStorage.setItem('akRush.learning.v1',JSON.stringify([{left:[1,12],right:[2,12],near:[3,12],far:[4,12]}]));
  });
  await click('#openLab');await click('#dailyStart');await dialog();await click('#closeLock');await initial();
  await click('#start');await dialog();await click('#windowPlay');
  assert.deepEqual(await page.evaluate(()=>[D.mode,D.game.practice,D.game.exercise]),['active',0,null]);
  await home();
  await click('#openPlan');await click('#smartPlan');
  assert.match(await page.innerText('#advice'),/左拉急停 1\/12.*近点首枪 3\/12.*远点首枪 4\/12/);
  await click('#sessions button:first-child');await dialog();await page.keyboard.press('Escape');await initial();
  await click('#openPlan');await click('#smartPlan');await click('#sessions button:first-child');await dialog();
  await click('#windowPlay');
  assert.deepEqual(await page.evaluate(()=>[D.game.plan.slots[0][1],D.game.drill.side]),[2,-1]);
  await home();
  await click('#openLab');await click('#dailyStart');await dialog();await page.evaluate(()=>window.restoreLock());
  await click('#retryLock');await page.waitForFunction(()=>D.owned());
  assert.deepEqual(await page.evaluate(()=>[D.game.practice,D.game.exercise.kind,D.game.count]),[2,'daily',5]);
  assert.deepEqual(errors,[]);
  console.log('PASS 10.26.1 Chrome lock denial, cancel button, escape, trial mode, smart priorities and daily retry');
}finally{await browser.close()}
