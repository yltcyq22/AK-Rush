import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser}=await visit(1280,720);
const errors=[];
try{
  for(const mac of [true,false]){
    const q=await browser.newPage({viewport:{width:1280,height:720}});
    q.on('pageerror',e=>errors.push(e.message));
    q.setDefaultTimeout(7000);
    await q.addInitScript(mac=>{
      if(mac){
        window.akMetal=true;
        const frame=requestAnimationFrame.bind(window);
        window.calls=0;window.requestAnimationFrame=f=>{window.calls++;return frame(f)};
        Object.defineProperty(window,'webkit',{value:{messageHandlers:{akRush:{postMessage(msg){
          if(msg.action==='metal')window.akHost('metal');
          if(msg==='pause')window.akHost('metalPause',{});
        }}}}});
      }else{
        window.akWindows={onWindow(){},fullscreen(){}};
        const next=requestAnimationFrame.bind(window);
        window.frameCalls=0;
        window.requestAnimationFrame=fn=>{
          if(fn.name==='frame')window.frameCalls++;
          return next(fn);
        };
        const delay=setTimeout.bind(window);
        window.setTimeout=(fn,ms,...args)=>{
          if((ms===20||ms===34)&&window.holdMenu){window.idle=true;ms=3000}
          return delay(fn,ms,...args);
        };
      }
    },mac);
    await q.goto(page.url());
    await q.waitForFunction(()=>window.D?.t>=6);
    if(mac){
      await q.click('#start');
      await q.waitForFunction(()=>window.D.mode==='locked');
      await q.waitForTimeout(160);
      const [before,calls]=await q.evaluate(()=>[D.t,window.calls]);
      await q.waitForTimeout(130);
      assert.deepEqual(await q.evaluate(()=>[D.t,window.calls]),[before,calls]);
      await q.evaluate(()=>D.pause());
      await q.waitForFunction(n=>D.mode==='paused'&&D.t>n,before);
      console.log('PASS Metal handoff, suspended WebGL and pause redraw');
    }else{
      const [before,calls]=await q.evaluate(()=>{window.holdMenu=true;return [D.t,frameCalls]});
      await q.waitForTimeout(170);
      assert.deepEqual(await q.evaluate(()=>[D.t,frameCalls,!!window.idle]),[before,calls,false]);
      await q.click('#start');
      await q.waitForFunction(n=>D.running&&D.t>n,before,{timeout:1500});
      console.log('PASS Windows start wakes game loop without an idle timer');
    }
    await q.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
