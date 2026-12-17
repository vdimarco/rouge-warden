// One transport for the score, the drum machine and the road simulation.
// A late tap gets a short grace window. Otherwise arm the *next* beat.
const beatSeconds=.5, lateGrace=.105, lead=.065;
function landing(seconds){
 const beat=Math.floor(seconds/beatSeconds);
 return seconds-beat*beatSeconds<=lateGrace?beat:beat+1
}
const fingers=new Map();
let player=null;
function musicTime(){
 if(!player)return state.t;
 if(!player.context&&ac?.state==='running'){
  player.start=ac.currentTime-(performance.now()/1000-player.start);
  player.context=ac
 }
 const elapsed=player.context ? player.context.currentTime-player.start : performance.now()/1000-player.start;
 return Math.max(0,elapsed)
}
function releasePads(){
 fingers.clear();
 for(const b of pads)b.classList.remove('held','high');
}
function stopPlayer(){
 releasePads();
 if(!player)return;
 if(state.air.fill?.end===Infinity)state.air.fill=null;
 clearInterval(player.timer);
 player=null;
 // Fade scheduled attacks on pause, including those on the other side of a bar line.
 if(musicBus){
  const old=musicBus;
  old.gain.setTargetAtTime(.00001,ac.currentTime,.008);
  setTimeout(()=>old.disconnect(),100);
  musicBus=null
 }
}
function startPlayer(){
 const context=ac?.state==='running'?ac:null;
 const now=context?context.currentTime:performance.now()/1000;
 player={context,start:now-state.t,next:state.step+(state.t>0?1:0),last:Array(4).fill(-1)};
 if(ac&&!musicBus){musicBus=ac.createGain();musicBus.connect(limiter)}
 player.timer=setInterval(scheduleMusic,20);
 scheduleMusic()
}
function scheduleMusic(){
 if(!player||mode!=='play'||document.hidden)return;
 const time=musicTime();
 // Skip missed attacks after a stalled main thread. Never bunch them together.
 player.next=Math.max(player.next,Math.ceil((time-.08)/beatSeconds));
 const step=player.next, at=step*beatSeconds;
 if(at>=state.duration||time+lead<at)return;
 player.next++;
 const delay=Math.max(0,at-time);
 for(const hold of fingers.values()){
  if(step<=hold.first)continue;
  if(state.air.recording)state.writePart(hold.row,step,hold.high);
  else signalNote(hold.row,step,hold.high,false,delay)
 }
 groove(step,false,delay)
}
// Quantize to an attack that has not already been sent to Web Audio.
function nextAttack(){
 return Math.max(player.next,Math.floor(musicTime()/beatSeconds)+1)
}
function cueSection(index){
 if(!player)return;
 state.cueSection(index,nextAttack());
 radioUI()
}
function startFill(id){
 if(!player||state.air.fill)return;
 const start=nextAttack();
 if(start+1>=state.duration*2)return;
 state.air.fill={id,start,end:Infinity};
 tone(1550,.07,.12,'noise',0,0,0,false,true);
 radioUI()
}
function endFill(id,cancel=false){
 const fill=state?.air?.fill;
 if(!fill||fill.id!==id||isFinite(fill.end))return;
 if(cancel)state.air.fill=null;
 else fill.end=Math.max(fill.start+1,nextAttack());
 radioUI()
}
function playPad(row,high){
 if(!player)return;
 const time=musicTime(),step=landing(time);
 if(step*beatSeconds>=state.duration)return;
 const delay=Math.max(0,step*beatSeconds-time);
 const recording=state.air.recording;
 if(recording)state.writePart(row,step,high);
 // A short pickup under the finger leads into the full attack on the grid.
 if(delay>.135)pickup(row,step,high);
 if(!recording||step<player.next)signalNote(row,step,high,false,delay);
 player.last[row]=step;
 state.answer(row,time,step);
 radioUI();
 return step
}
function connectPad(b,row){
 function position(e){
  const rect=b.getBoundingClientRect();
  return e.clientX>=rect.left+rect.width/2
 }
 b.addEventListener('pointerdown',e=>{
  if(!composing()||mode!=='play'||e.button!==0)return;
  e.preventDefault();
  b.setPointerCapture(e.pointerId);
  const high=position(e);
  const first=playPad(row,high);
  fingers.set(e.pointerId,{row,first,high});
  b.classList.add('held');b.classList.toggle('high',high)
 });
 b.addEventListener('pointermove',e=>{
  const finger=fingers.get(e.pointerId);
  if(!finger)return;
  finger.high=position(e);b.classList.toggle('high',finger.high)
 });
 const release=e=>{
  fingers.delete(e.pointerId);
  if(![...fingers.values()].some(f=>f.row===row))b.classList.remove('held','high')
 };
 for(const key of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(key,release);
 // Native keyboard and assistive clicks have no pointerdown.
 b.onclick=e=>{if(!composing()||!e.detail||mode==='ready')flip(row)}
}

// Record the game's output locally. This tap has no input from a microphone.
// Browsers without a recorder can still replay the final loop in the studio.
let take=null,takeUrl='';
function releaseTake(t){
 if(!t||t.closed)return;
 t.closed=true;
 analyser.disconnect(t.output);
 for(const track of t.output.stream.getTracks())track.stop()
}
function discardTake(){
 const old=take;take=null;
 if(old&&old.recorder.state!=='inactive')old.recorder.stop();
 releaseTake(old);
 $('take').hidden=true;
 if(takeUrl){
  $('listen').pause();$('listen').removeAttribute('src');$('listen').load();
  $('download').removeAttribute('href');URL.revokeObjectURL(takeUrl);takeUrl=''
 }
}
function startTake(){
 if(!ac?.createMediaStreamDestination||!window.MediaRecorder)return;
 if(take){
  if(take.recorder.state==='paused')take.recorder.resume();
  return
 }
 let output;
 try{
  output=ac.createMediaStreamDestination();
  const recorder=new MediaRecorder(output.stream);
  const t={recorder,output,chunks:[]};
  recorder.ondataavailable=e=>{if(e.data.size)t.chunks.push(e.data)};
  recorder.onstop=()=>{
   releaseTake(t);
   if(take!==t||!t.chunks.length||mode!=='end')return;
   const type=t.chunks[0].type||recorder.mimeType;
   takeUrl=URL.createObjectURL(new Blob(t.chunks,{type}));
   $('listen').src=$('download').href=takeUrl;
   $('download').download='Greenlight-FM-'+state.score+'.'+(type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm');
   $('take').hidden=false
  };
  recorder.start();
  analyser.connect(output);take=t
 }catch{
  if(output)for(const track of output.stream.getTracks())track.stop()
 }
}
function pauseTake(){
 if(take?.recorder.state==='recording')take.recorder.pause()
}
function finishTake(){
 if(take&&take.recorder.state!=='inactive')take.recorder.stop()
}
