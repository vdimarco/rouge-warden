// Some phone browsers report a 980+ pixel desktop viewport. A portrait
// screen gets the full-window game regardless of that reported width.
const phoneLink=new URLSearchParams(location.search).get('view')==='portrait';
const compact=matchMedia(phoneLink?'all':'(max-width:700px), (orientation:portrait), (pointer:coarse), (max-width:1100px) and (min-aspect-ratio:6/5), (max-width:1100px) and (max-height:540px)');
let largeView=phoneLink;
try{const saved=localStorage.getItem('greenlight.large');if(saved!==null)largeView=saved==='yes'}catch{}
function applySize(){
 document.body.classList.toggle('largeCity',largeView);
 $('largeView').setAttribute('aria-pressed',String(largeView));
 $('largeView').textContent=largeView?'Extra large · On':'Extra large · Off'
}
applySize();
$('largeView').onclick=()=>{
 largeView=!largeView;
 try{localStorage.setItem('greenlight.large',largeView?'yes':'no')}catch{}
 applySize();closeSheet(options);resize()
};
const sideways=matchMedia('(orientation:landscape)');
const options=$('options'),beats=$('beats');
let dialogFrom='',beatRow=0,eraser=false;
function phoneLayout(){
 document.body.classList.toggle('handheld',compact.matches);
 const width=document.documentElement.clientWidth,height=window.innerHeight;
 const uiScale=width<height?Math.max(1,Math.min(width/390,height/790)):1;
 document.body.style.setProperty('--phoneScale',uiScale);
 document.body.classList.toggle('scaledPhone',uiScale>1.06);
}
phoneLayout();
function mobileState(){
 if((silk||!compact.matches)&&document.body.classList.contains('immersive'))leaveCinema();
 document.body.classList.toggle('running',mode==='play');
 document.body.classList.toggle('lobby',mode==='ready');
 if(!silk&&compact.matches)screenIcon();
 $('largeView').hidden=silk||sideways.matches;
 $('editBeats').hidden=!composing()||!['ready','play'].includes(mode);
 $('editBeats').textContent=mode==='ready'?'Compose':'Edit song';
 $('swap').textContent=$('other').textContent;$('swap').href=$('other').href;
 $('high').textContent=$('best').textContent;
 if(!compact.matches)return;
 if(silk){
  $('help').innerHTML='<strong>Loop 15 moths.</strong> Keep over 52% silk. '+(sideways.matches?'Tap corners or drag.':'Rotate for a wider view.');
 }else if(rush){
  $('help').textContent=rushHint
 }else if(!easy){
  $('help').innerHTML='<strong>Tap a light.</strong> Hold pads to record a loop.';
 }else{
  $('help').innerHTML='<strong>Tap a light to flip traffic and play its song.</strong>'
 }
}
function touchHud(){
 if(!compact.matches||!silk)return;
 set('flight','Flight '+Math.min(state.wave,3)+'/3');
 set('silkLeft','Silk '+Math.round((1-state.cut)*100)+'%');
 set('threadLeft','Thread '+Math.max(0,Math.round((1-state.used/maxThread)*100))+'%');
 set('targetKind','✦ '+names[state.target]+'  +'+Math.min(5,state.chain+1)*50);
 $('targetKind').style.color=jewel[state.target];
 set('chain','Chain ×'+state.chain);set('gems','◆ '+state.charge+'/4');
 set('slow',state.slow>0?'Slow · '+state.slow.toFixed(1)+'s':'Slow · 2 ◆');
 $('slow').disabled=mode!=='play'||state.charge<2||state.slow>0;
 $('mend').disabled=mode!=='play'||state.charge<2||!state.holes.length;
 $('cancelLoop').disabled=mode!=='play'||!state.path.length
}
function openSheet(el){
 dialogFrom=mode;if(mode==='play')pause();
 el.showModal()
}
function closeSheet(el,resume=true){
 if(el===beats)stopLoop();
 el.close();
 if(resume&&dialogFrom==='play'&&mode==='pause'&&!document.hidden)begin();
 dialogFrom=''
}
for(const el of [options,beats])el.oncancel=e=>{e.preventDefault();closeSheet(el)};
$('more').onclick=()=>openSheet(options);
$('dismiss').onclick=()=>closeSheet(options);
$('instructions').onclick=()=>{const prior=dialogFrom;closeSheet(options,false);guide();if(prior==='play'){guideFrom='play';controls()}};
$('againMobile').onclick=()=>{closeSheet(options,false);$('reset').click()};
$('swap').onclick=()=>closeSheet(options,false);
$('slow').onclick=()=>state.cast('slow');
$('mend').onclick=()=>state.cast('mend');
$('cancelLoop').onclick=()=>cancelPointer();
let previewClock=null,previewBeat=-1,riffIndex=-1,editorGreen=[];
function showPlayhead(step){
 previewBeat=step;
 for(const [i,b] of [...$('beatGrid').children].entries())b.classList.toggle('current',i===step);
 for(const b of $('channelPick').children){
  for(const [i,mark] of [...b.lastChild.children].entries())mark.classList.toggle('now',i===step)
 }
}
function stopLoop(){
 clearInterval(previewClock);previewClock=null;
 stopCheck();showPlayhead(-1);
 $('monitor').textContent='Play loop';$('monitor').setAttribute('aria-pressed','false')
}
function enableMonitor(){
 if(!audio())return false;
 if(mute||!level.valueAsNumber){
  mute=false;if(!level.valueAsNumber)level.value=45;
  mixLevel();controls()
 }
 return true
}
$('monitor').onclick=()=>{
 if(previewClock!==null){stopLoop();return}
 if(!enableMonitor())return;
 stopCheck();
 const start=ac.currentTime+.025;
 let next=0;
 const schedule=()=>{
  const elapsed=ac.currentTime-start;
  // Schedule against the audio clock without replaying stale beats after a stall.
  next=Math.max(next,Math.floor(elapsed*2));
  if(next*.5<=elapsed+.055){groove(next,true,Math.max(0,next*.5-elapsed));next++}
  const pos=Math.floor(elapsed*2)%16;
  if(pos!==previewBeat)showPlayhead(pos)
 };
 $('monitor').textContent='Stop loop';$('monitor').setAttribute('aria-pressed','true');
 schedule();previewClock=setInterval(schedule,25)
};
function renderBeats(){
 $('beatGrid').style.setProperty('--track',tracks[beatRow]);
 for(const [i,b] of [...$('channelPick').children].entries()){
  b.setAttribute('aria-pressed',String(i===beatRow));
  for(const [j,mark] of [...b.lastChild.children].entries())mark.classList.toggle('note',state.pattern[i][j]!==null)
 }
 for(const [i,b] of [...$('beatGrid').children].entries()){
  const val=state.pattern[beatRow][i];
  b.innerHTML='<span>'+(i+1)+'</span>'+(val===null?'·':val?'♬↑':'♪↓');
  b.setAttribute('aria-label','Beat '+(i+1)+(val===null?', empty':val?', high':', low'));
  b.classList.toggle('filled',val!==null)
 }
 showPlayhead(previewClock===null?(mode==='pause'?state.step%16:-1):previewBeat);
 const occupied=state.pattern.some(row=>row.some(v=>v!==null));
 $('demoMix').disabled=occupied&&riffIndex<0;
 set('demoMix',riffIndex<0?'Try a riff':'Next riff');
 set('studioInfo',(state.air.section?'Chorus':'Verse')+' · '+(riffIndex<0?'120 BPM':songs[riffIndex].name));
 set('clearLoop',state.air.section?'Clear chorus':'Clear verse');
 $('erase').setAttribute('aria-pressed',String(eraser))
}
function writeBeat(i,j,remove=false){
 riffIndex=-1;
 const value=state.pattern[i][j];
 const baseGreen=beats.open?editorGreen[i]:state.green[i];
 const direction=remove?null:value===null?!baseGreen:value===!baseGreen?baseGreen:null;
 state.pattern[i][j]=direction;
 state.edits++;
 if(mode!=='ready'&&j===state.step%16&&direction!==null)state.switch(i,direction);
 if(direction!==null){
  if(mode==='play')signalNote(i,j,direction);
  else if(!mute&&audio())signalNote(i,j,direction,true)
 }
 panelKey=null;render()
}
for(let i=0;i<4;i++){
 const b=document.createElement('button');
 b.innerHTML='<span>'+(i+1)+'</span>'+parts[i]+'<i aria-hidden="true">'+'<i></i>'.repeat(16)+'</i>';
 b.style.setProperty('--track',tracks[i]);b.setAttribute('aria-label','Signal '+(i+1)+' '+parts[i]);
 b.onclick=()=>{beatRow=i;renderBeats()};$('channelPick').append(b)
}
for(let i=0;i<16;i++){
 const b=document.createElement('button');
 b.onclick=()=>{writeBeat(beatRow,i,eraser);renderBeats()};
 $('beatGrid').append(b)
}
function openComposer(){
 if(!composing()||!['ready','play'].includes(mode))return;
 editorGreen=state.green.slice();riffIndex=-1;eraser=false;stopCheck();
 $('runMix').textContent=mode==='play'?'Resume':'Start shift';
 openSheet(beats);renderBeats()
}
$('editBeats').onclick=openComposer;
$('remix').onclick=()=>{
 const {sections,section}=state.air,track=song;
 seed++;init();
 Object.assign(state.air,{sections,section});
 state.pattern=sections[section];song=track;panelKey=null;render();openComposer();$('monitor').click()
};
$('doneBeats').onclick=()=>closeSheet(beats);
$('runMix').onclick=()=>{closeSheet(beats,false);begin()};
$('erase').onclick=()=>{eraser=!eraser;renderBeats()};
$('clearLoop').onclick=()=>{
 stopLoop();riffIndex=-1;state.pattern.forEach(row=>row.fill(null));eraser=false;panelKey=null;renderBeats();render()
};
$('demoMix').onclick=()=>{
 if($('demoMix').disabled)return;
 stopLoop();
 riffIndex=(riffIndex+1)%3;
 state.pattern.forEach(row=>row.fill(null));
 state.addRiff(riffIndex);
 changeSong(riffIndex,false);
 eraser=false;panelKey=null;renderBeats();render();
 if(previewClock===null)$('monitor').click()
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&beats.open)stopLoop()});

