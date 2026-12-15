import * as T from "three";

// One reusable strip. The tip races outward, the slack settles under load,
// then the loose end springs back toward the last contact after release.
export function createStrand(scene) {
  const segments = 24;
  const geo = new T.PlaneGeometry(1, 1, 1, segments);
  const attr = geo.attributes.position;
  attr.setUsage(T.DynamicDrawUsage);
  const material = new T.MeshBasicMaterial({
    color: 0xfffaf2,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const strip = new T.Mesh(geo, material);
  strip.frustumCulled = false;
  strip.visible = false;
  scene.add(strip);
  const start = new T.Vector3(),
    end = new T.Vector3(),
    axis = new T.Vector3(),
    across = new T.Vector3(),
    p = new T.Vector3();
  let age = 0,
    free = 1;
  return {
    fire(anchor) {
      end.copy(anchor);
      age = 0;
      free = 0;
    },
    drop() {
      free = 0.001;
    },
    draw(dt, hand, camera, height, light = 0) {
      if (free > 0) free += dt;
      if (free >= 0.21) {
        strip.visible = false;
        return;
      }
      strip.visible = true;
      if (!free) start.copy(hand);
      age += dt;
      const recoil = free / 0.21;
      const length = T.MathUtils.smoothstep(age, 0, 0.095);
      const loose = 1 - T.MathUtils.smoothstep(age, 0.03, 0.22);
      const scale = (Math.tan((camera.fov * Math.PI) / 360) * (1.35 + light * 1.45)) / height;
      material.opacity = 0.94 * (1 - recoil);
      material.color.setRGB(1, 0.98 - 0.16 * light, 0.95 - 0.73 * light);
      axis.subVectors(end, start);
      across.subVectors(camera.position, start).cross(axis).normalize();
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const u = length * (recoil * recoil + (1 - recoil * recoil) * t);
        p.copy(start).addScaledVector(axis, u);
        const envelope = Math.sin(Math.PI * t);
        p.y -= envelope * (loose * 1.45 + 0.05 + recoil * 3);
        p.addScaledVector(across, envelope * (loose * 0.48 + recoil) * Math.sin(12 * t - age * 31));
        const w = scale * p.distanceTo(camera.position) * (1 - 0.34 * t);
        attr.setXYZ(i * 2, p.x - w * across.x, p.y - w * across.y, p.z - w * across.z);
        attr.setXYZ(i * 2 + 1, p.x + w * across.x, p.y + w * across.y, p.z + w * across.z);
      }
      attr.needsUpdate = true;
    },
  };
}
