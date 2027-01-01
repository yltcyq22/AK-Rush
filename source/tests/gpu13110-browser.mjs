import {visit} from './visit.mjs';
import assert from 'node:assert/strict';

const {page,browser}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(8000);
const until=fn=>page.waitForFunction(fn,null,{polling:15,timeout:6000});
const play=async()=>{
  await page.click('#start');await page.click('#windowPlay');
  await until(()=>D.running&&D.free);
};
try{
  await page.addInitScript(()=>window.akWindows={onWindow(){},fullscreen(){}});
  await page.reload();
  await until(()=>window.D?.t>=6);
  await page.evaluate(()=>{
    const d=D.display,gl=d.gl;
    d.canvas.requestPointerLock=()=>Promise.reject(new DOMException('test','NotAllowedError'));
    D.prefs.prep=D.prefs.volume=D.prefs.fpsCap=0;D.sound.setVolume(0);
    D.game.think=()=>{};
    window.waits=window.peak=0;
    window.frozen=true;
    const wait=gl.clientWaitSync.bind(gl),mark=d.trackFrame;
    gl.clientWaitSync=(sync,flags,timeout)=>{
      if(flags||timeout)throw Error('blocking wait');
      if(window.fault)return gl.WAIT_FAILED;
      if(window.frozen){window.waits++;return gl.TIMEOUT_EXPIRED}
      return wait(sync,flags,timeout);
    };
    d.trackFrame=function(){
      mark.call(this);window.peak=Math.max(peak,this.fences.length);
    };
    window.loss=gl.getExtension('WEBGL_lose_context');
    d.canvas.addEventListener('webglcontextlost',()=>window.lost=true);
    d.canvas.addEventListener('webglcontextrestored',()=>window.restored=true);
  });
  await play();
  await until(()=>window.waits>=5);
  const t=await page.evaluate(()=>D.t);
  await page.waitForTimeout(75);
  // Backpressure must yield to input and hold no more than two fences.
  const result=await page.evaluate(()=>{
    const g=D.game,shots=g.stats.shots,p=g.player,yaw=p.yaw;
    g.freeze=0;p.cool=p.draw=0;
    for(const movementX of [4,4])document.dispatchEvent(new MouseEvent('mousemove',{movementX}));
    for(const type of ['mousedown','mouseup'])D.display.canvas.dispatchEvent(new MouseEvent(type,{bubbles:true,button:0}));
    return [D.t,peak,D.display.fences.length,p.yaw!==yaw,g.stats.shots-shots,g.input.shoot];
  });
  assert.deepEqual(result,[t,2,2,true,1,false]);
  await page.evaluate(()=>{
    const g=D.game;
    g.player.cool=0;g.player.infinite=true;
    window.initialShots=g.stats.shots;
    D.display.canvas.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));
    window.startTick=g.clock;
  });
  await page.waitForTimeout(280);
  const burst=await page.evaluate(()=>{
    const g=D.game,delta=[D.t,g.stats.shots-initialShots,g.clock-startTick];
    D.display.canvas.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}));
    window.released=g.stats.shots;
    return delta;
  });
  console.log('Blocked render, shots, elapsed',burst);
  assert.equal(burst[0],t);assert(burst[1]>=3&&burst[2]>=.2);
  assert.equal(burst[1],1+Math.floor((burst[2]+1e-8)/.1));
  await page.waitForTimeout(150);
  assert(await page.evaluate(()=>D.game.stats.shots===released&&!D.game.input.shoot));
  await page.evaluate(()=>{window.frozen=false;window.resumeAt=D.t});
  await until(()=>D.t>=resumeAt+6);
  for(const cap of [180,240,360]){
    await page.evaluate(cap=>{
      window.frozen=true;window.waits=0;window.beforeCap=D.t;
      D.prefs.fpsCap=cap;D.paint();
    },cap);
    await until(()=>window.waits>=4);
    const held=await page.evaluate(()=>{
      const g=D.game,p=g.player;
      p.cool=p.draw=0;
      const yaw=p.yaw,shots=g.stats.shots;
      document.dispatchEvent(new MouseEvent('mousemove',{movementX:11,bubbles:true}));
      D.display.canvas.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));
      window.firstHeld=shots;window.beganAt=g.clock;
      return [D.t-beforeCap,D.display.fences.length,p.yaw!==yaw,g.input.shoot];
    });
    assert.deepEqual(held,[2,2,true,true],String(cap));
    await page.waitForTimeout(230);
    const stopped=await page.evaluate(()=>{
      const g=D.game;
      D.display.canvas.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}));
      const elapsed=g.clock-beganAt;
      window.released=g.stats.shots;
      return [D.t-beforeCap,D.display.fences.length,g.stats.shots-firstHeld,elapsed,g.input.shoot];
    });
    assert.deepEqual(stopped.slice(0,2),[2,2]);
    assert(stopped[3]>=.2&&stopped[2]===1+Math.floor((stopped[3]+1e-8)/.1));
    assert.equal(stopped[4],false);
    await page.waitForTimeout(125);
    assert(await page.evaluate(()=>D.game.stats.shots===released&&D.t===beforeCap+2));
    await page.evaluate(()=>{window.frozen=false;window.resumeAt=D.t});
    await until(()=>D.t>=resumeAt+6);
  }
  await page.evaluate(()=>{window.frozen=true;window.waits=0;D.prefs.fpsCap=0;D.paint()});
  await until(()=>window.waits>=3);
  await page.evaluate(()=>D.pause());
  await until(()=>!D.running&&D.mode==='paused'&&!D.display.fences.length);
  const idle=()=>page.evaluate(()=>[D.t,window.waits]);
  const paused=await idle();await page.waitForTimeout(100);assert.deepEqual(await idle(),paused);

  await play();
  await until(()=>D.display.fences.length===2);
  await page.evaluate(()=>{window.frozen=false;window.fault=true;window.failedAt=D.t});
  await until(()=>D.display.syncFailed&&D.t>=failedAt+4&&!D.display.fences.length);
  await page.evaluate(()=>{window.fault=false;loss.loseContext()});
  await until(()=>window.lost&&D.mode==='paused');
  await page.evaluate(()=>loss.restoreContext());
  await until(()=>window.restored&&!D.display.syncFailed&&!D.display.fences.length);
  await play();
  await until(()=>D.display.fences.length===2);
  assert.deepEqual(await page.evaluate(()=>[D.display.gl.getError(),peak]),[0,2]);
  assert.deepEqual(errors,[]);
  console.log('PASS Windows capped and uncapped GPU backpressure, live mouse, sustained AK, cap changes, pause, failed wait and context restoration');
}finally{await browser.close()}
