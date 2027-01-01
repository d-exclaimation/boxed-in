import * as THREE from "three";

/* Ink on paper. Light falls in two flat tones, the dark one is hatched by hand, and every edge gets a drawn line. */
export const PAPER = "#f4f3ef", INK = "#141414";

/* Shared by everything drawn: the size of the screen, for line widths, and how far the hand-drawn wobble has got. */
export const drawing = {
  resolution: { value: new THREE.Vector2(1, 1) },
  boil: { value: 0 },
  line: { value: 1 },
  /* How strong the lamp is just now, from flicker to full, and how far into pitch dark the room's gone. */
  power: { value: 1 },
  out: { value: 0 },
};
const BOIL_FPS = 5;
/* Redraws the wobble a few times a second, the way a drawn cartoon never holds quite still. */
export function redraw(time: number, still: boolean) {
  drawing.boil.value = still ? 0 : Math.floor(time * BOIL_FPS) % 4;
}

export const NOISE = /* glsl */ `
float inkHash(vec3 p) { p = fract(p * .3183099 + vec3(.1, .2, .3)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float inkNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(inkHash(i), inkHash(i + vec3(1, 0, 0)), f.x), mix(inkHash(i + vec3(0, 1, 0)), inkHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(inkHash(i + vec3(0, 0, 1)), inkHash(i + vec3(1, 0, 1)), f.x), mix(inkHash(i + vec3(0, 1, 1)), inkHash(i + 1.), f.x), f.y), f.z);
}`;

/* How far from the lamp a place is: nothing round the table, all the way to one where no light gets to. */
const FAR = /* glsl */ `
float inkFar(vec3 at, float power, float out_) {
  float away = length(at.xz) + (1. - power) * 1.6;
  return max(max(smoothstep(8.4, 11., away), smoothstep(5.9, 6.4, at.y)), out_);
}`;
export const PLAIN: Ink = { color: "#ffffff", shade: "#e4e1d9", hatch: .3, paper: true }, GREY: Ink = { color: "#dedbd3", shade: "#b3afa5", hatch: .5, paper: true }, BLACK: Ink = { color: "#55524c", shade: "#2e2c28", hatch: .4, paper: true };

export interface Ink {
  color?: string;
  map?: THREE.Texture | null;
  /* The dark tone. Left out, it's the colour itself, a little darker and cooler. */
  shade?: string;
  /* How dark the hatching is, and how many strokes there are to a unit. */
  hatch?: number;
  strokes?: number;
  /* Where light turns to shade, from 0 (only in shadow) to 1 (only facing the light). */
  turn?: number;
  /* A hard highlight, for something glossy. */
  shine?: number;
  /* Two colours top to bottom, for a body that isn't one colour. */
  fade?: { colors: [string, string, string]; from: [number, number, number]; to: [number, number, number] };
  /* Painted like an anime cel instead of drawn: no hatching, clean edges, and this lighter tone where the light's strongest. */
  cel?: string;
  /* Drawn in chalk where it's dark: what's ink on this in the light shows up pale. For walls, and for eyes. */
  chalk?: number;
  /* Part of the room and not of anybody in it: white paper, black pen and nothing else. */
  paper?: boolean;
  side?: THREE.Side;
  transparent?: boolean;
}

const darker = (color: string) => {
  const c = new THREE.Color(color), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  // Shade leans towards violet, the way it's painted in a cel.
  return new THREE.Color().setHSL((hsl.h + (hsl.s < .12 ? 0 : -.012) + 1) % 1, hsl.s * .72, hsl.l * .82, THREE.SRGBColorSpace);
};

