import * as T from "three";

export const sunDirection = new T.Vector3(-0.165, 0.148, -0.975).normalize();
const atmosphere = /* glsl */ `
const vec3 sun = vec3(-.165,.148,-.975);
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
vec3 haze(vec3 d){
 float glow=exp(-3.4*length(d-sun));
 return mix(vec3(.34,.31,.52),vec3(.76,.405,.535),smoothstep(-.25,.10,d.y))+vec3(.345,.31,.22)*glow;
}
`;

function sky(scene) {
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
    fragmentShader:
      atmosphere +
      `
   varying vec3 ray;
   uniform float time;
   float noise(vec2 p){
     vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   void main(){
     vec3 d=normalize(ray);
     float h=max(.0,d.y), r=length(d-sun);
     vec3 col=mix(vec3(1.,.30,.42),vec3(.135,.21,.54),smoothstep(.035,.38,h));
     col=mix(col,vec3(.07,.08,.29),smoothstep(.42,.95,h));
     vec2 uv=d.xz/(h+.075)*vec2(1.28,3.65);
     uv.x+=.011*time;
     uv.y+=.27*noise(uv*.48)+.55*d.x;
     float n=noise(uv)*.6+noise(uv*2.6)*.26+noise(uv*6.)*.11+noise(uv*17.)*.045;
     float cloud=smoothstep(.37,.58,n);
     float streak=smoothstep(.29,.41,n)*(1.-smoothstep(.42,.51,n));
     vec3 tint=mix(vec3(1.,.31,.38),vec3(.255,.14,.405),smoothstep(.39,.71,n+h*.27));
     col=mix(col,tint,.84*cloud);
     col+=vec3(.27,.028,.062)*streak*(1.-smoothstep(.18,.46,h));
     col=mix(haze(d)+vec3(.19,.074,.052),col,smoothstep(.0,.135,h));
     // The last hazy rooftops at the edge of the rendered blocks.
     float skyline=hash(vec2(floor(d.x*135.),sign(d.z)))*.041+.028*noise(d.xz*21.);
     float towers=1.-smoothstep(skyline-.004,skyline+.004,d.y);
     col=mix(col,haze(d)*.79,towers*.38);
     col+=vec3(1.,.65,.4)*(.69*exp(-6.*r)+.61*exp(-27.*r)+1.-smoothstep(.014,.018,r));
     gl_FragColor=vec4(col,1.);
   }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1200, 32, 16), material);
  dome.frustumCulled = false;
  dome.renderOrder = 5;
  scene.add(dome);
  return material.uniforms.time;
}

const facade = /* glsl */ `
varying vec3 local,normalW,world,paint;
varying float style;
varying vec3 span;
`;
function blocks() {
  return new T.ShaderMaterial({
    vertexShader:
      facade +
      `
 attribute float kind;
 void main(){
  vec3 size=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
  local=(position+.5)*size;span=size;
  normalW=normal;paint=instanceColor;style=kind;
  world=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
    fragmentShader:
      atmosphere +
      facade +
      `
 void main(){
  vec3 ray=world-cameraPosition;
  float dist=length(ray);
  vec3 d=ray/dist;
  vec3 n=normalW;
  float side=abs(n.x);
  float lit=max(0.,dot(n,sun+vec3(-.3,.34,0.)));
  vec3 c=paint;
  if(style>0.5 && n.y==0.){
   float u=mix(local.x,local.z,side);
   // Fit a whole number of bays between the corner piers.
   float width=mix(span.x,span.z,side);
   float corner=min(u,width-u);
   float bays=round(width/(style<1.5?2.77:style<2.5?2.15:2.48));
   vec2 grid=vec2(u*bays/width,local.y*max(1.,round(span.y/3.48))/span.y);
   vec2 cell=floor(grid);
   float id=hash(cell+floor(paint.r*500.));
   vec2 f=fract(grid);
   vec2 a=abs(f-.5);
   float glass=step(max(a.x/.34,a.y/.33),1.);
   if(style>1.5) glass=step(max(a.x/.44,a.y/.415),1.);
   if(style>2.5) glass=step(max(a.x/.327,a.y/.379),1.);
   float pier=step(.43,a.x);
   c*=.82+.18*f.x+.22*pier+.09*id;
   c*=1.-.35*step(.9,f.y);
   if(style>2.5)c+=vec3(.20,.145,.102)*pier;
   if(style<1.5){
     vec2 tile=vec2(u,local.y)*vec2(2.,4.5);
     tile.x+=.5*mod(floor(tile.y),2.);
     c*=1.-.17*(1.-step(.08,fract(tile.y))*step(.06,fract(tile.x)))*(1.-smoothstep(25.,67.,dist));
   }
   vec3 win=vec3(.069,.08,.164)+vec3(.14,.18,.27)*(id*.6+.4*f.y);
   // A band of reflected skyline breaks up the floors of the curtain walls.
   float skyline=33.+57.*hash(floor(vec2((u+paint.r*12.)*.27,paint.g*21.)));
   float reflected=smoothstep(skyline-2.,skyline+8.,world.y+7.*d.y);
   win+=vec3(.17,.12,.12)*smoothstep(36.,140.,world.y);
   if(style>1.5 && style<2.5){
     win+=mix(vec3(.015,.036,.09),vec3(.29,.20,.22),reflected);
     win+=vec3(.15,.09,.05)*smoothstep(.42,.5,a.y);
   }
   if(id>.881)win=mix(vec3(1.,.49,.24),vec3(1.,.93,.78),fract(id*83.));
   if(id<.045)win=vec3(.52,.77,.92);
   win*=.64+.36*step(.04,a.x)*step(.07,a.y);
   c=mix(c,win,glass*(1.-smoothstep(.3,1.1,fwidth(grid.y))));
   c+=vec3(.20,.15,.103)*step(.105,f.y)*step(f.y,.155);
   float edge=1.-smoothstep(.45,.6,corner);
   c=mix(c,paint*1.15+vec3(.13,.10,.075),edge);
   // Recessed bays, punched lintels and a shaded cornice.
   c*=.78+.22*smoothstep(.08,.22,f.x);
   c*=.64+.36*smoothstep(.0,1.2,span.y-local.y);
   if(style>2.5)c+=vec3(.19,.16,.14)*(1.-smoothstep(.025,.065,abs(f.x-.06)));
   float shade=smoothstep(-1.,1.,world.y-34.-paint.b*44.+u*.5);
   c*=mix(vec3(.49,.51,.71),vec3(1.12,1.01,1.04),shade);
   c+=shade*lit*vec3(.53,.32,.175);
   c+=vec3(.15,.15,.155)*edge*shade*(.3+lit);
   c+=vec3(.085,.061,.106)*smoothstep(.62,1.,abs(d.z));
   // Warm raking light, with shadow under each projecting sill.
   c+=vec3(.28,.119,.066)*shade*glass*pow(max(0.,dot(reflect(d,n),sun)),9.);
   c*=.85+.15*smoothstep(.0,.17,1.-f.y);
   float footprint=max(fwidth(grid.x),fwidth(grid.y));
   c=mix(c,paint*.55+vec3(.16,.12,.19),.78*smoothstep(.18,.93,footprint));
  }else{
   c*=.77+.24*n.y;
   c+=lit*vec3(.3,.17,.11);
  }
  if(style>0.5 && n.y>.5)c*=.72;
  // Rooftop service seams, parapet shadow and ventilation grilles.
  if(style < -4.5 && n.y>.5){
   vec2 q=local.xz,sz=span.xz;
   vec2 edge=min(q,sz-q);
   vec2 seam=abs(fract(q/3.8)-.5);
   c=paint*(.76+.17*smoothstep(.01,.047,min(seam.x,seam.y)));
   c*=.56+.44*smoothstep(.38,2.1,min(edge.x,edge.y));
   vec2 shade=abs(q-sz*.5-vec2(.68,1.96))-vec2(4.2,4.6);
   c*=.55+.45*smoothstep(0.,.92,max(shade.x,shade.y));
   c+=.055*hash(floor(q*1.5));
   if(style< -5.5){
    float radius=length(q-sz*.5);
    c=mix(vec3(.075,.073,.105)+vec3(.147)*step(.59,fract(radius*6.)),paint,smoothstep(.78,.86,radius));
   }
  }
  if(style<-.5 && style> -1.5){
   float x=abs(world.x);
   float z=mod(world.z+48.,96.)-48.;
   c*=.71+.09*hash(floor(world.xz*2.))+.22*smoothstep(0.,12.,10.-x);
   float line=step(abs(mod(x+1.7,3.4)-1.7),.085)*step(mod(world.z,6.),2.8);
   if(abs(z)>9. && x<10.5)c+=vec3(.26,.24,.26)*line;
   if(abs(z)>7. && abs(z)<10.5 && x<10.)c+=vec3(.36)*step(fract(x),.55);
   if(x<.23 && abs(z)>10.)c=vec3(.82,.48,.22);
   if(abs(z)<.19 && x>10.)c=vec3(.64,.39,.2);
   if(abs(z)<7. && x>11. && x<14.)c+=.3*step(fract(z),.54);
   float shade=1.-smoothstep(7.,13.,x);
   c*=.68+.32*shade;
  }
  c=c*vec3(.91,.91,1.)+vec3(.035,.019,.078);
  if(style < -1.5 && style > -2.5){
   vec2 wave=world.xz*vec2(.4,2.);
   float ripple=hash(floor(wave))*.61+.39*hash(floor(wave*vec2(.36,.77)));
   float spec=abs(d.x+.165+(ripple-.5)*.29);
   float glint=exp(-spec*7.)*(.52+.52*ripple)+.27*exp(-spec*28.);
   glint*=.4+.6*smoothstep(10.,14.,abs(world.x));
   c=vec3(.16,.19,.34)+vec3(.91,.68,.58)*glint+.13*ripple;
   float wavelet=sin(dot(world.xz,vec2(.13,1.32))+ripple*4.);
   c+=.08*wavelet*(.3+glint);
   float shore=abs(mod(-world.z+1344.,1344.)-480.);
   c*=1.-.36*smoothstep(74.,95.,shore);
   c+=vec3(.93,.34,.14)*.33*smoothstep(58.,94.,shore)*step(.65,ripple)*step(.47,cos(world.x*.166));
  }
  float fog=1.-exp(-.00247*dist);
  c+=vec3(.048,.025,.099)*smoothstep(12.,190.,dist);
  c*=mix(vec3(1.),vec3(.64,.70,.95),smoothstep(115.,435.,dist));
  if(style < -2.5 && style > -3.5)c=paint*1.42;
  c=mix(c,haze(d),fog*fog*.78+.22*fog);
  c+=vec3(1.,.51,.28)*exp(-9.*length(d-sun))*.19;
  gl_FragColor=vec4(c,1.);
 }`,
  });
}

