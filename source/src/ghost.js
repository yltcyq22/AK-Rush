import {cover,clamp} from './arena.js';

// Reuse the AI's actual visibility decision. The recorder does no extra
// ray tests and never touches the deterministic position or RNG snapshots.
// Duel deaths resume ~2 s earlier, so only retain the last 2.2 seconds.
// A preaim B starts from the beginning of one leg, including on the return.
const horizon=2200,limit=60000;
const pos=(p,t)=>({x:p.x,z:p.z,t});
const ms=time=>Math.round(time*1000);
class Track{
  constructor(g){
    this.recent=!g.practice&&!g.retrying;
    this.begin=ms(g.clock);
    this.counts=new Uint8Array(this.recent?horizon:limit);
    this.path=[];this.events=[];this.next=this.begin;this.period=20;
    this.first=null;this.lines=0;
  }
  tick(g){
    const t=ms(g.clock),p=g.player;
    if(t>=this.next){
      const q=this.path;
      if(q.length>=1024){
        // Retain the entire approach even if a player takes a long break.
        this.path=q.filter((_,i)=>!(i%2));this.period*=2;
      }
      this.path.push(pos(p,t));this.next=t+this.period;
      if(this.recent&&this.path.length>144){
        this.path.splice(0,30);
        this.events=this.events.filter(e=>e.t>=t-horizon);
      }
    }
    if(this.recent)this.counts[t%horizon]=this.lines;
    else{
      if(this.lines&&this.first==null)this.first=pos(p,t);
      if(this.first&&t-this.first.t<limit)this.counts[t-this.first.t]=this.lines;
    }
    this.lines=0;
  }
  mark(key,p,at){
    if(this.recent||!this[key]){
      const event={...pos(p,ms(at)),key};
      if(this.recent)this.events.push(event);else this[key]=event;
    }
  }
  close(g){
    const end=ms(g.clock);
    const start=this.recent?ms(g.checkpoint.clock):this.begin;
    const route=this.path.filter(q=>q.t>=start);
    if(this.recent){
      route.unshift(pos(g.checkpoint.player,start));
      for(const e of this.events)if(e.t>start)this[e.key]??=e;
      for(let t=start;t<end;t++)if(this.counts[t%horizon]){
        this.first=route.find(p=>p.t>=t);
        this.first=pos(this.first||g.player,t);break;
      }
    }
    route.push(pos(g.player,end));
    // A bounded, per-millisecond overlap mask lets a successful long run
    // be compared to a short failed run over exactly the same time span.
    const zero=this.first?.t??start;
    const both=new Uint8Array(clamp(end-zero,0,limit));
    for(let i=0;i<both.length;i++)both[i]=+(this.counts[this.recent?(zero+i)%horizon:i]>=2);
    return {route,first:this.first,shot:this.shot,stop:this.stop,both,zero};
  }
}
export function resetGhost(g,original=null){
  g.ghost=g.ghostPage=null;g.ghostOrigin=original;
  g.tracePath=(!g.practice&&!g.flashMode&&!g.ballMode&&!g.duelType||g.practice===2)?new Track(g):null;
}
export function finishGhost(g){
  const trace=g.tracePath;
  if(!trace)return;
  g.tracePath=null;
  if(!g.retrying){
    if(!g.death||(!g.checkpoint&&g.practice!==2))return;
    const old=trace.close(g);
    // A further B always compares with the same original loss.
    if(g.practice===2)g.ghostOrigin=old;
    else g.checkpoint.ghost=old;
  }else if(g.win&&g.ghostOrigin){
    g.ghost=compareRoutes(g.ghostOrigin,trace.close(g));
    g.ghostPage=true;
  }
}
const red=0xff7379,blue=0x55acff,gold=0xffc34e,mint=0x69ebc4,white=0xf4f8fc;
export const ghostColors=[white,0xb7cde5,0xb7cde5,red,blue,mint,gold,0xb7cde5];
function compareRoutes(a,b){
  const aligned=!!(a.first&&b.first);
  const duration=Math.min(a.both.length,b.both.length);
  const count=v=>v.both.subarray(0,duration).reduce((n,x)=>n+x,0);
  const event=(v,k)=>v[k]?v[k].t-v.zero:'—';
  const pair=k=>event(a,k)+' → '+event(b,k);
  const rows=['双轨复盘',aligned?'首次暴露对齐 · ms':'未同时暴露',aligned?'对比前 '+duration+' ms':'各自首段 · ms',
    '阵亡  双线 '+count(a),'重练  双线 '+count(b),
    '急停  '+pair('stop'),'首枪  '+pair('shot'),'白点 · 首次暴露'];
  // Project at most 200 segments per attempt. Precompute this once for
  // both HTML and the native Metal HUD, which has a fixed vertex budget.
  const all=a.route.concat(b.route);
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const p of all){
    x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z);
  }
  const extent=Math.max(5,x1-x0,z1-z0)*1.22;
  const item=(q,color)=>{
    const stride=Math.ceil(q.route.length/200),path=q.route.filter((_,i)=>i%stride===0);
    if(path.at(-1)!==q.route.at(-1))path.push(q.route.at(-1));
    return {path,color,first:q.first,shot:q.shot,stop:q.stop};
  };
  const delta=count(b)-count(a);
  const feedback=aligned&&duration?(delta?'双线暴露'+(delta<0?'减少 ':'增加 ')+Math.abs(delta)+' ms'+(delta>0?' · 下次贴箱边分段拉出':''):'双线暴露时间相同'):'白点标记首次暴露';
  return {ghost:true,rows,feedback,cx:(x0+x1)/2,cz:(z0+z1)/2,extent,items:[item(a,red),item(b,blue)]};
}
export function plotGhost(r,size,line,point){
  const x=v=>size*(.5+(v-r.cx)/r.extent),z=v=>size*(.5+(v-r.cz)/r.extent);
  // Clip the projected obstacles to the chart in native mode as well.
  for(const box of cover){
    const corners=box.corners||[[box.x0,box.z0],[box.x1,box.z0],[box.x1,box.z1],[box.x0,box.z1]];
    for(let i=0;i<4;i++){
      const [u,v]=corners[i],[j,k]=corners[(i+1)%4];
      const a=x(u),b=z(v),dx=x(j)-a,dy=z(k)-b;
      let lo=0,hi=1;
      for(const [d,p] of [[dx,a],[dy,b]]){
        if(!d){if(p<0||p>size)hi=-1;continue}
        const m=-p/d,n=(size-p)/d;
        lo=Math.max(lo,Math.min(m,n));hi=Math.min(hi,Math.max(m,n));
      }
      if(hi>lo)line(a+lo*dx,b+lo*dy,a+hi*dx,b+hi*dy,1.5,0x526982);
    }
  }
  for(const {path,color} of r.items){
    let p=path[0];
    for(const q of path){
      if(q.x!==p.x||q.z!==p.z)line(x(p.x),z(p.z),x(q.x),z(q.z),color===red?5:2.5,color);
      p=q;
    }
    point(x(p.x),z(p.z),color===red?10:6,color);
  }
  for(const a of r.items)for(const [e,c,w] of [[a.first,white,10],[a.stop,mint,7],[a.shot,gold,4]])if(e){
    point(x(e.x),z(e.z),w+2,a.color);point(x(e.x),z(e.z),w,c);
  }
}
