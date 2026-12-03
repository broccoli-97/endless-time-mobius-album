/* ==========================================================================
   js/starfield.js
   3D Cosmic Atmosphere:
   1. Deep Obsidian Sky Dome with Luminous Galactic Dust Band
   2. 4,200 Multi-Spectral Twinkling Stars with Airy Core & Starlight Spikes
   3. Mid-Space Parallax Starlight Motes + Orbital Mobius Stardust Ribbon
   ========================================================================== */
(function () {
  'use strict';

  function createCosmicEnvironment(scene, ringRadius) {
    const group = new THREE.Group();
    scene.add(group);

    // ----------------------------------------------------------------------
    // 1. Deep Planetarium Sky Dome with Rich Cosmic Dust Nebula
    // ----------------------------------------------------------------------
    const skyGeo = new THREE.SphereGeometry(130, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldDir;
        uniform float uTime;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.05 + vec3(1.7, 9.2, 3.4);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vWorldDir);

          // Deep obsidian cosmic night gradient (linear light)
          vec3 zenith = vec3(0.0018, 0.0032, 0.0085);
          vec3 horizon = vec3(0.0055, 0.0105, 0.0250);
          vec3 nadir = vec3(0.0012, 0.0020, 0.0055);

          float h = d.y;
          vec3 col = h >= 0.0
            ? mix(horizon, zenith, pow(h, 0.62))
            : mix(horizon, nadir, pow(-h, 0.72));

          // Tilted Milky Way galactic dust band
          vec3 tilted = normalize(vec3(d.x * 0.84 - d.y * 0.54, d.x * 0.54 + d.y * 0.84, d.z));
          float band = exp(-pow(tilted.y * 2.75, 2.0));
          float n1 = fbm(d * 3.6 + vec3(0.0, 0.0, uTime * 0.004));
          float n2 = fbm(d * 8.2 - vec3(uTime * 0.003, 1.4, 0.0));
          float darkRift = smoothstep(0.42, 0.68, n2);

          float nebula = band * smoothstep(0.28, 0.82, n1) * (0.55 + 0.45 * darkRift);

          col += vec3(0.014, 0.025, 0.058) * nebula;
          col += vec3(0.022, 0.016, 0.011) * (nebula * pow(n2, 1.6) * 0.85);

          // Anti-banding film grain dither
          float grain = (hash(gl_FragCoord.xyy + fract(uTime)) - 0.5) / 512.0;
          gl_FragColor = vec4(max(col + grain, 0.0), 1.0);
          #include <colorspace_fragment>
        }
      `
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    group.add(skyMesh);

    // ----------------------------------------------------------------------
    // 2. 4,400 Multi-Spectral Twinkling Stars (Near, Mid & Deep Shells)
    // ----------------------------------------------------------------------
    const starCount = 4400;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount * 2);

    const palette = [
      new THREE.Color('#B5D0FF'), // Sapphire blue-white O/B star
      new THREE.Color('#E8F0FF'), // Pure starlight A star
      new THREE.Color('#FFFFFF'), // Brilliant white F star
      new THREE.Color('#FFE4BA'), // Warm champagne K star
      new THREE.Color('#FFC68A')  // Soft gold-amber star
    ];

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      let phi = Math.acos(2 * v - 1);

      // Concentrate ~38% of stars softly along the Milky Way band
      if (Math.random() < 0.38) {
        phi = Math.PI * 0.5 + (Math.random() - 0.5) * 0.52;
      }

      // Multi-depth shells (15..98) for rich 3D parallax during camera orbit
      const radius = 15 + Math.pow(Math.random(), 0.58) * 83;
      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.cos(phi);
      const z = radius * Math.sin(phi) * Math.sin(theta);

      const rx = x * 0.84 + y * 0.54;
      const ry = -x * 0.54 + y * 0.84;
      starPositions[i * 3] = rx;
      starPositions[i * 3 + 1] = ry;
      starPositions[i * 3 + 2] = z;

      const c = palette[Math.floor(Math.pow(Math.random(), 1.25) * palette.length)];
      const lum = 0.65 + Math.random() * 0.75;
      starColors[i * 3] = c.r * lum;
      starColors[i * 3 + 1] = c.g * lum;
      starColors[i * 3 + 2] = c.b * lum;

      // Crisp pinpoint stars + sparkling prominent stars
      const mag = Math.pow(Math.random(), 2.65);
      starSizes[i] = 1.6 + mag * 7.8;

      starPhases[i * 2] = Math.random() * Math.PI * 2;
      starPhases[i * 2 + 1] = 0.8 + Math.random() * 2.8;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 2));

    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uTwinkleAmp: { value: 1.0 }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute vec2 aPhase;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uTwinkleAmp;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vFlare;

        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPosition.z, 1.0);

          float wave1 = sin(uTime * aPhase.y + aPhase.x);
          float wave2 = cos(uTime * (aPhase.y * 1.71) + aPhase.x * 2.3);
          float twinkle = mix(1.0, 0.56 + 0.44 * (wave1 * 0.62 + wave2 * 0.38), uTwinkleAmp);

          vColor = aColor;
          vAlpha = twinkle;
          vFlare = smoothstep(4.2, 7.2, aSize);

          gl_PointSize = aSize * uPixelRatio * (46.0 / dist) * (0.86 + 0.24 * twinkle);
          gl_PointSize = clamp(gl_PointSize, 1.4, 34.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vFlare;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;

          float core = exp(-d * d * 10.5);
          float halo = exp(-d * d * 2.8) * 0.48;

          // Delicate 4-ray starlight glint on bright beacon stars
          float crossX = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 3.8);
          float crossY = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 3.8);
          float spikes = (crossX + crossY) * vFlare * 0.65;

          float intensity = core + halo + spikes;
          gl_FragColor = vec4(vColor * (1.1 + core * 0.7), intensity * vAlpha);
          #include <colorspace_fragment>
        }
      `
    });

    const stars = new THREE.Points(starGeo, starMat);
    group.add(stars);

    // ----------------------------------------------------------------------
    // 3. Orbital Mobius Stardust Ribbon (720 Micro-Luminous Motes)
    // ----------------------------------------------------------------------
    const dustCount = 720;
    const dustSeeds = new Float32Array(dustCount * 4);
    const dustPos = new Float32Array(dustCount * 3);
    const dustSize = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spreadR = (Math.random() - 0.5) * 3.6;
      const spreadY = (Math.random() - 0.5) * 2.6;
      dustSeeds[i * 4] = ang;
      dustSeeds[i * 4 + 1] = spreadR;
      dustSeeds[i * 4 + 2] = spreadY;
      dustSeeds[i * 4 + 3] = 0.035 + Math.random() * 0.085;

      dustPos[i * 3] = (ringRadius + spreadR) * Math.sin(ang);
      dustPos[i * 3 + 1] = spreadY;
      dustPos[i * 3 + 2] = (ringRadius + spreadR) * Math.cos(ang);

      dustSize[i] = 1.2 + Math.random() * 2.8;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 4));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));

    const dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uRingAngle: { value: 0 },
        uRadius: { value: ringRadius },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        attribute float aSize;

        uniform float uTime;
        uniform float uRingAngle;
        uniform float uRadius;
        uniform float uPixelRatio;

        varying float vAlpha;
        varying vec3 vTint;

        void main() {
          float theta = aSeed.x + uRingAngle * 0.45 + uTime * aSeed.w;
          float twist = theta * 0.5;

          float rLocal = aSeed.y * cos(twist) - aSeed.z * sin(twist) * 0.42;
          float yLocal = aSeed.y * sin(twist) * 0.55 + aSeed.z * cos(twist) * 0.65;
          yLocal += sin(uTime * 0.7 + aSeed.x * 3.0) * 0.14;

          float r = uRadius + rLocal;
          vec3 p = vec3(r * sin(theta), yLocal, r * cos(theta));

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(-mv.z, 1.0);

          float shimmer = 0.45 + 0.55 * sin(uTime * 2.1 + aSeed.x * 13.0);
          vAlpha = shimmer * 0.68;
          vTint = mix(vec3(0.72, 0.84, 1.0), vec3(0.98, 0.83, 0.56), fract(aSeed.x * 3.17));

          gl_PointSize = aSize * uPixelRatio * (24.0 / dist);
          gl_PointSize = clamp(gl_PointSize, 1.2, 16.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vTint;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float glow = exp(-d * d * 4.8);
          gl_FragColor = vec4(vTint, glow * vAlpha);
          #include <colorspace_fragment>
        }
      `
    });

    const stardust = new THREE.Points(dustGeo, dustMat);
    group.add(stardust);

    return {
      group,
      update(elapsedTime, ringAngle, reducedMotion) {
        const t = reducedMotion ? 0 : elapsedTime;
        skyMat.uniforms.uTime.value = t;
        starMat.uniforms.uTime.value = t;
        starMat.uniforms.uTwinkleAmp.value = reducedMotion ? 0.0 : 1.0;
        dustMat.uniforms.uTime.value = t;
        dustMat.uniforms.uRingAngle.value = ringAngle;
        if (!reducedMotion) {
          stars.rotation.y = elapsedTime * 0.006;
        }
      },
      resize(pixelRatio) {
        const pr = Math.min(pixelRatio, 2);
        starMat.uniforms.uPixelRatio.value = pr;
        dustMat.uniforms.uPixelRatio.value = pr;
      }
    };
  }

  window.CosmicEnvironment = {
    createCosmicEnvironment
  };
})();