// Each block moves behind the far haze as soon as it passes the chase camera.
export function district(scene) {
  const skyTime = sky(scene),
    birds = gulls(scene),
    boats = ferries(scene);
  let seed = 7463;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const colors = [0x96433e, 0x754156, 0x484568, 0xb59983, 0x485574, 0x976359, 0xcdaf95, 0x635572];
  const stone = 0x988696,
    roof = 0x423c53;
  const material = blocks(),
    chunks = [];

  const matrix = new T.Matrix4(),
    color = new T.Color();
  const canopy = new T.IcosahedronGeometry(0.59, 1);
  const vertices = canopy.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    const bump = 1 + 0.15 * Math.sin(x * 18 + y * 24 + z * 58);
    vertices.setXYZ(i, x * bump, y * bump, z * bump);
  }
  canopy.computeVertexNormals();
  const foliage = new T.ShaderMaterial({
    vertexShader: `
    varying vec3 tint;
    varying vec3 pos;
    void main(){
      pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      tint=instanceColor*(.49+.48*max(0.,dot(normal,vec3(-.6,.72,-.34)))+.38*position.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:
      atmosphere +
      `
    varying vec3 tint;
    varying vec3 pos;
    void main(){
      vec3 ray=pos-cameraPosition;
      float fleck=hash(floor(vec2(pos.y+pos.z,pos.x-pos.z)*6.));
      vec3 c=tint*(.78+.38*fleck)+vec3(.062,.028,.103);
      gl_FragColor=vec4(mix(c,haze(normalize(ray)),smoothstep(38.,425.,length(ray))*.67),1.);
    }`,
  });
  for (let k = 0; k < 14; k++) {
    const items = [],
      crowns = [],
      tanks = [],
      anchors = [];
    function box(x, y, z, w, h, l, c, s = 0) {
      items.push([x, y, z, w, h, l, c, s]);
    }
    function tower(x, z, w, l, h, near) {
      let c = pick(colors),
        s = pick([1, 1, 2, 3]);
      if (near && k >= 8 && k <= 10) {
        c = [0x42617e, 0x654363, 0x3b4568, 0xb59893][s];
        if (s !== 3) s = 2;
      }
      if (near && k === 1 && x < 0) {
        s = 3;
        c = 0xc5a78d;
      }
      if (near && k === 2 && x > 0) {
        s = 1;
        c = 0x9e4437;
      }
      if (Math.abs(x) < 40) anchors.push({ x: x - (Math.sign(x) * w) / 2, z, h, l });
      box(x, 0, z, w, h, l, c, s);
      box(x, h, z, w + 0.9, 0.84, l + 0.9, stone);
      box(x, h + 0.84, z, w - 1, 0.23, l - 1, roof, -5);
      // Projecting spandrels on the glass towers, brass trim on older ones.
      if (near && s === 2) {
        for (let y = 14; y < h; y += 21) {
          box(x, y, z, w + 0.5, 0.74, l + 0.5, 0x33324c);
          box(x, y + 0.74, z, w + 0.52, 0.15, l + 0.52, k >= 8 ? 0x90d4fb : 0xfcd5ae, -3);
        }
      }
      if (near && s === 3) box(x, h - 0.34, z, w + 0.26, 0.25, l + 0.26, 0xf9c083, -3);
      // A pair of needle spires marks the financial district. Successive
      // setbacks pick up bands of warm light against the blue upper sky.
      if ((k === 8 && x === -68 && z === -48) || (k === 10 && x === 111 && z === -48)) {
        const base = h;
        let level = h + 1;
        for (let n = 0; n < 6; n++) {
          const w0 = 28 - n * 4,
            depth = 22 - n * 3,
            rise = n === 0 ? Math.max(20, 167 - base) : n === 1 ? 21 : 9.4;
          box(x, level, z, w0, rise, depth, 0x927b78, 3);
          for (const dir of [-1, 1]) {
            box(x + dir * (w0 * 0.5 - 0.8), level, z, 1.4, rise + 0.94, depth + 1.5, 0xcc9076);
            box(x + dir * (w0 * 0.5 - 0.8), level, z + depth / 2 + 0.8, 0.48, rise + 0.98, 0.14, 0xffcc76, -3);
          }
          level += rise;
          box(x, level, z, w0 + 0.6, 0.8, depth + 0.4, 0xfeb25f, -3);
          level += 0.82;
        }
        for (let n = 0; n < 6; n++) box(x, level + n * 5, z, 5 - 0.86 * n, 5, 0.76 * (5 - 0.86 * n), 0xeacfaf);
        box(x, level + 29, z, 0.37, 24, 0.37, stone);
        box(x, level + 53, z, 0.79, 1, 0.79, 0xff5533, -3);
        return;
      }
      // Setbacks keep distant towers legible against the sky.
      if (h > 121 && (s === 3 || c === 0x485574 || c === 0x754156)) {
        for (let j = 1; j <= 3; j++) {
          const f = 0.92 - 0.19 * j;
          box(x, h + 1, z, w * f, 10, l * f, c, s);
          box(x, h + 11, z, w * f + 0.7, 0.72, l * f + 0.7, stone);
          box(x, h + 10.14, z, w * f + 0.32, 0.62, l * f + 0.32, 0xffbf75, -3);
          h += 10.72;
        }
        box(x, h, z, 1.2, 19, 1.2, stone);
        box(x, h + 19, z, 1.25, 1.1, 1.25, 0xff6941);
        return;
      }
      if (!near) return;
      if (s === 3) {
        // Projecting fluted piers bracket the apartment bays.
        for (let j = -1; j <= 1; j++) {
          box(x + j * w * 0.42, 0, z, w * 0.036, h + 1.4, l + 0.62, stone);
          box(x, 0, z + j * l * 0.42, w + 0.66, h + 1.4, l * 0.045, stone);
        }
      }
      for (let j = 12; j < h; j += 24) box(x, j, z, w + 0.52, 0.44, l + 0.52, c);
      for (let j = -1; j <= 1; j += 2) {
        box(x + j * (w / 2 - 0.26), h + 0.84, z, 0.6, 1, l, stone);
        box(x, h + 0.84, z + j * (l / 2 - 0.26), w, 1, 0.6, stone);
      }
      if (rand() < 0.45) {
        box(x, h + 1, z, w * 0.68, 8, l * 0.68, c, s);
        box(x, h + 9, z, w * 0.71, 0.6, l * 0.71, stone);
        h += 8.6;
      }
      box(x, h + 1, z, 8, 4, 7, 0x635a70);
      box(x - 1.55, h + 1, z + 3.54, 1.4, 2.7, 0.18, 0x352e42);
      box(x - 1.55, h + 3.54, z + 3.66, 1.05, 0.12, 0.1, 0xffc578, -3);
      for (let louver = 0; louver < 4; louver++)
        box(x + 1.87, h + 2.4 + louver * 0.31, z + 3.52, 2.23, 0.16, 0.15, 0x2e273b);
      box(x, h + 5, z, 8.3, 0.35, 7.3, stone);
      for (let j = 0; j < 4; j++) {
        const xx = x + (rand() - 0.5) * (w - 5),
          zz = z + (rand() - 0.5) * (l - 5);
        box(xx, h + 1, zz, 3, 1.7, 3, 0x928997);
        box(xx, h + 2.7, zz, 2.21, 0.22, 2.21, 0x827e88, -6);
        box(xx + 0.28, h + 1.1, zz + 0.72, 3.16, 0.08, 3.3, 0x1b172b);
      }
      if (s === 1) {
        const tx = x + 8,
          tz = z - 6;
        for (const dx of [-1.6, 1.6])
          for (const dz of [-1.6, 1.6]) box(tx + dx, h + 1, tz + dz, 0.28, 3, 0.28, roof);
        tanks.push([tx, h + 4, tz]);
      }
      if (rand() < 0.56) {
        box(x, h + 5, z, 0.43, 18, 0.43, roof);
        box(x, h + 23, z, 0.54, 0.6, 0.54, 0xff4433);
      }
    }
    const river = k === 5 || k === 6;
    if (river) {
      box(0, -2, -48, 1400, 1, 96, 0, -2);
      // Raised roadway across the inlet with parallel rails and concrete piers.
      box(0, -1, -48, 23, 1, 96, roof, -1);
      for (const side of [-1, 1]) {
        box(side * 11, 0, -48, 0.56, 0.85, 96, stone);
        box(side * 11, 0.85, -48, 0.32, 0.12, 96, 0xffc178, -3);
        box(side * 8, -2, -48, 2, 3, 4, stone);
        const x = side * 15;
        anchors.push({ x: side * 13, z: -48, h: 89, l: 6 });
        box(x, -2, -48, 6, 7, 10, roof);
        // Side trusses make the suspension deck legible above the water.
        box(side * 11.64, -1, -48, 0.36, 1.83, 96, 0x734c53);
        for (let r = 0; r < 12; r++) {
          box(side * 11.64, 0.66, -4 - r * 8, 0.58, 0.21, 0.52, 0xffcc79, -3);
        }
        box(x, -2, -48, 4, 92, 6, 0x68556c);
        for (const post of [-1, 1]) {
          box(x + post * 1.65, 0, -48, 1.28, 93, 7, 0x9e7570);
          box(x + post * 1.65, 2, -44.45, 0.24, 89, 0.12, 0xffbe63, -3);
          box(x + post * 1.65, 90, -48, 1.46, 4.2, 7.22, stone);
          box(x + post * 1.65, 94.15, -48, 0.35, 0.38, 0.35, 0xff5144, -3);
        }
        for (let j = 0; j < 15; j++) box(x, 4 + j * 5.4, -44.85, 2.7, 0.22, 0.32, 0x322a46);
        box(x, 90, -48, 4.5, 1, 6.5, stone);
        box(x, 91, -48, 0.7, 1, 0.7, 0xff4433);
        for (let j = 0; j < 8; j++) {
          box(x, 8 + j * 10, -48, 4.5, 0.7, 6.5, stone);
        }
        for (let j = -12; j < 12; j++) {
          const height = 12 + 74 * (1 - Math.abs(j) / 12) ** 2;
          box(x, 1, -48 + j * 4, 0.22, height, 0.22, roof);
          box(x, height + 0.24, -48 + j * 4, 0.47, 0.51, 0.45, 0xffcf88, -3);
          const next = 12 + 74 * (1 - Math.abs(j + 1) / 12) ** 2;
          items.push([x, (height + next) / 2, -46 + j * 4, 0.6, 0.6, 4.05, stone, 0, next - height]);
        }
      }
    } else {
      box(0, -1, -48, 1400, 1, 96, 0x35324b, -1);
      for (const side of [-1, 1]) {
        if (k === 4 || k === 7) {
          const waterfront = k === 4 ? -91 : -5;
          box(side * 184, 0, waterfront, 342, 1, 8, 0x837579);
          for (let berth = 0; berth < 8; berth++) {
            const px = side * (42 + berth * 38);
            const pz = waterfront + (k === 4 ? -13 : 13);
            box(px, -1, pz, 9, 1.85, 26, 0x554158);
            box(px, 1, waterfront, 1, 6, 0.8, roof);
            box(px, 7, waterfront, 1.24, 1.2, 1.24, 0xffbc70, -3);
          }
        }
        // Continue the skyline on both banks as the camera banks out
        // over the river. A low-detail ridge hides the ends of the street grid.
        for (let j = 0; j < 12; j++) {
          const height = 36 + 41 * (1 + Math.cos(j * 31 + k * 19 + side * 4)) + (j % 5 === 0 ? 42 : 0);
          const x = side * (483 + 31 * j),
            z = -46 + 18 * Math.cos(k * 5 + j * 23);
          box(x, 0, z, 27, height, 44, 0x444264, j % 2 ? 1 : 2);
          box(x, height, z, 13, 6, 17, 0x57495e);
        }
        for (let i = 0; i < 9; i++) {
          const near = i < 3,
            w = i === 0 ? 30 : near ? 36 : 54;
          const x = side * (i === 0 ? 31 : i < 3 ? 68 + 43 * (i - 1) : 133 + 65 * (i - 3));
          const count = near ? 3 : 2,
            len = 78 / count;
          for (let j = 0; j < count; j++) {
            const h = (k === 1 || k === 4 || k === 7 ? 15 : 25) + rand() ** 2 * (near ? 117 : 200);
            const quay = k === 4 || k === 7;
            // Keep an open sightline to the river between the tall districts.
            const frontage = i === 0 ? (quay ? 6 : (j * 7 + k) % 4) : 0;
            // Offset the back ranks so that the far ridges interlock.
            const stagger = near ? 0 : 12 * Math.sin(k * 0.72 + i * 17 + side * 12 + j * 2);
            tower(
              x + (side * frontage) / 2 + stagger,
              -9 - len * (j + 0.5),
              w - frontage,
              len - 1,
              quay ? h * 0.46 : i === 0 ? Math.max(55, h) + (k === 1 || k === 2 ? 26 : 0) : !near ? h * 0.81 : h,
              near,
            );
          }
          box(x, 0, -48, w + 7, 0.28, 81, 0x645672);
        }
        // Preserve the district seed after moving traffic to its own simulation.
        for (let slot = 0; slot < 42; slot++) rand();
        for (let j = 0; j < 7; j++) {
          const x = side * 12,
            z = -14 - j * 11;
          box(x, 0, z, 0.4, 5, 0.4, roof);
          for (let a = 0; a < 6; a++)
            crowns.push([
              x + rand() * 2 - 1,
              3 + rand() * 2,
              z + rand() * 3 - 1.5,
              4,
              3 + rand() * 2,
              4,
              pick([0xb25924, 0xe18921, 0x993133, 0x743636]),
            ]);
        }
      }
    }

    const geo = new T.BoxGeometry();
    geo.setAttribute(
      "kind",
      new T.InstancedBufferAttribute(
        Float32Array.from(items, (v) => v[7]),
        1,
      ),
    );
    const mesh = new T.InstancedMesh(geo, material, items.length);
    items.forEach(([x, y, z, w, h, l, c, style, rise], i) => {
      matrix.makeScale(w, h, l).setPosition(x, y + h / 2, z);
      if (rise) matrix.elements[9] = rise;
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setHex(c));
    });
    if (crowns.length) {
      const leaves = new T.InstancedMesh(canopy, foliage, crowns.length);
      crowns.forEach(([x, y, z, w, h, l, c], i) => {
        leaves.setMatrixAt(i, matrix.makeScale(w, h, l).setPosition(x, y + h / 2, z));
        leaves.setColorAt(i, color.setHex(c));
      });
      mesh.add(leaves);
    }
    if (tanks.length) {
      // Barrel, steel hoops and conical cap share the district shader.
      const parts = [
        [2.7, 2.7, 5, 2.5, 0x804a40],
        [2.8, 2.8, 0.22, 0.4, roof],
        [2.8, 2.8, 0.22, 4.6, roof],
        [0, 3, 2, 6, 0x54677a],
      ];
      for (const [top, bottom, height, offset, paint] of parts) {
        const barrel = new T.CylinderGeometry(top, bottom, height, 12);
        barrel.setAttribute("kind", new T.InstancedBufferAttribute(new Float32Array(tanks.length), 1));
        const batch = new T.InstancedMesh(barrel, material, tanks.length);
        tanks.forEach(([x, y, z], i) => {
          batch.setMatrixAt(i, matrix.makeTranslation(x, y + offset, z));
          batch.setColorAt(i, color.setHex(paint));
        });
        mesh.add(batch);
      }
    }
    mesh.position.z = 96 - k * 96;
    mesh.userData.anchors = anchors;
    chunks.push(mesh);
    scene.add(mesh);
  }
  return {
    scroll(z, time) {
      skyTime.value = time;
      birds(z, time);
      boats(z, time);
      for (const m of chunks) {
        if (m.position.z > z + 290) m.position.z -= 96 * chunks.length;
        m.visible = m.position.z < z + 192;
        for (const detail of m.children) detail.visible = m.position.z > z - 340;
      }
    },
    // Aim the visible strand at the nearest solid bay or bridge pier.
    anchor(out, side, y, z) {
      let best = Infinity;
      for (const m of chunks)
        for (const a of m.userData.anchors) {
          if (a.x > 0 !== Boolean(side)) continue;
          const center = m.position.z + a.z;
          const az = center + T.MathUtils.clamp(z - center, 1 - a.l / 2, a.l / 2 - 1);
          const ay = Math.min(y, a.h - 0.5);
          const score = (z - az) ** 2 + 2 * (y - ay) ** 2;
          if (score < best) {
            out.set(a.x, ay, az);
            best = score;
          }
        }
    },
  };
}

// A flock peeling off the roofs at the water's edge. Keep the two wing
// segments hinged independently so their tips trail on each downstroke.
function gulls(scene) {
  const triangles = [];
  const tri = (a, b, c) => triangles.push(...a, ...b, ...c);
  const beak = [0, 0.04, -0.62],
    tail = [0, 0.04, 0.49];
  for (const side of [-1, 1]) {
    const shoulder = [side * 0.09, 0, -0.13],
      elbow = [side * 0.59, 0.11, -0.15];
    const tip = [side * 1.22, 0.035, 0.14],
      trailing = [side * 0.55, 0.085, 0.1];
    tri(beak, shoulder, tail);
    tri(shoulder, elbow, trailing);
    tri(shoulder, trailing, [0, 0, 0.25]);
    tri(elbow, tip, trailing);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(triangles, 3));
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `
   uniform float time;
   varying float trim;
   void main(){
    vec3 p=position;
    float f=float(gl_InstanceID);
    float phase=time*(6.1+.78*sin(f*3.72))+f*2.34;
    float bend=.67*sin(phase)*(.60+.37*sin(f+time*2.));
    float x=abs(p.x);
    p.y+=min(x,.59)*bend+max(0.,x-.59)*(.85*sin(phase-.83)-.24);
    p.x*=1.-.27*bend*bend;
    trim=x;
    gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(p,1.);
   }`,
    fragmentShader: `varying float trim;
   void main(){gl_FragColor=vec4(mix(vec3(.105,.074,.17),vec3(.83,.58,.55),smoothstep(.87,1.23,trim)),1.);}`,
  });
  const flock = new T.InstancedMesh(geo, mat, 22);
  flock.frustumCulled = false;
  scene.add(flock);
  const matrix = new T.Matrix4();
  return (z, time) => {
    const river = -480 - 1344 * Math.round((-z - 480) / 1344);
    const distance = z - river;
    flock.visible = distance > -30 && distance < 367;
    if (!flock.visible) return;
    mat.uniforms.time.value = time;
    for (let i = 0; i < flock.count; i++) {
      const group = i < 13 ? 1 : -1;
      const j = group > 0 ? i : i - 13;
      const fly = group > 0 ? distance - 166 : distance - 15;
      const x = group * (fly * 0.32 + j * 1.85 + 6 * Math.sin(i * 72.3) + 2.4 * Math.cos(time * 1.3 + i));
      const y = (group > 0 ? 108 : 119) + j * 1.14 + 6 * Math.sin(i * 21.8) + 2.7 * Math.sin(time * 1.7 + i);
      const depth = river + (group > 0 ? 105 : -29) + fly * 0.13 + 21 * Math.cos(i * 42.34);
      flock.setMatrixAt(
        i,
        matrix.makeRotationY(group * (1.08 + 0.21 * Math.sin(i + time))).setPosition(x, y, depth),
      );
    }
    flock.instanceMatrix.needsUpdate = true;
  };
}

// Batch two little commuter ferries with their lights and wakes into one draw.
function ferries(scene) {
  const p = [],
    colors = [],
    ids = [],
    color = new T.Color();
  for (const dir of [-1, 1]) {
    function triangle(a, b, c, tint) {
      color.setHex(tint);
      p.push(...a, ...b, ...c);
      for (let j = 0; j < 3; j++) {
        colors.push(color.r, color.g, color.b);
        ids.push(dir);
      }
    }
    function quad(a, b, c, d, tint) {
      triangle(a, b, c, tint);
      triangle(a, c, d, tint);
    }
    function cabin(y, h, w, d, tint) {
      for (const k of [-1, 1]) {
        const a = w * k,
          b = d * k;
        quad([a, y, -d], [a, y, d], [a, y + h, d], [a, y + h, -d], tint);
        quad([-w, y, b], [w, y, b], [w, y + h, b], [-w, y + h, b], tint);
      }
      quad([-w, y + h, -d], [w, y + h, -d], [w, y + h, d], [-w, y + h, d], tint);
    }
    cabin(0, 1.8, 10.5, 3.4, 0x512837);
    cabin(1.8, 0.58, 10.7, 3.6, 0xefe3b6);
    cabin(2.38, 2.13, 8.6, 3, 0x3b4059);
    cabin(4.51, 0.33, 8.91, 3.18, 0xefdfda);
    cabin(4.84, 1.04, 2.68, 1.75, 0x79414a);
    cabin(5.88, 2.7, 0.15, 0.15, 0x25233b);
    for (const s of [-1, 1]) {
      const z = s * 3.06;
      for (let i = -7; i <= 7; i++)
        quad([i, 2.83, z], [i + 0.67, 2.83, z], [i + 0.67, 3.94, z], [i, 3.94, z], 0xffdd8f);
      triangle([-8, 0.15, 3 * s], [-44, 0.12, 10 * s], [-19, 0.12, 4 * s], 0xc8bfd2);
      triangle([-8, 0.15, 3 * s], [-28, 0.12, 5 * s], [-10, 0.12, s], 0x967e92);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute("tint", new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("dir", new T.Float32BufferAttribute(ids, 1));
  const uniforms = { water: { value: 0 }, time: { value: 0 } };
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
    attribute vec3 tint;
    attribute float dir;
    varying vec3 paint;
    uniform float water,time;
    void main(){
     vec3 p=position;
     p.x=dir*(p.x-118.+60.*sin(time*.18+dir*1.6));
     p.y+=-.98+.055*sin(time*2.6+dir);
     p.z+=water+dir*32.;
     paint=mix(tint,vec3(.47,.35,.58),smoothstep(28.,440.,distance(cameraPosition,p))*.76);
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `varying vec3 paint;void main(){gl_FragColor=vec4(paint,1.);}`,
  });
  const fleet = new T.Mesh(geometry, mat);
  fleet.frustumCulled = false;
  scene.add(fleet);
  return (z, t) => {
    const river = -480 - 1344 * Math.round((-z - 480) / 1344);
    fleet.visible = z - river < 480 && z - river > -60;
    uniforms.water.value = river;
    uniforms.time.value = t;
  };
}
