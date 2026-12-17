// Preserve the original indices for the city and vehicle sheets.
const artwork=['harbor',,'vehicles','pocket','vertical'].map(name=>'assets/'+name+'.webp');
const images=artwork.map(src=>{const image=new Image();image.src=src;return image});
let pins=false,guideFrom='',boardWidth=1200;
let silk=false,mode='ready',state,pointer,drag=null,mute=false,ac,gain,visual=0,fx=[],lastFrame=0,best=0,frames=[],st=0,acc=0,seed=19;
const perf=new URLSearchParams(location.search).has('bench');
if(perf)easy=rush=false;
let chord=[0,3,5,7,10,12,15,17],voices=new Set();
function effect(key,a,b,k,fast){
 if(key==='answer'){
  const q=townCross[a];
  if(b)play(1100,.048,.13,'sine',.042);
  for(let j=0;j<9;j++){
   const angle=tau*j/9;
   fx.push({x:q.x+Math.cos(angle)*39,y:q.y+Math.sin(angle)*39,vx:Math.cos(angle)*119,vy:Math.sin(angle)*119,l:.42,col:tracks[a]})
  }
 }else if(key==='drop'){
  const root=roots[bar(state.step)];
  harmony[bar(state.step)].forEach((n,i)=>play(hz(root+24+n),.14,.55,'sine',i*.06));
  for(let j=0;j<44;j++){
   const angle=tau*j/44,speed=50+(j%7)*22;
   fx.push({x:600,y:270,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,l:.7+j%4*.1,col:tracks[j%4]})
  }
 }else if(key==='section'||key==='return'){
  for(const [i,q] of townCross.entries())for(let j=0;j<12;j++){
   const angle=tau*j/12;
   fx.push({x:q.x+Math.cos(angle)*38,y:q.y+Math.sin(angle)*38,vx:Math.cos(angle)*95,vy:Math.sin(angle)*95,l:.38,col:key==='return'?gold:tracks[i]})
  }
 }else if(key==='miss'){
  play(196,.08,.14,'triangle',0,130)
 }else if(key==='gold'){
  play([880,1046.5,1318.5,1568][a],.09,.2,'sine',0,0,tall?(a<2?-.45:.45):(a%2?.45:-.45))
 }else if(key==='hit'||key==='early'){
  const hit=key==='hit';
  if(hit)play(660+Math.min(5,state.streak)*110,.12,.18,'sine',.065);
  else play(185,.11,.18,'triangle',0,100)
 }else if(key==='note'){
  if((!composing()||b)&&!voices.has(a)){voices.add(a);trafficNote(a,state.step,(.125-state.t%.125)%.125)}
  if(b&&!composing())play(140,.17,.25,'sine',0,38);
  if(b)fx.push({x:townCross[k].x+(tall?(townCross[k].x>600?-64:64):42),y:townCross[k].y-12,l:1,text:'+'+(fast?100:50)*(state.air?.dropUntil>state.t?2:1),col:gold});
 }else if(key==='beat'){
  voices.clear();
  if(!composing())groove(a)
 }else if(key==='switch'||key==='edit'){
  if(!composing())play([440,523.25,659.25,784][a],.14,.36,'sine')
 }else if(key==='start')play(510,.08,.2,'triangle');
 else if(key==='cut'){
  cutLayer(a);fabricLayer();let m=b[0];
  for(let i=0;i<3+b.length;i++)play(329.63*2**(chord[i%8]/12),.16,.8,'sine',i*.048);
  for(let z of b)for(let i=0;i<27;i++)fx.push({x:z.x,y:z.y,vx:Math.cos(i*4)*Math.random()*120,vy:Math.sin(i*4)*Math.random()*120,l:.55+Math.random()*.44,col:[gold,'#ffbeae','#fff7de'][i%3]});
  fx.push({x:m.x,y:m.y,l:1.25,text:(fast?'✦ ':'')+(b.length>1?b.length+'×  ':'')+'+'+k,col:gold})
 }else if(key==='repair'){
  cloth=sheet();silkArt(cloth);for(let h of state.holes)cutLayer(h);fabricLayer();
  fx.push({x:(a.x+a.r)/2,y:(a.y+a.b)/2,text:'MENDED',l:1.1,col:gold});
 }else if(key==='break'){
  play(1240,.15,.5,'triangle',0,310);fx.push({x:a.x,y:a.y,l:1.2,text:'CROWN BROKEN',col:gold})
 }else if(key==='cast'){
  for(let i=0;i<5;i++)play(220*2**(chord[i]/12),.16,.9,'sine',i*.08)
 }else if(key==='snap')play(210,.12,.18,'triangle',0,80)
}
const svg=(s,w=20)=>'<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+s+'</svg>';
function controls(){
 $('pause').innerHTML=svg(mode==='pause'?'<path d="M7 4 20 12 7 20Z"/>':'<path stroke-width="3.5" d="M8 6v12m8-12v12"/>');
 $('pause').setAttribute('aria-label',mode==='pause'?'Resume':'Pause');
 $('sound').innerHTML=svg('<path d="M3 9h4l5-4v14l-5-4H3Z"/>'+(mute?'<path d="m16 10 5 5m0-5-5 5"/>':'<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>'));
 $('sound').innerHTML+='<span>'+((mute||!level.valueAsNumber)?'Muted':'Sound')+'</span>';
 $('reset').innerHTML=svg('<path d="M4 5v6h6M4 11a8 8 0 1 1 1 6"/>');
 $('go').classList.toggle('live',mode==='play');
 $('go').textContent=mode==='play'?'Pause':mode==='pause'?'Resume':mode==='end'?'Play again':silk?'Start flight':'Start shift';
 $('over').hidden=mode==='play'||mode==='ready';
 $('guide').hidden=mode!=='guide';
 $('desc').hidden=mode==='guide';
 $('leave').hidden=silk||mode!=='pause';$('leave').textContent='End shift';
 radioControls();mobileState();touchHud();
 if(mode==='guide'){
  $('result').textContent=silk?'Threadbare':'Greenlight FM';
  $('msg').textContent=silk?'The golden needle':composing()?'Radio requests':'Run the rush hour';
  $('guide').innerHTML=silk?
   '<p><strong>Loop.</strong> Aim ahead of the moth. Drag around its body and return to the ring. Or click corners, then the start. Esc cancels.</p><p><strong>Chain.</strong> A starred catch earns one gem and grows your bonus up to +250 per moth. Other catches reset the chain.</p><p><strong>Spend two gems.</strong> S slows moths for 5s. F mends the largest hole. Pairs mend the oldest hole for free.</p><p><strong>Win.</strong> Catch 15 with over 52% silk. Ember moths start dashing in flight two. Loop the crown twice or with a partner in flight three.</p>':
   rush?'<p><strong>Land '+rushRules.goal+' hits in 60 seconds.</strong> Tap a gold light or its song pad. A full ring ends your shift. No auto-saves.</p><p><strong>Watch the queues.</strong> Buses and longer lines fill rings faster. Traffic speeds up at 20 and 40 seconds. A flashing red outline means the light is still playable but almost full.</p><p><strong>Build a streak.</strong> Hits earn up to 5× bonus points. An early flip clears the ring but breaks the streak. Tap the radio to change music alone.</p>':
   easy?'<p><strong>Listen.</strong> Start shift picks music. Each numbered button flips one light and switches to its track. Click the radio or press N for music alone.</p><p><strong>Watch.</strong> The gold ring marks a waiting queue. Click that light, its matching button or press Space to help it.</p><p><strong>Last 60 seconds.</strong> You get two automatic saves. After that, an 18-second red-light wait ends the shift. Press P to pause.</p>':
   (compact.matches?'<p><strong>Play a part.</strong> Hold a pad and slide left for low notes or right for high. Stack parts with two fingers. Play requested numbers in order, with any extra notes you like. Tap a street light to clear a queue without recording.</p>':
    '<p><strong>Play a part.</strong> Click a light or press 1–4 to record its instrument. The notes also control traffic. Follow the requests in order and add extra notes anywhere.</p>')+
   '<p><strong>Mix.</strong> Rec snaps your part to the beat. Your loop plays the lights every 8 seconds. Switch to Jam to improvise without changing it. N changes the drum backing.</p><p><strong>Arrange.</strong> Verse and Chorus switch on the next bar. Chorus starts as a copy. Hold Fill for at least two beats and release on the cue for +100.</p><p><strong>Go gold.</strong> Complete 8 of 11 requests and survive 90 seconds. Play on the beat for extra points. Each completed phrase doubles crossing points for four seconds.</p>';
  if(compact.matches){
   $('guide').innerHTML=$('guide').innerHTML.replace('Or click corners, then the start. Esc cancels.', 'Or tap corners and finish at the first one. Tap Cancel stitch to start over.').replace('S slows moths for 5s. F mends the largest hole.', 'Tap Slow for five seconds of slower flight or Mend to fix the largest hole.').replace('Click the radio or press N','Tap the radio or the song title').replace('Click that light, its matching button or press Space to help it.', 'Tap the light, its matching pad or Flip.').replace('Press P to pause.', 'Tap the pause icon to take a break.').replace('Press 1–4 or click the lights.', 'Tap a pad or a light.').replace('N changes the drum backing.', 'Tap the song title to change the drum backing.')
  }
  $('again').textContent=guideFrom==='play'?'Resume':'Back';
 }
 $('go').disabled=mode==='guide';$('pause').disabled=mode==='guide';
 $('arena').style.cursor=silk&&mode==='play'?'none':silk?'crosshair':'pointer';
 if(mode==='pause'||mode==='end'){
  $('again').textContent=mode==='pause'?'Resume':'Play again';
  $('result').textContent=(mode==='pause'?'Paused':'Final score')+'   /   '+state.score;
  $('msg').textContent=mode==='pause'?(silk?'Thread on hold':'Off air'):state.end;
  $('desc').textContent=silk?state.caught+' caught · '+Math.round(100-state.cut*100)+'% silk left · Best chain ×'+state.peak+' · '+state.repaired+' mended':rush?state.hits+'/'+rushRules.goal+' hits · Best streak '+state.peak+' · '+Math.floor(state.t)+'s survived'+(state.end&&state.hits<rushRules.goal?' — Tap gold before the ring fills.':''):state.cars+' crossing'+(state.cars===1?'':'s')+' · '+state.bonus+' express bonus'+(state.bonus===1?'':'es')+' · '+state.edits+' edit'+(state.edits===1?'':'s');
  if(composing()){
   const a=state.air;
   $('leave').hidden=false;
   $('leave').textContent=mode==='pause'?'Finish take':'Menu';
   $('remix').textContent='Remix';
   if(mode==='end'&&state.end==='Rush hour cleared'){
    $('msg').textContent=a.completed===11?'Platinum record':a.completed>=8?'Gold record':a.completed>=4?'Silver record':'Bronze record'
   }
   $('desc').textContent=a.completed+'/11 requests · '+a.perfectTotal+' on beat · Best streak '+a.best+(a.drops?' · '+a.drops+' perfect drop'+(a.drops===1?'':'s'):'')+
    (mode==='end'&&state.end.startsWith('Gridlock')?' · Flip a red queue before it fills.':a.completed<8?' · Get 8 for gold.':'')
  }
 }
}
function fabricLayer(){
 blit(base,night);blit(base,cloth)
}
function resize(){
 panelKey=null;
 boardWidth=arena.clientWidth;
 scale=clip(arena.clientWidth*devicePixelRatio/W,1,1.6);if(!silk&&arena.clientWidth*devicePixelRatio<W)scale=Math.min(1.8,2*arena.clientWidth*devicePixelRatio/W);if(compact.matches)scale=clip(boardWidth*Math.min(3,devicePixelRatio)/W,.78,1.25);
 lc=layer(loop,104);
 if(silk){
  camera=null;ctx=layer(arena);
  if(!wings.length)wings=[0,1,2].map(makeWing);
  cloth=sheet();silkArt(cloth);night=sheet();cosmos(night);
  for(let h of state.holes)cutLayer(h);
  base=sheet();fabricLayer()
 }else{
  townLayout(document.querySelector('header').getBoundingClientRect().bottom,$('pads').getBoundingClientRect().top);
  // Anchor to the camera, so it stays between the two roads on short phones.
  airDisplay.style.top=tall?((camera.top+camera.zoom*270)/camera.h*100)+'%':'';
  if(tall)document.body.style.setProperty('--hintY', (camera.top+camera.zoom*270+(innerHeight<=680?88:102)*Math.max(1,Math.min(innerWidth/390,innerHeight/790)))+'px');
  ctx=cityLayer(arena);base=cityLayer(document.createElement('canvas'));
  if(camera)boardWidth=camera.zoom*W;
  cityArt(base);if(beats.open)renderBeats()
 }
 render()
}
function init(playing=false){
 stopPlayer();discardTake();
 $('meter').textContent='';
 pins=false;document.title="Greenlight FM";mode=playing?'play':'ready';visual=0;fx=[];pointer=null;drag=null;acc=0;voices.clear();frames=[];st=0;
 stopCheck();song=-1;lastFrame=0;

 state=new City(seed,effect,easy,rush);
 best=0;try{best=Number(localStorage.getItem(bestKey()))||0}catch{}
 document.body.classList.toggle('silk',silk);
 $('logo').innerHTML=svg(silk?'<path d="M12 8C0-4 0 13 9 13 1 19 9 24 12 15 15 24 23 19 15 13 24 13 24-4 12 8Z"/><path d="M12 16V7l-2-4m2 4 2-4"/>':'<path stroke-width="2.5" d="M2 10v4m5-8v12m5-15v18m5-14v10m5-8v6"/>',40);
 if(!silk)$('logo').innerHTML='<svg width="52" height="41" viewBox="0 0 52 41" fill="none"><path d="M7 10 35 1" stroke="#ffb563" stroke-width="2.5" stroke-linecap="round"/><rect x="1" y="9" width="50" height="32" rx="8" fill="#21615f"/><rect x="1" y="7" width="50" height="31" rx="7" fill="#80edcd"/><rect x="5" y="11" width="42" height="5" rx="2.5" fill="#173a40"/><path d="M30 10v7" stroke="#ff8553" stroke-width="3"/><circle cx="15" cy="26" r="8.7" fill="#193640"/><circle cx="15" cy="26" r="4.1" fill="#ffb16d"/><rect x="28" y="20" width="17" height="3" rx="1.5" fill="#18434b"/><rect x="28" y="25" width="17" height="3" rx="1.5" fill="#18434b"/><rect x="28" y="30" width="17" height="3" rx="1.5" fill="#18434b"/></svg>';
 $('game').innerHTML=silk?'Threadbare':'Greenlight <i>FM</i>';
 $('other').textContent='Arcade';
 $('tag').textContent=silk?'Moths':'Crossings';
 $('help').innerHTML=silk?'<strong>Loop the stars</strong> for gems. Pairs repair holes. Catch 15 with over 52% silk. Tap ? for powers.':'<strong>Click signals or press 1–4</strong> to switch traffic. Moves loop every 8s. Flip before red rings fill. Fast buses earn double.';
 $('best').textContent=String(best).padStart(5,'0');
 controls();resize();
}
function begin(pick){
 if(mode==='play')return;
 audio();stopCheck();
 if(mode==='end'){seed++;init()}
 if(!silk&&mode==='ready'){
  const shuffle=previous<0?Math.floor(Math.random()*4):(previous+1+Math.floor(Math.random()*3))%4;
  if(composing())state.startLoop();
  changeSong(composing()?(song<0?0:song):pick??(song<0?shuffle:song),false)
 }
 mode='play';controls();lastFrame=0;
 if(composing()){startTake();startPlayer()}else effect(silk?'start':'beat',state.step)
}
function pause(){if(mode==='guide')return;if(mode==='play'){if(state.end){finish();render();return}stopPlayer();pauseTake();mode='pause';cancelPointer();render();controls()}else if(mode!=='end')begin()}
function finish(){
 stopPlayer();finishTake();
 if(!perf&&state.score>best){best=state.score;try{localStorage.setItem(bestKey(),best)}catch{}$('best').textContent=String(best).padStart(5,'0')}
 play(330,.14,.6);play(494,.14,.6,'sine',.08);mode='end';drag=null;controls()
}
function set(id,t){if($(id).textContent!==t)$(id).textContent=t}
function render(){
 if(silk){paintSilk(ctx,state,visual);if(compact.matches)touchHud();else silkPanel(lc,state,visual)}
 else{
  paintCity(ctx,state,visual);radioUI();
  const key=state.step+','+state.edits;
  if(!compact.matches&&!easy&&!rush&&panelKey!==key){cityPanel(lc,state);panelKey=key}
 }
 for(let o of fx){
  ctx.globalAlpha=clip(o.l*2,0,1);
  if(o.text){ctx.shadowColor='#170719';ctx.shadowBlur=5;label(ctx,o.text,o.x,o.y,22,o.col);ctx.shadowBlur=0}
  else{line(ctx,o.x,o.y,o.x+o.vx*.055,o.y+o.vy*.055,2.1,o.col)}
 }
 ctx.globalAlpha=1;
 const t=Math.max(0,Math.ceil(silk?state.left:state.duration-state.t));
 set('time',Math.floor(t/60)+':'+String(t%60).padStart(2,'0'));
 set('count',silk?state.caught+'/15':String(state.cars));
 set('score',String(state.score).padStart(5,'0'));
 let toast=!silk&&rush&&mode==='ready'&&compact.matches?rushHint:'';
 if(mode==='play'){
  if(silk&&state.timer>0)toast=state.hint;
  if(!silk&&rush){
   if(state.t<2.4)toast='Wait for gold · Full ring loses';
   else if(state.t>=20&&state.t<21.8)toast='Wave 2 · Faster queues';
   else if(state.t>=40&&state.t<41.8)toast='Final 20s · Peak traffic';
   else if(state.hits>=rushRules.goal&&state.t<state.goalAt+1.7)toast='Target hit · Stay clear!'
  }
  if(!silk&&easy&&state.autoUntil>state.t)toast='Auto-save · Flipped '+(state.lastSave+1);
  if(!silk&&!easy&&!rush&&state.t>28){
   const group=(state.surge+(state.t>=60?1:0))%4;
   if(state.t<32||state.t>=60&&state.t<64)toast='Concert rush · '+['Top road','Bottom road','Left avenue','Right avenue'][tall?(group+2)%4:group];
  }
 }
 if(composing()&&mode==='play'){
  const a=state.air;
  const longest=Math.max(...state.redWait);
  if(longest>state.limit*.6){
   const id=state.redWait.indexOf(longest);
   toast='Flip '+(id+1)+' · '+Math.ceil(state.limit-longest)+'s to gridlock'
  }else if(a.noticeUntil>state.t)toast=a.notice;
  else if(!a.fill&&a.round===1&&state.t<3.1&&compact.matches)toast='Hold pads · Slide for pitch';
  else if(a.upcoming&&a.index===a.phrase.length&&compact.matches)toast=a.pickup?'Ready on beat one':'Next in '+Math.ceil((a.deadline-state.t)*2);
  else if(a.round===1&&state.t>4&&state.t<6&&!a.change&&!a.section&&!a.fill)toast='Try Chorus on the next bar'
 }
 set('toast',silk?'':toast);if(silk||!easy||mode!=='play')set('tip',silk?toast:'')
}
function frame(ts){
 const raw=lastFrame?(ts-lastFrame)/1000:0;lastFrame=ts;
 const dt=Math.min(.125,raw);
 if((mode==='play'||mode==='ready')&&!options.open&&!beats.open&&!mixer.open){
  if(perf&&mode==='play'&&raw>0){frames.push(raw*1000);st+=raw;
   if(frames.length%30===0){let b=frames.slice(-300).sort((a,b)=>a-b);$('meter').textContent=st.toFixed(1)+'s • '+(1000*b.length/b.reduce((a,b)=>a+b,0)).toFixed(1)+' FPS • p95 '+b[Math.floor(b.length*.95)].toFixed(1)+' ms • '+(silk?'Moths '+state.moths.length:'Cars '+state.roads.reduce((n,r)=>n+r.cars.length,0))}
  }
  visual+=dt;
  if(mode==='play'){
   if(player){
    // Resolve the visual clock to the nearest simulation tick, even after a dropped frame.
    acc=Math.max(0,musicTime()-state.t)
   }else acc+=dt;
   while(acc>=1/90&&!state.end){state.tick(1/90);acc-=1/90}
   for(let o of fx){o.l-=dt;o.y+=(o.vy??-40)*dt;o.x+=(o.vx??0)*dt}
   fx=fx.filter(o=>o.l>0);
   if(state.end)finish()
  }
  render()
 }
 requestAnimationFrame(frame)
}
function local(e,el=arena){
 const r=el.getBoundingClientRect();
 if(!silk&&camera&&el===arena)return {x:(e.clientX-r.x-camera.left)/camera.zoom,y:(e.clientY-r.y-camera.top)/camera.zoom};
 return {x:(e.clientX-r.x)*W/r.width,y:(e.clientY-r.y)*(el===arena?H:104)/r.height}}
