import {vec3,mat4} from 'gl-matrix';
import {pose,guns} from './physics.js';
import {clamp} from './arena.js';

// Four player slots, sixteen incoming. Reuse across shots. The ribbon has
// a pointed tail and a hot tip, sharing the arena depth buffer.
export const TRAILS=20;
const start=vec3.create(),end=vec3.create(),muzzle=vec3.create(),view=mat4.create();

export function streakMesh(i,quad){
  const self=i<4,colors=self?[0xf79533,0xffc862,0xfff4c1]:[0xe25a36,0xff8a51,0xffdfad];
  const ys=[0,.33,.80,1],r=[.025,.49,.93,.76];
  for(let j=0;j<3;j++){
    const a=ys[j],b=ys[j+1];
    quad([-r[j],a,0],[r[j],a,0],[r[j+1],b,0],[-r[j+1],b,0],colors[j]);
  }
}
export class Trails{
  constructor(){
    this.pool=Array.from({length:TRAILS},()=>({from:vec3.create(),to:vec3.create(),age:-1}));
    this.clear();
  }
  clear(){this.own=this.other=0;for(const t of this.pool)t.age=-1}
  enqueue(p,hit,ray,scene,weapon,left){
    const own=p.id===0;
    const tr=this.pool[own?this.own++%4:4+this.other++%(TRAILS-4)];
    const {from,to}=tr;
    const d=hit.t;
    vec3.set(to,hit.x,hit.y,hit.z);
    if(own){
      const tip=guns[p.weapon].tip;
      // The viewmodel uses a narrower lens. Convert its muzzle pixel to
      // world coordinates once, at firing time, not every time the eye moves.
      if(weapon[15]>0&&scene.projection[0]){
        vec3.transformMat4(muzzle,tip,weapon);
        muzzle[0]/=scene.projection[0];muzzle[1]/=scene.projection[5];
      }else{muzzle[0]=left?-.15:.15;muzzle[1]=-.26}
      muzzle[2]=-1;
      vec3.scale(muzzle,muzzle,Math.min(.64,d*.42));
      mat4.fromYRotation(view,-p.yaw-p.camX);
      mat4.rotateX(view,view,p.pitch+p.camY-p.hurt*.003);
      vec3.transformMat4(from,muzzle,view);
      from[0]+=ray.x;from[1]+=ray.y;from[2]+=ray.z;
    }else{
      const gun=pose(p).gun;
      const theta=p.pitch+.072*p.kick,cs=Math.cos(p.yaw),sn=Math.sin(p.yaw);
      const x=gun[0]+.048,z=gun[2]-.606*Math.cos(theta);
      vec3.set(from,p.x+x*cs-z*sn,p.y+gun[1]+.012+.606*Math.sin(theta),p.z+x*sn+z*cs);
      if(hit.target?.id===0){
        // The near plane runs through the player. End just before it.
        vec3.lerp(to,from,to,Math.max(.24,1-.62/Math.max(.1,d)));
      }
    }
    tr.age=0;tr.duration=clamp(.037+d*.0014,.04,.089);
  }
  paint(m,first,world,aspect,dt){
    for(let i=0;i<TRAILS;i++){
      const tr=this.pool[i];if(tr.age<0)continue;
      const out=m[first+i],own=i<4;
      const u=(tr.age+.007)/tr.duration;
      tr.age+=dt;
      if(u>1.55){out.fill(0);tr.age=-1;continue}
      const a=tr.from,b=tr.to;
      const aw=world[3]*a[0]+world[7]*a[1]+world[11]*a[2]+world[15];
      const bw=world[3]*b[0]+world[7]*b[1]+world[11]*b[2]+world[15];
      if(aw<.05&&bw<.05){out.fill(0);continue}
      if(aw<.05)vec3.lerp(start,a,b,(.05-aw)/(bw-aw));else vec3.copy(start,a);
      if(bw<.05)vec3.lerp(end,b,a,(.05-bw)/(aw-bw));else vec3.copy(end,b);
      vec3.transformMat4(start,start,world);vec3.transformMat4(end,end,world);
      const dx=end[0]-start[0],dy=end[1]-start[1],dz=end[2]-start[2];
      const len=Math.hypot(dx*aspect,dy);
      if(len<.0003){out.fill(0);continue}
      const head=Math.min(1,u*1.12),tail=Math.max(0,(u-.50)/1.05);
      const width=(own?.00265:.0019)*clamp((1.55-u)*1.39,0,1);
      // Interpolate in projected space for a readable, constant-width
      // tracer even when the far end of the shot is thirty metres away.
      out.fill(0);
      out[0]=-dy*width/(len*aspect);out[1]=dx*aspect*width/len;
      out[4]=dx*(head-tail);out[5]=dy*(head-tail);out[6]=dz*(head-tail);
      out[12]=start[0]+dx*tail;out[13]=start[1]+dy*tail;out[14]=start[2]+dz*tail-.000005;out[15]=1;
    }
  }
}
