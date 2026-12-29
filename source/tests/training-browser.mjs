import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  const ready=()=>page.waitForFunction(()=>window.D?.t>4);
  await ready();
  await page.click('#settingsBtn');
  await page.selectOption('#behavior','2');
  await page.check('#headOnly');
  await page.check('#leanMode');
  assert(await page.isDisabled('#tracers'));
  await page.click('#apply');await page.reload();await ready();
  assert.deepEqual(await page.evaluate(()=>[D.game.behavior,D.game.headOnly,D.display.fx.leanMode]),[2,true,true]);
  assert(await page.evaluate(()=>{
    const d=D.display,calls=d.batches[d.fx.mask];let n=0;
    for(let i=0;i<calls[0];i++)n+=calls[2*i+2];
    // The ordinary menu has five actors. Its sixth preaim slot is culled.
    return d.fx.mask===(64|31)&&n>0&&d.renderer.info.render.triangles===n/3&&n<d.leanCount&&d.leanCount<d.count;
  }));
  await page.click('#settingsBtn');await page.click('#restore');
  assert.deepEqual(await page.evaluate(()=>[D.game.behavior,D.game.headOnly,D.display.fx.leanMode]),[0,false,false]);
  await page.screenshot({path:'shots/settings109.png'});
  await page.click('#apply');await page.waitForSelector('#info',{state:'hidden'});await shot('menu109');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  const original=await page.evaluate(()=>{
    const g=D.game;
    const seed=g.roundSeed;g.player.yaw=-.018;
    g.freeze=0;g.think=()=>{};
    // Fire a brake shot in a side lane, then test a longer burst at spawn.
    const origin={x:g.player.x,z:g.player.z,yaw:g.player.yaw};
    Object.assign(g.player,{x:-7.2,z:2.33,yaw:0});
    const wait=n=>{while(n-->0)g.step()};
    g.input.s=1;wait(640);g.input.s=-1;wait(75);g.input.s=0;wait(20);
    g.triggerDown();g.input.shoot=false;wait(600);
    Object.assign(g.player,origin);
    for(let i=0;i<35;i++){
      const p=g.player;p.pitch=-.015-p.ry*.74;p.yaw=-.018-p.rx*.70;g.triggerDown();g.input.shoot=false;
      for(let j=0;j<100;j++)g.step();
    }
    g.player.hp=0;g.lastEnemy=g.bots[0];g.finish(false);return seed;
  });
  await page.keyboard.press('h');
  await page.waitForFunction(()=>D.game.pinned&&document.querySelector('#fpsValue').textContent.includes('1% LOW'));
  await page.waitForTimeout(600);
  await page.screenshot({path:'shots/review109.png'});
  assert.equal(await page.evaluate(()=>D.game.summary.points.length),30);
  assert((await page.innerText('#brakeResult')).includes('晚 20 ms'));
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await page.evaluate(()=>[D.game.summary.first,D.game.summary.last,D.game.pinned]),[31,35,true]);
  assert((await page.innerText('#plotKey')).includes('31–35'));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(()=>D.game.summary.page),2);
  await page.keyboard.down('Tab');
  await page.waitForTimeout(250);
  await page.screenshot({path:'shots/stats109.png'});
  assert.equal(await page.locator('#sessionData > span').count(),15);
  for(const [width,height] of [[1280,720],[1024,768],[854,480]]){
    await page.setViewportSize({width,height});
    assert(await page.evaluate(()=>['#result','#nextLabel','#plot','#sessionData'].every(sel=>{
      const b=document.querySelector(sel).getBoundingClientRect();
      return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth;
    })));
  }
  await page.keyboard.up('Tab');await page.keyboard.press('y');
  assert.deepEqual(await page.evaluate(()=>[D.game.roundSeed,D.game.freeze>0,D.game.stats.shots,D.game.ended]),[original,true,0,false]);
  await page.keyboard.press('t');
  assert.notEqual(await page.evaluate(()=>D.game.roundSeed),original);
  await page.keyboard.press('p');await page.click('#loadout [data-primary="awp"]');await page.click('#start');
  await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{
    D.game.scope();D.ui.render();
    if(document.querySelector('#scope').style.getPropertyValue('--soft')!=='1')throw Error('blur not applied');
  });
  await page.waitForTimeout(230);
  assert.equal(await page.evaluate(()=>document.querySelector('#scope').style.getPropertyValue('--soft')),'0');
  assert.deepEqual(errors,[]);
  console.log('PASS settings, persistence, reset, spray plot, paging, brake offset, H/Y/T/Tab, frame meter, small screens');
}finally{await browser.close()}
