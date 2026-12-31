// Mesh sections follow the metacarpals, wrist and finger joints in steering-wheel space.
function makeDriver(){
 const black=0x141720,leather=0x272a35,slate=0x434953,ivory=0xe1e2dc,red=0xed3825;
 const fabric=canvas(128,128);
 fabric.fillStyle='#ccc';fabric.fillRect(0,0,128,128);
 for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){
  fabric.fillStyle=(x+y)%8?'#fafafa':'#838383';fabric.fillRect(x,y,3,2)
 }
 const weave=texture(fabric);weave.wrapS=weave.wrapT=T.RepeatWrapping;weave.repeat.set(6,2);weave.anisotropy=4;
 const textile=new T.MeshStandardMaterial({vertexColors:true,map:weave,roughness:.82,side:T.DoubleSide});
 const logo=canvas(512,144);logo.fillStyle='#0d0e14';logo.fillRect(0,0,512,144);logo.font='italic 1000 102px Arial';logo.fillStyle='#f7f6ef';logo.textAlign='center';logo.fillText('JURTU',256,109);
 const patch=new T.MeshBasicMaterial({map:texture(logo),side:T.DoubleSide});
 const hands=[];
 for(const side of [-1,1]){
  const glove=pivot(groups.steer,side*.151,.004,0);
  const pos=[],uv=[],colors=[],idx=[];
  function surface(rows,col){
   const offset=pos.length/3,n=rows[0].length;
   rows.forEach((row,r)=>row.forEach((p,i)=>{
    const color=new T.Color(typeof col==='function'?col(r,i):col);
    pos.push(side*p.x,p.y,p.z);colors.push(color.r,color.g,color.b);uv.push(i/(n-1),r/(rows.length-1));
    if(!r||!i)return;
    let k=offset+r*n+i;
    idx.push(k-n-1,k-1,k,k-n-1,k,k-n)
   }))
  }
  function sew(points,radius,col){
   const geo=new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(6,points.length*2),radius,5,false);
   const p=geo.attributes.position;
   surface(Array.from({length:p.count/6},(_,i)=>Array.from({length:6},(_,j)=>V().fromBufferAttribute(p,6*i+j))),col)
  }
  // Rounded, tapered fingers curl around the outer and forward faces of the rim.
  function digit(path,size,thumb=false){
   const curve=new T.CatmullRomCurve3(path.map(p=>V(...p))),rings=[],seam=[];
   let axis=thumb?V(0,0,1):V(0,1,0);
   for(let i=0;i<=24;i++){
    const t=i/24,center=curve.getPointAt(t),dir=curve.getTangentAt(t);
    const u=V().crossVectors(dir,axis).normalize(),v=V().crossVectors(u,dir).normalize();axis=v;
    const r=size*(1-.22*t)*(1-.08*Math.cos(6*Math.PI*t))*Math.sqrt(Math.min(1,(1-t)*11+.002));
    const pt=a=>center.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*1.06*Math.sin(a));
    rings.push(Array.from({length:15},(_,k)=>pt(k*Math.PI/7)));seam.push(pt(.94))
   }
   surface(rings,(i,k)=>i<5?leather:i===5||i===6?red:i<15&&k<8?ivory:i>17?black:slate);
   sew(seam,.00078,black)
  }
  for(let k=0;k<4;k++){
   const y=.039-k*.024,dx=k===3?-.006:0;
   digit([[.011,y,.037],[.031+dx,y,.023],[.036+dx,y,-.003],[.023+dx,y,-.028],[-.004,y,-.032],[-.027,y,-.015],[-.026,y,.003]],.0127-k*.00049)
  }
  // The thumb crosses the inside of the rim at the top of the spoke.
  digit([[-.008,-.012,.057],[-.027,.004,.044],[-.039,.023,.032],[-.04,.04,.014],[-.029,.047,-.004],[-.018,.046,-.01]],.0175,true);
  // Palm and gauntlet with knuckle pads, piping and stitched panels.
  const sections=[
   [.003,.006,.013,.029,.008],[.009,.005,.032,.052,.019],[.004,.003,.039,.055,.032],
   [.002,-.006,.039,.051,.046],[.006,-.017,.037,.047,.059],[.012,-.033,.034,.042,.073],
   [.017,-.045,.032,.038,.085],[.018,-.049,.038,.044,.089],[.021,-.054,.039,.045,.095],
   [.024,-.063,.04,.046,.108],[.027,-.077,.045,.047,.128],[.029,-.083,.046,.048,.137]];
  const ring=(s,a,lift=0)=>{
   const [x,y,w,h,z]=sections[s],cx=Math.cos(a),cy=Math.sin(a);
   return V(x+(w+lift)*Math.sign(cx)*Math.abs(cx)**.78,y+(h+lift)*Math.sign(cy)*Math.abs(cy)**.8,z+Math.sin(a)*.006)
  };
  surface(sections.map((s,i)=>Array.from({length:33},(_,k)=>ring(i,k*Math.PI/16))),(r,i)=>r===7||r===10?red:r>6?black:i<4||i>28?ivory:i<8?leather:black);
  for(const a of [.57,1.05,2.12,2.68]){
   sew([1,2,3,4,5,6].map(i=>ring(i,a,.0012)),.0011,slate);
   for(let k=2;k<6;k++){
    const a1=ring(k,a,.002),a2=ring(k+1,a,.002);
    sew([a1,a1.clone().lerp(a2,.56),a1.clone().lerp(a2,.75)],.00053,ivory)
   }
  }
  for(const r of [6,7,8,10,11])sew(Array.from({length:17},(_,k)=>ring(r,k*Math.PI/8,.0008)),.001,r===7?ivory:leather);
  for(let k=0;k<3;k++){
   const a=.79+k*.29;
   sew([ring(2,a,.0022),ring(3,a+.09,.0024),ring(4,a+.19,.002)],.0029,k===1?red:slate)
  }
  // Reinforced metacarpal strips and four padded knuckles, tapering toward the wrist.
  for(let finger=0;finger<4;finger++){
   const a=.68+finger*.462;
   const pad=[];
   for(let i=0;i<=10;i++){
    const t=i/10,q=1+t*4.62,r=Math.floor(q),fade=Math.sin(t*Math.PI)**.46;
    const row=[];
    for(let k=0;k<=6;k++){
     const across=k/3-1,theta=a+across*.194*fade+t*(1.45-a)*.29;
     let rise=.0018+.0059*(1-t)*fade*(1-across*across);
     row.push(ring(r,theta,rise).lerp(ring(r+1,theta,rise),q-r))
    }
    pad.push(row)
   }
   surface(pad,(r,k)=>r===4?black:r<4?(finger%2?0xcececa:0xe5e6e1):k===0||k===6?slate:leather);
   sew(pad.map(row=>row[6]),.00072,0x949ca5)
  }
  for(let r of [4,5]){
   sew([.72,.97,1.28,1.75,2.2,2.44].map(a=>ring(r,a,.005)),.0016,r===4?red:ivory)
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(idx);geom.computeVertexNormals();
  glove.add(new T.Mesh(geom,textile));
  const badge=part3(glove,new T.PlaneGeometry(.055,.016),patch,side*.022,-.007,.116,1,1,1);
  badge.rotation.x=-.47;badge.rotation.z=side*.08;
  const sleeve=new T.Mesh(new T.CylinderGeometry(.041,.063,1,18,9),new T.MeshStandardMaterial({map:weave,color:0x242732,roughness:.96}));
  for(let i=0;i<sleeve.geometry.attributes.position.count;i++){
   const p=sleeve.geometry.attributes.position,f=1+.046*Math.sin(p.getY(i)*44+p.getX(i)*32);
   p.setXYZ(i,p.getX(i)*f,p.getY(i),p.getZ(i)*f)
  }
  cabin.add(sleeve);hands.push({glove,arm:sleeve,j:side})
 }
 return hands
}
function makeDash(){
 const carbon=canvas(128,128);
 for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){
  const n=((x+y)%16<8?38:24)+((x%8)?5:0);
  carbon.fillStyle='rgb('+n+','+(n+2)+','+(n+6)+')';carbon.fillRect(x,y,4,4)
 }
 const cloth=texture(carbon);cloth.wrapS=cloth.wrapT=T.RepeatWrapping;cloth.repeat.set(12,2);cloth.anisotropy=4;
 const laminate=new T.MeshStandardMaterial({map:cloth,metalness:.31,roughness:.43});
 const dash=pivot(cabin,-.341,.734,-.242);
 box3(dash,laminate,0,0,-.007,.382,.163,.037);
 box3(dash,0x06080c,0,0,.013,.355,.146,.01);
 box3(dash,laminate,0,.083,.001,.405,.012,.077);
 const screw=new T.MeshStandardMaterial({color:0x888b92,metalness:.73});
 for(const i of [-1,1])for(const j of [-1,1])ball3(dash,screw,i*.183,j*.061,.013,.008,.008,.005);
 bake(dash);
 screen.scale.set(1.245,1.18,1);screen.position.set(-.341,.734,-.222);
 const instruments=pivot(cabin,0,0,0);
 box3(instruments,laminate,.004,.592,-.1,.218,.022,.353);
 const panel=canvas(512,768);panel.fillStyle='#161a21';panel.fillRect(0,0,512,768);
 panel.font='bold 28px Arial';panel.textAlign='center';
 for(const j of [-1,1])for(let i=0;i<4;i++){
  const cx=256+124*j,cy=99+172*i;
  panel.strokeStyle=i===0?'#ff5433':'#c3cbcf';panel.lineWidth=5;panel.beginPath();panel.arc(cx,cy,52,0,6.28);panel.stroke();
  panel.fillStyle='#d4d6d9';panel.fillText((j<0?['FIRE','FAN','MAP','ABS']:['IGN','PIT','WIPER','TC'])[i],cx,cy-63)
 }
 const label=part3(instruments,new T.PlaneGeometry(.217,.352),new T.MeshBasicMaterial({map:texture(panel)}),.004,.604,-.1,1,1,1);
 label.rotation.x=-Math.PI/2;
 for(let j of [-1,1])for(let i=0;i<4;i++){
  const btn=part3(instruments,new T.CylinderGeometry(.015,.018,.018,12),i===0?0xc82622:0x15171c,j*.053+.004,.615,-.23+.079*i,1,1,1);
  box3(btn,0xececec,0,.009,0,.003,.002,.015)
 }
 bake(instruments);
 const dashRight=canvas(512,112),rightMap=texture(dashRight);
 const readout=part3(instruments,new T.PlaneGeometry(.47,.098),new T.MeshBasicMaterial({map:rightMap}),.218,.735,-.219,1,1,1);
 const center=pivot(groups.steer,0,0,0);
 box3(center,laminate,0,-.006,.024,.205,.086,.021);
 box3(center,0x171921,0,-.036,.028,.112,.071,.014);
 for(const j of [-1,1]){
  for(let k=0;k<3;k++)ball3(center,[0xff3429,0xffce35,0x54cadb][k],j*.084,.022-k*.024,.041,.018,.018,.012);
  part3(center,new T.TorusGeometry(.014,.003,8,22),j>0?0x4dbcff:0xf24635,j*.035,-.036,.039,1,1,1)
 }
 bake(center);
 let last='',stamp=0;
 return (rpm,gear,kph,down,now)=>{
  const key=[activeBody,gear,kph,Math.floor(rpm*28),Math.floor(car.fuel||0),Math.floor(down/5),car.limited].join('/');
  dash.visible=true;instruments.visible=center.visible=activeBody!=='gt3';
  if(key===last||now-stamp<32)return;
  stamp=now;last=key;
  const col=activeBody==='gt3'?'#c4ff56':activeBody==='vela'?'#ffc366':'#70dfff';
  const text=(str,x,y,size,c='#f8faff')=>{lcd.font='900 '+size+'px Arial';lcd.fillStyle=c;lcd.fillText(str,x,y)};
  lcd.fillStyle='#060a0f';lcd.fillRect(0,0,768,288);
  for(let i=0;i<28;i++){
   lcd.fillStyle=i/28<rpm?(i>22?'#ff3d34':i>17?'#ffb133':col):'#232934';
   lcd.fillRect(15+i*26.5,13,22,22)
  }
  lcd.fillStyle='#151c25';lcd.fillRect(274,51,180,222);
  lcd.textAlign='center';
  text(gear,364,238,199,car.limited?'#ff493c':col);
  text(kph,139,178,111);text('KM/H',139,218,28,col);
  text('JURTU  /  '+modelNames[activeBody].toUpperCase(),139,78,22,'#bbc4cf');
  text(car.limited?'LIMIT':Math.round(rpm*models[activeBody].redline)+' RPM',604,97,46);
  text((car.fuel||0).toFixed(1)+' L',604,163,48,col);
  text('FUEL',604,196,21,'#bdc7d0');
  text(down+' N   /   AERO',604,251,27);
  text('ABS '+$('absLevel').value+'     TC '+$('tcLevel').value,139,263,24,'#d5dce3');
  readout.visible=activeBody==='aero';
  if(readout.visible){
   const c=dashRight;c.fillStyle='#06121b';c.fillRect(0,0,512,112);c.textAlign='center';
   ['ENGINE','BRAKES','TYRE TEMP'].forEach((label,i)=>{
    const x=85+170*i;c.font='bold 18px Arial';c.fillStyle='#93b1c2';c.fillText(label,x,27);
    c.font='bold 40px Arial';c.fillStyle='#77eaff';c.fillText(Math.round([car.heat,car.brakeTemp,car.wheels[0].temp][i]||0)+'°C',x,77);
    c.fillRect(x-63,95,126,3)
   });
   rightMap.needsUpdate=true
  }
  display.needsUpdate=true
 }
}
