import {visit} from './visit.mjs';
import assert from 'node:assert/strict';

const {browser,page}=await visit(1280,720);
const errors=[];
try{
  for(const win of [true,false]){
    const q=await browser.newPage({viewport:{width:1280,height:720}});
    q.on('pageerror',e=>errors.push(e.message));
    q.setDefaultTimeout(7500);
    if(win)await q.addInitScript(()=>window.akWindows={onWindow(){},fullscreen(){}});
    await q.goto(page.url());
    await q.waitForFunction(()=>window.D?.t>=6);
    await q.evaluate(()=>{
      D.display.canvas.requestPointerLock=()=>Promise.reject(new DOMException('test','NotAllowedError'));
      D.prefs.prep=0;D.prefs.volume=0;D.sound.setVolume(0);
    });
    await q.click('#start');await q.click('#windowPlay');
    await q.waitForFunction(()=>D.running&&D.free);
    // Inject both early and late deadlines while retaining the real message port.
    const result=await q.evaluate(async()=>{
      const g=D.game;g.freeze=0;g.think=()=>{};
      // Synthetic deadlines run without waiting for wall-clock GPU time.
      // gpu13110-browser covers busy, failed and restored devices separately.
      if(window.akWindows)D.display.gl.clientWaitSync=()=>D.display.gl.ALREADY_SIGNALED;
      const queue=[],raf=requestAnimationFrame.bind(window),timer=setTimeout.bind(window);
      let wake;
      function trap(cb,delay){
        queue.push({cb,delay});wake?.();return -queue.length;
      }
      window.requestAnimationFrame=cb=>cb.name==='frame'?trap(cb,0):raf(cb);
      window.setTimeout=(cb,delay,...args)=>cb.name==='postFrame'?trap(cb,delay):timer(cb,delay,...args);
      const next=()=>new Promise((resolve,reject)=>{
        const watchdog=timer(()=>reject(Error('lost frame request')),1000);
        wake=()=>{clearTimeout(watchdog);wake=null;resolve()};
      });
      const started=next();D.paint();await started;
      let t=performance.now()+20;
      Object.defineProperty(performance,'now',{configurable:true,value:()=>t});
      async function render(){
        if(queue.length!==1)throw Error('expected one callback, got '+queue.length);
        const before=D.t,scheduled=next();
        queue.shift().cb(t);await scheduled;
        return D.t-before;
      }
      const results=[];
      for(const cap of window.akWindows?[180,240,360]:[180,240,360,0]){
        const ms=1000/(cap||360),start=t;
        const paint=[],delays=[];
        let shot=0,draws=0;
        D.prefs.fpsCap=cap;D.paint();
        for(const at of [0,1,2.93,3,3.2,3.4,3.9,4,5,10,10.05,11]){
          t=start+at*ms;paint.push(await render());delays.push(queue[0].delay);
          if(at===3){
            const {shots}=g.stats,frames=D.t;
            g.player.draw=g.player.cool=0;
            for(const type of ['mousedown','mouseup']){
              const e=new MouseEvent(type,{button:0,bubbles:true});
              Object.defineProperty(e,'timeStamp',{value:t});
              D.display.canvas.dispatchEvent(e);
            }
            shot=g.stats.shots-shots;draws=D.t-frames;
          }
        }
        t+=.02*ms;D.paint();D.paint();
        results.push({cap,paint,delays,shot,draws,forced:await render()});
        t+=30;
      }
      delete performance.now;
      return results;
    });
    for(const {cap,paint,forced,delays,shot,draws} of result){
      const capped=win&&cap;
      assert.equal(shot,1);assert.equal(draws,0);assert.equal(forced,1);
      assert.deepEqual(paint,capped?[1,1,1,0,0,1,0,1,1,1,0,1]:Array(12).fill(1));
      assert(delays.every(ms=>capped?ms>=1&&ms<=1000/cap+.081:ms===0));
    }
    await q.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS capped Windows deadlines, late frames, immediate shots, resize and uncapped browser pacing');
}finally{await browser.close()}