arena.onpointerdown=e=>{
 if(!e.isPrimary||drag!==null||e.button!==0||!['ready','play'].includes(mode))return;
 let p=local(e);pointer=p;
 if(silk){
  if(mode==='ready')begin();
  if(pins){
   if(compact.matches&&state.path.length>3&&state.used>54&&dist(p,state.path[0])<Math.min(52,15*W/boardWidth))p=state.path[0];
   state.move(p);pins=!!state.path.length;return
  }
  drag=e.pointerId;arena.setPointerCapture(drag);state.start(p)
 }
 else{
  const radius=tall?Math.max(58,37/camera.zoom):compact.matches?Math.max(94,25*W/boardWidth):easy||rush?94:74;
  const j=townCross.findIndex((q,i)=>dist(q,p)<radius||
   ((state.cue===i||(!easy&&state.risk[i]>=(rush?rushRules.gold:.6)))&&Math.abs(p.x-q.x)<78&&Math.abs(p.y-q.y)<132&&(labelBelow(i)?p.y>q.y:p.y<q.y)));
  if(j>=0){
   if(composing()&&compact.matches&&mode==='play'){
    state.rescue(j);
    play(180,.045,.08,'sine',0,80)
   }else flip(j)
  }
  else if(Math.abs(p.x-600)<(tall?78:pocket?103:132)&&p.y>190&&p.y<326)nextSong()
 }
};
arena.onpointermove=e=>{
 if(!e.isPrimary)return;
 pointer=local(e);
 if(drag===e.pointerId&&silk&&mode==='play'){
  const steps=e.getCoalescedEvents?.()||[];
  for(const point of steps)state.move(local(point));
  state.move(pointer)
 }
};
arena.onpointerup=e=>{if(drag===e.pointerId&&silk&&mode==='play'){state.move(local(e));if(state.path.length&&state.used<(compact.matches?Math.max(8,5*W/boardWidth):8)){pins=true;if(state.timer<=0)state.message('Tap corners · return to the ring',1.15)}else state.release();drag=null}};
function cancelPointer(){
 const id=drag;
 if(silk)state.cancel();
 pins=false;pointer=null;drag=null;
 if(id!==null&&arena.hasPointerCapture(id))arena.releasePointerCapture(id)
}
arena.onpointercancel=e=>{if(drag===e.pointerId||e.isPrimary)cancelPointer()};
arena.onlostpointercapture=e=>{if(drag===e.pointerId)cancelPointer()};
arena.oncontextmenu=e=>e.preventDefault();
arena.onpointerleave=()=>{if(drag===null)pointer=null};
loop.onpointerdown=e=>{
 if(mode!=='play'&&mode!=='ready')return;
 const {x,y}=local(e,loop);
 if(silk){
  if(x>=845&&mode==='play')state.cast(x<1012?'slow':'mend');
  else if(mode==='ready')guide();
  return
 }
 if(x>1128){panelKey=null;state.pattern.forEach(row=>row.fill(null));effect('edit',0);return}
 const i=Math.floor((y-7)/23),j=Math.floor((x-slotX)/slotW);
 if(i<0||i>3||j<0||j>15)return;
 const erase=e.shiftKey||e.button===2;
 writeBeat(i,j,erase)
};
loop.oncontextmenu=e=>e.preventDefault();
function guide(){
 if(mode==='guide'){
  if(guideFrom==='play'){mode='pause';begin()}
  else{mode=guideFrom;lastFrame=0;controls()}
  return
 }
 if(mode==='play'&&state.end){finish();render()}
 guideFrom=mode;if(mode==='play')pause();mode='guide';controls()
}
$('tips').onclick=guide;
function mainButton(){
 if(mode!=='play')begin();
 else if(!silk&&easy){if(state.cue>=0)flip(state.cue)}
 else pause()
}
$('go').onclick=mainButton;$('again').onclick=()=>mode==='guide'?guide():begin();
$('pause').onclick=pause;$('reset').onclick=()=>{init();begin()};
$('other').addEventListener('click',()=>{if(mode==='play')pause()});
window.addEventListener('keydown',e=>{
 if(e.target===$('listen')||window.GameSwitch?.isOpen||mixer.open||options.open||beats.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 let k=e.key.toLowerCase();
 if(k==='escape'&&document.body.classList.contains('immersive')){leaveCinema();return}
 if(k==='?'||k==='h'||mode==='guide'&&k==='escape'){guide();return}
 if(mode==='guide')return;
 if(silk&&mode==='play'&&(k==='s'||k==='f'))state.cast(k==='s'?'slow':'mend');
 if(k==='m')toggleMute();
 if(k==='r')$('reset').click();
 if(k==='escape'&&silk&&state.path.length){state.cancel();drag=null;pins=false;return}
 if(k==='p'||k==='escape')pause();
 if(!silk&&k==='n')nextSong();
 if(composing()&&mode==='play'){
  if(k==='j')$('recordMode').click();
  if(k==='v'||k==='c')cueSection(k==='v'?0:1);
  if(k==='f')startFill('key')
 }
 if(k===' '&&!silk&&easy&&mode==='play'){e.preventDefault();mainButton()}
 else if(k===' '&&e.target===document.body){e.preventDefault();$('go').click()}
 if(!silk&&'1234'.includes(k)&&k.length===1&&(mode==='play'||mode==='ready'))flip(+k-1)
});
window.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='f')endFill('key')});
function interrupt(){
 if(mode==='play')pause();
 if(takeUrl)$('listen').pause();
 soundReturn=false;
 if(dialogFrom==='play')dialogFrom='pause';
 if(guideFrom==='play')guideFrom='pause'
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();else reviveAudio()});
window.addEventListener('pagehide',interrupt);
window.addEventListener('blur',()=>{if(player)releasePads();if(drag!==null||pins)cancelPointer()});
window.onhashchange=()=>{if(options.open)closeSheet(options,false);if(beats.open)closeSheet(beats,false);init()};
function viewChanged(){
 if(silk||!compact.matches)return camera!==null||boardWidth!==arena.clientWidth;
 return !camera||camera.w!==arena.clientWidth||camera.h!==arena.clientHeight
}
let resizeFrame=0;
function requestLayout(){
 cancelAnimationFrame(resizeFrame);
 resizeFrame=requestAnimationFrame(()=>{
  const changed=document.body.classList.contains('handheld')!==compact.matches;
  phoneLayout();
  if(changed){controls();panelKey=null}else if(compact.matches)mobileState()
  if(changed||viewChanged())resize()
 })
}
window.onresize=requestLayout;
// Header and footer changes can resize the board independently of the viewport.
if(window.ResizeObserver){
 const boardObserver=new ResizeObserver(()=>{
  if(!silk&&(viewChanged()||tall))resize()
 });
 for(const el of [arena.parentElement,document.querySelector('header'),$('pads')])boardObserver.observe(el)
}
sideways.addEventListener('change',()=>{if((compact.matches||document.body.classList.contains('handheld'))&&mode==='play')pause();requestLayout()});
compact.addEventListener('change',requestLayout);
init();
if(advancedLink&&composing()&&!perf)openComposer();
images.forEach((img,i)=>{img.onload=()=>{if(i===Number(silk)||(!silk&&(i===2||i===3&&pocket&&!tall||i===4&&tall)))resize()}});
requestAnimationFrame(frame)
