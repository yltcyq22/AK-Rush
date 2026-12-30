import {createModel} from './table.js';

const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
// Step response of an underdamped spring, initial displacement 1.
function spring(t,w,z){
  const a=w*Math.sqrt(1-z*z);
  return Math.exp(-w*z*t)*(Math.cos(a*t)+w*z/a*Math.sin(a*t));
}
function curves(){
  const frames=(fn,n=42)=>Array.from({length:n+1},(_,i)=>fn(i/n,i===n));
  // Reuse one set of samples, including on systems lacking CSS linear().
  const press=frames((u,last)=>{
    const k=last?0:spring(u*.69,16,.60);
    return {transform:'scale('+(1-.049*k)+','+(1-.084*k)+')'};
  });
  const touch=frames((u,last)=>{
    const x=last?0:spring(u*.84,17,.42),y=last?0:spring(u*.84,12,.34);
    return {transform:'scale('+(1+.016*x)+','+(1-.024*y)+')'};
  });
  const slide=frames((u,last)=>last?1:1-spring(u*.56,17,.72));
  return {press,touch,slide};
}
function bindSegments(slide){
  const bars=[...document.querySelectorAll('#drills,.switch,#ranges,#angles')];
  for(const group of bars){
    const btns=[...group.children];
    // The rail is inside the first button's visual layer in CSS. No extra
    // button or index in the keyboard navigation or game selection loops.
    group.classList.add('segmented');
    if(group.id==='practiceKinds')continue; // the grid uses per-button highlights
    group.style.setProperty('--n',btns.length);
    let active=-1,animation;
    const sync=()=>{
      const n=btns.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      if(n<0||n===active)return;
      const prev=active;active=n;const destination=n*100;
      let from=prev*100,stretch=1;
      // On rapid taps continue from the in-flight lens, not the last endpoint.
      if(animation?.playState==='running'&&puck.offsetWidth&&!reduced.matches){
        const matrix=new DOMMatrixReadOnly(getComputedStyle(puck).transform);
        from=100*matrix.m41/puck.offsetWidth;stretch=matrix.m11;
      }
      animation?.cancel();group.style.setProperty('--idx',n);
      if(reduced.matches||prev<0||!group.offsetWidth)return;
      animation=puck.animate(slide.map(k=>({
        transform:'translateX('+(from+(destination-from)*k)+'%) scale('+(1+(stretch-1)*(1-k)+Math.sin(Math.PI*Math.min(k,1))*.085)+',1)'
      })),{duration:560,easing:'linear'});
    };
    // The marker is nested under button zero, not an additional choice.
    const puck=document.createElement('i');puck.className='puck';puck.setAttribute('aria-hidden','true');
    btns[0].append(puck);
    group.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();
      const available=btns.filter(b=>!b.disabled&&!b.hidden);
      const i=available.indexOf(e.target);
      const dest=e.key==='Home'?0:e.key==='End'?available.length-1:(i+(e.key==='ArrowRight'?1:-1)+available.length)%available.length;
      available[dest].focus({preventScroll:true});available[dest].click();
    });
    new MutationObserver(sync).observe(group,{attributes:true,attributeFilter:['aria-pressed'],subtree:true});
    sync();
  }
}
function bindPress({press,touch}){
  for(const el of document.querySelectorAll('#start, nav button, #dismiss,#apply,#closeLog,#resetFind,#variant')){
    let action=null;
    const play=(frames,ms)=>{
      if(reduced.matches||el.disabled)return;
      action?.cancel();action=el.animate(frames,{duration:ms,easing:'linear'});
    };
    el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!e.buttons)play(touch,840)});
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      action?.cancel();el.setPointerCapture(e.pointerId);el.classList.add('pushed');
    });
    el.addEventListener('lostpointercapture',()=>{el.classList.remove('pushed');if(el.offsetWidth)play(press,690)});
  }
}
function bindSearch(){
  const find=$('findSetting'),clear=$('resetFind'),body=document.querySelector('.settingsScroll');
  const labels=['训练','鼠标与输入','反馈','武器与声音','显示','准星','其他','操作说明'];
  const ids=['prep','sensitivity','frameGraph','scopeOptions','viewMode','colors','coach',null];
  const sets=ids.map((id,i)=>{
    const first=id?$(id).closest('.settingsScroll > *'):body.querySelector('.instruction');
    const el=document.createElement('h3');el.textContent=labels[i];first.before(el);
    return el;
  });
  const rows=Array.from(body.children).filter(el=>el.id!=='noMatch');
  const normalize=v=>v.trim().toLowerCase().replace(/\s+/g,'');
  // Include common in-game names for controls labelled in Chinese.
  const aliases={rawInput:'raw input',fps:'fps',frameGraph:'fps 1% low gpu',msaa:'msaa',viewMode:'4:3 16:9',weaponData:'武器 枪械 参数 cs2 沙鹰 usp-s usp ak awp 头盔 护甲 散布 后坐力 弹药',colors:'crosshair',sensitivity:'sens',dimFlash:'背闪',leanMode:'帧率 fps'};
  function matches(el,q){
    if(normalize(el.textContent).includes(q))return true;
    return [...el.querySelectorAll('[id]')].some(control=>normalize(control.id+' '+(aliases[control.id]||'')).includes(q));
  }
  function update(){
    const q=normalize(find.value);
    clear.hidden=!q;
    let group,matched=0,section=false;
    for(const row of rows){
      if(sets.includes(row)){group=row;row.hidden=true;section=!!q&&normalize(row.textContent).includes(q);continue}
      let hide=false;
      if(row.classList.contains('toggleRows')){
        for(const label of row.children)label.classList.toggle('filtered',!!q&&!section&&!matches(label,q));
        hide=!row.querySelector('label:not(.filtered)');
      }else hide=!!q&&!section&&!matches(row,q);
      row.classList.toggle('filtered',hide);
      if(!hide&&!row.hidden){if(group)group.hidden=false;matched++}
    }
    $('noMatch').hidden=!!matched;body.scrollTop=0;
  }
  find.addEventListener('input',update);
  clear.onclick=()=>{find.value='';update();find.focus()};
  return ()=>{if(find.value){find.value='';update()}};
}
export function initFront(){
  const model=createModel(),motion=curves();
  bindSegments(motion.slide);bindPress(motion);
  const findReset=bindSearch(),ranges=[...document.querySelectorAll('#prefs input[type=range]')];
  const fill=r=>r.style.setProperty('--pct',((r.valueAsNumber-Number(r.min))/(r.max-r.min))*100+'%');
  for(const r of ranges)r.addEventListener('input',()=>fill(r));
  let prev='';
  return {
    findReset,show:b=>model.show(b),
    update(g,p){
      for(const r of ranges)fill(r);
      model.set(p);
      const next=p.ballMode?'balls':p.flashMode?'flash':p.practice?'solo':'duel';
      $('front').dataset.view=next;
      $('variant').setAttribute('aria-label',p.flashMode?'进阶背闪':'急停连射');
      const key=next+'/'+p.practice+'/'+p.flashSide;
      if(key!==prev&&prev&&!reduced.matches&&!$('front').hidden){
        for(const id of ['briefing','ballOpts','placementOpts','practiceOpts','drillOpts','opponents']){
          const el=$(id);if(el.hidden)continue;
          el.animate([{opacity:.44,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:225,easing:'cubic-bezier(.2,.72,.28,1)'});
        }
      }
      prev=key;
    }
  };
}