// Immersive layout also works when the browser cannot hide its own bars.
const root=document.documentElement;
const fullscreenRoot=()=>document.fullscreenElement||document.webkitFullscreenElement;
function screenIcon(){
 const expanded=document.body.classList.contains('immersive');
 const b=$('expand');
 const title=expanded?'Exit full screen':'Full screen';
 b.title=title;b.setAttribute('aria-label',title);
 b.innerHTML=svg(expanded?'<path d="M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6"/>':'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>')
}
function immersive(on){
 document.body.classList.toggle('immersive',on);
 screenIcon();requestLayout()
}
function leaveCinema(){
 immersive(false);
 if(fullscreenRoot()===root){
  const exit=document.exitFullscreen||document.webkitExitFullscreen;
  if(exit)Promise.resolve(exit.call(document)).catch(()=>{})
 }
}
$('expand').onclick=async()=>{
 if(document.body.classList.contains('immersive')){leaveCinema();return}
 immersive(true);
 const enter=root.requestFullscreen||root.webkitRequestFullscreen;
 if(!enter||navigator.standalone||matchMedia('(display-mode: fullscreen)').matches)return;
 try{await enter.call(root,{navigationUI:'hide'})}catch{/* Keep the in-page view. */}
};
function syncScreen(){
 if(fullscreenRoot()===root&&(silk||!compact.matches))leaveCinema();
 else immersive(fullscreenRoot()===root)
}
document.addEventListener('fullscreenchange',syncScreen);
document.addEventListener('webkitfullscreenchange',syncScreen);

if(location.protocol!=='file:'){
 for(const [rel,href] of [['manifest','./game.webmanifest'],['apple-touch-icon','./assets/radio-192.png']]){
  const link=document.createElement('link');link.rel=rel;link.href=href;document.head.appendChild(link)
 }
}
