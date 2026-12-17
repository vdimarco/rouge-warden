// Small behavior trees for "how to do it" once utility AI chose "what to do".
// tick(tree, bb) -> 'run' | 'ok' | 'fail'. Running state (which child, timer counts) lives on the
// blackboard (bb.__bt), so one tree can drive many agents.
// Source: Damian Isla, "Handling Complexity in the Halo 2 AI" (GDC 2005).

let nextId = 1;
function mem(bb) { return bb.__bt || (bb.__bt = new Map()); }

export function seq(...children) {
  const id = nextId++;
  return { run(bb) {
    const m = mem(bb);
    for (let i = m.get(id) || 0; i < children.length; i++) {
      const r = children[i].run(bb);
      if (r === 'run') { m.set(id, i); return 'run'; }
      if (r === 'fail') { m.set(id, 0); return 'fail'; }
    }
    m.set(id, 0);
    return 'ok';
  } };
}

export function sel(...children) {
  const id = nextId++;
  return { run(bb) {
    const m = mem(bb);
    for (let i = m.get(id) || 0; i < children.length; i++) {
      const r = children[i].run(bb);
      if (r === 'run') { m.set(id, i); return 'run'; }
      if (r === 'ok') { m.set(id, 0); return 'ok'; }
    }
    m.set(id, 0);
    return 'fail';
  } };
}

export const cond = (fn) => ({ run: (bb) => (fn(bb) ? 'ok' : 'fail') });
export const act = (fn) => ({ run: (bb) => fn(bb) });

export function invert(child) {
  return { run(bb) { const r = child.run(bb); return r === 'ok' ? 'fail' : r === 'fail' ? 'ok' : 'run'; } };
}

// timer(n): wait n ticks ('run'), then 'ok'. timer(n, child): run the child, 'fail' if it runs past n ticks.
export function timer(n, child) {
  const id = nextId++;
  return { run(bb) {
    const m = mem(bb);
    const c = (m.get(id) || 0) + 1;
    if (!child) {
      if (c > n) { m.set(id, 0); return 'ok'; }
      m.set(id, c);
      return 'run';
    }
    if (c > n) { m.set(id, 0); return 'fail'; }
    const r = child.run(bb);
    m.set(id, r === 'run' ? c : 0);
    return r;
  } };
}

export const tick = (tree, bb) => tree.run(bb);
