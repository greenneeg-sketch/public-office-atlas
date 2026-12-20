import * as THREE from 'three';

export const seaLevel = -.38;

export const shoreline = Array.from({ length: 112 }, (_, index) => {
  const angle = index / 112 * Math.PI * 2;
  const outline = 1 + .045 * Math.sin(angle * 3 + .5) + .025 * Math.sin(angle * 7 - .8);
  return new THREE.Vector2(25.7 * outline * Math.cos(angle), 25.5 * outline * Math.sin(angle));
});

export function createIsland(scene, groundMaterial, waterline = scene) {
  const outline = new THREE.Shape(shoreline.map(point => new THREE.Vector2(point.x, -point.y)));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(outline), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.02;
  ground.receiveShadow = true;
  scene.add(ground);

  function band(inner, outer, innerY, outerY, material, parent = scene) {
    const positions = [], uv = [], indices = [];
    for (let i = 0; i <= shoreline.length; i++) {
      const point = shoreline[i % shoreline.length];
      positions.push(point.x * inner, innerY, point.y * inner, point.x * outer, outerY, point.y * outer);
      uv.push(i / shoreline.length, 0, i / shoreline.length, 1);
      if (i === shoreline.length) continue;
      const a = 2 * i;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  band(1, 1.036, -.02, -.16, new THREE.MeshStandardMaterial({ color: 0xcbb994, roughness: .93 }));
  band(1.036, 1.055, -.16, seaLevel - .04, new THREE.MeshStandardMaterial({ color: 0x8c816a, roughness: .96 }));

  const clock = { value: 0 };
  const foam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock, tint: { value: new THREE.Color(0xc9e7e8) } },
    vertexShader: `varying vec2 bandUv;
      void main() {
        bandUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec2 bandUv;
      uniform float clock;
      uniform vec3 tint;
      void main() {
        float ripple = sin(bandUv.x * 138.23 + clock * .9) * .11
                     + sin(bandUv.x * 50.265 - clock * .7) * .09;
        float crest = 1.0 - smoothstep(.025, .13, abs(bandUv.y - .43 - ripple));
        float edge = sin(bandUv.y * 3.14159);
        gl_FragColor = vec4(tint, edge * (.10 + .58 * crest));
        #include <colorspace_fragment>
      }`
  });
  band(1.047, 1.126, seaLevel + .014, seaLevel + .014, foam, waterline);
  return { clock, foamTint: foam.uniforms.tint.value };
}

export function createOcean(scene, horizon, clock) {
  const surface = new THREE.ShaderMaterial({
    uniforms: {
      clock, horizon,
      seaColor: { value: new THREE.Color(0x328ba6) },
      glint: { value: new THREE.Color(0x96d0d5) }
    },
    vertexShader: `varying vec3 worldPosition;
      void main() {
        worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
      }`,
    fragmentShader: `varying vec3 worldPosition;
      uniform float clock;
      uniform vec3 horizon, seaColor, glint;
      void main() {
        vec2 p = worldPosition.xz;
        float distanceToCamera = length(cameraPosition - worldPosition);
        float wave = sin(dot(p, vec2(.19, .83)) - clock * 1.3 + sin(p.x * .21 + clock * .3));
        float crossWave = sin(dot(p, vec2(-.32, .39)) + clock * .76);
        float bands = wave * .5 + crossWave * .5;
        float crests = smoothstep(.70, .98, bands) * (1.0 - smoothstep(40.0, 140.0, distanceToCamera));
        vec3 water = mix(seaColor * .78, seaColor * 1.14, .5 + .5 * bands);
        water = mix(water, glint, .40 * crests);
        water = mix(water, horizon * .91, smoothstep(65.0, 340.0, distanceToCamera));
        gl_FragColor = vec4(water, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(920, 920), surface);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = seaLevel;
  scene.add(ocean);
  return { seaColor: surface.uniforms.seaColor.value, glint: surface.uniforms.glint.value };
}
