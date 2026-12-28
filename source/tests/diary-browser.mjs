import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {browser,page,shot}=await visit(1280,720);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>3);
const launch=async()=>{await page.click('#start');await page.waitForFunction(()=>D.owned())};
const reload=async()=>{await page.reload();await ready()};
const archive=async()=>{await page.click('#openLog');await page.waitForSelector('#archive')};
try{
  await ready();await archive();
  assert(await page.isVisible('#emptyLog'));await page.keyboard.press('Escape');
  await page.click('[data-drill="1"]');await page.click('#variant');
  assert(await page.evaluate(()=>D.game.advanced));await page.waitForTimeout(260);await shot('advanced114');
  await page.click('[data-drill="2"]');await page.click('[data-kind="1"]');await page.click('#variant');
  assert(await page.evaluate(()=>D.game.burst));await page.click('#settingsBtn');await page.selectOption('#prep','0');
  await page.check('#frameGraph');await page.check('#inputMeter');await page.click('#apply');await reload();await launch();
  assert.equal(await page.evaluate(()=>D.game.freeze),0);
  await page.evaluate(()=>{
    D.freeze();
    const g=D.game;
    const step=n=>{while(n-->0)g.step()};
    for(let n=0;n<10;n++){
      g.reset();g.rng=()=>0;const p=g.player,b=g.bots[0];
      g.input.s=g.drill.side;step(520);g.input.s*=-1;step(78);g.input.s=0;step(n*6);
      for(let j=0;j<3;j++){
        p.yaw=Math.atan2(b.x-p.x,p.z-b.z)-p.rx;p.pitch=-p.ry;g.triggerDown();g.input.shoot=false;step(100);
      }
      if(!g.win)throw Error('burst did not complete');
    }
    D.ui.render();D.paint();
  });
  await page.waitForTimeout(250);await shot('burst114');
  await reload();await page.click('[data-kind="4"]');await launch();
  await page.evaluate(()=>{
    D.freeze();const g=D.game;
    for(let i=0;i<5;i++){
      g.reset();g.rng=()=>0;
      if(i)g.scope();
      const p=g.player,b=g.bots[0];while(b.hidden)g.step();
      for(let j=0;j<240;j++){
        const u=j/240;p.yaw=Math.atan2(b.x-p.x,p.z-b.z)*(u<.75?u*1.6:1.8-u*.8);
        p.pitch=-.014*u+Math.sin(u*6.28)*.005;g.step();
      }
      p.yaw=Math.atan2(b.x-p.x,p.z-b.z);p.pitch=-.014;g.triggerDown();g.input.shoot=false;
      if(!g.win)throw Error('flick missed');
    }
    D.ui.render();D.paint();
  });
  await page.waitForTimeout(230);assert.match(await page.innerText('#plotKey'),/首次命中 240 ms/);
  await shot('flick114');await reload();await archive();
  assert.match(await page.innerText('#reportTotal'),/15 局/);
  assert.match(await page.innerText('#logCells'),/甩狙首中\s*240/);
  await page.waitForTimeout(250);await shot('diary114');
  for(const [id,n] of [['blind',1],['scope',4],['burst',10]]){
    await page.selectOption('#reportMode',id);assert((await page.innerText('#reportTotal')).startsWith(n+' 局'));
  }
  await page.click('[data-span="30"]');await page.click('[data-span="0"]');
  assert(await page.isVisible('#byTiming'));await page.click('#closeLog');
  await page.click('[data-drill="1"]');
  for(const [width,height] of [[390,780],[720,460],[854,480],[1024,768],[1280,720]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(140);
    assert(await page.evaluate(()=>{
      const boxes=['.brand','#drills','nav','.intro','#briefing','footer'].map(s=>document.querySelector(s).getBoundingClientRect());
      return boxes.every((b,i)=>!b.width||(b.x>=0&&b.right<=innerWidth+1&&b.y>=0&&b.bottom<=innerHeight+1&&boxes.slice(i+1).every(c=>!c.width||Math.min(c.right,b.right)-Math.max(c.left,b.left)<1||Math.min(c.bottom,b.bottom)-Math.max(c.top,b.top)<1)));
    }),width+' layout');
  }
  assert.deepEqual(errors,[]);console.log('PASS 10.14 browser archive, 15 completed rounds, settings, flick and burst charts, 5 sizes');
}finally{await browser.close()}
