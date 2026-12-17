// Signal pads double as presets. Automated changes never override the listener.
const advancedLink=new URLSearchParams(location.search).get('mode')==='advanced';
let easy=false,rush=!advancedLink;
const composing=()=>!silk&&!rush&&!easy;
const rushHint='Tap gold before the ring fills · '+rushRules.goal+' hits';
const pads=songs.map(({name,style},i)=>{
 const b=document.createElement('button');b.style.setProperty('--track',tracks[i]);
 b.innerHTML='<b>'+(i+1)+'</b><span><strong>'+name+'</strong><small>'+style+'</small></span><em>♪</em>';
 b.setAttribute('aria-label',(i+1)+' '+name);
 b.onclick=()=>flip(i);b.title='Flip signal '+(i+1)+' and play '+name;
 $('pads').append(b);return b
});
function bestKey(){return silk?'jam.v4.silk':rush?'jam.harbor.rush':easy?'jam.harbor.easy':'jam.harbor.live'}
function flip(i){
 if(silk||!['ready','play'].includes(mode))return;
 if(mode==='ready')begin(i);
 else{audio();if(!composing())changeSong(i)}
 state.perform(i);
 if(composing())signalNote(i,state.step,state.green[i]);
 radioUI()
}
function nextSong(){
 if(silk||!['play','ready'].includes(mode))return;
 audio();stopCheck();changeSong((song+1)%4);
 if(mode==='ready'&&!mute){
  for(let j=0;j<8;j++)groove(j,true,.5*j);
  stopCheck.timer=setTimeout(stopCheck,4400)
 }
 radioUI()
}
function chooseMode(v){
 if(!silk&&mode!=='play'&&mode!=='pause'&&mode!=='guide'){
  if(v==='advanced'&&composing()&&mode==='ready'){openComposer();return}
  easy=v==='easy';rush=v==='rush';init();
  if(composing())openComposer()
 }
}
// The request display is driven by the same clock as the traffic. Pausing
// the shift also freezes the phrase, its progress bar and the bonus.
const airDisplay=$('onAir'),keysOnAir=[...$('phrase').children];
function recordMode(){
 const recording=state.air.recording;
 $('recordMode').setAttribute('aria-pressed',String(recording));
 $('recordMode').textContent=recording?'● Rec':'♪ Jam';
 $('recordMode').title=recording?'Recording changes · Tap to protect your loop':'Loop protected · Tap to record'
}
$('recordMode').onclick=()=>{
 if(!composing()||mode!=='play')return;
 const a=state.air;
 a.recording=!a.recording;
 a.notice=a.recording?'Recording your taps':'Jam · Loop protected';
 a.noticeUntil=state.t+1.45;
 recordMode()
};
function livePanel(){
 const a=state.air;
 if(!a||mode!=='play')return;
 const done=a.index===a.phrase.length,drop=a.dropUntil>state.t;
 const wrap=a.round>11;
 const request=wrap?'Finale':done?(drop?'2× crossings':'Freestyle'):a.feedbackUntil>state.t?a.feedback:'Tap in order';
 set('airTitle',request);
 set('airTally','★ '+a.completed+'/11');
 airDisplay.classList.toggle('boost',drop);
 airDisplay.classList.toggle('late',!done&&a.deadline-state.t<2);
 airDisplay.classList.toggle('answered',done);
 const remaining=wrap?(state.duration-state.t)/2:(a.deadline-state.t)/8;
 $('airTime').style.transform='scaleX('+clip(remaining,0,1)+')';
 set('airReward',wrap?'Keep moving!':drop?'+'+a.bonus+'  ·  '+Math.ceil(a.dropUntil-state.t)+'s':a.chain+' in a row');
 for(const [j,b] of keysOnAir.entries()){
  const n=a.phrase[j];
  b.hidden=n===undefined;
  if(n===undefined)continue;
  if(b.dataset.row!==String(n)){
   b.dataset.row=n;b.style.setProperty('--track',tracks[n])
  }
  b.classList.toggle('played',j<a.index);
  b.classList.toggle('next',j===a.index);
  const text=j<a.index?'✓':String(n+1);
  if(b.textContent!==text)b.textContent=text
 }
}
function radioUI(){
 if(silk)return;
 livePanel();
 const playing=mode==='play',cue=playing?state.cue:-1;
 const active=song>=0,muted=mute||!level.valueAsNumber;
 let songLabel=active?songs[song].name:'Shuffle';
 set('songName',songLabel);
 set('songState',muted?'Muted':composing()?'Drums':!active?'Music':playing?'On air':checkVoices.length?'Preview':'Selected');
 $('skip').style.setProperty('--track',active?tracks[song]:mint);
 $('skip').classList.toggle('playing',!muted&&(playing||!!checkVoices.length));
 for(let i=0;i<4;i++){
  const b=pads[i],hot=cue===i||rush&&playing&&state.risk[i]>=rushRules.gold,live=composing()?playing&&state.flash[i]>0:song===i;
  b.classList.toggle('wanted',playing&&state.air?.phrase[state.air.index]===i);
  b.classList.toggle('danger',playing&&composing()&&state.risk[i]>.6&&state.redWait[i]>state.limit*.6);
  b.classList.toggle('urgent',rush&&hot&&state.risk[i]>=rushRules.urgent);
  b.classList.toggle('hot',hot);
  const name=(i+1)+' '+(composing()?parts[i]:songs[i].name)+(hot?' · Flip now':'');
  if(b.getAttribute('aria-label')!==name)b.setAttribute('aria-label',name);
  b.classList.toggle('tuned',live);
  b.disabled=!playing&&mode!=='ready';
  if(b.getAttribute('aria-pressed')!==String(live))b.setAttribute('aria-pressed',String(live));
  const tag=composing()?(state.air.recording?'Record':'Jam'):hot?'Flip now':songs[i].style;
  if(b.querySelector('small').textContent!==tag)b.querySelector('small').textContent=tag;
  const sym=hot?'↻':live?'♫':'♪';
  if(b.lastChild.textContent!==sym)b.lastChild.textContent=sym;
 }
 if(rush){
  set('rescue',state.hits+'/'+rushRules.goal+' hits · ×'+Math.min(5,Math.max(1,state.streak)));
  $('rescue').classList.toggle('complete',state.hits>=rushRules.goal)
 }
 if(easy&&playing){
  set('go',cue<0?'All clear':'Flip '+(cue+1));
  $('go').classList.toggle('waiting',cue<0);
  $('go').setAttribute('aria-disabled',String(cue<0));
  set('tip',cue<0?'Watch for the next flashing light.':compact.matches?'Tap the gold pad or the Flip button.':'Tap the flashing light or press Space to flip it.');
  set('rescue',state.saves+' auto-save'+(state.saves===1?'':'s'))
 }
}
function radioControls(){
 const locked=['guide','pause','play'].includes(mode);
 document.body.classList.toggle('studio',composing());
 for(const [i,b] of pads.entries()){
  b.querySelector('strong').textContent=composing()?parts[i]:songs[i].name;
  b.title=composing()?'Record '+parts[i]+' and switch light '+(i+1):'Flip signal '+(i+1)+' and play '+songs[i].name
 }
 $('recordMode').hidden=airDisplay.hidden=!composing()||mode!=='play';
 if(composing())recordMode();
 $('remix').hidden=!composing()||mode!=='end';
 document.body.classList.toggle('direct',!silk&&(easy||rush));
 document.body.classList.toggle('rush',!silk&&rush);
 $('rush').setAttribute('aria-pressed',String(rush));$('rush').disabled=locked;
 $('easy').setAttribute('aria-pressed',String(easy));$('advanced').setAttribute('aria-pressed',String(!easy&&!rush));
 $('easy').disabled=locked;$('advanced').disabled=locked;
 $('difficulty').hidden=locked||silk;
 $('rescue').hidden=silk||!(easy||rush)||!locked;
 $('skip').setAttribute('aria-label',composing()?'Next drum backing':'Next song');
 $('skip').title=composing()?'Next drum backing · N':'Next song · N';
 $('skip').disabled=mode!=='play'&&mode!=='ready';
 $('go').classList.remove('waiting');$('go').removeAttribute('aria-disabled');
 if(!silk){
  $('help').innerHTML=rush?'<strong>'+rushHint+'</strong>. Press 1–4 or tap a light. Early flips break your streak.':easy?'<strong>Tap a number to flip its light and pick a song.</strong> Follow the flashing cue for 60 seconds.':'<strong>Play requests with 1–4.</strong> Clear traffic and finish 8 requests for gold. J toggles recording.';
  if(easy)set('rescue',state.saves+' auto-save'+(state.saves===1?'':'s'));
  radioUI()
 }
}
for(const id of ['easy','rush','advanced'])$(id).onclick=()=>chooseMode(id);
$('skip').onclick=nextSong;
$('leave').onclick=()=>{if(!silk&&mode==='pause')init()};
