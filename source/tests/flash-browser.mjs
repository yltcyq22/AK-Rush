import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {browser,page,shot}=await visit(1280,720),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.waitForFunction(()=>window.D?.t>3,null,{timeout:10000});
try{
  await ready();
  await page.click('[data-count="4"]');await page.click('[data-drill="1"]');
  await page.click('[data-half="-1"]');await page.click('[data-timing="1"]');
  await page.click('#settingsBtn');await page.check('#inputMeter');await page.check('#dimFlash');
  await page.click('#apply');await page.reload();await ready();
  assert.deepEqual(await page.evaluate(()=>[D.game.count,D.game.flashSide,D.prefs.flashRandom,D.prefs.inputMeter,D.prefs.dimFlash,D.user.x<0]),[5,-1,true,true,true,true]);
  assert.equal(await page.isVisible('#opponents'),false);
  for(const [width,height] of [[390,780],[720,460],[1024,768],[1280,720]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(160);
    assert(await page.evaluate(()=>{
      const boxes=['.brand','#drills','nav','.intro','#briefing','footer'].map(s=>document.querySelector(s).getBoundingClientRect());
      return boxes.every((b,i)=>b.width===0||(b.x>=0&&b.right<=innerWidth+1&&b.y>=0&&b.bottom<=innerHeight+1&&boxes.slice(i+1).every(c=>!c.width||Math.min(c.right,b.right)-Math.max(c.left,b.left)<1||Math.min(c.bottom,b.bottom)-Math.max(c.top,b.top)<1)));
    }),width+' menu overlap');
  }
  await page.click('[data-drill="0"]');assert.equal(await page.evaluate(()=>D.game.count),4);
  await page.click('[data-drill="1"]');await page.click('[data-half="1"]');await page.click('[data-timing="0"]');
  assert.match(await page.innerText('#drillRule'),/70°/);
  await page.waitForTimeout(240);await shot('menu112');
  await page.click('#start');await page.waitForFunction(()=>D.owned());await page.keyboard.press('KeyF');
  await page.mouse.move(4,2);await page.keyboard.press('KeyW');await page.waitForSelector('#inputTime',{timeout:3000});
  const orb=await page.evaluate(()=>{
    D.freeze();const g=D.game;g.reset(true);g.freeze=0;g.input.s=1;
    for(let i=0;i<490;i++)g.step();
    g.input.s=0;
    for(let n=0;n<2000&&(!g.duel.spot||g.clock-g.duel.cast<.4);n++)g.step();
    D.display.render(g,'locked',.016,1,D.prefs);D.ui.render();
    const cv=document.querySelector('#fireOrb');
    return [g.duel.phase,cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.some(v=>v!==0),g.bots[0].hidden];
  });
  assert.deepEqual(orb,['flight',true,true]);await shot('flight112');
  const fail=await page.evaluate(()=>{
    const g=D.game,p=g.player;
    p.yaw=Math.atan2(g.duel.spot.x-p.x,p.z-g.duel.spot.z);
    for(let i=0;i<300&&g.duel.pop==null;i++)g.step();D.ui.render();
    const el=document.querySelector('#blind');
    return [el.hidden,el.classList.contains('dim'),el.style.opacity,D.game.duel.blind];
  });
  assert.deepEqual(fail,[false,true,'1',1.5]);
  const graze=await page.evaluate(()=>{
    const g=D.game;g.reset(true);g.freeze=0;g.input.s=1;
    const wait=n=>{while(n-->0)g.step()};
    wait(490);g.input.s=0;
    for(let n=0;n<2000&&(!g.duel.spot||g.clock-g.duel.cast<.32);n++)g.step();
    const p=g.player,s=g.duel.spot,dx=s.x-p.x,dz=p.z-s.z;
    // Isolate the exact 70-degree boundary. Coasting through the turn
    // changes the explosion angle and can legitimately produce 125 ms.
    p.vx=p.vz=0;
    const elevation=Math.atan2(s.y-64*.0254,Math.hypot(dx,dz));
    p.yaw=Math.atan2(dx,dz)+Math.acos(Math.cos(70*Math.PI/180)/Math.cos(elevation));
    D.prefs.dimFlash=false;
    for(let n=0;g.duel.pop===null&&n<355;n++)g.step();
    D.display.render(g,'locked',.016,2,D.prefs);D.ui.render();D.paint();
    const veil=document.querySelector('#blind');
    return [g.duel.dodged,veil.hidden,veil.classList.contains('dim'),Number(veil.style.opacity),Math.round(g.duel.blind*1000)];
  });
  assert.deepEqual(graze.slice(0,3),[true,false,false]);
  assert(graze[3]>.28&&graze[3]<.30&&graze[4]===126);
  await shot('glance70');
  const result=await page.evaluate(()=>{
    const g=D.game,p=g.player,b=g.bots[0];
    for(let n=0;n<140;n++)g.step();
    D.ui.render();if(!document.querySelector('#blind').hidden)throw Error('Residual flash lasted too long');
    p.yaw=0;
    for(let n=0;n<2000&&(g.duel.visibleAt===null||g.clock-g.duel.visibleAt<.25);n++)g.step();
    p.yaw=Math.atan2(b.x-p.x,p.z-b.z);p.pitch=0;
    g.rng=()=>0;g.triggerDown();g.input.shoot=false;
    D.display.render(g,'locked',.016,2,D.prefs);D.ui.render();D.paint();
    return [g.duel.previous.dodged,g.ended,g.stats.kills,document.querySelector('#blind').hidden,g.duel.index];
  });
  assert.deepEqual(result,[true,false,1,true,1]);
  const completed=await page.evaluate(()=>{
    const g=D.game,p=g.player;
    for(let i=0;i<24000&&!g.ended;i++){
      const d=g.duel,b=g.bots[d.index];
      if(d.phase==='waiting'){p.yaw=0;p.pitch=0}
      if(d.phase==='flight'&&g.clock-d.cast>.1)p.yaw=2.3;
      if(d.pop!=null){
        p.yaw=Math.atan2(b.x-p.x,p.z-b.z)-p.rx;p.pitch=-p.ry;
        if(d.visibleAt!=null&&g.clock-d.visibleAt>.18){g.triggerDown();g.input.shoot=false}
      }
      g.step();
    }
    D.ui.render();D.paint();
    return [g.win,g.stats.kills,g.stats.dodges,document.querySelector('#result').textContent];
  });
  assert.deepEqual(completed,[true,5,5,'五人背闪完成']);await page.waitForTimeout(240);await shot('duel112');
  assert(await page.locator('#duelResult').isVisible());
  assert.match(await page.innerText('#duelResult'),/背闪成功.*击杀/);
  console.log('PASS 70-degree web graze',graze);
  for(const [width,height] of [[1280,720],[854,480],[720,460]]){
    await page.setViewportSize({width,height});
    assert(await page.evaluate(()=>{const r=document.querySelector('.resultBox').getBoundingClientRect();return r.y>=0&&r.bottom<=innerHeight&&r.x>=0}),width+' post-round layout');
  }
  assert.deepEqual(errors,[]);console.log('PASS drill menu, preference persistence, HUD, flight, dark flash, return and kill');
}finally{await browser.close()}
