/* ==========================================================================
   js/photos.js
   Poetic Memory Catalog (LXGW WenKai + Calligraphic English Inscriptions)
   & Museum Alabaster Frame Texture Compositor
   ========================================================================== */
(function () {
  'use strict';

  const DEFAULT_CATALOG = [
    {
      file: '01.jpg',
      enMeta: 'Memory Fragment · I — 4,800m Pass',
      title: '雪线之上的静默',
      lines: [
        '风在海拔四千八百米的垭口突然停住，',
        '新雪覆满向阳的岩脊，像一封尚未拆封的信。',
        '那时候觉得山谷很远，时间很慢，',
        '慢到连呼吸的白雾，都舍不得散去。'
      ]
    },
    {
      file: '02.jpg',
      enMeta: 'Memory Fragment · II — Misty Coast',
      title: '雾海浮木',
      lines: [
        '潮水退去之后，海雾把远处的群岛轻轻藏起，',
        '只留下一截被海盐漂白的旧木横卧在礁石边。',
        '我们坐在微凉的岸上听浪声往复，',
        '原来有些重逢，真的像潮汐一样准时。'
      ]
    },
    {
      file: '03.jpg',
      enMeta: 'Memory Fragment · III — Pine Overlook',
      title: '松林与远湾',
      lines: [
        '穿过盛夏微湿的冷杉林，视野豁然开朗，',
        '整片海峡在树梢下方铺成深浅不一的蓝。',
        '松针的气息混着咸涩的海风吹过来，',
        '那一刻，所有没说出口的话都变得轻盈。'
      ]
    },
    {
      file: '04.jpg',
      enMeta: 'Memory Fragment · IV — Above the Clouds',
      title: '云端山脊',
      lines: [
        '终于登上最后一段嶙峋的碎石山脊，',
        '大朵积云就在伸手可及的头顶缓缓漂移。',
        '当年并肩坐着看云影掠过山谷的伙伴们，',
        '如今散落在各自的城市，却仰望同一片晴空。'
      ]
    },
    {
      file: '05.jpg',
      enMeta: 'Memory Fragment · V — Hidden Ravine',
      title: '幽谷白练',
      lines: [
        '未见溪涧，先在深林转角听见轰鸣的水声，',
        '一道白练从苍翠崖壁间笔直坠入寒潭。',
        '细碎的水雾打湿了衣领与镜头，',
        '清冽得让人一瞬间忘掉了整个夏天的燥热。'
      ]
    },
    {
      file: '06.jpg',
      enMeta: 'Memory Fragment · VI — Dawn Estuary',
      title: '薄雾河湾',
      lines: [
        '天还没全亮，乳白色的晨雾贴着水面游走，',
        '曲折的河湾像一条安静流淌的银色丝带。',
        '四周安静得只剩鞋底踩过草叶的沙沙声，',
        '仿佛不小心误入了一场尚未醒来的梦。'
      ]
    },
    {
      file: '07.jpg',
      enMeta: 'Memory Fragment · VII — Summer Brook',
      title: '盛夏溪涧',
      lines: [
        '浓密的树冠把正午的阳光滤成碎金，',
        '溪水顺着灰白色的页岩一层层轻快滑落。',
        '把双脚浸进冰凉溪水里的那个下午，',
        '蝉鸣很长，长到以为夏天永远不会结束。'
      ]
    },
    {
      file: '08.jpg',
      enMeta: 'Memory Fragment · VIII — Golden Hour',
      title: '逆光金色时刻',
      lines: [
        '日落前最后十分钟，光线变得温柔而倾斜，',
        '旷野与发丝都被镀上一层透明的琥珀色。',
        '快门按下的瞬间并没有看镜头，',
        '却留住了记忆里最明亮的一次侧影。'
      ]
    },
    {
      file: '09.jpg',
      enMeta: 'Memory Fragment · IX — Old Cabin',
      title: '旧木屋与单车',
      lines: [
        '斑驳的蓝漆木门旁，停着那辆绿色的旧单车，',
        '门前野草没过脚踝，风里满是松木晒暖的味道。',
        '不需要赶路的午后总是格外慷慨，',
        '连木墙上的每一道纹理，都替我们记着光阴。'
      ]
    },
    {
      file: '10.jpg',
      enMeta: 'Memory Fragment · X — Southern Breeze',
      title: '晴空鸡蛋花',
      lines: [
        '抬起头时，粉白的花簇正对着晴空盛放，',
        '花瓣边缘染着一点暖黄，在南风里轻轻晃动。',
        '有些季节并没有发生什么惊天动地的大事，',
        '却因为一树花开，在记忆里亮了好多年。'
      ]
    },
    {
      file: '11.jpg',
      enMeta: 'Memory Fragment · XI — Quiet Studio',
      title: '极简桌面秩序',
      lines: [
        '拉上百叶窗的午后，漫射光把阴影揉得很淡，',
        '合上的书册、透明水瓶与银色机身安静排列。',
        '那些独自伏案、反复打磨心意与念头的时刻，',
        '回望时，都化作了秩序井然的温柔印记。'
      ]
    },
    {
      file: '12.jpg',
      enMeta: 'Memory Fragment · XII — Endless Loop',
      title: '时间的螺旋',
      lines: [
        '顺着螺旋的纹理望向深处那一点温暖光源，',
        '才发觉过去与此刻并非一条单向远去的直线。',
        '就像指尖缓缓转动的莫比乌斯星环——',
        '走得再远，每一次回眸，依然与最初的自己重逢。'
      ]
    }
  ];

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!src.startsWith('data:') && !src.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = src;
    });
  }

  /**
   * Draws a high-resolution 1024x1024 archival alabaster-bordered square card face,
   * with calligraphic script embossed subtly in the bottom-right margin.
   */
  function buildFramedTexture(img, renderer, labelText) {
    const size = 1024;
    const border = 78;
    const inner = size - border * 2;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // 1. Matte architectural alabaster paper ground
    ctx.fillStyle = '#F2EFE9';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    // 2. Center-crop square draw of source image
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const side = Math.min(sw, sh);
    const sx = (sw - side) * 0.5;
    const sy = (sh - side) * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(border, border, inner, inner);
    ctx.clip();
    ctx.drawImage(img, sx, sy, side, side, border, border, inner, inner);

    ctx.strokeStyle = 'rgba(10, 14, 22, 0.24)';
    ctx.lineWidth = 6;
    ctx.strokeRect(border, border, inner, inner);
    ctx.restore();

    ctx.strokeStyle = 'rgba(20, 24, 34, 0.10)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(border - 1, border - 1, inner + 2, inner + 2);

    // Delicate calligraphic script inscription along bottom margin
    if (labelText) {
      ctx.fillStyle = 'rgba(62, 58, 52, 0.62)';
      ctx.font = '400 30px "Calligraphy Script", "Snell Roundhand", "Apple Chancery", cursive';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, size - border, size - border * 0.44);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  async function waitForFontsReady() {
    if (document.fonts && document.fonts.ready) {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((r) => setTimeout(r, 1500))
        ]);
      } catch (_e) {
        // ignore font timeout
      }
    }
  }

  async function loadDefaultAlbum(renderer) {
    await waitForFontsReady();
    const inlineMap = window.ALBUM_INLINE_PHOTOS || {};
    const isFileProtocol = window.location.protocol === 'file:';
    const activeCatalog =
      Array.isArray(window.ALBUM_PHOTO_CATALOG) && window.ALBUM_PHOTO_CATALOG.length > 0
        ? window.ALBUM_PHOTO_CATALOG
        : DEFAULT_CATALOG;

    const loaded = await Promise.all(
      activeCatalog.map(async (item, idx) => {
        const inlineSrc = inlineMap[item.file];
        const encodedFile = String(item.file || '')
          .split('/')
          .map(encodeURIComponent)
          .join('/');
        const primarySrc = isFileProtocol && inlineSrc ? inlineSrc : `./assets/photos/${encodedFile}`;
        let img;
        try {
          try {
            img = await loadImageElement(primarySrc);
          } catch (_err) {
            if (inlineSrc) {
              img = await loadImageElement(inlineSrc);
            } else {
              throw _err;
            }
          }
        } catch (err) {
          console.warn(`Skipped unreadable photo "${item.file}":`, err);
          return null;
        }
        const tag = `Endless Time  No. ${String(idx + 1).padStart(2, '0')}`;
        const texture = buildFramedTexture(img, renderer, tag);
        return {
          enMeta: item.enMeta,
          title: item.title,
          lines: item.lines,
          texture
        };
      })
    );

    const entries = loaded.filter(Boolean);
    if (!entries.length) {
      throw new Error('No readable photos found in catalog');
    }

    return entries;
  }

  async function loadUserFiles(fileList, renderer) {
    await waitForFontsReady();
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return null;

    const entries = await Promise.all(
      files.map(async (file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await loadImageElement(objectUrl);
          const cleanName = file.name.replace(/\.[^/.]+$/, '') || `私藏光影 ${idx + 1}`;
          const numStr = String(idx + 1).padStart(2, '0');
          const tag = `Endless Time  No. ${numStr}`;
          const texture = buildFramedTexture(img, renderer, tag);
          return {
            enMeta: `Personal Memory · No. ${numStr}`,
            title: cleanName,
            lines: [
              '按下快门的那一刻，光影便在星环上留下了坐标，',
              '有些画面当时只觉得寻常，回看却盛满温度。',
              '任凭岁月沿着莫比乌斯环静静流转，',
              '这一帧属于你的故事，始终在星光深处闪耀。'
            ],
            texture
          };
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      })
    );

    return entries;
  }

  window.AlbumPhotos = {
    loadDefaultAlbum,
    loadUserFiles
  };
})();
