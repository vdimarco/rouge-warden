import { A, units } from './common.mjs';
const def = units.mirrow, rig = A.createRig(def), an = A.createAnimator(rig, def.clips, {});
an.play('run', { fade: 0, loop: true }); an.setGroundSpeed(def.clips.run.stride/0.5);
const place={x:0,z:0,yaw:0,scale:A.displayScaleFor(def)}; let prev=null;
for (let i=0;i<60;i++){ place.z+= (def.clips.run.stride/0.5)/60; an.update(1/60,{place}); const q=an.pose.quats;
 if(prev){const ch=[];for(let j=0;j<def.jointCount;j++){let d=0;for(let c=0;c<4;c++)d=Math.max(d,Math.abs(q[j*4+c]-prev[j*4+c]));if(d>1e-6)ch.push(def.rig.joints[j].name);} if(ch.length) console.log(i, an.time.toFixed(3), ch.join(','));}
 prev=Float32Array.from(q);}
