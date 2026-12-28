import {visit} from './visit.mjs';
import assert from 'node:assert/strict';
const {browser,page,shot}=await visit(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function check(name,opponent=false){
  await page.evaluate(()=>{D.display.render(D.game,D.mode,.016,1,D.prefs);D.ui.render();D.paint()});
  await page.waitForTimeout(230);
  await shot(name);
  if(name!=='teams1171'){
    // Read actual map pins, independently of the virtual camera.
    const pins=await page.evaluate(()=>{
      const ctx=document.querySelector('#guideOverlay').getContext('2d');
      const k=Math.min(innerHeight/200,innerWidth/310,5),t=D.game.tape;
      return [0,t.enemy].map(id=>{
        const p=t.people[id];
        return Array.from(ctx.getImageData((18+p.x)*k,innerHeight*.42+p.z*k,1,1).data.slice(0,3));
      });
    });
    assert.deepEqual(pins,[[68,159,255],[255,83,87]]);
  }
  for(const lean of [false,true]){
    const samples=await page.evaluate(leanMode=>{
      const d=D.display,gl=d.gl,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      d.render(D.game,'locked',.016,1,{...D.prefs,leanMode});
      const region=(x,y,dx,dy)=>{
        const W=Math.floor(w*dx),H=Math.floor(h*dy),px=new Uint8Array(W*H*4);
        gl.readPixels(Math.floor(w*x),Math.floor(h*y),W,H,gl.RGBA,gl.UNSIGNED_BYTE,px);
        let blue=0,red=0;
        for(let i=0;i<px.length;i+=4){
          const r=px[i],g=px[i+1],b=px[i+2];
          if(r>75&&r>g*2.4&&r>b*2)red++;
          if(b>75&&b>g*1.4&&b>r*2)blue++;
        }
        return {blue,red};
      };
      return {body:region(.465,.31,.07,.25),arm:region(.55,0,.45,.25)};
    },lean);
    console.log(name,lean,samples);
    const {body,arm}=samples,near=opponent?'red':'blue',far=opponent?'blue':'red';
    assert(body[far]>120&&body[far]>body[near]*3);
    assert(arm[near]>120&&arm[near]>arm[far]*3);
  }
}
try{
  await page.waitForFunction(()=>window.D?.t>=4);
  await page.click('#start');await page.waitForFunction(()=>D.owned());
  await page.evaluate(()=>{
    D.freeze();const g=D.game;g.freeze=0;g.think=()=>{};
    const b=g.bots.at(-1),p=g.player;
    Object.assign(p,{x:6,z:5,yaw:0,pitch:0,draw:0});
    Object.assign(b,{x:6,z:0,yaw:Math.PI,pitch:0});
    for(const other of g.bots)other.hidden=other!==b;
    b.ai.firstSeen=g.clock;g.observe(b);
    for(let i=0;i<1200;i++){g.observe(b);b.ai.seen=g.clock;g.step()}
  });
  await check('teams1171');
  await page.evaluate(()=>{
    const g=D.game;g.player.hp=1;g.botRandom=()=>0;g.shoot(g.bots.at(-1));D.ui.render();D.paint();
  });
  await page.keyboard.press('k');
  await page.evaluate(()=>{D.game.tape.seek(.45)});
  await check('enemy1171',true);
  assert.match(await page.innerText('#replayView'),/对手视角/);
  await page.keyboard.press('j');
  await check('self1171');
  assert.match(await page.innerText('#replayView'),/我的视角/);
  assert.deepEqual(errors,[]);
  console.log('PASS team colours in live game and both replay views, normal and lean');
}finally{await browser.close()}
