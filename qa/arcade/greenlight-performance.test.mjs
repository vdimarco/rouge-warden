import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const game = name => readFileSync(new URL('../../public/greenlight-fm/'+name+'.js',import.meta.url),'utf8');
const {City,landing}=vm.runInNewContext(game('sim')+'\n'+game('performance')+'\n({City,landing})');
for (const [t,step] of [[0,0],[.08,0],[.14,1],[.49,1],[.51,1],[7.98,16],[8.02,16]]) assert.equal(landing(t),step);
const tick=(s,count)=>{for(let i=0;i<count;i++)s.tick(1/90)};
const s=new City();
s.startLoop();
const [a,b]=s.air.phrase;
s.answer(a,0);
s.answer((b+1)%4,.2);
assert.equal(s.air.index,1);
s.answer(b,.5);
assert.equal(s.air.completed,1);
assert.equal(s.air.perfectTotal,2);
s.writePart(0,1,true);
s.rescue(0);
tick(s,50);
assert.equal(s.green[0],false);
tick(s,720);
assert.equal(s.green[0],true);
assert.equal(s.air.completed,1,'playback cannot earn requests');
for(let seed=1;seed<=30;seed++){
 const game=new City(seed);
 game.startLoop();
 for(let step=0;step<180&&!game.end;step++){
  const air=game.air;
  if(air.index<air.phrase.length){
   const i=air.phrase[air.index];
   game.writePart(i,step,step%2===0);
   game.answer(i,step/2)
  }
  for(const [row,wait] of game.redWait.entries())if(wait>6)game.rescue(row);
  tick(game,45);
 }
 assert.equal(game.end,'Rush hour cleared');
 assert.equal(game.air.completed,11);
}
for(const easy of [true,false]){
 const game=new City(19,()=>{},easy,!easy);
 tick(game,90);
 game.edit(0);
 assert.equal(game.air,undefined);
 assert.equal(game.green[0],false)
}
console.log('PASS early, late and loop-boundary timing, manual overrides, request scoring, 30 full shifts and both classic modes');
const leadIn=new City();
leadIn.startLoop();
for(const row of leadIn.air.phrase) leadIn.answer(row,0);
tick(leadIn,560);
const preview=leadIn.air.upcoming;
assert.ok(preview);
tick(leadIn,145);
leadIn.answer(preview[0],leadIn.t,landing(leadIn.t));
assert.equal(leadIn.air.completed,1);
tick(leadIn,16);
assert.deepEqual(leadIn.air.phrase,preview);
assert.equal(leadIn.air.index,1);
console.log('PASS next request preview and anticipated downbeat');

const band=new City();
band.startLoop();
band.writePart(1,1,false);
band.cueSection(1,1);
band.cueSection(0,2);
assert.equal(band.air.change,null,'cancel before the bar');
band.cueSection(1,3);
tick(band,165);
band.writePart(2,4,true);
assert.equal(band.air.section,0);
assert.equal(band.pattern[2][4],null);
assert.equal(band.scoreAt(4)[2][4],true);
assert.equal(band.scoreAt(4)[1][1],false);
tick(band,15);
assert.equal(band.air.section,1);
assert.equal(band.green[2],true);
band.writePart(1,5,true);
band.cueSection(0,6);
tick(band,180);
assert.equal(band.pattern[1][5],null);
assert.equal(band.pattern[2][4],null);
band.cueSection(1,9);
tick(band,180);
assert.equal(band.pattern[1][5],true);
assert.equal(band.pattern[2][4],true);
assert.equal(band.air.completed,0);
const before=band.score;
band.air.fill={start:13,end:16};
band.advanceSong(16);
band.advanceSong(16);
assert.equal(band.score,before+100);
band.air.fill={start:17,end:19};
band.advanceSong(19);
band.air.fill={start:23,end:24};
band.advanceSong(24);
assert.equal(band.air.drops,1);
console.log('PASS section recall, anticipated chorus note, cancellation and timed fill scoring');
