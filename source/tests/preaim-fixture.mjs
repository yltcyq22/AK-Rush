// Place both actors in an unobstructed lane, then let the normal bot
// acquire, aim, fire, and deal damage. No calls to finish or forced HP.
export function loseDuel(g=globalThis.D.game){
  const p=g.player,b=g.bots.filter(q=>q.hp>0).at(-1),d=g.drill;
  // Isolate the last guard so replay cannot accidentally use slot zero.
  for(const other of g.bots)if(other!==b)other.ai.wake=Infinity;
  const x=6.35*d.side;
  Object.assign(p,{x,z:10*d.leg,yaw:d.leg===1?0:Math.PI,vx:0,vz:0});
  // This fixture relocates a stationary shooter away from the generated lane.
  Object.assign(b,{x,z:5*d.leg,yaw:d.leg===1?Math.PI:0,stance:"stand",strafe:null,lowHold:false,duck:0,vx:0,vz:0});
  g.aiRandom=()=>.25;g.botRandom=()=>0;
  g.input.s=g.input.f=0;g.input.shoot=g.input.jump=false;
  for(let j=0;j<12000&&!g.ended;j++)g.step();
  if(!g.death||!g.ended||g.player.hp||!g.stats.taken)throw Error('expected death by an AK hit');
}
