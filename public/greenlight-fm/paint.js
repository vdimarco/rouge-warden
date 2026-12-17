const $=id=>document.getElementById(id),arena=$('arena'),loop=$('loop');
let ctx,lc,base,cloth,night,scale,panelKey;
const ink='#091328',mint='#77ffd0',gold='#ffdb86',peach='#ffad84';
const fill=(c,col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
function dot(c,x,y,r,col){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=col;c.fill()}
function box(c,x,y,w,h,r,col){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill()}
function line(c,x,y,X,Y,w,col){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=col;c.stroke()}
function label(c,s,x,y,n,col,align='center',font='monospace'){c.fillStyle=col;c.textAlign=align;c.font='bold '+n+'px '+font;c.textBaseline='middle';c.fillText(s,x,y)}
function halo(c,x,y,r,col){let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');fill(c,g,x-r,y-r,2*r,2*r)}
function layer(can,h=H){
 can.width=Math.round(W*scale);can.height=Math.round(h*scale);let c=can.getContext('2d',{alpha:can!==arena&&can!==loop});c.scale(scale,scale);c.lineJoin=c.lineCap='round';return c;
}
function sheet(){return layer(document.createElement('canvas'))}
function blit(c,b){c.drawImage(b.canvas,0,0,W,H)}
const slotX=190,slotW=58.4;
function cityPanel(c,s){
 fill(c,linear(c,0,0,0,104,'#2c454b','#1b3039','#14262d'),0,0,W,104);
 // Two recessed displays and physical pads grouped into four bars.
 box(c,9,8,117,87,8,'#0a1a21');rim(c,9,8,117,87,8,'#496369',1.2);
 label(c,'LOOP  '+String(s.step%16+1).padStart(2,'0'),68,29,18,mint);
 for(let i=0;i<16;i++){
  const on=i<=s.step%16;
  box(c,20+i*6,48,4,9,1,on?i%4===0?'#ffd191':mint:'#33484c')
 }
 label(c,'120 BPM',68,74,15,'#fbd2a2');
 for(let i=0;i<4;i++){
  let y=7+23*i;
  dot(c,147,y+10,10,tracks[i]);label(c,String(i+1),147,y+10,14,ink);
  label(c,s.green[i]?'↔':'↕',171,y+10,19,tracks[i]);
  for(let j=0;j<16;j++){
   const x=slotX+j*slotW,w=slotW-(j%4===3?9:5),v=s.pattern[i][j],active=s.step%16===j;
   box(c,x-1,y,w+2,21,5,'#0b191f');
   box(c,x,y,w,18,4,v!==null?tracks[i]:active?'#667d80':j%4===0?'#455c63':'#34494f');
   line(c,x+4,y+1,x+w-4,y+1,1,'#ffffff24');
   if(v!==null)label(c,v?'↔':'↕',x+w/2,y+9,19,ink);
   else box(c,x+w/2-4,y+7,8,3,1.5,active?'#ffe3ae':'#172d35');
   if(active)rim(c,x,y,w,18,4,'#ffe0a4',1.75)
  }
 }
 box(c,1130,10,60,84,7,'#112127');box(c,1131,10,58,80,7,'#32474c');
 label(c,'×',1160,38,32,'#ffad87');label(c,'CLEAR',1160,68,13,'#ffdfbf');
}
