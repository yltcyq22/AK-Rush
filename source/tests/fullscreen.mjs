import assert from 'node:assert/strict';
import {visit} from './visit.mjs';

const {page,browser}=await visit(1280,720,process.argv.includes('--retail'));
const errors=[];
const fs=()=>page.evaluate(()=>!!document.fullscreenElement);
const press=async (expected,playing=false)=>{
  const key=page.keyboard;
  await key.press('KeyF');
  await key.down('KeyF');await key.down('KeyF');await key.up('KeyF');
  if(playing){
    await key.down('ControlLeft');await key.press('KeyF');await key.up('ControlLeft');
    await key.down('ShiftLeft');await key.press('KeyF');await key.up('ShiftLeft');
  }
  await page.waitForTimeout(100);
  assert.equal(await fs(),expected);
  if(playing){
    assert.equal(await page.getAttribute('body','data-mode'),'locked');
    assert(await page.evaluate(()=>!!document.pointerLockElement));
  }
};
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(6500);
try{
  await page.waitForSelector('#start');
  assert.equal(await page.getAttribute('#fullBtn','title'),'全屏');
  assert.equal(await page.locator('.bindings kbd').filter({hasText:/^F$/}).count(),0);
  await page.evaluate(()=>{
    window.changes=0;
    document.addEventListener('fullscreenchange',()=>window.changes++);
  });
  await press(false);
  await page.click('#fullBtn');
  await page.waitForFunction(()=>document.fullscreenElement&&document.getElementById('fullBtn').title==='退出全屏');
  await press(true);
  await page.click('#start');await page.waitForFunction(()=>!!document.pointerLockElement);
  await press(true,true);
  await page.waitForSelector('#ready',{state:'hidden'});
  await press(true,true);
  await page.keyboard.press('KeyP');await page.waitForSelector('#pauseTitle');
  await press(true);
  assert.equal(await page.evaluate(()=>window.changes),1);
  await page.click('#fullBtn');
  await page.waitForFunction(()=>!document.fullscreenElement&&document.getElementById('fullBtn').title==='全屏');
  await press(false);
  await page.click('#start');await page.waitForFunction(()=>!!document.pointerLockElement);
  await press(false,true);
  assert.equal(await page.evaluate(()=>window.changes),2);
  assert.deepEqual(errors,[]);
  console.log('PASS F, repeat, Ctrl+F, Shift+F, freeze, gameplay, pause, windowed and fullscreen. Only 2 changes via 2 clicks.');
}finally{await browser.close()}
