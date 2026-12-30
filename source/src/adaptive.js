// Only the menu evaluates the network. During play this state is plain JSON,
// shared by WebGL and the native JavaScriptCore runtime.
const combat=id=>!['staticBall','brakeBall','placement'].includes(id);
export function attachCoach(g,options){
  if(!g.plan||!options)return;
  const c=g.plan.coach={dynamic:!!options.dynamic,levels:options.levels||{},base:g.level,count:0,wins:0};
  startBlock(g,c);
}
function startBlock(g,c){
  const id=g.plan.slots[g.plan.i][0];
  const level=c.dynamic&&combat(id)?c.levels[id]:null;
  c.current=c.next=[0,1,2].includes(level)?level:c.base;
  g.level=c.current;c.repeat=false;c.count=c.wins=0;
}
export function prepareCoach(g,repeat,previous){
  const plan=g.plan,c=plan?.coach;
  if(!c)return;
  if(previous!==plan.i){startBlock(g,c);return}
  c.repeat=repeat===true;
  if(c.repeat)return;
  g.level=c.current=c.next;
}
export function observeBlock(g,m){
  const plan=g.plan,c=plan?.coach;
  if(!c||m.empty||g.retrying)return;
  if(c.repeat)return;
  const [id]=plan.slots[plan.i];
  if(c.dynamic&&combat(id)&&g.level===c.next){
    c.wins+=m.wins||0;
    if(++c.count===8){
      c.next=Math.max(0,Math.min(2,c.current+(c.wins>=7?1:c.wins<=5?-1:0)));
      c.wins=c.count=0;
      c.levels[id]=c.next;
    }
  }
  // React at a boundary, never interrupt the current block. Keep all
  // advertised drills, shifting at most a minute from the final assessment
  // to the first drill when the player is struggling with the first.
  if(!plan.left&&!plan.i&&!c.adjusted&&plan.slots.length===3){
    const r=plan.results[0];
    if(r.total>=8&&r.hit/r.total<.5&&plan.slots[2][1]>=3){
      plan.slots[0][1]++;plan.slots[2][1]--;plan.left=60000;c.adjusted=true;
    }
  }
}
