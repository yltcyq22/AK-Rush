import {visit} from './visit.mjs';
import assert from 'node:assert/strict';

const {page,browser}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const draw=()=>page.evaluate(()=>{D.ui.render();D.paint()});
const capture=async name=>{
  await draw();
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  await page.screenshot({path:'shots/'+name+'.png',animations:'disabled'});
};
try{
  await page.waitForFunction(()=>window.D?.t>3);
  await page.click('#settingsBtn');await page.check('#wheelJump');await page.click('#apply');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{D.game.think=()=>{};D.game.freeze=0});
  for(let i=0;i<3;i++){
    for(const code of ['ControlLeft','KeyC',null]){
      await page.evaluate(()=>{D.game.reset();D.game.freeze=0});
      if(code)await page.keyboard.down(code);
      if(code)await page.waitForFunction(()=>D.user.duck===1);
      await page.mouse.wheel(0,115);
      await page.waitForFunction(()=>D.user.y>0,null,{timeout:2200});
      if(code)await page.keyboard.up(code);
    }
  }
  assert(await page.evaluate(()=>{
    const g=D.game;g.reset();g.freeze=0;
    const e=new WheelEvent('wheel',{deltaY:100,ctrlKey:true,cancelable:true});
    window.dispatchEvent(e);g.step();return g.player.ground&&!e.defaultPrevented;
  }));
  console.log('PASS 9 locked wheel jumps, physical Ctrl/C key paths and ignored synthetic pinch');
  const where=()=>page.evaluate(()=>[D.user.x,D.user.z]);
  const orig=await where();
  await page.keyboard.press('t');const moved=await where();assert.notDeepEqual(moved,orig);
  await page.keyboard.press('y');assert.deepEqual(await where(),moved);
  await page.evaluate(()=>{
    const g=D.game;g.reset();g.freeze=0;D.freeze();
    const tick=n=>{while(n-->0)g.step()};
    g.triggerDown();g.input.shoot=false;g.input.s=1;tick(130);g.input.s=-1;tick(16);g.input.s=0;tick(12);
    g.triggerDown();g.input.shoot=false;
  });
  await capture('brake111');
  assert.match(await page.innerText('#feedback'),/急停 · 开火晚 12 ms · 第 2 发/);
  await page.evaluate(()=>{
    const g=D.game;g.reset();g.freeze=0;
    Object.assign(g.player,{x:6,z:8,vz:-215});g.input.jump=true;
    for(let i=0;i<755;i++){
      g.input.s=i<380?1:-1;
      g.player.yaw=(i<380?i:760-i)*.15*Math.PI/180;g.step();
    }
    g.input.s=0;
  });
  await capture('air111');
  assert.equal(await page.innerText('#airGuide'),'右 64° → 左 69° · +57 u/s');
  await page.evaluate(()=>{
    const g=D.game;
    Object.assign(D.prefs,{review:true,coach:true,marker:true,autoNext:true});
    g.configure({...D.prefs,primary:'ak'});g.reset();g.freeze=0;
    const p=g.player;
    for(let j=0;j<20;j++){
      p.yaw=(j>=10?.21:0)-p.rx*.74;p.pitch=-.018-p.ry*.86;
      g.triggerDown();g.input.shoot=false;
      for(let k=0;k<100;k++)g.step();
    }
    g.lastEnemy=g.bots[0];p.hp=0;g.finish(false);
  });
  const view=()=>page.evaluate(()=>({cut:D.game.summary.cut,mean:D.game.summary.mean,pinned:D.game.pinned}));
  const intact=await view();
  assert(!intact.cut&&!intact.pinned);
  await page.keyboard.press('ArrowUp');const split=await view();
  assert.equal(split.cut,10);assert(split.pinned&&+split.mean<+intact.mean);
  await page.keyboard.press('ArrowUp');assert.equal((await view()).cut,11);
  await page.keyboard.press('ArrowDown');assert.equal((await view()).cut,10);
  await capture('split111');
  assert.match(await page.innerText('#plotKey'),/第 11 发起转火/);
  await page.evaluate(()=>{
    const g=D.game;
    g.lastBrake={offset:-12,ground:true,bullet:13,opposite:true,v:103,ok:false};
    g.pierce={coverDepth:.332,dealt:24,lost:3,passes:1};
    D.ui.drawReview(g);
  });
  for(const [width,height] of [[1920,1080],[1280,720],[1024,768],[854,480],[720,460]]){
    await page.setViewportSize({width,height});await draw();
    const bad=await page.evaluate(()=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect();
      const out=['.resultBox','#result','#nextLabel','#plot','#plotKey','#brakeResult','#wallResult'].filter(s=>{
        const b=rect(s);return b.top<-.5||b.bottom>innerHeight+.5||b.left<0||b.right>innerWidth;
      });
      if(rect('#plot').right>=rect('#plotKey').left)out.push('legend');
      return out;
    });
    if(height===460)await capture('small111');
    assert.deepEqual(bad,[],width+'×'+height+' '+JSON.stringify(bad));
  }
  await page.setViewportSize({width:1280,height:720});
  await page.keyboard.press('r');assert.equal((await view()).cut,0);assert.equal((await view()).mean,intact.mean);
  await page.keyboard.press('h');assert.equal((await view()).pinned,false);
  await page.evaluate(()=>{
    const g=D.game;
    g.configure({...D.prefs,primary:'awp',infinite:true});g.reset();g.freeze=0;
    g.scope();for(let i=0;i<100;i++)g.step();
    g.triggerDown();g.input.shoot=false;
    for(let i=0;i<730;i++)g.step();
  });
  await capture('bolt111');
  const ratio=await page.evaluate(()=>{
    const w=s=>document.querySelector(s).getBoundingClientRect().width;
    return w('#boltBar')/w('#boltTrack');
  });
  assert(Math.abs(ratio-730/1455)<.001);
  await page.evaluate(()=>{for(let i=0;i<725;i++)D.game.step();D.ui.render()});
  assert(await page.isHidden('#boltTrack'));assert.equal(await page.evaluate(()=>D.user.focus),.1);
  await page.evaluate(()=>{
    const g=D.game;g.configure({...D.prefs,headOnly:true,infinite:false});g.reset();g.freeze=0;
    Object.assign(g.player,{mag:1,reserve:0,pitch:1});Object.assign(g.player.holster.deagle,{mag:0,reserve:0});
    g.triggerDown();D.ui.render();
  });
  assert.equal(await page.innerText('#result'),'弹药耗尽');
  await page.keyboard.press('y');assert.equal(await page.evaluate(()=>D.game.ended),false);
  assert.deepEqual(errors,[]);
  console.log('PASS Chrome T/Y, brake feedback, S-turn, 5 sizes, split keys, bolt strip, exhaustion and replay');
}finally{await browser.close()}
