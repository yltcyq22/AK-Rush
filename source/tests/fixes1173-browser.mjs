import {loseDuel} from './preaim-fixture.mjs';
import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(8000);
const press=k=>page.keyboard.press(k);
const tick=n=>page.evaluate(n=>{
  const g=D.game;while(n-->0)g.step();
  D.ui.render();D.paint();
},n);
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('#openPlan');await page.click('#sessions button:first-child');
  await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{
    D.freeze();const g=D.game;
    for(let i=0;i<2;i++){g.freeze=0;g.plan.left=1;g.step();g.finish(true);g.reset('manual')}
    g.freeze=0;g.plan.left=1;g.step();D.ui.render();D.paint();
  });
  assert.match(await page.innerText('#planClock'),/本局结束后完成/);
  await press('t');await tick(0);
  const free=await page.evaluate(()=>[D.game.plan,D.game.clock,D.game.bots.length,D.game.practice,D.game.session.rounds]);
  const counts=[];
  for(const seed of [8,256]){
    const old=await page.evaluate(seed=>{
      const g=D.game;
      g.seeds=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      g.seeds();g.resetSession();g.configure({flashMode:true,classicFlash:true,advancedFlash:true,flashRandom:true,prep:3});g.reset();
      for(let i=0;i<26000&&!g.ended;i++)g.step();
      const first=g.count;g.reset('auto');return [first,g.count,g.canRetry];
    },seed);
    await press('b');await tick(0);
    const restored=await page.evaluate(()=>[D.game.count,D.game.bots.length,document.querySelector('#enemies').childElementCount,D.game.retrying]);
    counts.push([...old,...restored]);
  }
  console.log({free,counts,errors});
  assert.deepEqual(errors,[]);
  assert.deepEqual(free,[null,0,5,0,0]);
  assert.deepEqual(counts,[[1,2,true,1,1,1,true],[2,1,true,2,2,2,true]]);
  await page.evaluate(()=>{
    const g=D.game;g.resetSession();g.configure({practice:2,primary:'awp',prep:3});g.reset();
    g.freeze=0;g.input.jump=true;g.step();
  });
  await page.evaluate(loseDuel);
  await press('b');await press('3');await tick(1000);await press('1');await tick(1900);
  await press('v');await tick(100);
  assert.deepEqual(await page.evaluate(()=>[D.game.retrying,D.user.draw,D.user.zoom,D.user.focus,D.game.stats.shots]),[true,0,1,0,0]);
  await page.evaluate(()=>{
    const g=D.game;g.resetSession();g.configure({flashMode:true,classicFlash:true,flashRandom:true,level:0,prep:0});
    let seed=0;g.seeds=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    g.seeds();g.reset();
    const p=g.player,b=g.bots[0],d=g.duel;
    Object.assign(p,{x:6,z:6,yaw:0,pitch:0});
    for(let i=0;i<6500&&!g.ended;i++){
      if(d.phase==='flight'&&g.clock>d.cast+.14)p.yaw=1.9;
      if(d.pop!=null&&g.clock-d.pop>.6)p.yaw=Math.atan2(b.x-p.x,p.z-b.z);
      g.step();
      if(d.lockMS!=null&&g.clock-d.pop>.94){g.rng=()=>0;g.triggerDown();g.input.shoot=false}
    }
    D.ui.render();D.paint();
  });
  assert.match(await page.innerText('#duelResult'),/锁定.*S 0.0°/);
  await page.waitForTimeout(300);await shot('grade1173');
  await page.evaluate(()=>{
    const g=D.game;g.resetSession();g.configure({practice:2,prep:0,infinite:false});
    for(let j=0;j<3;j++){
      g.reset();g.bots[0].ai.wake=Infinity;const p=g.player;p.pitch=1.3;
      for(let i=0;i<42000&&!g.ended;i++){
        if(p.weapon==='ak')g.input.shoot=true;
        else{g.input.shoot=false;if(!p.reload&&!p.draw&&!p.cool)g.triggerDown()}
        g.step();
      }
    }
    D.menu();
  });
  await page.click('#openPlan');
  const msg=await page.innerText('#weakDesc');assert.match(msg,/弹药耗尽 ×3/);assert.doesNotMatch(msg,/路线错误/);
  await page.waitForTimeout(270);await shot('ammo1173');
  assert.deepEqual(errors,[]);
  console.log('PASS 10.17.3 browser T, B, knife, AWP, delayed grade and ammo recommendation');
}finally{await browser.close()}
