// Serve public/ first. Set ARCADE_URL, SHOTS and optionally AUDIO (a .webm path).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {statSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=(process.env.ARCADE_URL || 'http://localhost:8765/').replace(/\/?$/, '/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const errors=[];
async function open(width,height){
 const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.goto(base+'greenlight-fm/?mode=advanced');
 await page.waitForSelector('#beats[open]');
 return page;
}
const shot=async(page,name)=>{
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.jpg',quality:88})
};
async function layout(width,height){
 const page=await open(width,height);
 await shot(page,'editor-'+width);
 await page.tap('#runMix');
 await page.waitForFunction(()=>state.t>.3);
 await shot(page,'live-'+width);
 const metrics=await page.evaluate(()=>{
  const box=document.querySelector('#onAir').getBoundingClientRect();
  const lights=townCross.map(({x,y})=>[camera.left+x*camera.zoom,camera.top+y*camera.zoom]);
  const controls=[...document.querySelectorAll('#arrange button')].every(b=>{
   const r=b.getBoundingClientRect();
   return r.width>=44&&r.height>=44&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  });
  const clear=controls&&lights.every(([x,y])=>x<box.left-24||x>box.right+24||y<box.top-24||y>box.bottom+24);
  return {clear,lights,pads:[...document.querySelectorAll('#pads button')].map(b=>{
   const r=b.getBoundingClientRect();
   return r.width>=44&&r.height>=44&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth+1;
  })};
 });
 assert.ok(metrics.clear&&metrics.pads.every(Boolean),JSON.stringify(metrics));
 for(const [i,[x,y]] of metrics.lights.entries()){
  const before=await page.evaluate(i=>state.green[i],i);
  await page.touchscreen.tap(x,y);
  assert.equal(await page.evaluate(i=>state.green[i],i),!before,'manual light '+i+' at '+width);
 }
 assert.equal(await page.evaluate(()=>state.edits),0);
 console.log('PASS city controls and pad fit',width,height);
 await page.close()
}
async function instrument(){
 const page=await open(390,844);
 const session=await page.context().newCDPSession(page);
 await page.tap('#runMix');
 await page.waitForFunction(()=>state.t>.12&&ac.state==='running');
 const boxes=await page.locator('#pads button').evaluateAll(btns=>btns.map(b=>b.getBoundingClientRect().toJSON()));
 const point=(i,high=false)=>({id:i+1,x:boxes[i].x+boxes[i].width*(high?.76:.24),y:boxes[i].y+boxes[i].height/2});
 const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
 const at=t=>page.waitForFunction(v=>state.t>=v,t,{timeout:7000});
 await at(.65);
 await send('touchStart',point(0),point(1,true));
 await at(1.2);
 await send('touchMove',point(0,true),point(1,true));
 await at(1.7);
 await send('touchEnd');
 const notes=()=>page.evaluate(()=>state.pattern);
 const first=await notes();
 assert.deepEqual(first[0].slice(2,4),[false,true]);
 assert.deepEqual(first[1].slice(2,4),[true,true]);
 assert.equal(await page.evaluate(()=>fingers.size),0);
 await at(2.18);
 await send('touchStart',point(2));
 await at(3.12);
 await send('touchMove',point(2,true));
 await at(3.7);
 await send('touchEnd');
 await at(4.2);
 await send('touchStart',point(3,true),point(0));
 await at(5.2);
 await send('touchEnd');
 await shot(page,'layered');
 const saved=await notes();
 await page.tap('#recordMode');
 await send('touchStart',point(1),point(3));
 await at(6.2);
 await send('touchEnd');
 assert.deepEqual(await notes(),saved);
 await at(8.1);
 await shot(page,'repeat');
 await at(9.08);
 assert.ok(await page.evaluate(()=>state.flash[0]>0&&state.flash[1]>0));
 await page.tap('#recordMode');
 await send('touchStart',point(0));
 await page.locator('#editBeats').click();
 const frozen=await page.evaluate(()=>[state.t,fingers.size,player,mode]);
 assert.deepEqual(frozen.slice(1),[0,null,'pause']);
 await page.waitForTimeout(570);
 assert.equal(await page.evaluate(()=>state.t),frozen[0]);
 await send('touchEnd');
 await page.tap('#runMix');
 await page.waitForFunction(t=>state.t>t+.3,frozen[0]);
 await page.tap('#pause');
 await page.tap('#leave');
 await page.waitForSelector('#take:not([hidden])');
 await shot(page,'record');
 const saving=page.waitForEvent('download');
 await page.click('#download');
 const download=await saving;
 assert.ok(statSync(await download.path()).size>15000);
 if(process.env.AUDIO)await download.saveAs(process.env.AUDIO);
 await page.locator('#listen').evaluate(el=>el.play());
 await page.waitForFunction(()=>document.querySelector('#listen').currentTime>.12);
 await page.tap('#remix');
 await page.waitForFunction(()=>previewClock!==null&&takeUrl===''&&take===null);
 await page.close();
 console.log('PASS song replay, download and remix');
 console.log('PASS multi-touch recording, slide, Jam, repeat, editor and resume')
}
async function arrange(){
 const page=await open(390,844);
 await page.tap('#demoMix');
 await page.tap('#runMix');
 const section=async()=>page.evaluate(()=>state.air.section);
 const notes=async()=>page.evaluate(()=>state.pattern);
 const verse=await notes();
 const cdp=await page.context().newCDPSession(page);
 const pos=async(id,n)=>{
  const b=await page.locator(id).boundingBox();
  return {x:b.x+b.width/2,y:b.y+b.height/2,id:n}
 };
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 const fill=await pos('#fill',1),chorus=await pos('#chorus',2);
 await page.waitForFunction(()=>state.t>.15);
 await touch('touchStart',fill);
 await touch('touchStart',fill,chorus);
 await touch('touchEnd',chorus);
 await page.waitForFunction(()=>state.air.change?.to===1&&state.air.fill?.end===Infinity,null,{timeout:1500});
 await shot(page,'build');
 await page.waitForSelector('#rollCue.ready',{timeout:3500});
 assert.ok(await page.evaluate(()=>getComputedStyle(document.querySelector('#rollText')).color===getComputedStyle(document.querySelector('#rollCue')).color));
 await touch('touchEnd');
 await page.waitForFunction(()=>state.air.drops===1,null,{timeout:2400});
 assert.equal(await section(),1);
 assert.deepEqual(await notes(),verse);
 await shot(page,'downbeat');
 await page.tap('#editBeats');
 await page.tap('#clearLoop');
 await page.tap('#beatGrid button:nth-child(3)');
 const hook=await notes();
 assert.notDeepEqual(verse,hook);
 await page.tap('#runMix');
 await page.tap('#verse');
 await page.waitForFunction(()=>state.air.section===0);
 assert.deepEqual(await notes(),verse);
 await page.keyboard.press('c');
 await page.waitForFunction(()=>state.air.section===1);
 assert.deepEqual(await notes(),hook);
 await page.keyboard.down('f');
 await page.waitForFunction(()=>!!state.air.fill);
 await page.tap('#pause');
 await page.keyboard.up('f');
 assert.deepEqual(await page.evaluate(()=>[state.air.fill,state.air.drops]),[null,1]);
 await page.tap('#leave');
 await page.tap('#remix');
 assert.deepEqual(await page.evaluate(()=>state.air.sections),[verse,hook]);
 await page.close();
 console.log('PASS held fill with second-finger chorus cue, downbeat bonus, keyboard, pause, section editing and remix')
}
try{
 if(!process.env.ONLY||process.env.ONLY==='layout')for(const size of [[390,844],[320,568],[360,640],[430,932],[844,390],[667,375]])await layout(...size);
 if(!process.env.ONLY||process.env.ONLY==='music')await instrument();
 if(!process.env.ONLY||process.env.ONLY==='arrange')await arrange();
 assert.deepEqual(errors,[])
}finally{await browser.close()}
