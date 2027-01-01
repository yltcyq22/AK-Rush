import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
const {page,browser,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('#settingsBtn');await page.selectOption('#prep','0');await page.click('#apply');
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  const result=await page.evaluate(()=>{
    D.freeze();
    const cues=[],play=D.sound.play.bind(D.sound);
    D.sound.play=(id,...args)=>{cues.push(id);play(id,...args)};
    const g=D.game;g.reset();g.freeze=0;g.think=()=>{};g.rng=()=>0;
    Object.assign(g.player,{x:6,z:10,yaw:0,pitch:0,draw:0});
    for(const [i,b] of g.bots.entries())Object.assign(b,{x:6,z:3-4*i,hidden:i>0,yaw:Math.PI,duck:0,hp:100});
    cues.length=0;g.triggerDown();g.input.shoot=false;
    for(let j=0;j<34;j++)g.step();
    D.ui.render();D.paint();
    return [cues,g.stats.hs,g.stats.kills,document.querySelector('#confirm').style.color];
  });
  assert.deepEqual(result,[['rifle','headBreak'],1,1,'rgb(255, 210, 72)']);
  assert.equal(await page.locator('#feed .hs').count(),1);
  await page.waitForTimeout(180);await shot('headshot1311');
  assert.deepEqual(errors,[]);
  console.log('PASS headshot hit colour, kill icon and frame');
}finally{await browser.close()}
