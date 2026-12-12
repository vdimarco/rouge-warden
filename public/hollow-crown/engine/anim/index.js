// engine/anim (E5): pose tables, rigid-part rigs, clip player, IK, procedural layers.
export { loadPoseTables, mergeTables, EASE, ROOT_FIELDS } from './tables.js';
export { createRig, standInLayout, quatTo34, mul34 } from './rig.js';
export { sampleClip, createSample, clipTime, ease, anglesToQuats, rootQuat } from './sample.js';
export { createAnimator, autoLegs, footStudy } from './animator.js';
export { twoBone, twoBoneQ, lookAt, fabrik, turnJoint, turnQ, MISS, TURN } from './ik.js';
export { spring, createFootPlanter, createChain, createRagdoll, toWorld, toModel } from './procedural.js';
export { footSlide, strideClips, displayScaleFor, clipSkate } from './measure.js';
