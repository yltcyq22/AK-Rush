// 4:3 camera image mapped to a 16:9 rectangle. Draw at final resolution
// with a non-square projection, without a second render or a texture blit.
// Preserve the entire 16:9 composition when a window changes shape.
// Extra space on a taller or wider screen reveals more of the scene.
export const SOURCE=4/3, TARGET=16/9, STRETCH=TARGET/SOURCE;
export function horizontalScale(mode){return mode===0?1:STRETCH}
export function frameScale(aspect,mode){return mode===0?1:Math.min(1,aspect/TARGET)}
export function setViewport(game,aspect,mode){
  if(game.aspect===aspect&&game.viewMode===mode)return;
  game.aspect=aspect;game.viewMode=mode;
  game.halfHeight=.75/frameScale(aspect,mode);
  game.halfWidth=game.halfHeight*aspect/horizontalScale(mode);
}
export function aimScale(width,height,mode){
  return height*frameScale(width/height,mode)/1.5;
}

// Reticle arms use final screen coordinates. Apply the projection to
// their common centre only. Unlinking remembers gap and stroke weight.
export function crossShape(p){
  const linked=p.linkCross!==false;
  const x=p.cross,y=linked?x:(p.crossY??x);
  const base=linked?x:(p.crossBase??x);
  return {x,y,gap:Math.round(base*.5),weight:base<3.5?1:2};
}
