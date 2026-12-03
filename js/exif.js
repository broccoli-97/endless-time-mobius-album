/* ==========================================================================
   js/exif.js
   Zero-dependency binary EXIF capture-time extractor (JPEG / TIFF / PNG / WebP / HEIF)
   & SHA-256 content-addressable photo fingerprinter (matches Python hashlib.sha256)
   ========================================================================== */
(function () {
  'use strict';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /**
   * Validates and normalizes EXIF or ISO date strings into "YYYY-MM-DD HH:MM:SS"
   * (or "YYYY-MM-DD" when time is absent). Returns null for missing/invalid dates.
   */
  function normalizeDateString(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.replace(/\0/g, '').trim();
    if (!trimmed) return null;

    const match = trimmed.match(
      /^(\d{4})[-:./](\d{2})[-:./](\d{2})(?:[T\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hasTime = match[4] !== undefined && match[5] !== undefined;
    const hour = hasTime ? Number(match[4]) : 0;
    const minute = hasTime ? Number(match[5]) : 0;
    const second = match[6] !== undefined ? Number(match[6]) : 0;

    if (
      year < 1970 ||
      year > 2100 ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }

    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }

    const datePart = `${year}-${pad2(month)}-${pad2(day)}`;
    if (!hasTime) return datePart;
    return `${datePart} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
  }

  function formatCapturedAt(raw) {
    const normalized = normalizeDateString(raw);
    if (!normalized) return null;

    const parts = normalized.split(' ');
    const datePart = parts[0];
    const timePart = parts[1] || '';
    const dotDate = datePart.replace(/-/g, '.');

    if (timePart) {
      const hm = timePart.slice(0, 5);
      return {
        normalized,
        display: `${dotDate} · ${hm}`,
        shortDate: dotDate,
        full: normalized,
        iso: `${datePart}T${timePart}`
      };
    }

    return {
      normalized,
      display: dotDate,
      shortDate: dotDate,
      full: datePart,
      iso: datePart
    };
  }

  function readAscii(view, start, length) {
    const end = Math.min(view.byteLength, start + length);
    let out = '';
    for (let i = start; i < end; i++) {
      const code = view.getUint8(i);
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out;
  }

  function readIfdString(view, tiffStart, entryOffset, count, littleEndian) {
    if (count <= 0 || count > 256) return null;
    const valueFieldOffset = entryOffset + 8;
    let strOffset;
    if (count <= 4) {
      strOffset = valueFieldOffset;
    } else {
      if (valueFieldOffset + 4 > view.byteLength) return null;
      strOffset = tiffStart + view.getUint32(valueFieldOffset, littleEndian);
    }
    if (strOffset < tiffStart || strOffset + count > view.byteLength) return null;
    return readAscii(view, strOffset, count);
  }

  function parseIfd(view, tiffStart, ifdRelOffset, littleEndian) {
    const ifdOffset = tiffStart + ifdRelOffset;
    if (ifdOffset < tiffStart || ifdOffset + 2 > view.byteLength) return null;

    const count = view.getUint16(ifdOffset, littleEndian);
    const result = {
      exifIfdOffset: null,
      dateTimeOriginal: null,
      dateTimeDigitized: null,
      dateTime: null
    };

    for (let i = 0; i < count; i++) {
      const entryOffset = ifdOffset + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;

      const tag = view.getUint16(entryOffset, littleEndian);
      const type = view.getUint16(entryOffset + 2, littleEndian);
      const valCount = view.getUint32(entryOffset + 4, littleEndian);

      if (tag === 0x8769) {
        // Exif SubIFD pointer
        result.exifIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
      } else if (type === 2) {
        // ASCII
        if (tag === 0x9003) {
          result.dateTimeOriginal = readIfdString(view, tiffStart, entryOffset, valCount, littleEndian);
        } else if (tag === 0x9004) {
          result.dateTimeDigitized = readIfdString(view, tiffStart, entryOffset, valCount, littleEndian);
        } else if (tag === 0x0132) {
          result.dateTime = readIfdString(view, tiffStart, entryOffset, valCount, littleEndian);
        }
      }
    }

    return result;
  }

  function parseTiffCaptureTime(view, tiffStart) {
    if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return null;

    const b0 = view.getUint8(tiffStart);
    const b1 = view.getUint8(tiffStart + 1);
    let littleEndian;
    if (b0 === 0x49 && b1 === 0x49) {
      littleEndian = true; // II
    } else if (b0 === 0x4d && b1 === 0x4d) {
      littleEndian = false; // MM
    } else {
      return null;
    }

    if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) return null;
    const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);

    const ifd0 = parseIfd(view, tiffStart, ifd0Offset, littleEndian);
    if (!ifd0) return null;

    if (ifd0.exifIfdOffset !== null) {
      const exifIfd = parseIfd(view, tiffStart, ifd0.exifIfdOffset, littleEndian);
      if (exifIfd) {
        const orig = normalizeDateString(exifIfd.dateTimeOriginal);
        if (orig) return orig;
        const dig = normalizeDateString(exifIfd.dateTimeDigitized);
        if (dig) return dig;
      }
    }

    const orig0 = normalizeDateString(ifd0.dateTimeOriginal);
    if (orig0) return orig0;
    const dig0 = normalizeDateString(ifd0.dateTimeDigitized);
    if (dig0) return dig0;
    return normalizeDateString(ifd0.dateTime);
  }

  function parseJpegCaptureTime(view) {
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return null;
    let offset = 2;

    while (offset + 4 <= view.byteLength) {
      if (view.getUint8(offset) !== 0xff) {
        offset++;
        continue;
      }
      while (offset < view.byteLength && view.getUint8(offset) === 0xff) {
        offset++;
      }
      if (offset >= view.byteLength) break;

      const marker = view.getUint8(offset);
      offset++;

      // Start of Scan / End of Image — stop scanning metadata
      if (marker === 0xda || marker === 0xd9) break;
      // Standalone markers without length
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;

      if (offset + 2 > view.byteLength) break;
      const segLen = view.getUint16(offset, false);
      if (segLen < 2) break;

      if (marker === 0xe1 && offset + 8 <= view.byteLength) {
        // APP1 — check "Exif\0\0"
        if (
          view.getUint8(offset + 2) === 0x45 &&
          view.getUint8(offset + 3) === 0x78 &&
          view.getUint8(offset + 4) === 0x69 &&
          view.getUint8(offset + 5) === 0x66 &&
          view.getUint8(offset + 6) === 0x00 &&
          view.getUint8(offset + 7) === 0x00
        ) {
          const dt = parseTiffCaptureTime(view, offset + 8);
          if (dt) return dt;
        }
      }

      offset += segLen;
    }

    return null;
  }

  function parsePngCaptureTime(view) {
    if (view.byteLength < 24) return null;
    if (view.getUint32(0, false) !== 0x89504e47 || view.getUint32(4, false) !== 0x0d0a1a0a) {
      return null;
    }

    let offset = 8;
    let textDateFallback = null;

    while (offset + 12 <= view.byteLength) {
      const length = view.getUint32(offset, false);
      const type = readAscii(view, offset + 4, 4);
      const dataStart = offset + 8;

      if (dataStart + length > view.byteLength) break;

      if (type === 'eXIf') {
        const dt = parseTiffCaptureTime(view, dataStart);
        if (dt) return dt;
      } else if (type === 'tEXt' && length > 6 && length < 512 && !textDateFallback) {
        const raw = readAscii(view, dataStart, Math.min(length, 64));
        const nulIdx = raw.length;
        const key = raw.toLowerCase();
        if (
          key === 'creation time' ||
          key === 'exif:datetimeoriginal' ||
          key === 'date:create'
        ) {
          const valOffset = dataStart + nulIdx + 1;
          const valLen = length - (nulIdx + 1);
          if (valLen > 0) {
            const val = readAscii(view, valOffset, valLen);
            const parsed = normalizeDateString(val);
            if (parsed) textDateFallback = parsed;
          }
        }
      } else if (type === 'IEND') {
        break;
      }

      offset = dataStart + length + 4;
    }

    return textDateFallback;
  }

  function parseWebpCaptureTime(view) {
    if (view.byteLength < 20) return null;
    if (readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WEBP') return null;

    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const fourcc = readAscii(view, offset, 4);
      const size = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      if (dataStart + size > view.byteLength) break;

      if (fourcc === 'EXIF') {
        let tiffStart = dataStart;
        if (
          size >= 6 &&
          view.getUint8(dataStart) === 0x45 &&
          view.getUint8(dataStart + 1) === 0x78 &&
          view.getUint8(dataStart + 2) === 0x69 &&
          view.getUint8(dataStart + 3) === 0x66 &&
          view.getUint8(dataStart + 4) === 0x00 &&
          view.getUint8(dataStart + 5) === 0x00
        ) {
          tiffStart = dataStart + 6;
        }
        const dt = parseTiffCaptureTime(view, tiffStart);
        if (dt) return dt;
      }

      offset = dataStart + size + (size % 2);
    }

    return null;
  }

  /**
   * Fallback scan for embedded "Exif\0\0" + valid TIFF header (supports HEIF/HEIC/AVIF).
   */
  function scanEmbeddedExifCaptureTime(view) {
    const limit = Math.min(view.byteLength - 14, 1024 * 1024);
    for (let i = 0; i < limit; i++) {
      if (
        view.getUint8(i) === 0x45 &&
        view.getUint8(i + 1) === 0x78 &&
        view.getUint8(i + 2) === 0x69 &&
        view.getUint8(i + 3) === 0x66 &&
        view.getUint8(i + 4) === 0x00 &&
        view.getUint8(i + 5) === 0x00
      ) {
        const dt = parseTiffCaptureTime(view, i + 6);
        if (dt) return dt;
      }
    }
    return null;
  }

  function extractCapturedAtFromBuffer(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 12) return null;
    const view = new DataView(arrayBuffer);

    try {
      // JPEG
      if (view.getUint16(0, false) === 0xffd8) {
        return parseJpegCaptureTime(view);
      }
      // PNG
      if (view.getUint32(0, false) === 0x89504e47) {
        return parsePngCaptureTime(view);
      }
      // WebP
      if (readAscii(view, 0, 4) === 'RIFF' && readAscii(view, 8, 4) === 'WEBP') {
        return parseWebpCaptureTime(view);
      }
      // TIFF
      if (
        (view.getUint8(0) === 0x49 && view.getUint8(1) === 0x49) ||
        (view.getUint8(0) === 0x4d && view.getUint8(1) === 0x4d)
      ) {
        return parseTiffCaptureTime(view, 0);
      }
      // HEIF / AVIF / other container with embedded Exif block
      return scanEmbeddedExifCaptureTime(view);
    } catch (_err) {
      return null;
    }
  }

  // --------------------------------------------------------------------------
  // Pure-JS SHA-256 fallback (bit-for-bit identical to WebCrypto & Python hashlib)
  // --------------------------------------------------------------------------
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function sha256Pure(bytes) {
    const len = bytes.length;
    const bitLenHi = Math.floor(len / 0x20000000);
    const bitLenLo = (len << 3) >>> 0;
    const paddedLen = ((len + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(paddedLen);
    msg.set(bytes);
    msg[len] = 0x80;
    const view = new DataView(msg.buffer);
    view.setUint32(paddedLen - 8, bitLenHi, false);
    view.setUint32(paddedLen - 4, bitLenLo, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = new Uint32Array(64);

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const w15 = w[i - 15];
        const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
        const w2 = w[i - 2];
        const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    const out = [h0, h1, h2, h3, h4, h5, h6, h7];
    return out.map((v) => v.toString(16).padStart(8, '0')).join('');
  }

  function bufferToHex(buf) {
    const arr = new Uint8Array(buf);
    let hex = '';
    for (let i = 0; i < arr.length; i++) {
      hex += arr[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  /**
   * Computes a stable 24-hex-char SHA-256 fingerprint ("sha256:<24-hex>")
   * matching Python's `"sha256:" + hashlib.sha256(data).hexdigest()[:24]`.
   */
  async function hashBuffer(arrayBuffer) {
    if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
      try {
        const digest = await window.crypto.subtle.digest('SHA-256', arrayBuffer);
        return `sha256:${bufferToHex(digest).slice(0, 24)}`;
      } catch (_err) {
        // Fallback to pure JS on insecure origins / file://
      }
    }
    const hex = sha256Pure(new Uint8Array(arrayBuffer));
    return `sha256:${hex.slice(0, 24)}`;
  }

  function dataUrlToArrayBuffer(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return null;
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const meta = dataUrl.slice(0, commaIdx);
    if (!meta.includes(';base64')) return null;
    try {
      const bin = atob(dataUrl.slice(commaIdx + 1));
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes.buffer;
    } catch (_err) {
      return null;
    }
  }

  window.AlbumExif = {
    normalizeDateString,
    formatCapturedAt,
    extractCapturedAtFromBuffer,
    hashBuffer,
    dataUrlToArrayBuffer
  };
})();
