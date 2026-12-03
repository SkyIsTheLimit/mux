import * as T from "three";

export function createProjectionEffect(texture: T.Texture) {
  const group = new T.Group();
  const color = 0x48dbff;
  const tube = new T.ShaderMaterial({
    uniforms: { power: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
    `,
    fragmentShader: `
      uniform float power;
      varying vec2 vUv;
      void main(){
        float fade=pow(max(0.0,sin(vUv.y*3.14159)),0.68)*mix(1.0,0.52,vUv.y);
        float strands=pow(max(0.0,cos(vUv.x*132.0)),19.0);
        gl_FragColor=vec4(0.22,0.83,1.0,(0.09+0.38*strands)*fade*power);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
  const lightVolume = new T.Mesh(
    new T.CylinderGeometry(0.27, 0.45, 1, 56, 1, true),
    tube,
  );
  group.add(lightVolume);
  const ringMaterial = (opacity: number) =>
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    });
  const ring = (
    radius: number,
    width: number,
    span: number,
    opacity: number,
  ) => {
    const mesh = new T.Mesh(
      new T.TorusGeometry(radius, width, 10, 88, span),
      ringMaterial(opacity),
    );
    mesh.rotation.x = -Math.PI / 2;
    group.add(mesh);
    return mesh;
  };
  const base = ring(0.464, 0.013, Math.PI * 2, 0.72);
  const inner = ring(0.331, 0.009, Math.PI * 2, 0.46);
  const fringe = ring(0.543, 0.005, Math.PI * 2, 0.28);
  const sweep = ring(0.583, 0.014, Math.PI * 1.23, 0.75);
  const tip = new T.Sprite(
    new T.SpriteMaterial({
      color: 0xa8f2ff,
      map: texture,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  tip.scale.setScalar(0.22);
  group.add(tip);
  const floorGlow = new T.Mesh(
    new T.PlaneGeometry(1.48, 1.48),
    new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.007;
  group.add(floorGlow);
  const positions = new Float32Array(39 * 3);
  const sparksGeometry = new T.BufferGeometry();
  const rawPoints = new T.BufferAttribute(positions, 3);
  sparksGeometry.setAttribute("position", rawPoints);
  const sparks = new T.Points(
    sparksGeometry,
    new T.PointsMaterial({
      size: 0.063,
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: T.AdditiveBlending,
    }),
  );
  sparks.frustumCulled = false;
  group.add(sparks);

  let power = 0;
  return {
    group,
    tick(time: number, height: number, active: boolean, reduceMotion: boolean) {
      power += ((active ? 1 : 0) - power) * (reduceMotion ? 1 : 0.12);
      group.visible = power > 0.012;
      if (!group.visible) return;
      const length = Math.max(0.05, height);
      tube.uniforms.power.value = power;
      lightVolume.position.y = length * 0.5;
      lightVolume.scale.y = length;
      base.material.opacity = 0.61 * power;
      inner.material.opacity = 0.46 * power;
      fringe.material.opacity = 0.24 * power;
      const rotation = reduceMotion ? 0.34 : time * 1.7;
      sweep.rotation.z = rotation;
      sweep.position.y = 0.02 + length * 0.34;
      sweep.material.opacity = 0.49 * power;
      const angle = rotation + Math.PI * 1.23;
      tip.position.set(
        Math.cos(angle) * 0.583,
        sweep.position.y,
        -Math.sin(angle) * 0.583,
      );
      tip.material.opacity = 0.66 * power;
      floorGlow.material.opacity = 0.33 * power;
      sparks.material.opacity = 0.46 * power;
      for (let i = 0; i < positions.length / 3; i++) {
        const phase =
          (i * 0.6180339 +
            (reduceMotion ? 0 : time * (0.26 + (i % 4) * 0.035))) %
          1;
        const theta = i * 2.399963 + phase * 0.7;
        const radius = (0.12 + (i % 7) * 0.042) * (1 - phase * 0.34);
        positions[i * 3] = Math.cos(theta) * radius;
        positions[i * 3 + 1] = phase * length;
        positions[i * 3 + 2] = Math.sin(theta) * radius;
      }
      rawPoints.needsUpdate = true;
    },
  };
}
