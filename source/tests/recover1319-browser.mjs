import assert from 'node:assert/strict';
import {visit} from './visit.mjs';

const {browser,page}=await visit(1280,720);
const errors=[];
try{
  for(const metal of [true,false]){
    const p=await browser.newPage({viewport:{width:1280,height:720}});
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.addInitScript(metal=>{
      window.pauses=0;window.uses=0;
      if(metal){
        window.akMetal=true;
        Object.defineProperty(window,'webkit',{value:{messageHandlers:{akRush:{postMessage(m){
          if(m.action==='metal')window.akHost('metal');
          if(m==='pause'){pauses++;window.akHost('metalPause',{})}
        }}}}});
      }
    },metal);
    await p.goto(page.url());
    await p.waitForFunction(()=>window.D?.t>=6);
    await p.evaluate(()=>{
      const c=D.display.canvas;
      window.loss=D.display.gl.getExtension('WEBGL_lose_context');
      if(!loss)throw Error('WEBGL_lose_context unavailable');
      c.addEventListener('webglcontextlost',()=>window.lost=true);
      c.addEventListener('webglcontextrestored',()=>window.restored=true);
      c.requestPointerLock=()=>{uses++;return Promise.reject(new DOMException('denied','NotAllowedError'))};
      D.display.setQuality(1,4);
    });
    await p.click('#start');
    if(!metal)await p.click('#windowPlay');
    await p.waitForFunction(m=>m?D.mode==='locked':D.running,metal);
    const start=await p.evaluate(()=>[D.display.samples,D.t]);
    await p.evaluate(()=>loss.loseContext());
    await p.waitForFunction(()=>window.lost);
    const state=await p.evaluate(()=>[D.mode,pauses,D.running,uses,D.t]);
    if(!metal){
      await p.click('#start');
      const retry=await p.evaluate(()=>[D.mode,uses,document.getElementById('lockHelp').open]);
      assert.deepEqual(retry,['paused',state[3],false]);
    }
    assert.deepEqual(state.slice(0,3),metal?['locked',0,false]:['paused',0,false]);
    await p.evaluate(()=>loss.restoreContext());
    await p.waitForFunction(()=>window.restored);
    if(metal){
      assert.deepEqual(await p.evaluate(()=>[D.mode,pauses,D.t]),['locked',0,start[1]]);
      await p.evaluate(()=>D.pause());
    }
    await p.waitForFunction(n=>D.mode==='paused'&&D.t>n,state[4]);
    assert.deepEqual(await p.evaluate(()=>[D.display.samples,D.display.gl.isContextLost(),D.display.gl.getError()]),[start[0],false,0]);
    await p.click('#start');
    if(!metal)await p.click('#windowPlay');
    await p.waitForFunction(m=>m?D.mode==='locked':D.running,metal);
    console.log('PASS context loss, recovery and resume',metal?'Metal bridge':'standalone');
    await p.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
