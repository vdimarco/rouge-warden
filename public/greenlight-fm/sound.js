// A single signal path for the station, gameplay sounds and stereo check.
let analyser,limiter,noise,checkVoices=[],soundReturn=false;
const mixer=$('mixer'), level=$('volume'), output=$('output');
function mixLevel(){
 if(gain)gain.gain.setTargetAtTime(mute?0:level.valueAsNumber/100,ac.currentTime,.008);
 $('vol').textContent=level.value+'%';
 $('silence').textContent=mute?'Unmute':'Mute';
 $('sound').classList.toggle('quiet',mute||!level.valueAsNumber)
}
function audioError(){
 $('audioNotice').hidden=false;
 $('mixState').textContent='Audio unavailable. Try Test sound again or check the browser output.';
}
function audio(){
 try{
  if(!ac){
   try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
   ac=new AudioContext({latencyHint:'interactive'});
   limiter=ac.createDynamicsCompressor();limiter.threshold.value=-14;limiter.ratio.value=7;limiter.knee.value=8;limiter.attack.value=.003;limiter.release.value=.14;
   gain=ac.createGain();gain.gain.value=0;
   analyser=ac.createAnalyser();analyser.fftSize=2048;
   limiter.connect(gain).connect(analyser).connect(ac.destination);
   noise=ac.createBuffer(1,Math.ceil(ac.sampleRate*.2),ac.sampleRate);
   const a=noise.getChannelData(0),r=random(94);
   for(let i=0;i<a.length;i++)a[i]=r()*2-1;
   ac.onstatechange=()=>{if(ac.state==='running')$('audioNotice').hidden=true;else if(!mute)audioError()};
   mixLevel()
  }
  if(ac.state!=='running')ac.resume().then(()=>{$('audioNotice').hidden=ac.state==='running'}).catch(audioError);
  return true
 }catch{audioError();return false}
}
function tone(freq,volume,duration,type='sine',delay=0,end=0,pan=0,test=false,music=false){
 if(!ac||mute||(!test&&mode!=='play'))return;
 const t=ac.currentTime+delay+.006,env=ac.createGain(),hiss=type==='noise';
 const o=hiss?ac.createBufferSource():ac.createOscillator();
 let src=o;
 if(hiss){
  o.buffer=noise;
  const hp=ac.createBiquadFilter();hp.type='highpass';hp.frequency.value=freq;o.connect(hp);src=hp
 }else{
  o.type=type;o.frequency.value=freq;
  if(end){o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+duration*.76)}
 }
 env.gain.setValueAtTime(.00001,t);env.gain.linearRampToValueAtTime(volume,t+.009);
 env.gain.exponentialRampToValueAtTime(volume*.34,t+duration*.37);
 env.gain.exponentialRampToValueAtTime(.00001,t+duration);
 src.connect(env);
 const bus=music&&musicBus?musicBus:limiter;
 if(pan&&ac.createStereoPanner){const p=ac.createStereoPanner();p.pan.value=pan;env.connect(p).connect(bus)}
 else env.connect(bus);
 o.start(t);o.stop(t+duration+.01);
 if(test){
  checkVoices.push(o);
  o.onended=()=>{const i=checkVoices.indexOf(o);if(i>=0)checkVoices.splice(i,1)}
 }
}
const play=tone;
// Four two-second bars. Each lane plays over the beat's matching chord.
const roots=[45,41,48,43],harmony=[[0,3,7,10],[0,4,7,11],[0,4,7,14],[0,4,7,10]];
const hz=n=>440*2**((n-69)/12);
function bar(i){return (i>>2)%4}
function trafficNote(lane,step,delay){
 const b=bar(step),f=hz(roots[b]+harmony[b][lane%4]+(lane>=4?24:12));
 const p=lane%2?.34:-.34;
 if(composing()){tone(f,.026,.23,'sine',delay,0,p);return}
 tone(f,.067,.49,'sine',delay,0,p);tone(f*2,.014,.22,'sine',delay,0,p)
}
// All four arrangements share a clock and harmony. A new pick can join mid-bar.
const songs=[
 {name:'Mint Cruise',style:'Synth pop',lead:[76,79,81,84,81,76,72,69,67,72,76,79,74,71,67,74]},
 {name:'Sun Taxi',style:'Disco',lead:[69,72,76,79,72,69,65,64,72,76,79,83,79,74,71,67]},
 {name:'Blue Pier',style:'Lo-fi',lead:[72,76,71,69,69,67,64,60,64,67,71,74,71,69,67,62]},
 {name:'Rush Hour',style:'Arcade',lead:[81,84,88,84,81,77,72,76,79,84,83,79,74,79,83,86]}
];
let song=-1,previous=-1,musicBus;
function changeSong(i,hit=true){
 const fresh=song!==i;
 song=i;previous=i;
 if(ac&&fresh){
  const old=musicBus;
  if(old){
   old.gain.setTargetAtTime(.00001,ac.currentTime,.035);
   setTimeout(()=>old.disconnect(),350)
  }
  musicBus=ac.createGain();musicBus.connect(limiter)
 }
 if(hit&&mode==='play'){
  const b=bar(state.step);
  const notes=[[0,1,2],[2,1,3],[3,2,1],[0,2,3]][i];
  notes.forEach((n,j)=>tone(hz(roots[b]+24+harmony[b][n]),.092,.26,i===3?'triangle':'sine',j*.068,0,(i-1.5)*.25));
 }
}
function groove(i,preview=false,offset=0){
 const track=Math.max(0,song),b=bar(i),beat=i%4,root=roots[b],part=(i>>4)%3;
 const hit=(f,v,d,type='sine',lag=0,end=0,p=0)=>tone(f,v,d,type,offset+lag,end,p,preview,true);
 const note=songs[track].lead[i%16],chord=harmony[b];
 const key=(j,v,d,lag=0,type='sine')=>hit(hz(root+12+chord[j]),v,d,type,lag,0,(j-1.5)*.25);
 const studio=composing(),fill=studio&&!preview&&state.air.fill;
 const chorus=studio&&(preview?state.air.section:state.sectionAt(i))===1;
 const rolling=fill&&i>=fill.start&&i<fill.end;
 // Pull the kick out under the roll, keeping every pad and the traffic live.
 if(rolling){
  const age=i-fill.start,count=age<1?2:age<3?4:8;
  for(let n=0;n<count;n++){
   const lag=.5*n/count,pan=n%2?.22:-.22;
   const lift=Math.min(4,age+n/count);
   hit(145+lift*38,.09,.115,'triangle',lag,98+lift*24,pan);
   hit(1100+lift*290,n%2?.046:.074,.093,'noise',lag,0,pan)
  }
 }else{
  if(studio&&!preview&&(i===fill?.end||i===state.air.lastReturn)){
   hit(184,.28,.42,'sine',0,38);
   hit(3300,.115,.19,'noise');
   for(let n=0;n<3;n++)hit(hz(root+24+chord[n]),.079,.68,'triangle',n*.025,0,(n-1)*.45)
  }
  if(beat%2===0||track===1||chorus)hit(157,.26,.22,'sine',0,42);
  if(beat%2){hit(168,.092,.14,'triangle',0,95);hit(1700,track===2?.035:.074,.16,'noise')}
  hit(6100,track===2?.02:.046,.067,'noise',track===2?.29:.25,0,.22);
  if(track===1||track===3)hit(7200,.026,.05,'noise',.125,0,-.26);
 }
 if(studio){
  const score=preview?state.pattern:state.scoreAt(i);
  playParts(score,i,preview,offset);
  if(chorus&&!rolling){
   // Answer the player's highest voice between beats, over a moving bass.
   const lane=score.findLastIndex(row=>row[i%16]!==null);
   const pitch=lane<0?root+24+chord[beat%3]:partPitch(lane,i,score[lane][i%16])+[24,12,0,-12][lane];
   hit(hz(root+(beat===3?7:0)),.16,.29,'triangle',.25);
   hit(hz(pitch),.094,.26,'triangle',.25,0,beat%2?.32:-.32);
   hit(5800,.03,.09,'noise',.375)
  }
  // Leave space for the player. Successful requests echo their own voicing.
  if(!beat){
   hit(hz(root),.069,1.3,'sine');
   key(1,.036,1.5);key(2,.035,1.45,.02)
  }
  if(!preview&&state.air.dropUntil>state.t){
   const row=score.findLastIndex(r=>r[i%16]!==null);
   if(row>=0){
    const pitch=partPitch(row,i,score[row][i%16]);
    hit(hz(pitch+(row<2?12:-12)),.07,.33,'sine',.25,0,.23)
   }
   hit(6600,.031,.09,'noise',.375)
  }
  return
 }
 if(track===0){
  hit(hz(root-(beat===2?5:12)),.18,.53,'triangle');
  if(!beat||beat===2)for(let j=0;j<4;j++)key(j,.068,.99,.012*j);
  hit(hz(note),.088,.59,'triangle',beat%2?.23:0,0,-.13);
  hit(hz(note),.025,.42,'sine',.375,0,.37)
 }else if(track===1){
  hit(hz(root-12),.22,.23,'triangle');hit(hz(root+(beat%2?7:0)),.13,.21,'triangle',.25);
  for(let j=0;j<3;j++)key(j,.09,.18,.24,'triangle');
  hit(hz(note),.105,.34,'sine');hit(hz(note+12),.04,.22,'sine',.19)
 }else if(track===2){
  if(beat%2===0){
   hit(hz(root-12),.22,1.06);
   for(let j=0;j<4;j++)key(j,.077,1.4,j*.026)
  }
  hit(hz(note),.155,.87,'sine',beat%2?.08:0);
  hit(hz(note+19),.023,.19,'sine',beat%2?.08:0)
 }else{
  hit(hz(root-12),.14,.44,'triangle');
  for(let j=0;j<4;j++)key([0,1,2,3,2,1][(j+part)%6],.044,.134,j*.125,'square');
  hit(hz(note),.067,.25,'triangle');hit(hz(note-12),.055,.17,'triangle',.25)
 }
}
function stopCheck(){
 for(const o of checkVoices)o.stop();checkVoices=[];clearTimeout(stopCheck.timer);
 $('check').textContent='Test sound';
}
function testAudio(){
 if(checkVoices.length){stopCheck();return}
 if(!audio())return;
 mute=false;if(!level.valueAsNumber)level.value=45;mixLevel();controls();
 $('check').textContent='Stop test';
 if(!silk)for(let i=0;i<8;i++)groove(i,true,.5*i);
 else for(let i=0;i<12;i++)tone(hz([64,67,71,76,79,76][i%6]),.14,1,'sine',i*.32,0,0,true);
 stopCheck.timer=setTimeout(stopCheck,4400)
}
function channel(p){
 stopCheck();if(!audio())return;
 mute=false;if(!level.valueAsNumber)level.value=45;mixLevel();controls();
 for(let n=0;n<3;n++)tone(hz([60,64,67][n]),.18,.51,'sine',n*.2,0,p,true);
 stopCheck.timer=setTimeout(stopCheck,970)
}
async function routes(){
 output.replaceChildren(new Option('System default',''));
 const devices=navigator.mediaDevices;
 const direct=!!ac?.setSinkId;
 if(direct&&devices?.enumerateDevices)try{
  for(let d of await devices.enumerateDevices())if(d.kind==='audiooutput'&&d.deviceId&&d.deviceId!=='default'&&d.label)output.add(new Option(d.label,d.deviceId));
 }catch{}
 if(direct&&devices?.selectAudioOutput)output.add(new Option('Choose another speaker…','pick'));
 if(ac?.sinkId&&!Array.from(output.options).some(o=>o.value===ac.sinkId))output.add(new Option('Selected output',ac.sinkId));
 output.value=ac?.sinkId||'';
 output.disabled=output.options.length<2;
 $('routeTip').textContent=output.disabled?'This browser uses your system output. Select speakers in your computer’s audio settings.':'Select a speaker for this game or follow your system output.'
}
output.onchange=async()=>{
 try{
  const id=output.value==='pick'?(await navigator.mediaDevices.selectAudioOutput()).deviceId:output.value;
  await ac.setSinkId(id);await routes()
 }catch{output.value=ac.sinkId||'';$('routeTip').textContent='Output unchanged. Choose a device in system audio settings.'}
};
const samples=new Float32Array(2048);
function measure(){
 if(!mixer.open)return;
 if(analyser&&ac.state==='running'){
  analyser.getFloatTimeDomainData(samples);
  let sum=0;for(let x of samples)sum+=x*x;
  const rms=Math.sqrt(sum/samples.length);
  $('mixState').textContent=mute?'Muted':level.valueAsNumber===0?'Volume at zero':rms>.0001?'Audio signal  '+Math.round(20*Math.log10(rms))+' dBFS':'Ready for sound test';
  $('vu').value=rms>.0001?Math.max(0,60+20*Math.log10(rms)):0
 }
 requestAnimationFrame(measure)
}
function showMixer(){
 if(mixer.open)return;
 soundReturn=mode==='play';if(soundReturn)pause();
 mixer.showModal();audio();routes();measure()
}
mixer.onclose=()=>{stopCheck();if(soundReturn&&mode==='pause'&&!document.hidden)begin()};
$('done').onclick=()=>mixer.close();
$('check').onclick=testAudio;
$('left').onclick=()=>channel(-1);$('right').onclick=()=>channel(1);
function toggleMute(){audio();mute=!mute;if(!mute&&!level.valueAsNumber)level.value=45;mixLevel();controls()}
$('silence').onclick=toggleMute;level.oninput=()=>{mute=false;mixLevel();controls()};
$('sound').onclick=showMixer;$('audioNotice').onclick=showMixer;
function reviveAudio(){if(ac&&!mute&&ac.state!=='running'&&!document.hidden)audio()}
document.addEventListener('pointerdown',reviveAudio,true);
document.addEventListener('touchend',reviveAudio,{passive:true,capture:true});
window.addEventListener('pageshow',reviveAudio);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCheck()});