export function inkMaterial(ink: Ink = {}) {
  const color = ink.color ?? "#ffffff";
  const material = new THREE.MeshLambertMaterial({ color, map: ink.map ?? null, side: ink.side ?? THREE.FrontSide, transparent: ink.transparent });
  const uniforms = {
    inkShade: { value: ink.shade ? new THREE.Color(ink.shade) : darker(color) },
    inkHatch: { value: ink.cel ? 0 : ink.hatch ?? .5 },
    inkStrokes: { value: ink.strokes ?? 26 },
    inkTurn: { value: ink.turn ?? .3 },
    inkShine: { value: ink.shine ?? 0 },
    inkBoil: drawing.boil,
    inkPower: drawing.power,
    inkOut: drawing.out,
    inkChalk: { value: ink.chalk ?? 0 },
    inkPaper: { value: ink.paper ? 1 : 0 },
    inkRough: { value: ink.cel ? 0 : 1 },
    inkTop: { value: new THREE.Color(ink.cel ?? color) },
    fadeA: { value: new THREE.Color(ink.fade?.colors[0] ?? color) },
    fadeB: { value: new THREE.Color(ink.fade?.colors[1] ?? color) },
    fadeC: { value: new THREE.Color(ink.fade?.colors[2] ?? color) },
    fadeFrom: { value: new THREE.Vector3(...(ink.fade?.from ?? [0, 0, 0])) },
    fadeTo: { value: new THREE.Vector3(...(ink.fade?.to ?? [0, 1, 0])) },
  };
  material.userData.uniforms = uniforms;
  const faded = !!ink.fade;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;\nvarying vec3 vRestNormal;\nvarying vec3 vPlace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;\nvRestNormal = normal;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vRest; varying vec3 vRestNormal; varying vec3 vPlace;
uniform vec3 inkTop; uniform float inkRough, inkPower, inkOut, inkChalk, inkPaper;
uniform vec3 inkShade, fadeA, fadeB, fadeC, fadeFrom, fadeTo; uniform float inkHatch, inkStrokes, inkTurn, inkBoil, inkShine;
float inkLit = 0.; float inkGloss = 0.;
${NOISE}${FAR}
// One set of strokes. Their spacing doubles or halves with distance, so they're always about a pen apart.
float strokes(vec2 at, float slant, float amount) {
  float s = (at.x * cos(slant) + at.y * sin(slant)) * inkStrokes, along = -at.x * sin(slant) + at.y * cos(slant);
  s += (inkNoise(vec3(at * 5., inkBoil * 7.)) - .5) * .55;
  float level = log2(max(fwidth(s) * 7., 1e-4)), fine = exp2(-floor(level)), part = fract(level);
  float a = abs(fract(s * fine) - .5), b = abs(fract(s * fine * .5) - .5);
  float wa = fwidth(s) * fine, wb = wa * .5;
  float press = .10 + .13 * inkNoise(vec3(along * 9. * fine, floor(s * fine) * 3.1, inkBoil));
  float one = 1. - smoothstep(press * amount - wa, press * amount + wa, a);
  float two = 1. - smoothstep(press * amount * .5 - wb, press * amount * .5 + wb, b);
  return mix(one, two, part);
}`)
      .replace("#include <lights_lambert_pars_fragment>", THREE.ShaderChunk.lights_lambert_pars_fragment
        .replace("vec3 irradiance = dotNL * directLight.color;", `vec3 irradiance = dotNL * directLight.color;
	inkLit += (dot(geometryNormal, directLight.direction) * .5 + .5) * directLight.color.r;
	inkGloss += pow(saturate(dot(geometryNormal, normalize(directLight.direction + geometryViewDir))), 60.) * directLight.color.r;`))
      .replace("#include <opaque_fragment>", `
vec3 base = diffuseColor.rgb, dark = base * inkShade / max(diffuse, vec3(.02));
${faded ? `
float along = clamp(dot(vRest - fadeFrom, fadeTo - fadeFrom) / dot(fadeTo - fadeFrom, fadeTo - fadeFrom), 0., 1.);
base = along < .5 ? mix(fadeA, fadeB, smoothstep(0., 1., along * 2.)) : mix(fadeB, fadeC, smoothstep(0., 1., along * 2. - 1.));
dark = base * vec3(.70, .66, .80);` : ""}
float rough = (inkNoise(vRest * 9. + inkBoil * 3.) - .5) * .05 * inkRough;
// Light and shadow meet at one drawn edge: \`inkLit\` is the light's angle, cut to nothing where something's in the way.
float edge = inkLit - .5 - (inkTurn - .3) * .5 + rough;
float tone = smoothstep(-.012, .012, edge - .02);
vec3 n = abs(vRestNormal);
vec2 flat2 = n.y > n.x && n.y > n.z ? vRest.xz : n.x > n.z ? vRest.zy : vRest.xy;
float deep = smoothstep(.02, -.5, edge);
float hatch = strokes(flat2, .85, .8 + deep * .9);
if (deep > .55) hatch = max(hatch, strokes(flat2 * 1.07, -.55, (deep - .55) * 2.));
vec3 outgoing = mix(mix(dark, inkShade * .34, hatch * inkHatch), base, tone);
// A cel's lightest tone falls on what faces up, with an edge as clean as the shadow's.
outgoing = mix(outgoing, inkTop, tone * (1. - inkRough) * smoothstep(.50, .56, normalize(vRestNormal).y));
outgoing = mix(outgoing, vec3(1.), step(.42, inkGloss) * inkShine);
// Shadows on the furniture are penned in. So is the dark: past the lamp's reach the strokes close up until it's all ink.
outgoing = mix(outgoing, vec3(.008), (1. - tone) * hatch * inkPaper * .7);
float far = inkFar(vPlace, inkPower, inkOut);
float pen = max(strokes(flat2, .85, far * 5.), strokes(flat2 * 1.07, -.55, max(0., far - .3) * 6.));
pen = max(pen * smoothstep(.0, .10, far), smoothstep(.80, .97, far));
outgoing = mix(outgoing, mix(base * .045, vec3(.0065), inkPaper), pen);
// What's drawn on something in the dark is drawn in white.
float drawn = 1. - smoothstep(.10, .55, dot(diffuseColor.rgb / max(diffuse, vec3(.02)), vec3(.333)));
outgoing = mix(outgoing, vec3(mix(.055, .60, inkOut)), drawn * inkChalk * smoothstep(.55, .95, far));
outgoingLight = outgoing;
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `ink${faded}`;
  return material;
}

