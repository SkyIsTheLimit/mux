import * as T from "three";
import type { Expression } from "./reaction.ts";

const unit = new T.SphereGeometry(1, 48, 32);
const axisX = new T.Vector3(1, 0, 0);
const axisY = new T.Vector3(0, 1, 0);
const standard = (color: number, metalness: number, roughness: number) =>
  new T.MeshPhysicalMaterial({
    color,
    metalness,
    roughness,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });
const shell = new T.MeshPhysicalMaterial({
  color: 0xbdd9e8,
  metalness: 0.18,
  roughness: 0.23,
  clearcoat: 1,
  clearcoatRoughness: 0.1,
  vertexColors: true,
});
const ceramic = standard(0xc9e5ee, 0.29, 0.24);
const chrome = standard(0x65a4c7, 0.67, 0.25);
const bright = standard(0xa3cadd, 0.57, 0.2);
const band = standard(0x3676a2, 0.65, 0.25);
const dark = standard(0x13293f, 0.48, 0.32);
const seal = standard(0x203e56, 0.32, 0.36);
const led = new T.MeshBasicMaterial({ color: 0x5ce5ff, toneMapped: false });
const softLed = new T.MeshBasicMaterial({
  color: 0x5cd6ef,
  toneMapped: false,
  transparent: true,
  opacity: 0.58,
});

