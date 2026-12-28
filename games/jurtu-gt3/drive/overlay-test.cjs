const assert=require('assert'),{proximity,radarLayout}=require('./awareness');
for(let h of [0,1.34,Math.PI,4.89]){
 const player={x:45,y:54,h};
 function car(r,f){return {x:player.x+r*Math.cos(h)+f*Math.sin(h),y:player.y-r*Math.sin(h)+f*Math.cos(h)}}
 for(let side of [1,-1]){
  const a=proximity(player,car(side*3,-9)),b=proximity(player,car(side*3,0)),c=proximity(player,car(side*3,7));
  assert(a.forward<0&&b.alongside&&c.forward>0);
  for(let i of [a,b,c])assert(Math.sign(i.bearing)===side);
  assert(!proximity(player,car(side*3,20)))
 }
 for(let cam=0;cam<3;cam++){
  const list=radarLayout(player,[car(-3,0),car(3,0),car(0,-8),car(.2,-14)],1366,768,cam);
  assert.equal(list.length,4);
  for(const a of list)for(const b of list)if(a!==b)assert(Math.hypot(a.x-b.x,a.y-b.y)>a.unit*2)
 }
}
console.log('Left, right, behind, ahead and clearance checks passed in all three camera layouts.')
