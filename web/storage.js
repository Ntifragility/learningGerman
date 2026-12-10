/**
 * LinguaFloat Web - Client-Side Persistence (IndexedDB + localStorage)
 * Stores imported lessons (transcript JSON + audio Blobs) and cached translations
 * directly in the browser with zero server required.
 */
(function (global) {
  const DB_NAME = "LinguaFloatWebDB";
  const DB_VERSION = 2;
  const STORE_LESSONS = "lessons";
  const STORE_SETTINGS = "settings";
  const PREFS_KEY = "linguafloat_web_prefs_v1";
  const TRANS_CACHE_KEY = "linguafloat_web_translations_v1";

  class LessonStorage {
    constructor() {
      this.dbPromise = null;
      this.memoryFallback = new Map();
    }

    openDB() {
      if (this.dbPromise) return this.dbPromise;
      this.dbPromise = new Promise((resolve) => {
        if (!("indexedDB" in window)) {
          resolve(null);
          return;
        }
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_LESSONS)) {
              db.createObjectStore(STORE_LESSONS, { keyPath: "id" });
            }
            if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
              db.createObjectStore(STORE_SETTINGS, { keyPath: "key" });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (err) {
          console.warn("[Storage] IndexedDB unavailable, using memory fallback:", err);
          resolve(null);
        }
      });
      return this.dbPromise;
    }

    async listLessons() {
      const db = await this.openDB();
      if (!db) {
        return Array.from(this.memoryFallback.values()).sort(
          (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
        );
      }

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_LESSONS, "readonly");
          const store = tx.objectStore(STORE_LESSONS);
          const req = store.getAll();
          req.onsuccess = () => {
            const list = (req.result || []).sort(
              (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
            );
            resolve(list);
          };
          req.onerror = () => resolve([]);
        } catch (err) {
          resolve([]);
        }
      });
    }

    async saveLesson(lesson) {
      const record = Object.assign(
        {
          id: lesson.id || `lesson_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: lesson.title || "Untitled Lesson",
          level: lesson.level || "Custom",
          createdAt: lesson.createdAt || Date.now(),
          hasAudio: Boolean(lesson.audioBlob),
          audioName: lesson.audioName || null,
          audioBlob: lesson.audioBlob || null,
          transcript: lesson.transcript
        },
        lesson
      );

      const db = await this.openDB();
      if (!db) {
        this.memoryFallback.set(record.id, record);
        return record;
      }

      return new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_LESSONS, "readwrite");
          tx.objectStore(STORE_LESSONS).put(record);
          tx.oncomplete = () => resolve(record);
          tx.onerror = () => reject(tx.error || new Error("Failed to save lesson"));
        } catch (err) {
          this.memoryFallback.set(record.id, record);
          resolve(record);
        }
      });
    }

    async getLesson(id) {
      const db = await this.openDB();
      if (!db) {
        return this.memoryFallback.get(id) || null;
      }

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_LESSONS, "readonly");
          const req = tx.objectStore(STORE_LESSONS).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (err) {
          resolve(null);
        }
      });
    }

    async deleteLesson(id) {
      const db = await this.openDB();
      if (!db) {
        this.memoryFallback.delete(id);
        return true;
      }

      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_LESSONS, "readwrite");
          tx.objectStore(STORE_LESSONS).delete(id);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (err) {
          resolve(false);
        }
      });
    }

    async setSetting(key, value) {
      const db = await this.openDB();
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_SETTINGS, "readwrite");
          tx.objectStore(STORE_SETTINGS).put({ key, value });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (err) {
          resolve(false);
        }
      });
    }

    async getSetting(key) {
      const db = await this.openDB();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_SETTINGS, "readonly");
          const req = tx.objectStore(STORE_SETTINGS).get(key);
          req.onsuccess = () => resolve(req.result ? req.result.value : null);
          req.onerror = () => resolve(null);
        } catch (err) {
          resolve(null);
        }
      });
    }

    async deleteSetting(key) {
      const db = await this.openDB();
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_SETTINGS, "readwrite");
          tx.objectStore(STORE_SETTINGS).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (err) {
          resolve(false);
        }
      });
    }

    loadPrefs() {
      try {
        const raw = localStorage.getItem(PREFS_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        return {};
      }
    }

    savePrefs(prefs) {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      } catch (e) {
        // Ignore storage quota errors
      }
    }

    loadTranslationCache() {
      try {
        const raw = localStorage.getItem(TRANS_CACHE_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        return {};
      }
    }

    saveTranslationCache(cache) {
      try {
        // Keep cache bounded to 500 entries
        const keys = Object.keys(cache);
        if (keys.length > 500) {
          const trimmed = {};
          keys.slice(keys.length - 500).forEach((k) => {
            trimmed[k] = cache[k];
          });
          localStorage.setItem(TRANS_CACHE_KEY, JSON.stringify(trimmed));
        } else {
          localStorage.setItem(TRANS_CACHE_KEY, JSON.stringify(cache));
        }
      } catch (e) {
        // Ignore quota errors
      }
    }
  }

  global.LinguaFloatStorage = new LessonStorage();
})(window);
