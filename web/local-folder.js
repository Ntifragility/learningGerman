/**
 * LinguaFloat Web — Direct Local Folder Link (File System Access API)
 * Lets Chrome/Edge read local .mp3/.m4a + .json/.srt/.vtt folders directly from disk
 * without uploading anything to the cloud.
 */
(function (global) {
  const AUDIO_EXT_RE = /\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i;
  const TRANSCRIPT_EXT_RE = /\.(json|srt|vtt|txt)$/i;

  class LocalFolderBridge {
    constructor(storage, parsers) {
      this.storage = storage;
      this.parsers = parsers;
      this.dirHandle = null;
      this.needsPermission = false;
      this.folderLessons = [];
    }

    isSupported() {
      return typeof window.showDirectoryPicker === "function";
    }

    async restoreSavedHandle() {
      if (!this.isSupported()) return { linked: false };
      try {
        const handle = await this.storage.getSetting("localFolderHandle");
        if (!handle) return { linked: false };

        this.dirHandle = handle;
        const perm = await handle.queryPermission({ mode: "readwrite" });
        if (perm === "granted") {
          this.needsPermission = false;
          await this.scanFolder();
          return { linked: true, granted: true, name: handle.name };
        }
        const readPerm = await handle.queryPermission({ mode: "read" });
        if (readPerm === "granted") {
          this.needsPermission = false;
          await this.scanFolder();
          return { linked: true, granted: true, name: handle.name };
        }
        this.needsPermission = true;
        return { linked: true, granted: false, name: handle.name };
      } catch (err) {
        console.warn("[LocalFolder] Could not restore handle:", err);
        return { linked: false };
      }
    }

    async pickFolder() {
      if (!this.isSupported()) {
        throw new Error("Direct folder linking requires Chrome or Edge on desktop.");
      }
      const handle = await window.showDirectoryPicker({ mode: "readwrite" });
      this.dirHandle = handle;
      this.needsPermission = false;
      await this.storage.setSetting("localFolderHandle", handle);
      await this.scanFolder();
      return { name: handle.name, count: this.folderLessons.length };
    }

    async reconnectSavedFolder() {
      if (!this.dirHandle) return false;
      const perm = await this.dirHandle.requestPermission({ mode: "readwrite" });
      if (perm === "granted") {
        this.needsPermission = false;
        await this.scanFolder();
        return true;
      }
      return false;
    }

    async ensureWritePermission() {
      if (!this.dirHandle) return false;
      try {
        const cur = await this.dirHandle.queryPermission({ mode: "readwrite" });
        if (cur === "granted") return true;
        const req = await this.dirHandle.requestPermission({ mode: "readwrite" });
        return req === "granted";
      } catch (err) {
        console.warn("[LocalFolder] Write permission check failed:", err);
        return false;
      }
    }

    async saveTranscriptToFolder(stem, transcript, audioFile = null) {
      if (!this.dirHandle) {
        throw new Error("No local folder linked.");
      }
      const allowed = await this.ensureWritePermission();
      if (!allowed) {
        throw new Error("Write permission denied for the linked folder.");
      }

      const safeStem = (stem || "lesson").replace(/[\\/*?:"<>|]/g, "").trim() || "lesson";
      const filename = `${safeStem}_transcript.json`;

      // If an audio file was imported/dropped from outside the folder, save it into the folder too if not already present
      if (audioFile) {
        const extMatch = (audioFile.name || ".mp3").match(/\.[^/.]+$/);
        const audioFilename = `${safeStem}${extMatch ? extMatch[0] : ".mp3"}`;
        const alreadyExists = this.folderLessons.some(
          (i) => i.audioEntry && i.audioEntry.name.toLowerCase() === audioFilename.toLowerCase()
        );
        if (!alreadyExists) {
          const audioHandle = await this.dirHandle.getFileHandle(audioFilename, { create: true });
          const audioWritable = await audioHandle.createWritable();
          await audioWritable.write(audioFile);
          await audioWritable.close();
          if (transcript && transcript.meta) {
            transcript.meta.audio_file = audioFilename;
          }
        }
      }

      const fileHandle = await this.dirHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(JSON.stringify(transcript, null, 2));
      await writable.close();

      await this.scanFolder();
      return {
        filename,
        item: this.folderLessons.find((i) => i.stem === safeStem.toLowerCase()) || null
      };
    }

    async unlinkFolder() {
      this.dirHandle = null;
      this.needsPermission = false;
      this.folderLessons = [];
      await this.storage.deleteSetting("localFolderHandle");
    }

    normalizeStem(filename) {
      return filename
        .replace(/_transcript\.json$/i, "")
        .replace(/\.[^/.]+$/, "")
        .toLowerCase();
    }

    async scanFolder() {
      if (!this.dirHandle) {
        this.folderLessons = [];
        return [];
      }

      const audioMap = new Map();
      const transcriptMap = new Map();

      for await (const [name, handle] of this.dirHandle.entries()) {
        if (handle.kind !== "file") continue;
        const stem = this.normalizeStem(name);
        if (AUDIO_EXT_RE.test(name)) {
          audioMap.set(stem, { name, handle });
        } else if (TRANSCRIPT_EXT_RE.test(name)) {
          // Prefer .json over .srt/.vtt/.txt if both exist for the same stem
          const existing = transcriptMap.get(stem);
          const isJson = /\.json$/i.test(name);
          if (!existing || isJson) {
            transcriptMap.set(stem, { name, handle });
          }
        }
      }

      const stems = new Set([...transcriptMap.keys(), ...audioMap.keys()]);
      const items = [];

      for (const stem of stems) {
        const audioEntry = audioMap.get(stem) || null;
        const transEntry = transcriptMap.get(stem) || null;
        // Skip audio-only files that have no transcript unless user wants them visible
        const displayName = (transEntry ? transEntry.name : audioEntry.name)
          .replace(/_transcript\.json$/i, "")
          .replace(/\.[^/.]+$/, "");

        items.push({
          id: `folder_${stem}`,
          stem,
          title: displayName,
          isFolderItem: true,
          hasAudio: Boolean(audioEntry),
          hasTranscript: Boolean(transEntry),
          audioEntry,
          transEntry
        });
      }

      items.sort((a, b) => a.title.localeCompare(b.title));
      this.folderLessons = items;
      return items;
    }

    async loadFolderLesson(item) {
      let audioFile = null;
      let transcript = null;

      if (item.audioEntry) {
        audioFile = await item.audioEntry.handle.getFile();
      }

      if (item.transEntry) {
        const transFile = await item.transEntry.handle.getFile();
        const raw = await transFile.text();
        const fname = item.transEntry.name;
        if (/\.json$/i.test(fname)) {
          transcript = this.parsers.normalizeTranscriptJson(JSON.parse(raw), item.title);
        } else if (/\.(srt|vtt)$/i.test(fname)) {
          transcript = this.parsers.parseSubtitles(raw, item.title);
        } else {
          transcript = this.parsers.parsePlainText(raw, item.title);
        }
      } else {
        // Audio-only file in folder: create a placeholder single segment so it still plays
        transcript = {
          meta: {
            title: item.title,
            language: "de",
            duration_sec: 0,
            word_count: 0,
            segment_count: 1
          },
          segments: [
            {
              id: 0,
              start: 0,
              end: 0,
              text: `Audio file loaded (${item.audioEntry.name}). Add a matching "${item.stem}_transcript.json" or "${item.stem}.srt" in your folder for word-by-word sync.`,
              translation: ""
            }
          ],
          words: []
        };
      }

      const title = (transcript.meta && transcript.meta.title) || item.title;
      return {
        id: item.id,
        stem: item.stem,
        title,
        isBuiltin: false,
        isFolderItem: true,
        hasAudio: Boolean(audioFile),
        audioName: audioFile ? audioFile.name : null,
        audioBlob: audioFile,
        transcript
      };
    }
  }

  global.LinguaFloatLocalFolder = LocalFolderBridge;
})(window);
