// Projection and sprite directions match the Cycles camera in miniature.py.
const tracks=['#7decc9','#ffbe5c','#84c8ff','#ff988c'];
function linear(c,x,y,X,Y,...stops){
 const g=c.createLinearGradient(x,y,X,Y);
 stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));return g
}
function rim(c,x,y,w,h,r,col,n=1){
 c.beginPath();c.roundRect(x,y,w,h,r);c.strokeStyle=col;c.lineWidth=n;c.stroke()
}
// All views share one simulation. Project the lanes, lights, effects and
// pointer targets into the same camera space, including the tall seafront.
const nearCross=cross.map(({x,y})=>({x:x<600?424:776,y}));
// Transpose the network in portrait. Keep signal, song, wait and beat IDs
// together when rotating a live shift. The touch pads follow the same columns.
const tallCross=cross.map(({x,y})=>({x:y<270?486:714,y:x<600?102:438}));
let townCross=cross,pocket=false,tall=false,camera=null;
function cityCamera(w,h,topEdge,bottomEdge){
 const portrait=h>w;
 const wide=w/h>1.53;
 const room=bottomEdge-topEdge;
 const zoom=portrait?Math.max(w/1000,h/1150,Math.min(w/338,room/(room<435?474:446))):
  Math.max(w/1200,h/540);
 // Put the radio halfway between the score and the song pads. Keep the
 // rendered waterfront behind the entire viewport even on very tall screens.
 const center=portrait?clip((topEdge+bottomEdge)/2,h-660*zoom,660*zoom):h/2;
 return {w,h,zoom,portrait,wide,big:portrait&&largeView,left:w/2-600*zoom,top:center-270*zoom}
}
function townLayout(topEdge,bottomEdge){
 camera=compact.matches?cityCamera(arena.clientWidth,arena.clientHeight,topEdge,bottomEdge):null;
 tall=!!camera?.portrait;pocket=!!camera&&!camera.wide;
 townCross=tall?tallCross:pocket?nearCross:cross;
}
function townX(x){
 return x<334?x+90:x>866?x-90:600+(x-600)*352/532
}
function horizontalGreen(value){return tall?!value:value}
// Near a stop, leave enough room for the hood and the signal. The middle
// of the block absorbs the perspective change, without altering the clock.
function portraitPosition(u,vertical){
 const center=vertical?600:270,half=vertical?266:122,span=vertical?168:114;
 const signed=u-center,d=Math.abs(signed);
 const projected=d>=half?span+(d-half)*(vertical?1.3:1.14):
  d>half-58?span-(half-d):d*(span-58)/(half-58);
 return (vertical?270:600)+Math.sign(signed)*projected
}
function cityLayer(canvas){
 if(!camera)return layer(canvas);
 const {w,h,zoom,left,top}=camera;
 // Keep the backing store bounded on dense screens and large tablets.
 const ratio=Math.min(2.5,devicePixelRatio,Math.sqrt(2400000/(w*h)));
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 const c=canvas.getContext('2d',{alpha:false});
 scale=ratio*zoom;
 c.setTransform(scale,0,0,scale,left*ratio,top*ratio);
 c.lineJoin=c.lineCap='round';return c
}
const carTiles=[];
function tile(dir,id,brake){
 const buf=document.createElement('canvas'),sz=Math.ceil(76*scale);buf.width=buf.height=sz;
 const c=buf.getContext('2d');c.scale(sz/76,sz/76);c.translate(38,38);
 const vert=dir>=2,sgn=dir%2?-1:1,len=(id===6?39:26);
 c.save();if(vert)c.scale(1,.78);c.rotate((vert?Math.PI*.5:0)+(sgn===1?0:Math.PI));
 const head=len*.5;
 const fade=linear(c,head,0,head+19,0,'#fff1a38a','#ffeab300');
 for(let j of [-1,1]){
  c.beginPath();c.moveTo(head-1,3*j);c.lineTo(head+19,0);c.lineTo(head+19,13*j);c.lineTo(head-1,8*j);c.fillStyle=fade;c.fill();
  if(brake)halo(c,-head-2,5*j,11,'#ff4527e6')
 }
 c.restore();
 // Cast shadow follows the sun, including around northbound cars.
 c.save();c.translate(4,-1);
 c.beginPath();c.ellipse(0,0,vert?12:head+3,vert?head*.78+2:9,0,0,tau);c.fillStyle='#120f2594';c.fill();c.restore();
 if(images[2].naturalWidth){
  const unit=images[2].naturalWidth/7;
  c.imageSmoothingQuality='high';c.drawImage(images[2],unit*id,unit*dir,unit,unit,-40,-36,80,80)
 }else box(c,-10,-7,20,14,4,tracks[id%4]);
 if(brake){
  for(let i of [-1,1]){
   const x=vert?i*5:-head*sgn,y=vert?-head*.72*sgn-1:i*5-1;
   halo(c,x,y,7,'#ff3216f0');dot(c,x,y,1.5,'#ffd6af')
  }
 }
 return buf
}
function cityArt(c){
 const bounds=tall?[100,-390,1000,1320]:[0,0,W,H];
 fill(c,'#353950',...bounds);
 const backdrop=images[tall?4:pocket?3:0];
 if(backdrop.naturalWidth){
  c.imageSmoothingQuality='high';c.drawImage(backdrop,...bounds);
 }
 const shade=c.createRadialGradient(600,260,275,600,260,688);
 shade.addColorStop(0,'#321d4700');shade.addColorStop(1,'#290d3c65');
 fill(c,shade,...bounds);
 carTiles.length=0;
 for(let dir=0;dir<4;dir++)for(let j=0;j<14;j++)carTiles.push(tile(dir,j%7,j>=7));
 if(tall){
  for(const x of [544,656])for(const y of [29,360,484])halo(c,x,y,21,'#ffba57a8');
  for(const x of [559,641])for(const y of [199,303])halo(c,x,y,19,'#ffb35396');
  return
 }
 if(pocket){
  for(let x of [359,487,715,837])halo(c,x,tall?-22:68,26,'#ffad46aa');
  for(let x of [330,491,709,870])halo(c,x,308,24,'#ffad46aa');
  return
 }
 for(let [x,y] of [[260,70],[407,74],[705,77],[937,71],[1187,71],[194,314],[400,309],[800,309],[995,311],[1154,311],[1120,484]]){
  halo(c,x,y,24,'#ffad468a');halo(c,x,y,10,'#ffdb8691')
 }
 for(let [x,y] of [[80,65],[460,66],[667,66],[111,314],[1075,314],[600,220]]){
  c.save();c.translate(x,y);c.scale(1,.55);halo(c,0,0,76,'#ff893e44');c.restore()
 }
}
function plaza(c,s,t){
 c.save();
 if(pocket){c.translate(600,270);const factor=tall?.522:.78;c.scale(factor,factor);c.translate(-600,-270)}
 const beat=1-((s.air?s.t:t)*2)%1;
 if(s.air?.dropUntil>s.t){
  halo(c,600,267,170,'#ffac4e73');
  for(let k=0;k<3;k++){
   const age=(s.t+k/3)%1;
   c.globalAlpha=(1-age)*.8;
   c.beginPath();c.ellipse(600,268,119+age*136,60+age*75,0,0,tau);
   c.lineWidth=4-2*age;c.strokeStyle=tracks[(s.step+k)%4];c.stroke()
  }
  c.globalAlpha=1
 }
 const accent=s.playing.reduce((m,x)=>Math.max(m,x),0);
 for(let i=0;i<17;i++){
  let h=1+Math.floor(2*Math.abs(Math.sin(t*3+i*.55))+2*beat+19*(s.playing[i%4]||0));
  box(c,553+i*5.55,308.5-h,3.9,2*h,1.5,tracks[Math.floor(i/5)]);
 }
 for(let x of [519,681]){
  dot(c,x,309,5.3+beat*1.25+accent*5,'#fdc881');dot(c,x-1,307,3,'#ffe3a7')
 }
 for(let j=0;j<2;j++){
  let sign=j?1:-1;
  for(let r=0;r<2;r++){
   let a=(t*1.45+r*.5)%1;
   c.globalAlpha=(1-a)*.77;c.beginPath();c.arc(600+sign*125,264,5+22*a,Math.PI*j+1.72,Math.PI*j+4.56);c.lineWidth=2.8;c.strokeStyle='#fff9bc';c.stroke()
  }
 }
 c.restore();
 c.save();if(tall)c.translate(0,33);
 for(let i=0;i<(tall?96:36);i++){
  let x=(i*173+Math.cos(t*.92+i)*7+W)%W;if(townCross.some(a=>Math.abs(a.x-x)<57))continue;
  let y=486+i*13%(tall?300:51),w=2.3+2*Math.sin(i+t*2);
  line(c,x-w,y,x+w,y,1.4,'#defad67d')
 }
 for(let x of tall?[436,536,664,764]:pocket?[374,474,726,826]:[285,384,816,916])for(let y of [459,485,511,537])halo(c,x,y,17,'#ffbb5c7d')
 for(let i=0;i<3;i++){
  const p=(t*.56+i/3)%1;
  dot(c,579+16*p,486-p*37,2+p*5,'rgba(255,240,215,'+((1-p)*.52)+')')
 }
 c.restore();
 if(pocket)return;
 for(let i=0;i<5;i++){
  const a=(t*.62+i*.2)%1;
  dot(c,1074+Math.sin(i*34)*a*29,21+32*a*a,1.6,'#effffaac')
 }
}
function labelBelow(i){
 return camera&&townCross[i].y<270
}
function signal(c,s,i,t){
 const {x,y}=townCross[i],risk=s.risk[i],danger=risk>(s.rush?rushRules.urgent:.6),h=horizontalGreen(s.green[i]),pulse=s.flash[i]/.3;
 const hitZone=s.rush&&risk>=rushRules.gold;
 const cue=s.easy&&s.cue===i&&mode==='play';
 const hover=pointer&&dist(pointer,townCross[i])<(s.easy?94:69);
 const zoom=tall?(camera.big?clip(1760/boardWidth,1.25,1.7):clip(1500/boardWidth,1.12,1.56))+pulse*.052:compact.matches?clip(920/boardWidth,1.18,1.77)+pulse*.055:(s.easy?1.16:1)+pulse*.13+(hover?.06:0);
 c.save();c.translate(x,y);c.scale(zoom,zoom);
 if(danger)halo(c,0,0,56+Math.sin(t*12)*6,'#ff4228e0');
 if(pulse>0){c.globalAlpha=pulse;c.beginPath();c.arc(0,0,34+(1-pulse)*36,0,tau);c.strokeStyle='#a5ffcf';c.lineWidth=3;c.stroke();c.globalAlpha=1}
 dot(c,2,5,33,'#0b0e21a8');dot(c,0,1,32,'#10182a');dot(c,0,-1,30,'#536070');dot(c,0,0,29,'#112436');
 c.save();if(!h)c.rotate(tau/4);
 for(let j of [-1,1]){
  const a=j===1?0:Math.PI;
  for(let [d,color,b] of [[a,mint,.64],[a+Math.PI*.5,'#df5755',.38]]){
   c.beginPath();c.arc(0,0,27,d-b,d+b);c.strokeStyle=color;c.lineWidth=3;c.stroke()
  }
  line(c,j*17,-5,j*22,0,3,mint);line(c,j*17,5,j*22,0,3,mint)
 }
 c.restore();
 dot(c,0,0,camera?.big?16:14,tracks[i]);label(c,String(i+1),0,-.5,camera?.big?28:compact.matches?24:20,'#101b2c','center','system-ui');
 if(s.rush){
  // A fixed notch marks the start of the scoring window, even when muted.
  c.beginPath();c.arc(0,0,34,0,tau);c.strokeStyle='#101b2c';c.lineWidth=6;c.stroke();
  const a=tau*(rushRules.gold-.25);
  line(c,30*Math.cos(a),30*Math.sin(a),39*Math.cos(a),39*Math.sin(a),3,'#fff4cd');
  if(risk>0){
   c.beginPath();c.arc(0,0,34,-tau/4,-tau/4+tau*risk);
   c.strokeStyle=hitZone?'#ffcf45':'#a8d2fa';c.lineWidth=5;c.stroke()
  }
  if(hitZone){
   dot(c,0,0,16,'#ffcf45');label(c,String(i+1),0,-.5,24,'#302011','center','system-ui');
   c.beginPath();c.arc(0,0,39,0,tau);c.lineWidth=3;c.strokeStyle=danger?'#ff553e':'#ffe7a4';c.stroke()
  }
 }else if(risk>.025){
  c.beginPath();c.arc(0,0,33,-tau/4,-tau/4+tau*risk);c.strokeStyle=danger?'#ff4a38':'#ffbf42';c.lineWidth=4.2;c.stroke()
 }
 if(!compact.matches&&s.air?.phrase[s.air.index]===i&&mode==='play'){
  const pulse=1-(s.t*2)%1;
  c.beginPath();c.arc(0,0,39+3*pulse,0,tau);c.lineWidth=2.5+1.6*pulse;
  c.strokeStyle=danger?'#ff7d5b':'#ffea93';c.stroke();
  for(let k=-1;k<=1;k+=2)dot(c,k*(40+3*pulse),0,3.5,tracks[i])
 }
 const labelY=labelBelow(i)?61:-61;
 const labelX=tall?(x<600?8:-8):0;
 if(s.rush){
  const grade=s.grade[i];
  if(hitZone||pulse&&grade){
   const text=hitZone?(danger?'NOW!':'TAP'):grade>0?'HIT!':'EARLY';
   const color=hitZone?'#ffda6b':grade>0?mint:'#ffa69c';
   box(c,labelX-34,labelY-12,68,24,9,color);
   label(c,text,labelX,labelY,16,'#241719')
  }
 }else if(cue){
  c.beginPath();c.arc(0,0,39+2.5*Math.sin(t*7),0,tau);c.lineWidth=4;c.strokeStyle='#ffda6b';c.stroke();
  box(c,labelX-42,labelY-12,84,24,9,'#ffda6b');
  label(c,danger?'FLIP '+Math.ceil(s.limit-s.pressure[i])+'s':'FLIP '+(i+1),labelX,labelY,15,'#2a201a')
 }else if(danger&&!s.easy&&!tall){
  box(c,labelX-45,labelY-13,90,26,9,'#93283a');label(c,(s.redWait[i]>.6*s.limit?'FLIP ':'HOLD ')+Math.ceil(s.limit-s.pressure[i])+'s',labelX,labelY,16,'#fff7cb')
 }
 c.restore()
}
function paintCity(c,s,t){
 if(camera){
  c.save();c.resetTransform();c.drawImage(base.canvas,0,0);c.restore()
 }else blit(c,base);
 plaza(c,s,t);
 for(let [i,p] of townCross.entries()){
  c.save();c.translate(p.x,p.y);if(!horizontalGreen(s.green[i]))c.rotate(tau/4);
  for(let k of [-1,1]){
   fill(c,linear(c,0,0,128*k,0,'#41ffbc44','#1bf1c300'),k<0?-128:0,-29,128,58);
   for(let j of [-1,1])line(c,k*35,j*31,k*78,j*31,2.6,'#64ffbdc7');
  }
  c.restore()
 }
 for(let r of s.roads){
  const l=lanes[r.idx],vertical=tall?!l.vert:l.vert,dir=(vertical?2:0)+(l.dir<0?1:0);
  let ahead=Infinity;
  for(let o of r.cars){
   if(o.d<-29||o.d>l.len+29)continue;
   const u=l.dir>0?o.d:l.len-o.d;
   if(mode==='ready'&&(l.vert?ys:xs).some(n=>Math.abs(n-u)<43))continue;
   let x=l.vert?l.pos:u,y=l.vert?u:l.pos,size=76;
   if(tall){
    const origin=townCross[l.a];
    const laneOffset=l.dir*16;
    // Keep the chunky sprites in bumper order when a queue backs up.
    const half=(o.bus?19.5:13)*(vertical?.88:1.06);
    const along=Math.min(l.dir*portraitPosition(u,vertical),ahead-half);
    ahead=along-half-5;
    x=vertical?origin.x-laneOffset:l.dir*along;
    y=vertical?l.dir*along:origin.y+laneOffset;
    size*=vertical?1.25:1.13
   }else if(pocket){
    x=townX(l.vert?cross[l.a].x:u)+(l.vert?l.pos-cross[l.a].x:0);
    // Keep the spacing of a stopped queue on the shorter block.
    if(!l.vert)size*=.73+.27*clip((Math.abs(u-600)-266)/50,0,1)
   }
   c.drawImage(carTiles[dir*14+(o.bus?6:o.color)+(o.v<12?7:0)],x-size/2,y-size/2,size,size);
  }
 }
 for(let i=0;i<4;i++)signal(c,s,i,t)
}
