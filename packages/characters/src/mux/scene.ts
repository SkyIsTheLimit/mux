import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { CharacterState } from "../interactive-character.tsx";
import type { CharacterScene } from "../scene.ts";
import { createMux } from "./model.ts";
import { createProjectionEffect } from "./projection-effect.ts";
import { muxIdle, muxPanelMotion, muxReaction } from "./reaction.ts";
import type { Expression } from "./reaction.ts";

export function createScene(
  host: HTMLElement,
  initialState: CharacterState,
  onUnavailable: () => void,
  scale: number,
): CharacterScene {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement;
  Object.assign(canvas.style, {
    position: "absolute",
    left: "50%",
    top: "50%",
    transform: "translate(-50%, -50%)",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 24);
  camera.position.set(0, 0.53, 7);
  camera.lookAt(0, 0, 0);
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.035);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();

  scene.add(new T.HemisphereLight(0xcbeeff, 0x435874, 1.05));
  for (const [color, strength, x, y, z] of [
    [0xf1f8ff, 2.1, -2, 4, 4],
    [0x52c4ff, 1.65, 3, 1, -4],
  ]) {
    const light = new T.DirectionalLight(color, strength);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const { body, hologram, palm, waveArm, setExpression, disposeFace } =
    createMux();
  const projectionTexture = createGlowTexture();
  const projection = createProjectionEffect(projectionTexture);
  scene.add(body, projection.group);
  host.append(canvas);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let state = initialState;
  let progress = state === "idle" ? 0 : 1;
  let frame = 0;
  let last = 0;
  let width = 0;
  let radius = 0;
  let visible = true;
  let disposed = false;
  let expression: Expression | undefined;
  let reactionStarted = -Infinity;
  let idleStarted = performance.now();
  let panelStarted = idleStarted;
  let waveAt = 2400 + Math.random() * 3300;

  function requestDraw() {
    if (!disposed && !frame && visible && !document.hidden && width > 0)
      frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { width: w, height: h } = host.getBoundingClientRect();
    const size = Math.min(w, h);
    if (size <= 0) return;
    width = Math.ceil(size * 1.58);
    radius = size / 2;
    const half = ((width / size) * 2.03) / scale;
    camera.left = camera.bottom = -half;
    camera.right = camera.top = half;
    camera.updateProjectionMatrix();
    canvas.style.width = width + "px";
    canvas.style.height = width + "px";
    renderer.setSize(width, width, false);
    requestDraw();
  }

  function draw(now: number) {
    frame = 0;
    const target = state === "idle" ? 0 : 1;
    const working = state === "working";
    const idle = state === "idle";
    const awake = state === "awake";
    const dt = last ? Math.min(now - last, 67) : 16;
    last = now;
    if (reduced.matches || Math.abs(progress - target) < 0.005)
      progress = target;
    else progress += (target - progress) * (1 - Math.exp(-dt / 75));

    const p = progress * progress * (3 - 2 * progress);
    const depth = -0.45 + 1.19 * p;
    // Cancel the camera tilt's Y offset so forward movement never looks like lift.
    const y = -depth * Math.tan(camera.rotation.x);
    body.position.set(0, y, depth);
    const elapsed = reduced.matches ? Infinity : now - reactionStarted;
    const reaction = muxReaction(state, elapsed);
    const glance = muxIdle(reduced.matches ? 0 : now - idleStarted);
    const panel =
      awake && !reduced.matches
        ? muxPanelMotion(now - panelStarted, waveAt)
        : { yaw: 0, arm: 0, wrist: 0 };
    body.rotation.set(
      0.03 - 0.045 * p + reaction.pitch,
      (awake ? panel.yaw - 0.1 : -0.39) * p + glance.yaw * (1 - p),
      reaction.roll,
    );
    body.scale.setScalar(1 + 0.05 * p);
    const face = idle ? glance.expression : reaction.expression;
    if (expression !== face) {
      expression = face;
      setExpression(face);
    }
    palm.rotation.z = reaction.palm;
    waveArm.swing.rotation.z = panel.arm;
    waveArm.palm.rotation.z = panel.wrist;
    hologram.visible = working && p > 0.38 && reaction.hologram > 0;
    hologram.scale.y = reaction.hologram;
    canvas.style.clipPath =
      p >= 0.55 ? "none" : `circle(${radius + (width - radius) * p * 1.82}px)`;
    projection.group.position.set(0, y - 1.35, depth);
    projection.group.scale.set(0.62, 0.84, 0.62);
    projection.tick(
      now / 1000,
      0.28,
      working && p > 0.38,
      reduced.matches || !working,
    );
    renderer.render(scene, camera);
    if (progress !== target || elapsed < 485 || !reduced.matches) requestDraw();
    else last = 0;
  }

  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    if (visible) requestDraw();
  });
  viewport.observe(host);
  document.addEventListener("visibilitychange", requestDraw);
  reduced.addEventListener("change", requestDraw);
  canvas.addEventListener("webglcontextlost", onUnavailable, { once: true });
  resize();

  return {
    setState(next) {
      if (state === next) return;
      const react =
        next === "working" || (state === "idle" && next === "awake");
      state = next;
      const now = performance.now();
      if (state === "idle") idleStarted = now;
      if (state === "awake") {
        panelStarted = now;
        waveAt = 2400 + Math.random() * 3300;
      }
      reactionStarted = react ? now : -Infinity;
      requestDraw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      viewport.disconnect();
      reduced.removeEventListener("change", requestDraw);
      document.removeEventListener("visibilitychange", requestDraw);
      canvas.removeEventListener("webglcontextlost", onUnavailable);
      scene.traverse((object) => {
        if (!(
          object instanceof T.Mesh ||
          object instanceof T.Points ||
          object instanceof T.Sprite
        ))
          return;
        if ("geometry" in object) object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) {
          if ("map" in material && material.map instanceof T.Texture)
            material.map.dispose();
          if (
            "emissiveMap" in material &&
            material.emissiveMap instanceof T.Texture
          )
            material.emissiveMap.dispose();
          material.dispose();
        }
      });
      disposeFace();
      environment.dispose();
      projectionTexture.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

function createGlowTexture() {
  const canvas = Object.assign(document.createElement("canvas"), {
    width: 64,
    height: 64,
  });
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(125,244,255,.82)");
  gradient.addColorStop(0.38, "rgba(53,212,255,.48)");
  gradient.addColorStop(1, "rgba(34,173,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(canvas);
}
