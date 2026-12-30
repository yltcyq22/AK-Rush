// CS2 1.42.0.1. Values read from scripts/weapons.vdata_c and
// scripts/surfaceproperties_game.txt. The surface-loss equation is an
// approximation of Source's normal-material model, not Valve's CS2 code.
import {U} from './arena.js';

export const ballistics={
  ak:    {base:36, power:2,   range:8192, falloff:.98, armor:1.55,  head:4},
  // Sidearm practice uses a vest and no helmet, including after a penetration.
  usp:   {base:35, power:1,   range:4096, falloff:.91, armor:1.01, head:4, bareHead:true},
  deagle:{base:53, power:2,   range:4096, falloff:.85, armor:1.864, head:3.9},
  awp:   {base:115,power:2.5, range:8192, falloff:.99, armor:1.95,  head:4}
};
const resistance={concrete:.5,metal:.4,flesh:.9};
export const MAX_PASSES=4;
export function downrange(weapon,raw,metres){
  return raw*Math.pow(weapon.falloff,metres/(500*U));
}
export function through(weapon,raw,metres,entry,exit=entry){
  const material=(resistance[entry]+resistance[exit])/2;
  const depth=metres/U;
  if(material<.1||weapon.power<=0)return 0;
  // Deduct the impact loss and thickness term from the bullet's current
  // unscaled damage. Neither headshots nor armour change penetration.
  const loss=.16*raw+(11.25/weapon.power+depth*depth/24)/material;
  const remaining=raw-loss;
  return remaining>=1?remaining:0;
}
export function armoredHit(weapon,raw,zone){
  const part=zone==='head'?weapon.head:zone==='gut'?1.25:zone==='leg'?.75:1;
  const armor=zone==='leg'||(zone==='head'&&weapon.bareHead)?1:weapon.armor*.5;
  return Math.max(1,Math.floor(raw*part*armor));
}
