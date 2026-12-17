const W=1200,H=540,tau=2*Math.PI,clip=(v,l,h)=>Math.max(l,Math.min(h,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function random(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
const xs=[334,866],ys=[148,392],cross=Array.from({length:4},(_,i)=>({x:xs[i%2],y:ys[i>>1]}));
const lanes=[
 [0,1,1],[1,0,-1],[3,2,-1],[2,3,1],
 [0,2,1],[2,0,-1],[3,1,-1],[1,3,1]
].map(([a,b,dir],i)=>{
 const vert=i>=4,len=vert?H:W;
 const along=(j)=>dir>0?cross[j][vert?'y':'x']:len-cross[j][vert?'y':'x'];
 return {a,b,dir,len,vert,pos:cross[a][vert?'x':'y']+(vert?-1:1)*dir*14,stops:[along(a),along(b)]}
});
// Rush meters accumulate instead of jumping when a bus joins or the tempo changes.
const rushRules={goal:40, gold:.60, urgent:.85, seconds:[10,8,6.5]};
class City{
 constructor(seed=17,event=()=>{},easy=false,rush=false){
  if(!easy&&!rush)this.air={random:random((seed^0x94cc139b)>>>0),recording:true,round:0,
   manualUntil:[0,0,0,0],completed:0,chain:0,best:0,lastBeat:-1,dropUntil:0,perfectTotal:0,phrase:[],index:0};
  this.rush=rush;this.load=[0,0,0,0];this.hits=0;this.streak=0;this.peak=0;
  this.stage=0;this.grade=[0,0,0,0];this.first=[true,true,true,true];
  this.easy=easy;this.duration=easy||rush?60:90;this.limit=easy?18:13;this.saves=easy?2:0;
  this.redWait=[0,0,0,0];this.cue=-1;this.autoUntil=0;this.lastSave=-1;
  this.emit=event;this.rand=random(seed);this.t=0;this.step=0;this.score=0;this.bus=0;this.cars=0;this.edits=0;this.maxWait=0;this.end='';
  this.surge=seed%4;this.bonus=0;this.green=[true,true,false,false];this.pattern=cross.map(()=>Array(16).fill(null));this.pressure=[0,0,0,0];this.queue=[0,0,0,0];this.risk=[0,0,0,0];
  if(this.air)Object.assign(this.air,{sections:[this.pattern,null],section:0,change:null,fill:null,drops:0});
  this.flash=[0,0,0,0];this.playing=[0,0,0,0];
  this.roads=lanes.map((l,i)=>{
    let r={cars:[],next:.5+this.rand()*1.8,idx:i};
    for(let d=l.len-35;d>0;d-=58+this.rand()*60)this.spawn(r,d);
    return r;
  });
 }
 spawn(r,d){
  const l=lanes[r.idx],bus=this.rand()<.115;
  r.cars.push({d,idx:l.stops.filter(z=>d>z-47).length,v:80,bus,len:bus?37:23,color:Math.floor(this.rand()*6),wait:0});
 }
 switch(i,h){
  this.green[i]=h;
  if(this.easy||this.rush){
   this.redWait[i]=0;this.risk[i]=0;this.pressure[i]=0;
   if(this.cue===i)this.cue=-1
  }
  this.flash[i]=.3;this.emit('switch',i,h);
 }
 addRiff(style=0){
  if(this.easy||this.rush||this.end||this.pattern.some(row=>row.some(v=>v!==null)))return;
  if(style){
   // A syncopated disco line and a sparse half-time groove. Repeated
   // pitches sustain a traffic direction without forcing another switch.
   const rhythms=style===1?
    [[0,2,3,8,10,11],[1,3,9,11],[0,5,8,13],[3,6,11,14]]:
    [[0,8],[0,6,8,14],[3,11],[1,5,9,13]];
   rhythms.forEach((steps,i)=>{
    for(const j of steps)this.pattern[i][j]=j<8?!this.green[i]:this.green[i]
   });
   return
  }
  for(let i=0;i<4;i++){
   this.pattern[i][i]=!this.green[i];
   this.pattern[i][i+8]=this.green[i];
   // Repeat the bass and pluck in the gaps without changing direction.
   if(i%2===0){
    this.pattern[i][i+4]=!this.green[i];
    this.pattern[i][i+12]=this.green[i]
   }
  }
 }
 startLoop(){
  if(this.t!==0||this.easy||this.rush||this.air.round)return;
  this.nextRequest();
  this.pattern.forEach((row,i)=>{if(row[0]!==null)this.switch(i,row[0])})
 }
 // Live notes answer the station. Programmed playback and editor clicks
 // still control traffic but cannot answer requests on the player's behalf.
 chooseRequest(round){
  // Reserve the final bar for looking ahead. The displayed order is locked
  // even if queues change before beat one.
  const pool=[0,1,2,3],weights=pool.map(i=>this.redWait[i]+this.air.random()*2);
  pool.sort((i,j)=>weights[j]-weights[i]);
  return pool.slice(0,round<=3?2:round<=7?3:4)
 }
 nextRequest(){
  const air=this.air;
  if(air.phrase&&air.index<air.phrase.length)air.chain=0;
  air.round++;
  air.index=0;air.perfect=0;air.feedback='';air.feedbackUntil=0;
  if(air.round>11){air.phrase=[];return}
  air.phrase=air.upcoming||this.chooseRequest(air.round);
  air.upcoming=null;
  air.deadline=air.round*8;
  this.emit('request',air.phrase[0]);
  if(air.pickup){
   const {row,time}=air.pickup;
   air.pickup=null;this.answer(row,time)
  }
 }
 // An instrument plays one of two voicings. Repeated notes keep the same
 // light open. A manual rescue never changes the recorded score.
 rescue(row){
  // Give the queue two seconds to move, even through a dense drum fill.
  this.air.manualUntil[row]=this.t+2;
  this.switch(row,!this.green[row])
 }
 // The audio scheduler and early taps can cross the bar before the city does.
 sectionAt(step){
  const {change,section}=this.air;
  return change&&step>=change.at?change.to:section
 }
 scoreAt(step){
  const index=this.sectionAt(step),banks=this.air.sections;
  // Copy only when needed, so the last notes of the verse make it across.
  if(!banks[index])banks[index]=this.pattern.map(row=>row.slice());
  return banks[index]
 }
 cueSection(to,next){
  const a=this.air;
  if(a.change&&a.change.at<next)return;
  const at=Math.ceil(next/4)*4;
  if(at>=this.duration*2)return;
  a.change=to===a.section?null:{to,at}
 }
 advanceSong(step){
  const a=this.air;
  if(a.change&&step>=a.change.at){
   this.pattern=this.scoreAt(step);
   a.section=a.change.to;a.change=null;
   this.edits++;
   this.emit('section',a.section)
  }
  const fill=a.fill;
  if(fill&&step>=fill.end){
   const bonus=fill.end%4===0&&fill.end-fill.start>=2;
   if(bonus){this.score+=100;a.drops++}
   a.notice=bonus?'Downbeat! +100':'Beat back';
   a.noticeUntil=this.t+1;
   this.emit('return',bonus);
   a.lastReturn=fill.end;
   a.fill=null
  }
 }
 writePart(row,step,high){
  this.scoreAt(step)[row][step%16]=high;
  this.edits++;
  if(step===this.step&&this.t>=this.air.manualUntil[row])this.switch(row,high)
 }
 answer(i,time,targetStep){
  const air=this.air;
  if(air?.upcoming&&air.index===air.phrase.length&&targetStep===air.round*16&&i===air.upcoming[0]){
   air.pickup={row:i,time};return
  }
  if(!air||this.end||i!==air.phrase[air.index])return;
  // Extra harmony and other instruments are always welcome between requests.
  const beat=Math.round(time*2);
  const timed=Math.abs(time-beat*.5)<=.115&&air.lastBeat!==beat;
  air.lastBeat=beat;
  if(timed)air.perfect++;
  air.index++;
  air.feedback=timed?'On beat!':'Nice!';air.feedbackUntil=this.t+.52;
  this.emit('answer',i,timed);
  if(air.index===air.phrase.length){
   air.completed++;air.chain++;air.best=Math.max(air.best,air.chain);
   air.bonus=200+50*air.perfect+50*Math.min(4,air.chain-1);
   air.perfectTotal+=air.perfect;
   this.score+=air.bonus;air.dropUntil=this.t+4;
   this.emit('drop',i,air.bonus)
  }
 }
 edit(i,j=this.step%16,clear=false){
  if(this.end)return;
  if(this.rush){
   // A pad may also start the round and select the first track.
   if(this.t>0){
    const hit=this.risk[i]>=rushRules.gold;
    this.first[i]=false;this.grade[i]=hit?1:-1;
    if(hit){
     this.hits++;if(this.hits===rushRules.goal)this.goalAt=this.t;
     this.streak++;this.peak=Math.max(this.peak,this.streak);
     this.score+=50*Math.min(this.streak,5)
    }else this.streak=0;
    this.emit(hit?'hit':'early',i)
   }
   this.edits++;this.switch(i,!this.green[i]);return
  }
  if(this.easy){this.edits++;this.switch(i,!this.green[i]);return}
  const row=this.pattern[i],now=this.step%16;
  row[j]=clear?null:j===now?!this.green[i]:row[j]===null?!this.green[i]:row[j]===true?false:null;
  this.edits++;
  if(j===now&&row[j]!==null)this.switch(i,row[j]);else this.emit('edit',i);
 }
 tick(dt){
  if(this.end)return;
  this.t+=dt;if(this.t>this.duration-1e-7)this.t=this.duration;
  const step=Math.floor(this.t*2+1e-7);
  if(step!==this.step){
   this.step=step;
   if(this.air)this.advanceSong(step);
   if(this.air?.round&&step%16===12&&this.air.round<11)this.air.upcoming=this.chooseRequest(this.air.round+1);
   if(this.air?.round&&step%16===0)this.nextRequest();
   this.emit('beat',step);
   this.pattern.forEach((row,i)=>{if(row[step%16]!==null&&this.t>=this.air.manualUntil[i])this.switch(i,row[step%16])});
  }
  if(this.rush){
   this.stage=Math.min(2,Math.floor(step/40));
   this.load.fill(0)
  }
  this.redWait.fill(0);this.queue.fill(0);this.pressure.fill(0);
  for(let r of this.roads){
   const l=lanes[r.idx];r.next-=dt;
   if(r.next<=0){
    this.spawn(r,Math.min(-18,(r.cars.at(-1)?.d??60)-49));
    const surge=(Math.floor(this.t/12)%2===0)===l.vert;
    // A late concert crowd leaves by a different pair of streets every shift.
    const group=(r.idx>>1);
    const rush=this.t>28 && group===(this.surge+(this.t>=60?1:0))%4;
    r.next=(1.9-this.t*.008)*(surge?.76:1.22)*(.8+this.rand()*.45)*(rush?(this.t>=60?.32:.4):1);
   }
   let prev=null;
   for(const c of r.cars){
    const j=c.idx===0?l.a:l.b, stop=l.stops[c.idx],red=c.idx<2&&this.green[j]===l.vert;
    const gap=prev?prev.d-(prev.len+c.len)/2-7:Infinity;
    const line=stop-36-c.len/2;
    const cap=red&&c.d<=line+.01?Math.min(line,gap):gap;
    c.v=Math.min(c.v+dt*300,142,Math.max(0,(cap-c.d)/dt));
    c.d+=dt*c.v;
    if(c.idx<2&&c.d>=line+1){
     const fast=c.bus&&c.wait<1.5;
     if(fast)this.bonus++;
     c.idx++;c.wait=0;this.score+=(c.bus?(fast?100:50):10)*(this.air?.dropUntil>this.t?2:1);this.cars++;if(c.bus)this.bus++;
     this.playing[j]=.22;this.emit('note',r.idx,c.bus,j,fast);
    }else if(c.idx<2 && c.v<12){
     c.wait+=dt;this.maxWait=Math.max(this.maxWait,c.wait);
     if(this.rush&&red)this.load[j]+=c.bus?3:1;
     if(red)this.redWait[j]=Math.max(this.redWait[j],c.wait);
     this.queue[j]++;this.pressure[j]=Math.max(this.pressure[j],c.wait);
    }
    prev=c;
   }
   while(r.cars.length&&r.cars[0].d>l.len+40)r.cars.shift();
  }
  for(let i=0;i<4;i++){
   this.flash[i]=Math.max(0,this.flash[i]-dt);this.playing[i]=Math.max(0,this.playing[i]-dt);
   // A queue on green can take time to drain. Only ask a beginner to flip a red light.
   if(this.easy){
    this.pressure[i]=this.redWait[i];
    if(this.redWait[i]>=this.limit-1&&this.saves>0){
     this.saves--;this.lastSave=i;this.autoUntil=this.t+2;this.switch(i,!this.green[i]);this.emit('save',i)
    }
   }
   if(this.rush){
    if(this.load[i]){
     const opening=this.first[i] ? 1.65-.24*((i+this.surge)%4) : 1;
     const rate=opening*(1+Math.min(5,this.load[i]-1)*.09);
     const before=this.risk[i];
     this.risk[i]+=dt*rate/rushRules.seconds[this.stage];
     if(before<rushRules.gold&&this.risk[i]>=rushRules.gold)this.emit('gold',i)
    }
   }else this.risk[i]=this.pressure[i]/this.limit;
   if(this.risk[i]>=1)this.end='Gridlock at '+(i+1);
  }
  if(this.easy){
   if(this.cue<0||this.redWait[this.cue]<3){
    const wait=Math.max(...this.redWait);
    this.cue=wait>=3?this.redWait.indexOf(wait):-1
   }
  }
  if(this.t>=this.duration&&!this.end)this.end=this.rush&&this.hits<rushRules.goal?'Short by '+(rushRules.goal-this.hits):'Rush hour cleared';
 }
}
