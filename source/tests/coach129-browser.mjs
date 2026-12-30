import assert from 'node:assert/strict';
import {visit} from './visit.mjs';
import {loseDuel} from './preaim-fixture.mjs';
import {Match} from '../src/match.js';
import {encode} from '../src/scenarios.js';
const {page,browser,shot}=await visit(1280,720);
page.setDefaultTimeout(9000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=s=>page.click('#'+s),key=k=>page.keyboard.press(k),lock=()=>page.waitForFunction(()=>D.owned());
const menu=async()=>{
 await key('p');await page.waitForSelector('#pauseTitle');await page.waitForFunction(()=>!D.owned());await click('toMenu');
};
const open=async()=>{await click('openCoach');await page.waitForTimeout(425)};
try{
 await page.waitForFunction(()=>window.D?.t>3);
 await open();assert(await page.isDisabled('#coachReview'));
 assert.match(await page.innerText('#coachStatus'),/0 局/);await shot('coachIntro');
 await click('coachDynamic');await key('Escape');assert(!await page.isVisible('#coachHub'));
 await open();assert(!await page.isChecked('#coachDynamic'));await click('coachDynamic');
 await page.click('#coachLength [data-min="5"]');await click('coachPlay');await lock();
 assert.deepEqual(await page.evaluate(()=>[D.game.plan.coach.dynamic,D.game.plan.slots.map(a=>a[1])]),[true,[2,2,1]]);
 await menu();await open();await click('coachMixed');await lock();
 const id=await page.evaluate(()=>D.game.exercise.current.id);
 assert(!(await page.isVisible('#enemies'))&&!(await page.isVisible('#drillHint')));
 await key('y');assert.equal(await page.evaluate(()=>D.game.exercise.current.id),id);
 await key('t');assert.notEqual(await page.evaluate(()=>D.game.exercise.current.id),id);
 await page.waitForTimeout(200);await shot('coachMixed');
 await menu();
 const other=new Match(undefined,113);other.configure({practice:2,prep:0});other.reset();
 const source=encode(other);
 await page.evaluate(source=>localStorage.setItem('akRush.challenges.v1',JSON.stringify({book:[],review:[{source,day:20000101}]})),source);
 await open();assert.match(await page.innerText('#variantTitle'),/陌生局复测/);await click('coachReview');await lock();
 assert(await page.evaluate(()=>D.game.exercise.variant.test&&D.game.noGuide));
 await page.evaluate(()=>{D.freeze();const g=D.game;g.freeze=0;
   g.input.s=g.drill.side;
   for(let i=0;i<630&&!g.ended;i++)g.step();});
 await page.evaluate(loseDuel);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('akRush.challenges.v1')).reviewResults.length),1);
 await key('b');await page.evaluate(()=>{
  const g=D.game;g.freeze=0;
  if(!g.retrying)throw Error('B did not start');
  const p=g.player,d=g.drill,side=d.side;g.rng=()=>0;
  // Shoot a reproducible row of targets using game collision and hitboxes.
  // Cool down their rifles so only the route and scoring are under test.
  for(const [i,b] of g.bots.entries()){
    Object.assign(b,{x:side*(4.43+i*1.13),z:2.5,cool:90,stance:'stand',strafe:null,lowHold:false,duck:0});
  }
  let stop=0;
  for(let j=0;j<18000&&!g.ended;j++){
    const input=g.input;input.s=input.f=0;
    if(d.left){
      if(Math.abs(p.x)<5.7&&!stop){p.yaw=0;input.s=side}
      else if(!stop&&Math.abs(p.vx)>25){input.s=-side}
      else{
        stop=1;
        const b=g.bots.filter(b=>b.hp>0).at(-1);
        p.yaw=Math.atan2(b.x-p.x,p.z-b.z);p.pitch=0;
        if(p.idle>.52&&p.cool<=0&&Math.abs(p.vx)<1){g.triggerDown();input.shoot=false}
      }
    }else{
      const dx=d.exit.x-p.x,dz=d.exit.z-p.z;
      if(Math.abs(dx)>Math.abs(dz)){p.yaw=0;input.s=Math.sign(dx)}
      else{p.yaw=dz<0?0:Math.PI;input.f=1}
    }
    g.step();
  }
  if(!g.win||g.stats.kills!==g.count)throw Error('B incomplete '+JSON.stringify([g.stats.kills,g.clock,p.x,p.z,p.hp]));
  D.ui.render();D.paint();D.thaw();
 });
 await page.waitForSelector('#analysis');assert.match(await page.innerText('#plotKey'),/双轨复盘/);await page.waitForTimeout(260);await shot('coachGhost');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('akRush.challenges.v1')).reviewResults.length),1);
 await menu();await open();assert.match(await page.innerText('#variantHint'),/复测通过 0\/1/);
 await click('coachAboutBtn');assert(await page.isVisible('#coachAbout'));await click('coachAboutBtn');
 await page.click('#abilityDetails summary');assert.equal(await page.locator('#radarStats div').count(),6);
 for(const w of [1440,1024,854,720,560,390]){
   await page.setViewportSize({width:w,height:w<600?800:650});
   await page.click('#coachSpan [data-days="30"]');
   assert(await page.evaluate(()=>[...document.querySelectorAll('#coachHub article,.coachGrid,#coachSlots,#radarStats,.coachExtra')].every(e=>e.scrollWidth<=e.clientWidth+1)),w+' horizontal overflow');
 }
 await key('Escape');assert(!await page.isVisible('#coachHub'));
 assert.deepEqual(errors,[]);console.log('PASS coach UI, time selector, persisted difficulty, seven-way mode, blind retest, B ghost, six screen sizes');
}finally{await browser.close()}
