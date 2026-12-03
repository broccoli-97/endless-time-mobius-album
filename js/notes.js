/* ==========================================================================
   js/notes.js
   Non-Destructive, Content-Addressed Portable Notes Store
   - Links notes to photos via immutable SHA-256 content hash (never modifies image files)
   - Real-time persistence to local sidecar file (assets/album-notes.json via /api/notes)
     with automatic localStorage cache & static/file:// fallback
   - Portable JSON export/import for effortless cross-device & folder migration
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'endless_time_notes_v1';
  const SCHEMA_VERSION = 1;

  const state = {
    schemaVersion: SCHEMA_VERSION,
    album: 'Endless Time',
    updatedAt: null,
    notes: {},
    storageMode: 'browser', // 'file' when local Python server /api/notes is writable, else 'browser'
    storagePath: 'assets/album-notes.json',
    initialized: false
  };

  function parseTimestamp(iso) {
    if (!iso || typeof iso !== 'string') return 0;
    const t = Date.parse(iso);
    return Number.isFinite(t) ? t : 0;
  }

  function sanitizeLines(rawLines) {
    if (!Array.isArray(rawLines)) return [];
    return rawLines
      .map((line) => String(line == null ? '' : line).replace(/\r/g, '').trimEnd())
      .filter((line) => line.trim().length > 0);
  }

  function sanitizeNoteRecord(rec) {
    if (!rec || typeof rec !== 'object') return null;
    const title = typeof rec.title === 'string' ? rec.title.trim() : '';
    const lines = sanitizeLines(rec.lines);
    const out = {
      title,
      lines,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString()
    };
    if (rec.capturedAt && typeof rec.capturedAt === 'string') {
      out.capturedAt = rec.capturedAt;
    }
    if (rec.sourceFile && typeof rec.sourceFile === 'string') {
      out.sourceFile = rec.sourceFile;
    }
    if (rec.galleryFile && typeof rec.galleryFile === 'string') {
      out.galleryFile = rec.galleryFile;
    }
    if (rec.deleted === true) {
      out.deleted = true;
    }
    return out;
  }

  function mergeNotesMap(incomingMap, preferIncoming) {
    if (!incomingMap || typeof incomingMap !== 'object') return 0;
    let changed = 0;

    Object.keys(incomingMap).forEach((photoId) => {
      if (!photoId || typeof photoId !== 'string') return;
      const incoming = sanitizeNoteRecord(incomingMap[photoId]);
      if (!incoming) return;

      const existing = state.notes[photoId];
      if (!existing) {
        state.notes[photoId] = incoming;
        changed++;
        return;
      }

      const incomingTs = parseTimestamp(incoming.updatedAt);
      const existingTs = parseTimestamp(existing.updatedAt);

      if (preferIncoming ? incomingTs >= existingTs : incomingTs > existingTs) {
        state.notes[photoId] = incoming;
        changed++;
      }
    });

    return changed;
  }

  function buildExportPayload() {
    const cleanNotes = {};
    Object.keys(state.notes)
      .sort()
      .forEach((key) => {
        const rec = state.notes[key];
        if (!rec || rec.deleted) return;
        cleanNotes[key] = {
          title: rec.title || '',
          lines: Array.isArray(rec.lines) ? rec.lines : [],
          ...(rec.capturedAt ? { capturedAt: rec.capturedAt } : {}),
          ...(rec.sourceFile ? { sourceFile: rec.sourceFile } : {}),
          ...(rec.galleryFile ? { galleryFile: rec.galleryFile } : {}),
          updatedAt: rec.updatedAt || new Date().toISOString()
        };
      });

    return {
      schemaVersion: SCHEMA_VERSION,
      album: 'Endless Time',
      updatedAt: state.updatedAt || new Date().toISOString(),
      notes: cleanNotes
    };
  }

  function writeLocalStorage() {
    try {
      const payload = {
        schemaVersion: SCHEMA_VERSION,
        album: 'Endless Time',
        updatedAt: state.updatedAt,
        notes: state.notes
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_err) {
      // Ignore quota / private-browsing storage errors
    }
  }

  function readLocalStorage() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.notes && typeof parsed.notes === 'object') {
        return parsed;
      }
    } catch (_err) {
      // Ignore corrupted localStorage
    }
    return null;
  }

  async function syncServerUpsert(photoId, record) {
    if (state.storageMode !== 'file') return false;
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: record ? 'upsert' : 'delete',
          photoId,
          note: record || null
        }),
        keepalive: true
      });
      return res.ok;
    } catch (_err) {
      return false;
    }
  }

  async function syncServerReplaceAll() {
    if (state.storageMode !== 'file') return false;
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'merge',
          notes: buildExportPayload().notes
        }),
        keepalive: true
      });
      return res.ok;
    } catch (_err) {
      return false;
    }
  }

  async function init() {
    if (state.initialized) return state;

    // 1. Offline file:// preload (assets/album-notes.js)
    if (window.ALBUM_NOTES_STORE && typeof window.ALBUM_NOTES_STORE.notes === 'object') {
      mergeNotesMap(window.ALBUM_NOTES_STORE.notes, false);
      if (window.ALBUM_NOTES_STORE.updatedAt) {
        state.updatedAt = window.ALBUM_NOTES_STORE.updatedAt;
      }
    }

    // 2. Local browser cache (localStorage)
    const localData = readLocalStorage();
    if (localData) {
      mergeNotesMap(localData.notes, false);
      if (parseTimestamp(localData.updatedAt) > parseTimestamp(state.updatedAt)) {
        state.updatedAt = localData.updatedAt;
      }
    }

    // 3. Probe local writable API (setup_album.py / npm start) or static JSON
    const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    if (isHttp) {
      let apiAvailable = false;
      try {
        const res = await fetch('/api/notes', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json && json.ok) {
            apiAvailable = true;
            if (json.writable) {
              state.storageMode = 'file';
              if (json.storagePath) state.storagePath = json.storagePath;
            }
            const serverNotes = json.data && json.data.notes ? json.data.notes : {};
            const serverChangedLocal = mergeNotesMap(serverNotes, false);

            // Push any newer local edits back to disk sidecar automatically
            const hasNewerLocal = Object.keys(state.notes).some((pid) => {
              const localRec = state.notes[pid];
              if (!localRec || localRec.deleted) return false;
              const srvRec = serverNotes[pid];
              if (!srvRec) return true;
              return parseTimestamp(localRec.updatedAt) > parseTimestamp(srvRec.updatedAt);
            });
            if (state.storageMode === 'file' && hasNewerLocal) {
              await syncServerReplaceAll();
            }
            if (serverChangedLocal > 0) {
              writeLocalStorage();
            }
          }
        }
      } catch (_err) {
        apiAvailable = false;
      }

      if (!apiAvailable) {
        try {
          const res = await fetch('./assets/album-notes.json', { cache: 'no-store' });
          if (res.ok) {
            const json = await res.json();
            if (json && typeof json.notes === 'object') {
              const changed = mergeNotesMap(json.notes, false);
              if (changed > 0) writeLocalStorage();
            }
          }
        } catch (_err) {
          // Static JSON optional; ignore silently
        }
      }
    }

    state.initialized = true;
    return state;
  }

  /**
   * Resolves a saved note for a photo entry.
   * Primary match: immutable SHA-256 photo content id.
   * Secondary match (migration fallback): matching sourceFile relative path.
   */
  function getNoteForEntry(entry) {
    if (!entry) return null;

    if (entry.id && state.notes[entry.id]) {
      const rec = state.notes[entry.id];
      return rec.deleted ? null : rec;
    }

    if (entry.sourceFile) {
      const keys = Object.keys(state.notes);
      for (let i = 0; i < keys.length; i++) {
        const rec = state.notes[keys[i]];
        if (rec && !rec.deleted && rec.sourceFile && rec.sourceFile === entry.sourceFile) {
          return rec;
        }
      }
    }

    return null;
  }

  function applyNotesToEntries(entries) {
    if (!Array.isArray(entries)) return entries;
    entries.forEach((entry) => {
      const note = getNoteForEntry(entry);
      if (note) {
        entry.title = note.title || '';
        entry.lines = Array.isArray(note.lines) ? note.lines.slice() : [];
        entry.hasSavedNote = true;
      } else {
        entry.title = entry.defaultTitle || '';
        entry.lines = Array.isArray(entry.defaultLines) ? entry.defaultLines.slice() : [];
        entry.hasSavedNote = false;
      }
    });
    return entries;
  }

  async function saveNote(entry, payload) {
    if (!entry || !entry.id) return { savedTo: state.storageMode, updatedAt: null };

    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    const lines = sanitizeLines(payload.lines);
    const nowIso = new Date().toISOString();
    state.updatedAt = nowIso;

    const isDefaultMatch =
      !entry.isCustom &&
      title === (entry.defaultTitle || '') &&
      JSON.stringify(lines) === JSON.stringify(entry.defaultLines || []);

    const isEmptyCustom = entry.isCustom && title === '' && lines.length === 0;

    if (isEmptyCustom || isDefaultMatch) {
      // Clean removal: avoid bloating album-notes.json with empty custom records
      state.notes[entry.id] = {
        title: '',
        lines: [],
        deleted: true,
        updatedAt: nowIso
      };
      entry.title = entry.defaultTitle || '';
      entry.lines = Array.isArray(entry.defaultLines) ? entry.defaultLines.slice() : [];
      entry.hasSavedNote = false;

      writeLocalStorage();
      const synced = await syncServerUpsert(entry.id, null);
      return {
        savedTo: synced ? 'file' : 'browser',
        updatedAt: nowIso
      };
    }

    const record = {
      title,
      lines,
      updatedAt: nowIso
    };
    if (entry.capturedAt) record.capturedAt = entry.capturedAt;
    if (entry.sourceFile) record.sourceFile = entry.sourceFile;
    if (entry.file) record.galleryFile = entry.file;

    state.notes[entry.id] = record;
    entry.title = title;
    entry.lines = lines.slice();
    entry.hasSavedNote = true;

    writeLocalStorage();
    const synced = await syncServerUpsert(entry.id, record);
    return {
      savedTo: synced ? 'file' : 'browser',
      updatedAt: nowIso
    };
  }

  function exportToFile() {
    const payload = buildExportPayload();
    const noteCount = Object.keys(payload.notes).length;
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'album-notes.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return noteCount;
  }

  async function importFromFile(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || !parsed.notes || typeof parsed.notes !== 'object') {
      throw new Error('Invalid album-notes.json format');
    }

    const incomingKeys = Object.keys(parsed.notes);
    let importedCount = 0;

    incomingKeys.forEach((photoId) => {
      const rec = sanitizeNoteRecord(parsed.notes[photoId]);
      if (!rec || rec.deleted) return;
      state.notes[photoId] = rec;
      importedCount++;
    });

    state.updatedAt = new Date().toISOString();
    writeLocalStorage();
    await syncServerReplaceAll();

    return {
      importedCount,
      totalCount: Object.keys(buildExportPayload().notes).length
    };
  }

  function getStatusInfo() {
    const activeCount = Object.keys(buildExportPayload().notes).length;
    return {
      storageMode: state.storageMode,
      storagePath: state.storagePath,
      noteCount: activeCount
    };
  }

  window.AlbumNotes = {
    init,
    getNoteForEntry,
    applyNotesToEntries,
    saveNote,
    exportToFile,
    importFromFile,
    getStatusInfo
  };
})();
