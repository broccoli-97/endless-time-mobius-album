/* ==========================================================================
   js/app.js
   ENDLESS TIME — 3D Mobius Ring Photo Gallery
   - 78-slice mathematical 180-deg Mobius prism sculpture ("endless time")
   - Physical second-order spring "Toaster Pop-Up" at the front slot
   - Smart non-intrusive Auto-Flow (pauses on hover/orbit/select, resumes gently in blank space)
   - Off-center left zoom + right-side line-by-line poetic memory emergence
   - Integrated ambient music controller
   ========================================================================== */
(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // Configuration & Constants
  // --------------------------------------------------------------------------
  const SLICE_COUNT = 78;
  const RING_RADIUS = 3.82;
  const CARD_SIZE = 1.92;
  const CARD_THICKNESS = 0.04;
  const SLICE_STEP = (Math.PI * 2) / SLICE_COUNT;

  const TWIST_OFFSET = -0.22;
  const BASE_LOUVER_YAW = 0.38;

  const DEFAULT_CAM = {
    azimuth: 0.0,
    polar: 0.85,
    distance: 12.65
  };

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefersReducedMotion = reducedMotionQuery.matches;
  reducedMotionQuery.addEventListener('change', (e) => {
    prefersReducedMotion = e.matches;
  });

  // --------------------------------------------------------------------------
  // DOM References
  // --------------------------------------------------------------------------
  const stageContainer = document.getElementById('stage-container');
  const canvas = document.getElementById('webgl-canvas');
  const btnAutoFlow = document.getElementById('btn-autoflow');
  const autoFlowLabel = document.getElementById('autoflow-label');
  const btnResetView = document.getElementById('btn-reset-view');
  const photoUploadInput = document.getElementById('photo-upload-input');
  const folderUploadInput = document.getElementById('folder-upload-input');
  const btnAlbumMenu = document.getElementById('btn-album-menu');
  const albumPopover = document.getElementById('album-popover');
  const notesCountBadge = document.getElementById('notes-count-badge');
  const notesStorageStatusEl = document.getElementById('notes-storage-status');
  const btnNotesExport = document.getElementById('btn-notes-export');
  const notesImportInput = document.getElementById('notes-import-input');

  const btnMusicToggle = document.getElementById('btn-music-toggle');
  const btnMusicMenu = document.getElementById('btn-music-menu');
  const musicPopover = document.getElementById('music-popover');
  const musicTrackList = document.getElementById('music-track-list');
  const musicNowTitle = document.getElementById('music-now-title');
  const musicVolumeSlider = document.getElementById('music-volume-slider');
  const audioUploadInput = document.getElementById('audio-upload-input');

  const activeSlicePill = document.getElementById('active-slice-pill');
  const sliceCounterEl = document.getElementById('slice-counter');
  const sliceNameEl = document.getElementById('slice-name');

  const scrubberShell = document.getElementById('scrubber-shell');
  const scrubberTrack = document.getElementById('scrubber-track');
  const scrubberTicksContainer = document.getElementById('scrubber-ticks');
  const scrubberThumb = document.getElementById('scrubber-thumb');
  const btnStepPrev = document.getElementById('btn-step-prev');
  const btnStepNext = document.getElementById('btn-step-next');

  const focusPanel = document.getElementById('focus-panel');
  const focusInnerEl = document.getElementById('focus-inner');
  const focusEnMetaEl = document.getElementById('focus-en-meta');
  const btnFocusEdit = document.getElementById('btn-focus-edit');
  const btnFocusEditDone = document.getElementById('btn-focus-edit-done');
  const focusSaveStateEl = document.getElementById('focus-save-state');
  const focusIndexEl = document.getElementById('focus-index');
  const focusTitleEl = document.getElementById('focus-title');
  const focusCapturedRowEl = document.getElementById('focus-captured-row');
  const focusCapturedAtEl = document.getElementById('focus-captured-at');
  const focusLinesEl = document.getElementById('focus-lines');
  const btnFocusPrev = document.getElementById('btn-focus-prev');
  const btnFocusNext = document.getElementById('btn-focus-next');
  const btnFocusClose = document.getElementById('btn-focus-close');
  const statusToast = document.getElementById('status-toast');

  // --------------------------------------------------------------------------
  // Toast Helper & Music Controller Init
  // --------------------------------------------------------------------------
  let toastTimer = null;
  function showToast(msg) {
    statusToast.textContent = msg;
    statusToast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      statusToast.classList.remove('is-visible');
    }, 2900);
  }

  window.AlbumAudio.createMusicController({
    btnToggle: btnMusicToggle,
    btnMenu: btnMusicMenu,
    popover: musicPopover,
    trackListEl: musicTrackList,
    nowTitleEl: musicNowTitle,
    volumeSlider: musicVolumeSlider,
    audioUploadInput,
    onToast: showToast
  });

  // --------------------------------------------------------------------------
  // Build 78 Pleated Scrubber Ticks
  // --------------------------------------------------------------------------
  const tickElements = [];
  const tickFrag = document.createDocumentFragment();
  for (let i = 0; i < SLICE_COUNT; i++) {
    const tick = document.createElement('span');
    tick.className = 'scrubber-tick';
    tickFrag.appendChild(tick);
    tickElements.push(tick);
  }
  scrubberTicksContainer.appendChild(tickFrag);

  // --------------------------------------------------------------------------
  // Three.js Scene, Camera, Renderer, and Studio + Cosmic Lighting
  // --------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    40,
    window.innerWidth / window.innerHeight,
    0.1,
    240
  );
  camera.layers.enable(0);
  camera.layers.enable(1);

  function enableBothLayers(light) {
    light.layers.enable(0);
    light.layers.enable(1);
    scene.add(light);
    return light;
  }

  enableBothLayers(new THREE.HemisphereLight('#DDE8FF', '#182032', 1.15));

  const keyLight = enableBothLayers(new THREE.DirectionalLight('#FFFBF4', 1.75));
  keyLight.position.set(-6.5, 11.0, 9.5);

  const rimLight = enableBothLayers(new THREE.DirectionalLight('#8EB4FF', 1.1));
  rimLight.position.set(8.0, 5.5, -9.0);

  const toasterGlowLight = new THREE.PointLight('#FFE0A8', 1.1, 6.5, 1.8);
  toasterGlowLight.layers.enable(0);
  scene.add(toasterGlowLight);

  const focusFillLight = new THREE.DirectionalLight('#FFFFFF', 0.46);
  focusFillLight.layers.set(1);
  scene.add(focusFillLight);

  const cosmicEnv = window.CosmicEnvironment.createCosmicEnvironment(scene, RING_RADIUS);
  const composer = window.BokehComposer.createBokehComposer(renderer, scene, camera);

  // Subtle Orbital Halo under the Mobius Sculpture
  const haloGeo = new THREE.RingGeometry(RING_RADIUS - 1.35, RING_RADIUS + 1.35, 128);
  haloGeo.rotateX(-Math.PI * 0.5);
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRadius: { value: RING_RADIUS }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLocal;
      uniform float uRadius;
      void main() {
        float r = length(vLocal.xz);
        float dist = abs(r - uRadius);
        float line = exp(-dist * dist * 28.0) * 0.15;
        float aura = exp(-dist * dist * 1.8) * 0.032;
        vec3 col = vec3(0.62, 0.74, 0.96);
        gl_FragColor = vec4(col, line + aura);
        #include <colorspace_fragment>
      }
    `
  });
  const orbitalHalo = new THREE.Mesh(haloGeo, haloMat);
  orbitalHalo.position.y = -1.24;
  scene.add(orbitalHalo);

  // --------------------------------------------------------------------------
  // 78-Slice Mobius Sculpture Construction
  // --------------------------------------------------------------------------
  const mobiusGroup = new THREE.Group();
  scene.add(mobiusGroup);

  const sharedCardGeo = new THREE.BoxGeometry(CARD_SIZE, CARD_SIZE, CARD_THICKNESS);

  const edgeMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F2EFE9'),
    roughness: 0.44,
    metalness: 0.04
  });

  let albumEntries = [];
  let faceMaterials = [];
  const cards = [];

  function buildFaceMaterials(entries) {
    faceMaterials.forEach((m) => m.dispose());
    faceMaterials = entries.map((entry) => {
      return new THREE.MeshStandardMaterial({
        map: entry.texture,
        roughness: 0.36,
        metalness: 0.02
      });
    });
  }

  function applyAlbumToCards(entries) {
    albumEntries = entries;
    buildFaceMaterials(entries);

    for (let i = 0; i < cards.length; i++) {
      const pIdx = i % entries.length;
      const fMat = faceMaterials[pIdx];
      cards[i].photoIndex = pIdx;
      cards[i].mesh.material = [
        edgeMaterial,
        edgeMaterial,
        edgeMaterial,
        edgeMaterial,
        fMat,
        fMat
      ];
    }

    updateActiveReadout(activeFrontIndex, true);
    if (focusedIndex !== -1) {
      populateFocusHUD(focusedIndex);
    }
  }

  for (let i = 0; i < SLICE_COUNT; i++) {
    const mesh = new THREE.Mesh(sharedCardGeo, [
      edgeMaterial,
      edgeMaterial,
      edgeMaterial,
      edgeMaterial,
      edgeMaterial,
      edgeMaterial
    ]);
    mesh.userData.cardIndex = i;
    mobiusGroup.add(mesh);

    cards.push({
      index: i,
      photoIndex: 0,
      mesh,
      popPos: 0,
      popVel: 0,
      hoverPos: 0,
      focusPos: 0,
      ringWorldPos: new THREE.Vector3(),
      ringWorldQuat: new THREE.Quaternion(),
      tweenObj: { t: 0 }
    });
  }

  // --------------------------------------------------------------------------
  // State: Smart Auto-Flow, Camera Spherical Orbit, Hover & Zoom Focus
  // --------------------------------------------------------------------------
  const ringState = {
    angle: 0,
    velocity: 0,
    isAutoFlow: !prefersReducedMotion,
    autoFlowSpeedScale: !prefersReducedMotion ? 1.0 : 0.0, // Smoothly pauses to 0 when user inspects/orbits, ramps back in blank space
    lastUserHoldTime: 0,
    manualCooldownUntil: 0,
    isHoveringBottomHUD: false,
    isScrubbing: false,
    snapTarget: null
  };

  if (!ringState.isAutoFlow) {
    btnAutoFlow.classList.remove('is-active');
    btnAutoFlow.setAttribute('aria-pressed', 'false');
    autoFlowLabel.textContent = '已暂停巡航';
  }

  // Pause auto-flow gently when user hovers over the active slice pill or scrubber bar
  function bindBottomHoverPause(el) {
    el.addEventListener('pointerenter', () => {
      ringState.isHoveringBottomHUD = true;
    });
    el.addEventListener('pointerleave', () => {
      ringState.isHoveringBottomHUD = false;
    });
  }
  bindBottomHoverPause(activeSlicePill);
  bindBottomHoverPause(scrubberShell);

  const camState = {
    azimuth: DEFAULT_CAM.azimuth,
    polar: prefersReducedMotion ? DEFAULT_CAM.polar : 0.70,
    distance: prefersReducedMotion ? DEFAULT_CAM.distance : 14.8,
    targetAzimuth: DEFAULT_CAM.azimuth,
    targetPolar: DEFAULT_CAM.polar,
    targetDistance: DEFAULT_CAM.distance,
    velAzimuth: 0,
    velPolar: 0,
    pointerNormX: 0,
    pointerNormY: 0,
    lookTarget: new THREE.Vector3(0, -0.56, 0)
  };

  let hoveredIndex = -1;
  let activeFrontIndex = 0;
  let focusedIndex = -1;
  let isUiShowingHold = false;
  const globalBlurState = { value: 0 };

  function wrapPi(rad) {
    let a = (rad + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }

  function modPos(n, m) {
    return ((n % m) + m) % m;
  }

  const _vecN = new THREE.Vector3();
  const _vecT = new THREE.Vector3();
  const _vecB = new THREE.Vector3(0, 1, 0);
  const _vecNp = new THREE.Vector3();
  const _vecTp = new THREE.Vector3();
  const _uAxis = new THREE.Vector3();
  const _vAxis = new THREE.Vector3();
  const _wAxis = new THREE.Vector3();
  const _mat4 = new THREE.Matrix4();
  const _camForward = new THREE.Vector3();
  const _negCamForward = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _focusWorldPos = new THREE.Vector3();
  const _slotClearPos = new THREE.Vector3();
  const _focusWorldQuat = new THREE.Quaternion();
  const _inwardGalleryQuat = new THREE.Quaternion();
  const _tiltQuatX = new THREE.Quaternion();
  const _tiltQuatY = new THREE.Quaternion();
  const _raycaster = new THREE.Raycaster();
  const _pointerNDC = new THREE.Vector2();

  // --------------------------------------------------------------------------
  // HUD Readout, Scrubber, Capture Timestamp & Unobtrusive Inline Note Editor
  // --------------------------------------------------------------------------
  let isEditingNote = false;
  let isComposingIME = false;
  let noteSaveTimer = null;
  let noteSaveFadeTimer = null;
  let pendingSaveEntry = null;
  let pendingSavePayload = null;

  function getEntryDisplayLabel(entry) {
    if (!entry) return '未命名光影';
    if (entry.title && entry.title.trim()) return entry.title.trim();
    if (Array.isArray(entry.lines) && entry.lines.length > 0) {
      const first = entry.lines[0].trim();
      if (first) return first.length > 22 ? `${first.slice(0, 22)}…` : first;
    }
    if (entry.capturedAt && window.AlbumExif) {
      const formatted = window.AlbumExif.formatCapturedAt(entry.capturedAt);
      if (formatted) return formatted.shortDate;
    }
    if (entry.sourceName) return entry.sourceName;
    return '未命名光影';
  }

  function hasEntryBodyText(entry) {
    return Boolean(entry && Array.isArray(entry.lines) && entry.lines.some((l) => l.trim().length > 0));
  }

  function hasEntryAnyText(entry) {
    return Boolean(entry && ((entry.title && entry.title.trim().length > 0) || hasEntryBodyText(entry)));
  }

  function refreshNotesPopoverStatus() {
    if (!window.AlbumNotes || !notesStorageStatusEl || !notesCountBadge) return;
    const info = window.AlbumNotes.getStatusInfo();
    notesCountBadge.textContent = `${info.noteCount} 条手记`;
    if (info.storageMode === 'file') {
      notesStorageStatusEl.innerHTML = `实时同步至 <code>${info.storagePath}</code>`;
    } else {
      notesStorageStatusEl.textContent = '实时暂存于当前浏览器（可随时导出 .json 迁移）';
    }
  }

  function extractTitleFromEditable(el) {
    if (!el) return '';
    return String(el.textContent || '')
      .replace(/\u00A0/g, ' ')
      .replace(/[\r\n]+/g, ' ')
      .trim();
  }

  function extractLinesFromEditable(el) {
    if (!el) return [];
    const raw = typeof el.innerText === 'string' ? el.innerText : el.textContent || '';
    return raw
      .replace(/\u00A0/g, ' ')
      .split('\n')
      .map((line) => line.replace(/\r/g, '').trimEnd())
      .filter((line) => line.trim().length > 0);
  }

  function syncEditableEmptyStates() {
    const titleEmpty = !isComposingIME && extractTitleFromEditable(focusTitleEl).length === 0;
    const linesEmpty = !isComposingIME && extractLinesFromEditable(focusLinesEl).length === 0;
    focusTitleEl.classList.toggle('is-empty', titleEmpty);
    focusLinesEl.classList.toggle('is-empty', linesEmpty);
  }

  function placeCaretAtEnd(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    try {
      const sel = window.getSelection();
      if (!sel) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_err) {
      // ignore selection error
    }
  }

  function placeCaretAtPoint(clientX, clientY, fallbackEl) {
    if (!fallbackEl) return;
    fallbackEl.focus({ preventScroll: true });
    if (typeof clientX !== 'number' || typeof clientY !== 'number') {
      placeCaretAtEnd(fallbackEl);
      return;
    }
    try {
      let range = null;
      if (document.caretRangeFromPoint) {
        range = document.caretRangeFromPoint(clientX, clientY);
      } else if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(clientX, clientY);
        if (pos && pos.offsetNode) {
          range = document.createRange();
          range.setStart(pos.offsetNode, pos.offset);
          range.collapse(true);
        }
      }
      if (range && fallbackEl.contains(range.startContainer)) {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
          return;
        }
      }
    } catch (_err) {
      // fallback below
    }
    placeCaretAtEnd(fallbackEl);
  }

  function insertPlainTextAtCaret(text) {
    if (document.queryCommandSupported && document.queryCommandSupported('insertText')) {
      document.execCommand('insertText', false, text);
      return;
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function setSaveStateLabel(text, isSaved) {
    if (!focusSaveStateEl) return;
    clearTimeout(noteSaveFadeTimer);
    focusSaveStateEl.textContent = text;
    focusSaveStateEl.classList.toggle('is-saved', Boolean(isSaved));
    focusSaveStateEl.classList.add('is-visible');
    if (isSaved) {
      noteSaveFadeTimer = setTimeout(() => {
        focusSaveStateEl.classList.remove('is-visible');
      }, 2200);
    }
  }

  async function commitNoteSave(entry, payload) {
    if (!entry || !window.AlbumNotes) return;
    const result = await window.AlbumNotes.saveNote(entry, payload);
    refreshNotesPopoverStatus();
    if (isEditingNote && focusedIndex !== -1 && albumEntries[cards[focusedIndex].photoIndex] === entry) {
      setSaveStateLabel(
        result.savedTo === 'file' ? '已保存' : '已暂存',
        true
      );
    }
  }

  function flushRealtimeSave() {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
    }
    if (pendingSaveEntry && pendingSavePayload) {
      const entryToSave = pendingSaveEntry;
      const payloadToSave = pendingSavePayload;
      pendingSaveEntry = null;
      pendingSavePayload = null;
      commitNoteSave(entryToSave, payloadToSave);
    }
  }

  function scheduleRealtimeSave() {
    if (!isEditingNote || focusedIndex === -1 || !albumEntries.length) return;
    const entry = albumEntries[cards[focusedIndex].photoIndex];
    if (!entry) return;

    syncEditableEmptyStates();

    const nextTitle = extractTitleFromEditable(focusTitleEl);
    const nextLines = extractLinesFromEditable(focusLinesEl);

    // Update live in-memory entry immediately so HUD & ring stay in sync
    entry.title = nextTitle;
    entry.lines = nextLines;
    updateActiveReadout(activeFrontIndex, true);

    pendingSaveEntry = entry;
    pendingSavePayload = { title: nextTitle, lines: nextLines };
    setSaveStateLabel('保存中…', false);

    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(() => {
      flushRealtimeSave();
    }, 320);
  }

  function enterNoteEditMode(focusTarget, pointerEvent) {
    if (focusedIndex === -1 || !albumEntries.length || isEditingNote) return;
    const entry = albumEntries[cards[focusedIndex].photoIndex];
    if (!entry) return;

    isEditingNote = true;
    focusPanel.classList.add('is-editing');
    focusPanel.classList.remove('is-empty-note');

    btnFocusEdit.hidden = true;
    btnFocusEditDone.hidden = false;
    focusSaveStateEl.classList.remove('is-visible');
    focusSaveStateEl.textContent = '';

    // Turn existing typography directly editable in place (zero box, zero shift)
    focusTitleEl.hidden = false;
    focusTitleEl.contentEditable = 'true';
    focusTitleEl.setAttribute('role', 'textbox');
    focusTitleEl.setAttribute('aria-label', '相片标题');

    focusLinesEl.contentEditable = 'true';
    focusLinesEl.setAttribute('role', 'textbox');
    focusLinesEl.setAttribute('aria-multiline', 'true');
    focusLinesEl.setAttribute('aria-label', '相片文字说明');

    syncEditableEmptyStates();

    const targetEl = focusTarget === 'title' ? focusTitleEl : focusLinesEl;
    const clickX = pointerEvent ? pointerEvent.clientX : null;
    const clickY = pointerEvent ? pointerEvent.clientY : null;

    requestAnimationFrame(() => {
      if (clickX !== null && clickY !== null && !targetEl.classList.contains('is-empty')) {
        placeCaretAtPoint(clickX, clickY, targetEl);
      } else {
        placeCaretAtEnd(targetEl);
      }
    });
  }

  function exitNoteEditMode(skipRepopulate) {
    if (!isEditingNote) return;
    flushRealtimeSave();
    isEditingNote = false;
    isComposingIME = false;

    focusPanel.classList.remove('is-editing');
    btnFocusEditDone.hidden = true;
    focusSaveStateEl.classList.remove('is-visible');

    focusTitleEl.removeAttribute('contenteditable');
    focusTitleEl.removeAttribute('role');
    focusTitleEl.removeAttribute('aria-label');

    focusLinesEl.removeAttribute('contenteditable');
    focusLinesEl.removeAttribute('role');
    focusLinesEl.removeAttribute('aria-multiline');
    focusLinesEl.removeAttribute('aria-label');

    if (!skipRepopulate && focusedIndex !== -1) {
      populateFocusHUD(focusedIndex, { instant: true });
    }
  }

  function updateActiveReadout(idx, force) {
    if (idx === activeFrontIndex && !force) return;
    activeFrontIndex = idx;

    const humanIdx = String(idx + 1).padStart(2, '0');
    const totalStr = String(SLICE_COUNT).padStart(2, '0');
    sliceCounterEl.textContent = `${humanIdx} / ${totalStr}`;
    scrubberTrack.setAttribute('aria-valuenow', String(idx + 1));

    if (albumEntries.length > 0) {
      const entry = albumEntries[cards[idx].photoIndex];
      sliceNameEl.textContent = getEntryDisplayLabel(entry);
    }
  }

  let revealRafId = 0;
  function populateFocusHUD(idx, options) {
    const instant = Boolean(options && options.instant);
    const humanIdx = String(idx + 1).padStart(2, '0');
    const totalStr = String(SLICE_COUNT).padStart(2, '0');
    focusIndexEl.textContent = `${humanIdx} / ${totalStr}`;

    focusPanel.classList.remove('is-editing');
    btnFocusEditDone.hidden = true;
    focusSaveStateEl.classList.remove('is-visible');
    focusTitleEl.removeAttribute('contenteditable');
    focusLinesEl.removeAttribute('contenteditable');

    // Reset reveal class so switching photos replays the line-by-line emergence
    focusPanel.classList.toggle('is-instant', instant);
    if (!instant) {
      focusPanel.classList.remove('is-revealed');
    }
    cancelAnimationFrame(revealRafId);

    if (albumEntries.length > 0) {
      const entry = albumEntries[cards[idx].photoIndex];
      focusEnMetaEl.textContent = entry.enMeta || `Memory Fragment · No. ${humanIdx}`;

      const hasTitle = Boolean(entry.title && entry.title.trim().length > 0);
      const lines = Array.isArray(entry.lines) ? entry.lines.filter((l) => l.trim().length > 0) : [];
      const hasBody = lines.length > 0;
      const hasAny = hasTitle || hasBody;

      focusTitleEl.textContent = hasTitle ? entry.title : '';
      focusTitleEl.hidden = !hasTitle;
      focusTitleEl.classList.toggle('is-empty', !hasTitle);

      // Capture time — strictly shown only when recorded in photo metadata
      const capturedInfo =
        entry.capturedAt && window.AlbumExif
          ? window.AlbumExif.formatCapturedAt(entry.capturedAt)
          : null;
      if (capturedInfo) {
        focusCapturedAtEl.textContent = capturedInfo.display;
        focusCapturedAtEl.setAttribute('datetime', capturedInfo.iso);
        focusCapturedAtEl.title = `拍摄于 ${capturedInfo.full}`;
        focusCapturedRowEl.hidden = false;
      } else {
        focusCapturedAtEl.textContent = '';
        focusCapturedAtEl.removeAttribute('datetime');
        focusCapturedAtEl.removeAttribute('title');
        focusCapturedRowEl.hidden = true;
      }

      focusLinesEl.innerHTML = '';
      if (hasBody) {
        lines.forEach((lineText, lineIdx) => {
          const p = document.createElement('p');
          p.className = 'memory-line';
          const delayMs = 220 + lineIdx * 230;
          p.style.setProperty('--line-delay', `${delayMs}ms`);
          p.textContent = lineText;
          focusLinesEl.appendChild(p);
        });
      }
      focusLinesEl.classList.toggle('is-empty', !hasBody);

      focusPanel.classList.toggle('is-empty-note', !hasAny);
      btnFocusEdit.hidden = !hasAny;

      const actionsDelay = hasBody ? 240 + lines.length * 230 : 320;
      focusPanel.style.setProperty('--actions-delay', `${actionsDelay}ms`);
    }

    if (instant) {
      focusPanel.classList.add('is-revealed');
      return;
    }

    // Trigger CSS transition cleanly after layout flush
    revealRafId = requestAnimationFrame(() => {
      // Force reflow so browser registers initial masked/unrevealed state
      void focusPanel.offsetWidth;
      focusPanel.classList.add('is-revealed');
    });
  }

  function updateScrubberVisuals() {
    const frontAngle = camState.azimuth;
    const rawIndexFloat = modPos((frontAngle - ringState.angle) / SLICE_STEP, SLICE_COUNT);
    const clampedProgress = Math.min(Math.max(rawIndexFloat / SLICE_COUNT, 0), 1);

    const trackWidth = scrubberTrack.clientWidth - 12;
    const thumbX = clampedProgress * Math.max(trackWidth, 0);
    scrubberThumb.style.transform = `translate3d(${thumbX.toFixed(1)}px, 0, 0)`;

    const nearestIdx = modPos(Math.round(rawIndexFloat), SLICE_COUNT);
    updateActiveReadout(nearestIdx, false);

    for (let i = 0; i < SLICE_COUNT; i++) {
      let dist = Math.abs(i - rawIndexFloat);
      dist = Math.min(dist, SLICE_COUNT - dist);

      const tick = tickElements[i];
      if (dist < 4.2) {
        const wave = Math.cos((dist / 4.2) * Math.PI * 0.5);
        const scaleY = 1 + wave * wave * 1.15;
        tick.style.transform = `scaleY(${scaleY.toFixed(3)})`;
        if (i === nearestIdx) {
          tick.className = 'scrubber-tick is-current';
        } else if (dist < 2.2) {
          tick.className = 'scrubber-tick is-near';
        } else {
          tick.className = 'scrubber-tick';
        }
      } else {
        tick.style.transform = 'scaleY(1)';
        tick.className = 'scrubber-tick';
      }
    }
  }

  // --------------------------------------------------------------------------
  // Focus / Zoom Choreography (Off-Center Left Photo + Right Memory Manuscript)
  // --------------------------------------------------------------------------
  function focusCard(index) {
    if (index < 0 || index >= SLICE_COUNT) return;
    if (isEditingNote) {
      exitNoteEditMode(true);
    }

    if (focusedIndex !== -1 && focusedIndex !== index) {
      const prevCard = cards[focusedIndex];
      gsap.killTweensOf(prevCard.tweenObj);
      gsap.to(prevCard.tweenObj, {
        t: 0,
        duration: prefersReducedMotion ? 0.18 : 0.48,
        ease: 'power3.out',
        onUpdate: () => {
          prevCard.focusPos = prevCard.tweenObj.t;
          if (prevCard.focusPos < 0.35) {
            prevCard.mesh.layers.set(0);
          }
        },
        onComplete: () => {
          prevCard.focusPos = 0;
          prevCard.mesh.layers.set(0);
        }
      });
    }

    focusedIndex = index;
    const card = cards[index];
    card.mesh.layers.set(1);

    document.body.classList.add('is-photo-focused');
    stageContainer.classList.add('is-focused');
    stageContainer.classList.remove('is-hovering-card');
    focusPanel.setAttribute('aria-hidden', 'false');
    populateFocusHUD(index);

    ringState.velocity *= 0.12;
    ringState.snapTarget = null;

    gsap.killTweensOf(card.tweenObj);
    gsap.to(card.tweenObj, {
      t: 1,
      duration: prefersReducedMotion ? 0.2 : 0.65,
      ease: 'expo.out',
      onUpdate: () => {
        card.focusPos = card.tweenObj.t;
      }
    });

    gsap.killTweensOf(globalBlurState);
    gsap.to(globalBlurState, {
      value: 1,
      duration: prefersReducedMotion ? 0.2 : 0.56,
      ease: 'power2.out'
    });
  }

  function closeFocus() {
    if (focusedIndex === -1) return;
    if (isEditingNote) {
      exitNoteEditMode(true);
    }

    const closingIdx = focusedIndex;
    const card = cards[closingIdx];
    focusedIndex = -1;

    document.body.classList.remove('is-photo-focused');
    stageContainer.classList.remove('is-focused');
    focusPanel.classList.remove('is-revealed');
    focusPanel.setAttribute('aria-hidden', 'true');

    gsap.killTweensOf(card.tweenObj);
    gsap.to(card.tweenObj, {
      t: 0,
      duration: prefersReducedMotion ? 0.18 : 0.54,
      ease: 'expo.out',
      onUpdate: () => {
        card.focusPos = card.tweenObj.t;
      },
      onComplete: () => {
        card.focusPos = 0;
        if (focusedIndex !== closingIdx) {
          card.mesh.layers.set(0);
        }
      }
    });

    gsap.killTweensOf(globalBlurState);
    gsap.to(globalBlurState, {
      value: 0,
      duration: prefersReducedMotion ? 0.18 : 0.48,
      ease: 'power2.out'
    });
  }

  function stepRingBySlices(deltaSlices, alsoSwitchFocus) {
    ringState.manualCooldownUntil = performance.now() + 1200;
    const currentFrontFloat = (camState.azimuth - ringState.angle) / SLICE_STEP;
    const targetSliceFloat = Math.round(currentFrontFloat) + deltaSlices;
    const targetAngle = camState.azimuth - targetSliceFloat * SLICE_STEP;

    ringState.velocity = 0;
    ringState.snapTarget = targetAngle;

    if (alsoSwitchFocus && focusedIndex !== -1) {
      const nextIdx = modPos(focusedIndex + deltaSlices, SLICE_COUNT);
      focusCard(nextIdx);
    }
  }

  // --------------------------------------------------------------------------
  // Pointer Interactions: 3D Camera Orbit + Card Hover & Click Raycasting
  // --------------------------------------------------------------------------
  const pointerDrag = {
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    movedDist: 0
  };

  function updatePointerNDC(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    _pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    camState.pointerNormX = _pointerNDC.x;
    camState.pointerNormY = _pointerNDC.y;
  }

  function pickCardUnderPointer() {
    _raycaster.setFromCamera(_pointerNDC, camera);
    const hits = _raycaster.intersectObjects(mobiusGroup.children, false);
    if (hits.length > 0) {
      return hits[0].object.userData.cardIndex;
    }
    return -1;
  }

  stageContainer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stageContainer.setPointerCapture(e.pointerId);

    pointerDrag.active = true;
    pointerDrag.pointerId = e.pointerId;
    pointerDrag.lastX = e.clientX;
    pointerDrag.lastY = e.clientY;
    pointerDrag.lastTime = performance.now();
    pointerDrag.movedDist = 0;

    camState.velAzimuth = 0;
    camState.velPolar = 0;

    updatePointerNDC(e.clientX, e.clientY);
  });

  stageContainer.addEventListener('pointermove', (e) => {
    updatePointerNDC(e.clientX, e.clientY);

    if (pointerDrag.active && e.pointerId === pointerDrag.pointerId) {
      const now = performance.now();
      const dt = Math.max(now - pointerDrag.lastTime, 4) / 1000;
      const dx = e.clientX - pointerDrag.lastX;
      const dy = e.clientY - pointerDrag.lastY;

      pointerDrag.movedDist += Math.hypot(dx, dy);
      pointerDrag.lastX = e.clientX;
      pointerDrag.lastY = e.clientY;
      pointerDrag.lastTime = now;

      if (pointerDrag.movedDist > 5 && focusedIndex === -1) {
        stageContainer.classList.add('is-orbiting');
        hoveredIndex = -1;
        stageContainer.classList.remove('is-hovering-card');

        const sensitivity = 0.0052;
        const dAz = -dx * sensitivity;
        const dPol = -dy * sensitivity;

        camState.targetAzimuth += dAz;
        const nextPolar = camState.targetPolar + dPol;
        if (nextPolar < 0.24 || nextPolar > 1.46) {
          camState.targetPolar += dPol * 0.22;
        } else {
          camState.targetPolar = nextPolar;
        }
        camState.targetPolar = Math.min(Math.max(camState.targetPolar, 0.16), 1.52);

        camState.velAzimuth = THREE.MathUtils.lerp(camState.velAzimuth, dAz / dt, 0.45);
        camState.velPolar = THREE.MathUtils.lerp(camState.velPolar, dPol / dt, 0.45);
      }
      return;
    }

    // Hover raycast when moving pointer freely over scene:
    // Hovering ANY card (including the popped-up front photo!) sets hoveredIndex != -1,
    // which triggers our non-intrusive smart Auto-Flow pause!
    if (focusedIndex === -1 && e.pointerType === 'mouse') {
      const hitIdx = pickCardUnderPointer();
      hoveredIndex = hitIdx;
      stageContainer.classList.toggle('is-hovering-card', hitIdx !== -1);
    } else {
      hoveredIndex = -1;
    }
  });

  stageContainer.addEventListener('pointerleave', () => {
    if (!pointerDrag.active) {
      hoveredIndex = -1;
      stageContainer.classList.remove('is-hovering-card');
    }
  });

  function handleStagePointerUp(e) {
    if (!pointerDrag.active || e.pointerId !== pointerDrag.pointerId) return;
    pointerDrag.active = false;
    stageContainer.classList.remove('is-orbiting');

    const wasTap = pointerDrag.movedDist < 7;
    if (wasTap) {
      updatePointerNDC(e.clientX, e.clientY);
      if (focusedIndex !== -1) {
        if (isEditingNote) {
          exitNoteEditMode(false);
          return;
        }
        _raycaster.setFromCamera(_pointerNDC, camera);
        const hitFocused = _raycaster.intersectObject(cards[focusedIndex].mesh, false);
        if (hitFocused.length === 0) {
          closeFocus();
        }
      } else {
        const hitIdx = pickCardUnderPointer();
        if (hitIdx !== -1) {
          focusCard(hitIdx);
        }
      }
    } else {
      // Give user a calm breath after orbiting before auto-flow resumes
      ringState.manualCooldownUntil = performance.now() + 700;
      if (!prefersReducedMotion) {
        camState.targetAzimuth += camState.velAzimuth * 0.14;
        camState.targetPolar = Math.min(
          Math.max(camState.targetPolar + camState.velPolar * 0.12, 0.24),
          1.46
        );
      }
    }
  }

  stageContainer.addEventListener('pointerup', handleStagePointerUp);
  stageContainer.addEventListener('pointercancel', handleStagePointerUp);

  stageContainer.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      ringState.manualCooldownUntil = performance.now() + 1100;

      if (e.ctrlKey || e.metaKey) {
        camState.targetDistance = Math.min(
          Math.max(camState.targetDistance + e.deltaY * 0.012, 6.4),
          16.5
        );
        return;
      }

      if (focusedIndex !== -1) return;

      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      ringState.snapTarget = null;
      ringState.velocity -= delta * 0.0026;
      ringState.velocity = THREE.MathUtils.clamp(ringState.velocity, -4.5, 4.5);
    },
    { passive: false }
  );

  // --------------------------------------------------------------------------
  // Bottom Scrubber Bar: 1:1 Pointer Capture + Velocity Handoff + Detent Snap
  // --------------------------------------------------------------------------
  const scrubDrag = {
    active: false,
    pointerId: null,
    lastProgress: 0,
    lastTime: 0,
    angularVel: 0,
    startRingBase: 0
  };

  function pointerToTrackProgress(clientX) {
    const rect = scrubberTrack.getBoundingClientRect();
    const usable = Math.max(rect.width - 12, 1);
    const x = clientX - (rect.left + 6);
    return THREE.MathUtils.clamp(x / usable, 0, 1);
  }

  scrubberTrack.addEventListener('pointerdown', (e) => {
    if (focusedIndex !== -1) closeFocus();
    scrubberTrack.setPointerCapture(e.pointerId);
    scrubberTrack.classList.add('is-dragging');

    const p = pointerToTrackProgress(e.clientX);
    scrubDrag.active = true;
    scrubDrag.pointerId = e.pointerId;
    scrubDrag.lastProgress = p;
    scrubDrag.lastTime = performance.now();
    scrubDrag.angularVel = 0;

    ringState.isScrubbing = true;
    ringState.velocity = 0;
    ringState.snapTarget = null;

    const currentCycle = Math.round((camState.azimuth - ringState.angle) / (Math.PI * 2) - p);
    scrubDrag.startRingBase = camState.azimuth - currentCycle * Math.PI * 2;
    ringState.angle = scrubDrag.startRingBase - p * Math.PI * 2;
  });

  scrubberTrack.addEventListener('pointermove', (e) => {
    if (!scrubDrag.active || e.pointerId !== scrubDrag.pointerId) return;

    const now = performance.now();
    const dt = Math.max(now - scrubDrag.lastTime, 4) / 1000;
    const p = pointerToTrackProgress(e.clientX);
    const dp = p - scrubDrag.lastProgress;

    const targetAngle = scrubDrag.startRingBase - p * Math.PI * 2;
    const dAngle = -dp * Math.PI * 2;

    ringState.angle = targetAngle;
    scrubDrag.angularVel = THREE.MathUtils.lerp(scrubDrag.angularVel, dAngle / dt, 0.5);

    scrubDrag.lastProgress = p;
    scrubDrag.lastTime = now;
  });

  function endScrubDrag(e) {
    if (!scrubDrag.active || e.pointerId !== scrubDrag.pointerId) return;
    scrubDrag.active = false;
    ringState.isScrubbing = false;
    ringState.manualCooldownUntil = performance.now() + 900;
    scrubberTrack.classList.remove('is-dragging');

    if (!prefersReducedMotion && Math.abs(scrubDrag.angularVel) > 0.15) {
      ringState.velocity = THREE.MathUtils.clamp(scrubDrag.angularVel * 0.55, -4.2, 4.2);
    } else {
      const nearestSlice = Math.round((camState.azimuth - ringState.angle) / SLICE_STEP);
      ringState.snapTarget = camState.azimuth - nearestSlice * SLICE_STEP;
    }
  }

  scrubberTrack.addEventListener('pointerup', endScrubDrag);
  scrubberTrack.addEventListener('pointercancel', endScrubDrag);

  scrubberTrack.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      stepRingBySlices(1, false);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      stepRingBySlices(-1, false);
    }
  });

  // --------------------------------------------------------------------------
  // UI Buttons & Global Keyboard Shortcuts
  // --------------------------------------------------------------------------
  btnStepPrev.addEventListener('click', () => stepRingBySlices(-1, false));
  btnStepNext.addEventListener('click', () => stepRingBySlices(1, false));

  activeSlicePill.addEventListener('click', () => {
    focusCard(activeFrontIndex);
  });

  btnFocusPrev.addEventListener('click', () => stepRingBySlices(-1, true));
  btnFocusNext.addEventListener('click', () => stepRingBySlices(1, true));
  btnFocusClose.addEventListener('click', () => closeFocus());

  // Unobtrusive in-place editing triggers on the right-side memory manuscript
  btnFocusEdit.addEventListener('click', (e) => {
    e.stopPropagation();
    enterNoteEditMode('body');
  });

  btnFocusEditDone.addEventListener('click', (e) => {
    e.stopPropagation();
    exitNoteEditMode(false);
  });

  // Empty custom photo: clicking anywhere on the right content area immediately starts writing in place
  focusInnerEl.addEventListener('click', (e) => {
    if (isEditingNote || focusedIndex === -1 || !albumEntries.length) return;
    if (e.target.closest('.memory-actions') || e.target.closest('button')) return;

    const entry = albumEntries[cards[focusedIndex].photoIndex];
    if (!entry) return;

    if (!hasEntryAnyText(entry)) {
      enterNoteEditMode('body');
    } else if (!hasEntryBodyText(entry) && e.target.closest('#focus-lines')) {
      enterNoteEditMode('body');
    }
  });

  // Existing text: double-clicking title or prose enters in-place edit right at the clicked word
  focusTitleEl.addEventListener('dblclick', (e) => {
    if (isEditingNote || focusedIndex === -1) return;
    e.stopPropagation();
    enterNoteEditMode('title', e);
  });

  focusLinesEl.addEventListener('dblclick', (e) => {
    if (isEditingNote || focusedIndex === -1) return;
    e.stopPropagation();
    enterNoteEditMode('body', e);
  });

  // IME-safe plain-text real-time saving directly on contenteditable title & body
  function bindInPlaceEditable(el, isMultiline) {
    el.addEventListener('compositionstart', () => {
      isComposingIME = true;
      el.classList.remove('is-empty');
    });
    el.addEventListener('compositionend', () => {
      isComposingIME = false;
      scheduleRealtimeSave();
    });
    el.addEventListener('input', () => {
      if (!isEditingNote) return;
      if (!isComposingIME) {
        scheduleRealtimeSave();
      }
    });
    el.addEventListener('paste', (e) => {
      if (!isEditingNote) return;
      e.preventDefault();
      const raw = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
      const clean = isMultiline ? raw.replace(/\r\n?/g, '\n') : raw.replace(/[\r\n]+/g, ' ');
      insertPlainTextAtCaret(clean);
      scheduleRealtimeSave();
    });
    el.addEventListener('blur', () => {
      if (!isEditingNote) return;
      flushRealtimeSave();
    });
    el.addEventListener('keydown', (e) => {
      if (!isEditingNote) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        exitNoteEditMode(false);
      } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        exitNoteEditMode(false);
      } else if (!isMultiline && e.key === 'Enter' && !isComposingIME) {
        e.preventDefault();
        placeCaretAtEnd(focusLinesEl);
      }
    });
  }

  bindInPlaceEditable(focusTitleEl, false);
  bindInPlaceEditable(focusLinesEl, true);

  window.addEventListener('pagehide', flushRealtimeSave);
  window.addEventListener('beforeunload', flushRealtimeSave);

  // Album / Notes Popover (Folder Upload + Portable JSON Export/Import)
  let isAlbumPopoverOpen = false;
  function setAlbumPopoverOpen(open) {
    isAlbumPopoverOpen = open;
    albumPopover.classList.toggle('is-open', open);
    albumPopover.setAttribute('aria-hidden', String(!open));
    btnAlbumMenu.setAttribute('aria-expanded', String(open));
    if (open) {
      refreshNotesPopoverStatus();
    }
  }

  btnAlbumMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    setAlbumPopoverOpen(!isAlbumPopoverOpen);
  });

  document.addEventListener('pointerdown', (e) => {
    if (
      isAlbumPopoverOpen &&
      !albumPopover.contains(e.target) &&
      e.target !== btnAlbumMenu
    ) {
      setAlbumPopoverOpen(false);
    }
  });

  btnNotesExport.addEventListener('click', () => {
    if (!window.AlbumNotes) return;
    flushRealtimeSave();
    const count = window.AlbumNotes.exportToFile();
    setAlbumPopoverOpen(false);
    showToast(
      count > 0
        ? `已导出 ${count} 条回忆手记（album-notes.json）`
        : '已导出手记文件（album-notes.json）'
    );
  });

  notesImportInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !window.AlbumNotes) return;
    try {
      const res = await window.AlbumNotes.importFromFile(file);
      window.AlbumNotes.applyNotesToEntries(albumEntries);
      refreshNotesPopoverStatus();
      updateActiveReadout(activeFrontIndex, true);
      if (focusedIndex !== -1) {
        populateFocusHUD(focusedIndex, { instant: true });
      }
      setAlbumPopoverOpen(false);
      showToast(`已导入并关联 ${res.importedCount} 条回忆手记`);
    } catch (_err) {
      showToast('手记文件格式无效，请选择导出的 album-notes.json');
    } finally {
      notesImportInput.value = '';
    }
  });

  function refreshAutoFlowButtonText(holding) {
    if (!ringState.isAutoFlow) {
      btnAutoFlow.classList.remove('is-active', 'is-holding');
      autoFlowLabel.textContent = '已暂停巡航';
      return;
    }
    btnAutoFlow.classList.add('is-active');
    btnAutoFlow.classList.toggle('is-holding', holding);
    autoFlowLabel.textContent = holding ? '凝视暂驻' : '星环缓流';
  }

  btnAutoFlow.addEventListener('click', () => {
    ringState.isAutoFlow = !ringState.isAutoFlow;
    btnAutoFlow.setAttribute('aria-pressed', String(ringState.isAutoFlow));
    if (ringState.isAutoFlow) {
      ringState.snapTarget = null;
    } else {
      ringState.autoFlowSpeedScale = 0;
    }
    refreshAutoFlowButtonText(false);
  });

  btnResetView.addEventListener('click', () => {
    if (focusedIndex !== -1) closeFocus();
    const diff = wrapPi(DEFAULT_CAM.azimuth - camState.targetAzimuth);
    camState.targetAzimuth += diff;
    camState.targetPolar = DEFAULT_CAM.polar;
    camState.targetDistance = DEFAULT_CAM.distance;
  });

  async function handleCustomPhotoSelection(files, inputEl) {
    if (!files || !files.length) return;
    try {
      flushRealtimeSave();
      if (isEditingNote) exitNoteEditMode(true);
      setAlbumPopoverOpen(false);
      showToast('正在读取相片并装裱至莫比乌斯星环…');
      const customEntries = await window.AlbumPhotos.loadUserFiles(files, renderer);
      if (customEntries && customEntries.length > 0) {
        applyAlbumToCards(customEntries);
        refreshNotesPopoverStatus();
        const datedCount = customEntries.filter((it) => Boolean(it.capturedAt)).length;
        const matchedNotes = customEntries.filter((it) => it.hasSavedNote).length;
        let msg = `已载入 ${customEntries.length} 张相片`;
        if (datedCount > 0) msg += `（识别 ${datedCount} 张拍摄时间）`;
        if (matchedNotes > 0) msg += `，已自动关联 ${matchedNotes} 条既有手记`;
        showToast(msg);
      } else {
        showToast('未找到可读的图片文件');
      }
    } catch (_err) {
      showToast('相片读取失败，请检查文件格式是否为图片');
    } finally {
      inputEl.value = '';
    }
  }

  photoUploadInput.addEventListener('change', (e) => {
    handleCustomPhotoSelection(e.target.files, photoUploadInput);
  });

  folderUploadInput.addEventListener('change', (e) => {
    handleCustomPhotoSelection(e.target.files, folderUploadInput);
  });

  document.querySelectorAll('[role="button"][tabindex="0"]').forEach((labelEl) => {
    labelEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        labelEl.click();
      }
    });
  });

  window.addEventListener('keydown', (e) => {
    if (
      e.target &&
      (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)
    ) {
      return;
    }

    if (e.key === 'Escape') {
      if (isAlbumPopoverOpen) {
        e.preventDefault();
        setAlbumPopoverOpen(false);
        return;
      }
      if (isEditingNote) {
        e.preventDefault();
        exitNoteEditMode(false);
        return;
      }
      if (focusedIndex !== -1) {
        e.preventDefault();
        closeFocus();
      }
    } else if (
      (e.key === 'e' || e.key === 'E') &&
      focusedIndex !== -1 &&
      !isEditingNote &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      e.preventDefault();
      enterNoteEditMode('body');
    } else if (e.key === 'ArrowRight') {
      if (document.activeElement === scrubberTrack) return;
      e.preventDefault();
      stepRingBySlices(1, focusedIndex !== -1);
    } else if (e.key === 'ArrowLeft') {
      if (document.activeElement === scrubberTrack) return;
      e.preventDefault();
      stepRingBySlices(-1, focusedIndex !== -1);
    } else if (e.key === 'Enter' && focusedIndex === -1 && document.activeElement === document.body) {
      focusCard(activeFrontIndex);
    }
  });

  // --------------------------------------------------------------------------
  // Window Resize
  // --------------------------------------------------------------------------
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 2);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);

    cosmicEnv.resize(pr);
    composer.resize(w, h, pr);
  });

  // --------------------------------------------------------------------------
  // Main Animation & Physics Loop
  // --------------------------------------------------------------------------
  let lastFrameTime = performance.now();
  const startTime = lastFrameTime;

  function tick(now) {
    requestAnimationFrame(tick);

    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    const elapsed = (now - startTime) / 1000;

    // 1. Update Spherical Camera
    const camSmooth = prefersReducedMotion ? 1.0 : 1 - Math.exp(-9.5 * dt);
    camState.azimuth = THREE.MathUtils.lerp(camState.azimuth, camState.targetAzimuth, camSmooth);
    camState.polar = THREE.MathUtils.lerp(camState.polar, camState.targetPolar, camSmooth);
    camState.distance = THREE.MathUtils.lerp(camState.distance, camState.targetDistance, camSmooth);

    const parallaxScale = prefersReducedMotion || focusedIndex !== -1 ? 0 : 0.022;
    const effAzimuth = camState.azimuth + camState.pointerNormX * parallaxScale;
    const effPolar = THREE.MathUtils.clamp(
      camState.polar - camState.pointerNormY * parallaxScale * 0.75,
      0.14,
      1.52
    );

    const sinP = Math.sin(effPolar);
    const aspectFitFactor =
      camera.aspect < 1.18 ? Math.min(1.18 / Math.max(camera.aspect, 0.42), 2.35) : 1.0;
    const effectiveDistance = camState.distance * aspectFitFactor;

    camera.position.set(
      effectiveDistance * sinP * Math.sin(effAzimuth),
      effectiveDistance * Math.cos(effPolar),
      effectiveDistance * sinP * Math.cos(effAzimuth)
    );
    camera.lookAt(camState.lookTarget);
    camera.updateMatrixWorld();

    toasterGlowLight.position.set(
      (RING_RADIUS + 1.15) * Math.sin(camState.azimuth),
      1.15,
      (RING_RADIUS + 1.15) * Math.cos(camState.azimuth)
    );
    focusFillLight.position.copy(camera.position);

    // 2. Smart Non-Intrusive Auto-Flow Logic:
    // Yield gracefully when user drags/orbits, hovers any photo card (especially the popped-up slice),
    // hovers bottom pill/scrubber, or zooms in; resume slowly once mouse rests in blank starry space!
    const isUserEngaged =
      pointerDrag.active ||
      ringState.isScrubbing ||
      focusedIndex !== -1 ||
      hoveredIndex !== -1 ||
      ringState.isHoveringBottomHUD ||
      now < ringState.manualCooldownUntil;

    if (isUserEngaged) {
      ringState.lastUserHoldTime = now;
      // Smooth ~180ms cushioned deceleration to standstill (never snatching the mouse)
      ringState.autoFlowSpeedScale = THREE.MathUtils.lerp(
        ringState.autoFlowSpeedScale,
        0.0,
        prefersReducedMotion ? 1.0 : 1 - Math.exp(-11.0 * dt)
      );
    } else if (ringState.isAutoFlow && !prefersReducedMotion) {
      // Wait a calm 480ms beat after pointer returns to blank space, then slowly ramp up (~2.0s)
      if (now - ringState.lastUserHoldTime > 480) {
        ringState.autoFlowSpeedScale = THREE.MathUtils.lerp(
          ringState.autoFlowSpeedScale,
          1.0,
          1 - Math.exp(-1.35 * dt)
        );
      } else {
        ringState.autoFlowSpeedScale = THREE.MathUtils.lerp(
          ringState.autoFlowSpeedScale,
          0.0,
          1 - Math.exp(-8.0 * dt)
        );
      }
    } else {
      ringState.autoFlowSpeedScale = 0.0;
    }

    const shouldShowHoldState =
      ringState.isAutoFlow && (isUserEngaged || ringState.autoFlowSpeedScale < 0.35) && focusedIndex === -1;
    if (shouldShowHoldState !== isUiShowingHold) {
      isUiShowingHold = shouldShowHoldState;
      refreshAutoFlowButtonText(shouldShowHoldState);
    }

    // Update Mobius Ring Angular Dynamics
    if (!ringState.isScrubbing) {
      if (ringState.snapTarget !== null) {
        const diff = ringState.snapTarget - ringState.angle;
        ringState.angle += diff * Math.min(1, dt * 11.5);
        if (Math.abs(diff) < 0.0006) {
          ringState.angle = ringState.snapTarget;
          ringState.snapTarget = null;
        }
      } else if (Math.abs(ringState.velocity) > 0.002) {
        ringState.angle += ringState.velocity * dt;
        const friction = Math.pow(0.06, dt);
        ringState.velocity *= friction;

        if (
          (!ringState.isAutoFlow || isUserEngaged) &&
          Math.abs(ringState.velocity) < 0.08 &&
          focusedIndex === -1
        ) {
          const nearestSlice = Math.round((camState.azimuth - ringState.angle) / SLICE_STEP);
          ringState.snapTarget = camState.azimuth - nearestSlice * SLICE_STEP;
          ringState.velocity = 0;
        }
      } else if (ringState.isAutoFlow && focusedIndex === -1 && !prefersReducedMotion) {
        ringState.angle -= dt * 0.145 * ringState.autoFlowSpeedScale;
      }
    }

    // 3. Compute Off-Center Left Foreground Pose for Focused Card
    camera.getWorldDirection(_camForward);
    _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

    const isWideLayout = window.innerWidth > 860 && camera.aspect >= 0.92;
    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const desiredVisibleHeight = isWideLayout
      ? 3.45
      : camera.aspect < 0.65
        ? 4.75
        : 4.15;
    const focusDist = desiredVisibleHeight / (2 * Math.tan(vFovRad * 0.5));
    const visibleWidthAtFocus = desiredVisibleHeight * camera.aspect;

    // On desktop, place the zoomed photo in the left gallery zone (-21% of width)
    // leaving the right side open for the line-by-line poetic memory manuscript!
    const horizontalShift = isWideLayout ? -visibleWidthAtFocus * 0.215 : 0.0;
    const verticalShift = isWideLayout ? 0.04 : desiredVisibleHeight * 0.165;

    _focusWorldPos
      .copy(camera.position)
      .addScaledVector(_camForward, focusDist)
      .addScaledVector(_camRight, horizontalShift)
      .addScaledVector(_camUp, verticalShift);

    _negCamForward.copy(_camForward).negate();
    _mat4.makeBasis(_camRight, _camUp, _negCamForward);
    _focusWorldQuat.setFromRotationMatrix(_mat4);

    // Subtle museum gallery inward poise (+4.5 deg facing gently toward the right-hand text)
    if (isWideLayout) {
      _inwardGalleryQuat.setFromAxisAngle(_camUp, 0.078);
      _focusWorldQuat.premultiply(_inwardGalleryQuat);
    }

    if (!prefersReducedMotion) {
      _tiltQuatY.setFromAxisAngle(_camUp, camState.pointerNormX * 0.065);
      _tiltQuatX.setFromAxisAngle(_camRight, -camState.pointerNormY * 0.060);
      _focusWorldQuat.premultiply(_tiltQuatY).premultiply(_tiltQuatX);
    }

    // 4. Update All 78 Mobius Slices + Collision-Free Slot-Parallel Toaster Pop-Up
    const frontAzimuth = camState.azimuth;
    const partSigma = 0.28;

    let anyForegroundLayerCard = false;

    for (let i = 0; i < SLICE_COUNT; i++) {
      const card = cards[i];
      const baseTheta = i * SLICE_STEP + ringState.angle;
      const deltaFront = wrapPi(baseTheta - frontAzimuth);
      const absDelta = Math.abs(deltaFront);

      let popTarget = 0;
      if (focusedIndex === -1) {
        if (absDelta < SLICE_STEP * 0.55) {
          popTarget = 1.0;
        } else if (absDelta < SLICE_STEP * 1.65) {
          const t = 1 - (absDelta - SLICE_STEP * 0.55) / (SLICE_STEP * 1.1);
          popTarget = 0.26 * t * t;
        }
      }

      if (prefersReducedMotion) {
        card.popPos = popTarget;
        card.popVel = 0;
      } else {
        const stiffness = popTarget > card.popPos ? 265 : 210;
        const damping = popTarget > card.popPos ? 17.5 : 26.0;
        const accel = (popTarget - card.popPos) * stiffness - card.popVel * damping;
        card.popVel += accel * dt;
        card.popPos += card.popVel * dt;
      }

      const hoverTarget = hoveredIndex === i && focusedIndex === -1 ? 1.0 : 0.0;
      card.hoverPos = THREE.MathUtils.lerp(
        card.hoverPos,
        hoverTarget,
        prefersReducedMotion ? 1.0 : 1 - Math.exp(-16 * dt)
      );

      // Smooth C-infinity odd-Gaussian tangential breathing around front slot (never bunches neighbors)
      let thetaAdjusted = baseTheta;
      if (focusedIndex === -1 && absDelta < 1.1) {
        const normD = deltaFront / partSigma;
        thetaAdjusted += 0.022 * normD * Math.exp(-0.5 * normD * normD);
      }

      const sinT = Math.sin(thetaAdjusted);
      const cosT = Math.cos(thetaAdjusted);

      _vecN.set(sinT, 0, cosT);
      _vecT.set(-cosT, 0, sinT);

      // Keep louver yaw & Mobius half-twist strictly continuous across adjacent slices
      // so neighboring planes stay parallel-fanned with zero corner-swing intersection!
      const cosL = Math.cos(BASE_LOUVER_YAW);
      const sinL = Math.sin(BASE_LOUVER_YAW);

      _vecNp.copy(_vecN).multiplyScalar(cosL).addScaledVector(_vecT, -sinL);
      _vecTp.copy(_vecN).multiplyScalar(sinL).addScaledVector(_vecT, cosL);

      const phi = 0.5 * baseTheta + TWIST_OFFSET;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);

      _uAxis.copy(_vecNp).multiplyScalar(cosPhi).addScaledVector(_vecB, sinPhi);
      _vAxis.copy(_vecNp).multiplyScalar(-sinPhi).addScaledVector(_vecB, cosPhi);
      _wAxis.copy(_vecTp);

      _mat4.makeBasis(_uAxis, _vAxis, _wAxis);
      card.ringWorldQuat.setFromRotationMatrix(_mat4);

      // Translate strictly within the card's own slice plane: +_vecNp (in-plane outward) & +_vecB (vertical up).
      // Zero normal (_wAxis) component guarantees 0.00mm model penetration at any pop/bounce height!
      const inPlaneOutward = card.popPos * 0.30 + card.hoverPos * 0.12;
      const verticalLift = card.popPos * 0.84 + card.hoverPos * 0.20;

      card.ringWorldPos
        .set(RING_RADIUS * sinT, 0, RING_RADIUS * cosT)
        .addScaledVector(_vecNp, inPlaneOutward)
        .addScaledVector(_vecB, verticalLift);

      if (card.focusPos > 0.0005) {
        const fp = card.focusPos;
        // Two-stage collision-free extraction:
        // Stage 1 (0..0.30): eject straight out of the slot along (_vecNp, _vecB) with 0 rotation
        // Stage 2 (0.30..1.0): arc cleanly above the ring to _focusWorldPos while rotating to face viewer
        _slotClearPos
          .copy(card.ringWorldPos)
          .addScaledVector(_vecNp, 0.85)
          .addScaledVector(_vecB, 2.45);

        if (fp <= 0.30) {
          const u = fp / 0.30;
          const easeU = 1 - (1 - u) * (1 - u);
          card.mesh.position.lerpVectors(card.ringWorldPos, _slotClearPos, easeU);
          card.mesh.quaternion.copy(card.ringWorldQuat);
        } else {
          const u = (fp - 0.30) / 0.70;
          const easeU = u * u * (3 - 2 * u);
          card.mesh.position.lerpVectors(_slotClearPos, _focusWorldPos, easeU);
          card.mesh.position.y += Math.sin(u * Math.PI) * 0.65;
          card.mesh.quaternion.slerpQuaternions(card.ringWorldQuat, _focusWorldQuat, easeU);
        }
      } else {
        card.mesh.position.copy(card.ringWorldPos);
        card.mesh.quaternion.copy(card.ringWorldQuat);
      }

      if (card.mesh.layers.isEnabled(1) && !card.mesh.layers.isEnabled(0)) {
        anyForegroundLayerCard = true;
      }
    }

    cosmicEnv.update(elapsed, ringState.angle, prefersReducedMotion);
    updateScrubberVisuals();

    composer.render(globalBlurState.value, anyForegroundLayerCard);
  }

  // --------------------------------------------------------------------------
  // Bootstrap
  // --------------------------------------------------------------------------
  (async function init() {
    try {
      if (window.AlbumNotes) {
        await window.AlbumNotes.init();
        refreshNotesPopoverStatus();
      }
      const defaultEntries = await window.AlbumPhotos.loadDefaultAlbum(renderer);
      applyAlbumToCards(defaultEntries);
      refreshNotesPopoverStatus();
    } catch (err) {
      console.error('Photo initialization warning:', err);
    }

    lastFrameTime = performance.now();
    requestAnimationFrame(tick);
  })();
})();
