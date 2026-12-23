import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser}=await visit(1600,900);
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.click('[data-level="0"]');await page.click('#start');
  await page.waitForFunction(()=>D.owned()&&!D.game.freeze);
  await page.evaluate(()=>{for(const b of D.game.bots)b.ai.wake=60});
  for(const key of ['ControlLeft','KeyC']){
    await page.keyboard.down('KeyD');
    await page.waitForFunction(()=>D.user.vx>211);
    await page.keyboard.down(key);
    await page.waitForFunction(()=>D.user.duck===1);
    await page.mouse.down();await page.keyboard.down('KeyW');
    await page.waitForTimeout(127);
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(118);
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(180);
    const check=await page.evaluate(()=>[D.game.lastShot,document.querySelector('#speedState').textContent,document.querySelector('#v').textContent,D.user.recoil]);
    console.log(key,check);
    assert(check[0].ok&&check[0].crouched&&check[0].bullet>=4);
    assert.deepEqual(check.slice(1),['蹲姿稳定','73',.5]);
    await page.mouse.up();
    await page.keyboard.up(key);await page.keyboard.up('KeyW');await page.keyboard.up('KeyA');
    await page.waitForTimeout(430);
    await page.evaluate(()=>{D.user.x=.2032;D.user.z=10.9728;D.user.vx=D.user.vz=0});
  }
  await page.keyboard.press('KeyP');await page.waitForFunction(()=>D.mode==='paused'&&!D.owned());
  console.log('PASS crouched AK + movement + held fire with both bindings');
}finally{await browser.close()}
