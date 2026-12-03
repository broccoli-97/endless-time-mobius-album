/* ==========================================================================
   js/audio.js
   Ambient Starlight Music Controller
   - Manages ./music/playlist.js tracks + runtime local audio imports
   - Smooth exponential/GSAP volume fade-in & fade-out (zero harsh clicks)
   ========================================================================== */
(function () {
  'use strict';

  function createMusicController(options) {
    const {
      btnToggle,
      btnMenu,
      popover,
      trackListEl,
      nowTitleEl,
      volumeSlider,
      audioUploadInput,
      onToast
    } = options;

    const tracks = Array.isArray(window.ALBUM_MUSIC_PLAYLIST) && window.ALBUM_MUSIC_PLAYLIST.length
      ? window.ALBUM_MUSIC_PLAYLIST.map((t) => ({ ...t }))
      : [
          {
            title: 'Gymnopédie No. 1 · 星夜柔板',
            artist: 'Erik Satie',
            src: './music/01-satie-gymnopedie-starlight.wav'
          }
        ];

    let currentIndex = 0;
    let isPlaying = false;
    let targetVolume = parseFloat(volumeSlider?.value || '0.68');
    const fadeProxy = { vol: 0 };

    const audio = new Audio();
    audio.preload = 'metadata';
    audio.loop = false; // Auto-advance through playlist seamlessly; single-track loops naturally if 1 track
    audio.volume = 0;

    function shortDisplayTitle(fullTitle) {
      const parts = fullTitle.split('·');
      return (parts[parts.length - 1] || fullTitle).trim();
    }

    function renderPlaylist() {
      trackListEl.innerHTML = '';
      tracks.forEach((track, idx) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'music-track-item' + (idx === currentIndex ? ' is-current' : '');
        btn.innerHTML = `
          <span class="track-item-main">
            <span class="track-item-indicator" aria-hidden="true">${idx === currentIndex && isPlaying ? '♪' : String(idx + 1).padStart(2, '0')}</span>
            <span class="track-item-texts">
              <span class="track-item-title">${track.title}</span>
              <span class="track-item-artist">${track.artist || '星环配乐'}</span>
            </span>
          </span>
        `;
        btn.addEventListener('click', () => {
          selectAndPlay(idx);
        });
        li.appendChild(btn);
        trackListEl.appendChild(li);
      });

      if (tracks[currentIndex]) {
        nowTitleEl.textContent = isPlaying
          ? shortDisplayTitle(tracks[currentIndex].title)
          : '星夜配乐';
      }
    }

    function loadTrack(index) {
      currentIndex = ((index % tracks.length) + tracks.length) % tracks.length;
      const track = tracks[currentIndex];
      audio.src = track.src;
      renderPlaylist();
    }

    async function playCurrent() {
      if (!audio.src) {
        loadTrack(currentIndex);
      }
      try {
        await audio.play();
        isPlaying = true;
        btnToggle.classList.add('is-playing');
        btnToggle.setAttribute('aria-pressed', 'true');
        renderPlaylist();

        gsap.killTweensOf(fadeProxy);
        gsap.to(fadeProxy, {
          vol: targetVolume,
          duration: 0.95,
          ease: 'power2.out',
          onUpdate: () => {
            audio.volume = Math.max(0, Math.min(1, fadeProxy.vol));
          }
        });
      } catch (err) {
        isPlaying = false;
        btnToggle.classList.remove('is-playing');
        btnToggle.setAttribute('aria-pressed', 'false');
        renderPlaylist();
        if (onToast) {
          onToast('音频文件暂不可用，请检查 ./music/ 目录文件');
        }
        console.warn('Audio play warning:', err);
      }
    }

    function pauseCurrent() {
      isPlaying = false;
      btnToggle.classList.remove('is-playing');
      btnToggle.setAttribute('aria-pressed', 'false');
      renderPlaylist();

      gsap.killTweensOf(fadeProxy);
      gsap.to(fadeProxy, {
        vol: 0,
        duration: 0.42,
        ease: 'power2.out',
        onUpdate: () => {
          audio.volume = Math.max(0, Math.min(1, fadeProxy.vol));
        },
        onComplete: () => {
          if (!isPlaying) {
            audio.pause();
          }
        }
      });
    }

    function selectAndPlay(index) {
      gsap.killTweensOf(fadeProxy);
      fadeProxy.vol = 0;
      audio.volume = 0;
      loadTrack(index);
      playCurrent();
    }

    audio.addEventListener('ended', () => {
      // Advance smoothly to next track in playlist
      selectAndPlay(currentIndex + 1);
    });

    audio.addEventListener('error', () => {
      if (isPlaying && tracks.length > 1) {
        if (onToast) {
          onToast(`未能读取《${tracks[currentIndex].title}》，已跳至下一首`);
        }
        selectAndPlay(currentIndex + 1);
      }
    });

    btnToggle.addEventListener('click', () => {
      if (isPlaying) {
        pauseCurrent();
      } else {
        playCurrent();
      }
    });

    // Popover menu toggle
    function setPopoverOpen(open) {
      popover.classList.toggle('is-open', open);
      btnMenu.setAttribute('aria-expanded', String(open));
      popover.setAttribute('aria-hidden', String(!open));
    }

    btnMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !popover.classList.contains('is-open');
      setPopoverOpen(willOpen);
    });

    popover.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    document.addEventListener('pointerdown', (e) => {
      if (
        popover.classList.contains('is-open') &&
        !popover.contains(e.target) &&
        !btnMenu.contains(e.target)
      ) {
        setPopoverOpen(false);
      }
    });

    volumeSlider.addEventListener('input', (e) => {
      targetVolume = parseFloat(e.target.value);
      if (isPlaying) {
        fadeProxy.vol = targetVolume;
        audio.volume = targetVolume;
      }
    });

    // Local audio file import into runtime playlist
    audioUploadInput.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|flac|wav|ogg|m4a|aac)$/i.test(f.name)
      );
      if (!files.length) return;

      const firstNewIdx = tracks.length;
      files.forEach((file) => {
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
        tracks.push({
          title: cleanTitle,
          artist: '本地导入曲目',
          src: URL.createObjectURL(file)
        });
      });

      audioUploadInput.value = '';
      selectAndPlay(firstNewIdx);
      if (onToast) {
        onToast(`已导入 ${files.length} 首音乐并开始播放`);
      }
    });

    // Initialize first track metadata
    loadTrack(0);

    return {
      isPlaying: () => isPlaying,
      closeMenu: () => setPopoverOpen(false)
    };
  }

  window.AlbumAudio = {
    createMusicController
  };
})();
