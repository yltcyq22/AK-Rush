import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser}=await visit(1440,810);
try{
  await page.waitForFunction(()=>window.D?.t>2);
  const supported=await page.evaluate(()=>D.display.supported);
  console.log('MSAA support',supported);
  assert(supported.includes(4));
  await page.click('#settingsBtn');
  assert.equal(await page.inputValue('#msaa'),'4');
  assert(await page.locator("#msaa").evaluate(el=>el.clientWidth>=116));
  await page.screenshot({path:"shots/aa-settings.png"});
  await page.selectOption('#quality','0');
  for(const samples of [0,...supported,4]){
    await page.selectOption('#msaa',String(samples));
    const check=await page.evaluate(()=>{
      const d=D.display,g=d.gl;
      d.render(D.game,'locked',0,1,D.prefs);
      const w=g.drawingBufferWidth,h=g.drawingBufferHeight,data=new Uint8Array(w*h*4);
      g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,data);
      let actual=0;
      if(d.target){
        g.bindRenderbuffer(g.RENDERBUFFER,d.target.color);
        actual=g.getRenderbufferParameter(g.RENDERBUFFER,g.RENDERBUFFER_SAMPLES);
        g.bindRenderbuffer(g.RENDERBUFFER,null);
      }
      const shades=new Set(new Uint32Array(data.buffer));
      return {w,h,samples:d.samples,actual,error:g.getError(),shades:shades.size};
    });
    console.log(check);
    assert.equal(check.error,0);
    assert.equal(check.w,1280);assert.equal(check.h,720);assert.equal(check.samples,samples);
    assert.equal(check.actual,samples);
    if(!samples)globalThis.solid=check.shades;
    else assert(check.shades>globalThis.solid+40);
  }
  await page.setViewportSize({width:960,height:540});
  await page.waitForFunction(()=>D.display.target?.w===960);
  await page.selectOption('#quality','1');
  await page.selectOption('#msaa','0');
  await page.reload();await page.waitForFunction(()=>window.D?.t>2);
  assert.deepEqual(await page.evaluate(()=>[D.display.samples,D.display.canvas.width,D.display.canvas.height]),[0,960,540]);
  await page.click('#settingsBtn');await page.selectOption('#msaa','4');await page.click('#apply');
  await page.reload();await page.waitForFunction(()=>window.D?.t>2);
  assert.equal(await page.evaluate(()=>D.display.samples),4);
  await page.click('#start');await page.waitForFunction(()=>D.owned()&&D.game.freeze<2800);
  assert.equal(await page.evaluate(()=>D.display.gl.getError()),0);
  await page.screenshot({path:'shots/aa-live.png'});
  console.log('PASS low resolution, actual coverage, resize and storage');
}finally{await browser.close()}