// Advanced uses the radio's rhythm section. Its melody comes from the lights.
// Voicings follow the same four chords in the editor and on air.
const parts=['Bass','Keys','Pluck','Bells'];
function partPitch(row,step,high){
 const b=bar(step),ch=harmony[b];
 return roots[b]+[high?0:-5,12+ch[high?1:0],24+ch[high?2:1],36+ch[high?2:0]][row]
}
function pickup(row,step,high){
 tone(hz(partPitch(row,step,high)),.068,.105,'sine',0,0,(row-1.5)*.25,false,true)
}
function signalNote(row,step,high,preview=false,delay=0){
 if(high===null)return;
 const b=bar(step),ch=harmony[b],pitch=partPitch(row,step,high);
 const note=(n,v,d,wave='sine',lag=0)=>tone(hz(n),v,d,wave,delay+lag,0,(row-1.5)*.26,preview,true);
 switch(row){
  case 0:
   note(pitch,.28,.48,'triangle');note(pitch-12,.145,.44);note(pitch+12,.092,.22,'triangle');break;
  case 1:
   for(let k=0;k<3;k++)note(roots[b]+12+ch[k+(high?1:0)],.126,.82,'sine',k*.014);
   note(pitch+12,.065,.27,'triangle');break;
  case 2:
   note(pitch,.183,.32,'triangle');note(pitch+12,.052,.12);note(pitch,.055,.18,'sine',.25);break;
  case 3:
   note(pitch,.13,.82);note(pitch+12,.024,.27);note(pitch-12,.052,.39);break
 }
}
function playParts(pattern,step,preview=false,offset=0){
 for(let i=0;i<4;i++)signalNote(i,step,pattern[i][step%16],preview,offset)
}