type XYZ = [number, number, number];
function mesh(
  parent: T.Object3D,
  name: string,
  geometry: T.BufferGeometry,
  material: T.Material,
  at: XYZ = [0, 0, 0],
) {
  const part = new T.Mesh(geometry, material);
  part.name = name;
  part.position.set(...at);
  parent.add(part);
  return part;
}
function ball(
  parent: T.Object3D,
  name: string,
  shape: XYZ,
  at: XYZ,
  material: T.Material,
) {
  const part = mesh(parent, name, unit, material, at);
  part.scale.set(...shape);
  return part;
}
function path(
  parent: T.Object3D,
  name: string,
  points: XYZ[],
  radius: number,
  material: T.Material,
  closed = false,
) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
  );
  return mesh(
    parent,
    name,
    new T.TubeGeometry(
      curve,
      Math.max(12, points.length * 2),
      radius,
      8,
      closed,
    ),
    material,
  );
}
function segment(
  parent: T.Object3D,
  name: string,
  from: XYZ,
  to: XYZ,
  radius: number,
  material: T.Material,
  glaze = 0,
) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  const center = a.clone().lerp(b, 0.5);
  const v = b.sub(a);
  const part = ball(
    parent,
    name,
    [radius, v.length() / 2 + glaze, radius * 0.86],
    center.toArray(),
    material,
  );
  part.quaternion.setFromUnitVectors(axisY, v.normalize());
  return part;
}
function taperGeometry() {
  const geo = unit.clone();
  const points = geo.getAttribute("position");
  const colors = [];
  const top = new T.Color(0xffffff);
  const bottom = new T.Color(0x5185ad);
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const taper = 1 + 0.045 * y - 0.042 * Math.max(0, -y) ** 2;
    points.setXYZ(i, x * 0.99 * taper, y * 1.06, z * 0.89 * taper);
    const tone = bottom
      .clone()
      .lerp(top, T.MathUtils.smoothstep(y, -0.97, 0.68));
    colors.push(tone.r, tone.g, tone.b);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
function disk(
  angleSteps: number,
  slices: number,
  a: number,
  b: number,
  depth: (x: number, y: number) => number,
  exponent = 0.62,
) {
  const p: number[] = [],
    uv: number[] = [],
    ix: number[] = [];
  for (let j = 0; j <= slices; j++) {
    const scale = Math.max(0.00001, j / slices);
    for (let i = 0; i <= angleSteps; i++) {
      const angle = (2 * Math.PI * i) / angleSteps;
      const signed = (v: number) => Math.sign(v) * Math.abs(v) ** exponent;
      const x = signed(Math.cos(angle)) * a * scale,
        y = signed(Math.sin(angle)) * b * scale;
      p.push(x, y, depth(x, y));
      uv.push(0.5 + (0.5 * x) / a, 0.5 + (0.5 * y) / b);
      if (i < angleSteps && j < slices) {
        const k = (angleSteps + 1) * j + i,
          n = k + angleSteps + 1;
        ix.push(k, n, n + 1, k, n + 1, k + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  return geo;
}
function shellDepth(x: number, y: number) {
  return (
    0.89 * Math.sqrt(Math.max(0.03, 1 - (x / 0.986) ** 2 - (y / 1.06) ** 2))
  );
}
function screenDepth(x: number, y: number) {
  // The visor is a curved CRT, not a texture wrapped around the sphere.
  return 0.95 - 0.24 * x * x - 0.28 * y * y;
}
function edgePoints(
  a: number,
  b: number,
  centerY: number,
  depth: (x: number, y: number) => number,
  exponent: number,
): XYZ[] {
  return Array.from({ length: 72 }, (_, i) => {
    const angle = (i * Math.PI) / 36;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const x = a * Math.sign(c) * Math.abs(c) ** exponent,
      y = b * Math.sign(s) * Math.abs(s) ** exponent;
    return [x, centerY + y, depth(x, y)];
  });
}
function visorSurface() {
  const canvas = Object.assign(document.createElement("canvas"), {
    width: 640,
    height: 512,
  });
  const ctx = canvas.getContext("2d")!;
  const field = ctx.createRadialGradient(315, 245, 25, 320, 235, 370);
  field.addColorStop(0, "#102f4c");
  field.addColorStop(0.77, "#091d31");
  field.addColorStop(1, "#040b18");
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, 640, 512);
  for (let y = 8; y < 512; y += 6)
    for (let x = 8; x < 640; x += 6) {
      ctx.fillStyle = y % 12 === 2 ? "#264b642e" : "#06162755";
      ctx.fillRect(x, y, 2, 2);
    }
  const surface = new T.CanvasTexture(canvas);
  surface.colorSpace = T.SRGBColorSpace;
  surface.anisotropy = 4;
  return surface;
}

function visorEmission(expression: Expression) {
  function icon(x: number, y: number) {
    const u = (x < 320 ? x - 196 : x - 444) / 52,
      v = (y - 236) / 52;
    const eye =
      u * u + v * v < 1 && v < 0.67 && (v < 0.47 || Math.abs(u) < 0.66);
    const lid =
      Math.abs(u) < 0.93 && Math.abs(v - (0.18 + 0.29 * (1 - u * u))) < 0.115;
    const smile =
      Math.abs(x - 320) < 76 &&
      Math.abs(y - (330 + 25 * (1 - ((x - 320) / 76) ** 2))) < 9;
    const closed =
      expression === "asleep" || (expression === "peek" && x >= 320);
    const mouth = expression === "smile" || expression === "asleep";
    return (closed ? lid : eye) || (mouth && smile);
  }
  const pixels = Object.assign(document.createElement("canvas"), {
    width: 640,
    height: 512,
  });
  const dot = pixels.getContext("2d")!;
  for (let y = 122; y < 395; y += 6)
    for (let x = 95; x < 550; x += 6) {
      if (!icon(x, y)) continue;
      dot.fillStyle = "#36ccff";
      dot.fillRect(x, y, 4.8, 4.8);
      dot.fillStyle = "#defeff";
      dot.fillRect(x + 0.55, y + 0.55, 3, 3);
    }
  const emission = Object.assign(document.createElement("canvas"), {
    width: 640,
    height: 512,
  });
  const glow = emission.getContext("2d")!;
  glow.fillStyle = "#000";
  glow.fillRect(0, 0, 640, 512);
  glow.globalCompositeOperation = "lighter";
  glow.filter = "blur(20px)";
  glow.globalAlpha = 0.86;
  glow.drawImage(pixels, 0, 0);
  glow.filter = "blur(7px)";
  glow.globalAlpha = 0.6;
  glow.drawImage(pixels, 0, 0);
  glow.filter = "none";
  glow.globalAlpha = 1;
  glow.drawImage(pixels, 0, 0);
  const texture = new T.CanvasTexture(emission);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function visor(parent: T.Object3D) {
  const center = 0.26;
  const sculpt = (x: number, y: number) =>
    Math.max(shellDepth(x, y + center) + 0.018, screenDepth(x, y) - 0.045);
  const rim = edgePoints(
    0.776,
    0.597,
    center,
    (x, y) => sculpt(x, y) - 0.008,
    0.62,
  );
  const positions: number[] = [],
    indices: number[] = [];
  rim.forEach(([x, y, z], i) => {
    positions.push(x, y, z, x * 0.995, y, shellDepth(x * 0.995, y) - 0.023);
    const a = i * 2,
      b = ((i + 1) % rim.length) * 2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  });
  const skirt = new T.BufferGeometry();
  skirt.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  skirt.setIndex(indices);
  skirt.computeVertexNormals();
  const trim = band.clone();
  trim.side = T.DoubleSide;
  mesh(parent, "Rounded visor sidewall", skirt, trim);
  mesh(
    parent,
    "Dark visor gasket",
    disk(96, 18, 0.776, 0.597, (x, y) => sculpt(x, y) - 0.008),
    dark,
    [0, center, 0],
  );
  mesh(
    parent,
    "Polished blue visor bezel",
    disk(96, 18, 0.739, 0.56, sculpt),
    chrome,
    [0, center, 0],
  );
  path(
    parent,
    "Fine blue bezel highlight",
    edgePoints(0.722, 0.543, center, (x, y) => sculpt(x, y) + 0.007, 0.62),
    0.012,
    bright,
    true,
  );
  const displayDepth = (x: number, y: number) =>
    Math.max(sculpt(x, y) + 0.016, screenDepth(x, y));
  const expressions = {
    asleep: visorEmission("asleep"),
    peek: visorEmission("peek"),
    alert: visorEmission("alert"),
    smile: visorEmission("smile"),
  };
  const glass = new T.MeshPhysicalMaterial({
    map: visorSurface(),
    roughness: 0.85,
    envMapIntensity: 0,
    specularIntensity: 0,
    emissive: 0x9eeaff,
    emissiveMap: expressions.asleep,
    emissiveIntensity: 2.1,
    side: T.DoubleSide,
  });
  mesh(
    parent,
    "Convex LED screen",
    disk(96, 24, 0.641, 0.467, displayDepth, 0.65),
    glass,
    [0, center, 0],
  );
  path(
    parent,
    "Inner bezel seal",
    edgePoints(
      0.645,
      0.471,
      center,
      (x, y) => displayDepth(x, y) + 0.002,
      0.65,
    ),
    0.01,
    seal,
    true,
  );
  return {
    setExpression(expression: Expression) {
      glass.emissiveMap = expressions[expression];
      glass.emissiveIntensity = expression === "asleep" ? 1.5 : 2.1;
    },
    disposeFace() {
      Object.values(expressions).forEach((texture) => texture.dispose());
    },
  };
}
function thruster(parent: T.Object3D) {
  const outline = [
    [0.01, -1.113],
    [0.27, -1.113],
    [0.37, -1.092],
    [0.43, -1.053],
    [0.49, -1.02],
    [0.54, -0.98],
    [0.53, -0.932],
    [0.45, -0.91],
  ].map(([r, y]) => new T.Vector2(r, y));
  mesh(
    parent,
    "Sculpted thruster base",
    new T.LatheGeometry(outline, 72),
    band,
  );
  ball(
    parent,
    "Thruster underside",
    [0.372, 0.061, 0.372],
    [0, -1.086, 0],
    dark,
  );
  for (const [radius, y, thickness, mat] of [
    [0.46, -1.036, 0.013, bright],
    [0.354, -1.107, 0.021, led],
    [0.31, -1.13, 0.012, led],
  ] as const) {
    mesh(
      parent,
      "Thruster ring",
      new T.TorusGeometry(radius, thickness, 12, 84),
      mat,
      [0, y, 0],
    ).rotation.x = Math.PI / 2;
  }
  ball(parent, "Thruster core", [0.229, 0.013, 0.229], [0, -1.132, 0], softLed);
}
function shellDetails(parent: T.Object3D) {
  const ring: XYZ[] = [];
  for (let i = 0; i < 80; i++) {
    const a = (i * Math.PI) / 40,
      y = 0.067 - 0.048 * Math.sin(a);
    ring.push([
      Math.cos(a) * 0.988 * Math.sqrt(1 - y * y),
      y,
      Math.sin(a) * 0.896 * Math.sqrt(1 - y * y),
    ]);
  }
  path(parent, "Shell join seam", ring, 0.009, bright, true);
  const back = new T.Group();
  back.name = "Rear service panel";
  back.rotation.y = Math.PI;
  parent.add(back);
  const lidY = 0.42;
  const lid = (x: number, y: number) => shellDepth(x, y + lidY) + 0.017;
  mesh(
    back,
    "Rear service panel cover",
    disk(72, 15, 0.55, 0.37, lid, 0.49),
    ceramic,
    [0, lidY, 0],
  );
  path(
    back,
    "Rear service panel outline",
    edgePoints(0.56, 0.377, lidY, lid, 0.49),
    0.012,
    chrome,
    true,
  );
  const lightY = 0.042;
  ball(
    back,
    "Rear indicator",
    [0.134, 0.024, 0.014],
    [0, lightY, shellDepth(0, lightY) + 0.02],
    softLed,
  );
  const ventY = -0.56;
  const ventDepth = (x: number, y: number) => shellDepth(x, y + ventY) + 0.078;
  mesh(
    back,
    "Metal rear exhaust housing",
    disk(72, 12, 0.539, 0.241, ventDepth, 0.6),
    chrome,
    [0, ventY, 0],
  );
  path(
    back,
    "Exhaust housing gasket",
    edgePoints(0.533, 0.238, ventY, ventDepth, 0.6),
    0.013,
    seal,
    true,
  );
  for (const dir of [-1, 1]) {
    const x = dir * 0.258;
    const depth = (u: number, y: number) => ventDepth(x + u, y) + 0.012;
    mesh(
      back,
      "Recessed exhaust port",
      disk(52, 8, 0.18, 0.155, depth, 0.51),
      dark,
      [x, ventY, 0],
    );
    for (let i = 0; i < 5; i++) {
      const y = -0.108 + i * 0.051;
      const half = 0.143 - Math.abs(y) * 0.28;
      path(
        back,
        "Blue exhaust fins",
        [-half, 0, half].map((v) => [x + v, ventY + y, depth(v, y) + 0.017]),
        0.01,
        band,
      );
    }
    const cy = ventY + 0.286;
    ball(
      back,
      "Rear service fastener",
      [0.038, 0.038, 0.012],
      [dir * 0.385, cy, shellDepth(dir * 0.385, cy) + 0.018],
      bright,
    );
  }
}
function arm(parent: T.Object3D, side: number) {
  const podY = 0.015;
  for (const [x, r, d, mat] of [
    [0.921, 0.388, 0.106, dark],
    [0.969, 0.349, 0.145, band],
    [1.031, 0.278, 0.144, chrome],
    [1.107, 0.203, 0.123, seal],
    [1.144, 0.154, 0.119, bright],
  ] as const) {
    const part = mesh(
      parent,
      "Machined circular shoulder",
      new T.CylinderGeometry(r, r * 0.965, d, 64, 1),
      mat,
      [side * x, podY, -0.01],
    );
    part.quaternion.setFromUnitVectors(axisY, axisX);
  }
  for (const [x, r, mat] of [
    [1.099, 0.227, bright],
    [1.157, 0.172, softLed],
  ] as const)
    mesh(parent, "Shoulder ring", new T.TorusGeometry(r, 0.01, 10, 64), mat, [
      side * x,
      podY,
      -0.01,
    ]).rotation.y = Math.PI / 2;
  const show = side === -1;
  const shoulder: XYZ = [side * 1.207, -0.035, -0.03];
  const elbow: XYZ = show ? [-1.34, -0.32, 0.035] : [1.325, -0.37, -0.045];
  const wrist: XYZ = show ? [-1.479, -0.28, 0.637] : [1.405, -0.77, 0.075];
  const hand: XYZ = show ? [-1.497, -0.211, 0.756] : [1.407, -0.858, 0.077];
  const swing = new T.Group();
  swing.position.set(...shoulder);
  parent.add(swing);
  const limb = new T.Group();
  limb.position.copy(swing.position).negate();
  swing.add(limb);
  ball(limb, "Shoulder pivot", [0.14, 0.14, 0.13], shoulder, dark);
  segment(limb, "Upper arm guard", shoulder, elbow, 0.155, ceramic, 0.065);
  ball(limb, "Exposed elbow joint", [0.123, 0.125, 0.123], elbow, dark);
  segment(limb, "Forearm armor", elbow, wrist, 0.168, ceramic, 0.072);
  const a = new T.Vector3(...elbow),
    b = new T.Vector3(...wrist);
  const cuff = mesh(
    limb,
    "Blue wrist cuff",
    new T.CylinderGeometry(0.12, 0.139, 0.09, 44),
    band,
    wrist,
  );
  const wristAxis = b.sub(a).normalize();
  cuff.quaternion.setFromUnitVectors(axisY, wristAxis);
  const wristRim = mesh(
    limb,
    "Wrist light",
    new T.TorusGeometry(0.122, 0.011, 8, 44),
    softLed,
    wrist,
  );
  wristRim.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), wristAxis);
  const palm = new T.Group();
  palm.position.set(...wrist);
  limb.add(palm);
  const fingers = new T.Group();
  fingers.position.copy(palm.position).negate();
  palm.add(fingers);
  ball(fingers, "Palm", [0.106, 0.093, 0.083], hand, chrome);
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * 0.066;
    const base: XYZ = [
      hand[0] + dx,
      hand[1] - (show ? 0.01 : 0.044),
      hand[2] + (show ? 0.063 : 0.01),
    ];
    const knuckle: XYZ = [
      base[0] + dx * 0.12,
      base[1] + (show ? 0.042 : -0.071),
      base[2] + (show ? 0.069 : 0.023),
    ];
    const tip: XYZ = [
      knuckle[0] + dx * 0.06,
      knuckle[1] + (show ? 0.074 : -0.049),
      knuckle[2] + (show ? 0.027 : 0.048),
    ];
    segment(fingers, "Finger link", base, knuckle, 0.028, ceramic, 0.015);
    ball(fingers, "Finger articulation", [0.025, 0.025, 0.025], knuckle, dark);
    segment(fingers, "Finger tip", knuckle, tip, 0.025, ceramic, 0.013);
  }
  segment(
    fingers,
    "Thumb",
    [hand[0] + side * 0.07, hand[1] - 0.01, hand[2] + 0.012],
    [hand[0] + side * 0.134, hand[1] + (show ? 0.07 : -0.034), hand[2] + 0.069],
    0.035,
    ceramic,
    0.023,
  );
  return { palm, swing };
}
function projection(parent: T.Object3D) {
  const group = new T.Group();
  const hinge = new T.Group();
  hinge.name = "Holographic projection";
  hinge.position.set(-1.5, -0.103, 0.826);
  group.position.copy(hinge.position).negate();
  hinge.add(group);
  parent.add(hinge);
  const board = new T.Group();
  board.position.set(-1.67, 0.19, 1.06);
  board.rotation.set(-0.13, 0.11, 0.04);
  group.add(board);
  const holo = new T.MeshBasicMaterial({
    color: 0x55e4ff,
    transparent: true,
    opacity: 0.22,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const fine = new T.MeshBasicMaterial({
    color: 0x9ceeff,
    transparent: true,
    opacity: 0.81,
    side: T.DoubleSide,
    toneMapped: false,
  });
  mesh(
    board,
    "Holographic pane",
    disk(56, 8, 0.394, 0.247, () => 0, 0.27),
    holo,
  );
  path(
    board,
    "Holographic pane outline",
    edgePoints(0.389, 0.241, 0, () => 0.004, 0.27),
    0.006,
    fine,
    true,
  );
  const line = (name: string, vertices: number[][], closed = false) =>
    path(
      board,
      name,
      vertices.map(([x, y]) => [x, y, 0.011]),
      0.007,
      fine,
      closed,
    );
  line(
    "Checklist frame",
    [
      [-0.306, 0.018],
      [-0.306, 0.148],
      [-0.173, 0.148],
      [-0.173, 0.018],
    ],
    true,
  );
  line("Checklist tick", [
    [-0.282, 0.086],
    [-0.253, 0.058],
    [-0.199, 0.125],
  ]);
  const rows = [0.117, 0.001, -0.114];
  rows.forEach((y, i) => {
    line("QA checklist row", [
      [-0.114, y],
      [0.295 - i * 0.08, y],
    ]);
    line("Checklist marker", [
      [-0.305, y - 0.133],
      [-0.29, y - 0.146],
      [-0.267, y - 0.117],
    ]);
  });
  const geom = new T.BufferGeometry();
  geom.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        -1.5, -0.096, 0.826, -1.804, 0.213, 0.733, -1.166, 0.213, 0.77, -1.5,
        -0.096, 0.826, -1.712, 0.231, 0.712, -1.29, 0.231, 0.81,
      ],
      3,
    ),
  );
  geom.setAttribute(
    "uv",
    new T.Float32BufferAttribute([0.5, 0, 0, 1, 1, 1, 0.5, 0, 0, 1, 1, 1], 2),
  );
  const beam = document.createElement("canvas");
  beam.width = 64;
  beam.height = 128;
  const ctx = beam.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 128, 0, 0);
  gradient.addColorStop(0, "rgba(97,229,255,0.8)");
  gradient.addColorStop(1, "rgba(98,227,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 128);
  mesh(
    group,
    "Palm projection beam",
    geom,
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(beam),
      transparent: true,
      opacity: 0.29,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  ball(
    group,
    "Palm emitter",
    [0.029, 0.017, 0.029],
    [-1.5, -0.103, 0.826],
    led,
  );
  return hinge;
}
export function createMux() {
  const body = new T.Group();
  body.name = "Mux";
  mesh(body, "Pearlescent ovoid shell", taperGeometry(), shell);
  const face = visor(body);
  thruster(body);
  shellDetails(body);
  const { palm } = arm(body, -1);
  const waveArm = arm(body, 1);
  const hologram = projection(body);
  return { body, hologram, palm, waveArm, ...face };
}
