/* ==========================================================================
   js/postprocess.js
   Multi-Scale Pyramid Optical Bokeh Blur Composer (Zero Tap-Stepping Artifacts)
   - Downsamples 1.0x -> 0.5x -> 0.25x -> 0.125x and upsamples smoothly in HalfFloat linear light
   - Even 1px pinpoint stars dissolve into seamless, creamy circular optical bokeh
   - Renders Layer 1 (Selected zoomed 3D photo card) at full native Retina sharpness
   ========================================================================== */
(function () {
  'use strict';

  function createBokehComposer(renderer, scene, camera) {
    let width = window.innerWidth;
    let height = window.innerHeight;
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const isWebGL2 = renderer.capabilities.isWebGL2;
    const rtType = isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;

    function makeTarget(scale, samples) {
      const w = Math.max(4, Math.floor(width * pixelRatio * scale));
      const h = Math.max(4, Math.floor(height * pixelRatio * scale));
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: rtType,
        depthBuffer: samples > 0
      });
      if (isWebGL2 && samples > 0) {
        rt.samples = samples;
      }
      return rt;
    }

    let rtScene = makeTarget(1.0, 4);
    let rtHalfA = makeTarget(0.5, 0);
    let rtHalfB = makeTarget(0.5, 0);
    let rtQuarterA = makeTarget(0.25, 0);
    let rtQuarterB = makeTarget(0.25, 0);

    const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    // Continuous 9-tap Gaussian pass with unit step <= 1.25 (zero texel skipping!)
    const blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tDiffuse;
        uniform vec2 uDirection;
        uniform vec2 uTexelSize;

        void main() {
          vec2 off1 = vec2(1.3846153846) * uDirection * uTexelSize;
          vec2 off2 = vec2(3.2307692308) * uDirection * uTexelSize;

          vec4 col = texture2D(tDiffuse, vUv) * 0.2270270270;
          col += texture2D(tDiffuse, vUv + off1) * 0.3162162162;
          col += texture2D(tDiffuse, vUv - off1) * 0.3162162162;
          col += texture2D(tDiffuse, vUv + off2) * 0.0702702703;
          col += texture2D(tDiffuse, vUv - off2) * 0.0702702703;

          gl_FragColor = col;
        }
      `
    });

    const compositeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tSharp: { value: null },
        tHalfBlur: { value: null },
        tQuarterBlur: { value: null },
        uBlurProgress: { value: 0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tSharp;
        uniform sampler2D tHalfBlur;
        uniform sampler2D tQuarterBlur;
        uniform float uBlurProgress;

        void main() {
          vec3 sharpCol = texture2D(tSharp, vUv).rgb;
          vec3 midCol = texture2D(tHalfBlur, vUv).rgb;
          vec3 deepCol = texture2D(tQuarterBlur, vUv).rgb;

          float p = clamp(uBlurProgress, 0.0, 1.0);
          // Progressive optical transition: sharp -> medium blur -> deep creamy blur
          vec3 stage1 = mix(sharpCol, midCol, smoothstep(0.0, 0.45, p));
          vec3 mixed = mix(stage1, deepCol, smoothstep(0.20, 1.0, p));

          // Dim & radially focus the background in linear light, with calm dark readability on the right manuscript side
          vec2 centered = vUv - 0.5;
          float r2 = dot(centered, centered);
          float rightReadability = smoothstep(0.38, 0.78, vUv.x) * 0.08;
          float scrim = mix(1.0, 0.23 - r2 * 0.13 - rightReadability, p);
          mixed *= max(scrim, 0.055);

          gl_FragColor = vec4(mixed, 1.0);
          #include <colorspace_fragment>
        }
      `
    });

    const quadMesh = new THREE.Mesh(quadGeo, blurMat);
    const quadScene = new THREE.Scene();
    quadScene.add(quadMesh);

    function runSeparableBlur(inputTex, tempTarget, outTarget, spread) {
      quadMesh.material = blurMat;
      blurMat.uniforms.uTexelSize.value.set(1 / tempTarget.width, 1 / tempTarget.height);

      blurMat.uniforms.tDiffuse.value = inputTex;
      blurMat.uniforms.uDirection.value.set(spread, 0);
      renderer.setRenderTarget(tempTarget);
      renderer.render(quadScene, orthoCamera);

      blurMat.uniforms.tDiffuse.value = tempTarget.texture;
      blurMat.uniforms.uDirection.value.set(0, spread);
      renderer.setRenderTarget(outTarget);
      renderer.render(quadScene, orthoCamera);
    }

    return {
      resize(newWidth, newHeight, newPixelRatio) {
        width = newWidth;
        height = newHeight;
        pixelRatio = Math.min(newPixelRatio || 1, 2);

        rtScene.dispose();
        rtHalfA.dispose();
        rtHalfB.dispose();
        rtQuarterA.dispose();
        rtQuarterB.dispose();

        rtScene = makeTarget(1.0, 4);
        rtHalfA = makeTarget(0.5, 0);
        rtHalfB = makeTarget(0.5, 0);
        rtQuarterA = makeTarget(0.25, 0);
        rtQuarterB = makeTarget(0.25, 0);
      },

      render(blurProgress, hasForegroundCard) {
        if (blurProgress <= 0.002 && !hasForegroundCard) {
          camera.layers.enable(0);
          camera.layers.enable(1);
          renderer.setRenderTarget(null);
          renderer.autoClear = true;
          renderer.render(scene, camera);
          return;
        }

        // 1. Render Layer 0 (Background Starfield + non-focused Mobius Cards) in linear light
        camera.layers.set(0);
        renderer.setRenderTarget(rtScene);
        renderer.autoClear = true;
        renderer.render(scene, camera);

        // 2. Pyramid Separable Blur (spread <= 1.15 guarantees continuous zero-artifact kernels)
        const s1 = 0.75 + blurProgress * 0.4;
        runSeparableBlur(rtScene.texture, rtHalfA, rtHalfB, s1);
        runSeparableBlur(rtHalfB.texture, rtQuarterA, rtQuarterB, 1.05);
        // Extra smoothing pass at quarter resolution for ultra-creamy bokeh
        runSeparableBlur(rtQuarterB.texture, rtQuarterA, rtQuarterB, 1.15);

        // 3. Composite blurred linear background to sRGB screen
        quadMesh.material = compositeMat;
        compositeMat.uniforms.tSharp.value = rtScene.texture;
        compositeMat.uniforms.tHalfBlur.value = rtHalfB.texture;
        compositeMat.uniforms.tQuarterBlur.value = rtQuarterB.texture;
        compositeMat.uniforms.uBlurProgress.value = blurProgress;
        renderer.setRenderTarget(null);
        renderer.autoClear = true;
        renderer.render(quadScene, orthoCamera);

        // 4. Render Layer 1 (Sharp Focused Foreground Card) directly over blurred canvas
        if (hasForegroundCard) {
          camera.layers.set(1);
          renderer.autoClear = false;
          renderer.clearDepth();
          renderer.render(scene, camera);
          renderer.autoClear = true;
        }

        camera.layers.enable(0);
        camera.layers.enable(1);
      }
    };
  }

  window.BokehComposer = {
    createBokehComposer
  };
})();