/* The drawn line round a shape: the shape again, pushed out a little and turned inside out. It's the same width on
   screen at any distance, heavier here and there, like a pen that's pressed harder. */
export function lineMaterial({ width = 2.6, color = INK, wobble = .38 }: { width?: number; color?: string; wobble?: number } = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { resolution: drawing.resolution, boil: drawing.boil, line: drawing.line, out_: drawing.out, power: drawing.power, width: { value: width }, wobble: { value: wobble }, color: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform vec2 resolution; uniform float width, wobble, boil, line, out_, power;
varying float far;
${NOISE}${FAR}
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 at = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
  vec4 to = projectionMatrix * modelViewMatrix * vec4(transformed + objectNormal * .01, 1.);
  vec2 way = to.xy / to.w - at.xy / at.w;
  way *= resolution; way = length(way) > 1e-6 ? normalize(way) : vec2(0.);
  float press = 1. + (inkNoise(position * 2.6 + boil * 2.7) - .5) * 2. * wobble;
  at.xy += way * width * line * press / resolution * at.w * 2.;
  at.z += .0004 * at.w;
  far = inkFar((modelMatrix * vec4(transformed, 1.)).xyz, power, out_);
  gl_Position = at;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 color; uniform float out_;
varying float far;
void main() {
  // Black on white, and white on black.
  gl_FragColor = vec4(mix(color, vec3(mix(.13, .40, out_)), smoothstep(.55, .9, far)), 1.);
  #include <colorspace_fragment>
}`,
  });
}

/* Gives a mesh its line. A skinned one bends with the same bones. */
export function outline(mesh: THREE.Mesh, material: THREE.Material) {
  let line: THREE.Mesh;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
    const from = mesh as THREE.SkinnedMesh;
    const skinned = new THREE.SkinnedMesh(mesh.geometry, material);
    skinned.bind(from.skeleton, from.bindMatrix);
    line = skinned;
  } else line = new THREE.Mesh(mesh.geometry, material);
  line.frustumCulled = false;
  line.raycast = () => {};
  line.name = `${mesh.name}_line`;
  mesh.add(line);
  return line;
}
