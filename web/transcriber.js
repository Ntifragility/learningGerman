/**
 * LinguaFloat Web — Dual AI Transcription Engine
 * Supports:
 *   1. Groq Whisper API (whisper-large-v3-turbo) — ~2s cloud speed, Free Tier 8 hrs/day
 *   2. In-Browser Whisper (Transformers.js WASM Web Worker) — 100% local & offline after 1st download
 */
(function (global) {
  const AI_SETTINGS_KEY = "linguafloat_ai_settings_v1";
  const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/audio/transcriptions";
  const GROQ_MODEL = "whisper-large-v3-turbo";

  class TranscriberEngine {
    constructor() {
      this.worker = null;
      this.settings = this.loadSettings();
    }

    loadSettings() {
      const defaults = {
        groqApiKey: "",
        defaultEngine: "auto", // "auto" | "groq" | "local"
        localModel: "Xenova/whisper-base" // or "Xenova/whisper-tiny"
      };
      try {
        const raw = localStorage.getItem(AI_SETTINGS_KEY);
        return raw ? Object.assign(defaults, JSON.parse(raw)) : defaults;
      } catch (e) {
        return defaults;
      }
    }

    saveSettings(partial) {
      this.settings = Object.assign({}, this.settings, partial);
      try {
        localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(this.settings));
      } catch (e) {}
      return this.settings;
    }

    hasGroqKey() {
      return Boolean(this.settings.groqApiKey && this.settings.groqApiKey.trim().length > 8);
    }

    getPreferredEngine() {
      if (this.settings.defaultEngine === "groq") return "groq";
      if (this.settings.defaultEngine === "local") return "local";
      return this.hasGroqKey() ? "groq" : "local";
    }

    async transcribe(file, engineChoice, onProgress) {
      const engine = engineChoice || this.getPreferredEngine();
      if (engine === "groq") {
        return this.transcribeWithGroq(file, onProgress);
      }
      return this.transcribeWithLocalWhisper(file, onProgress);
    }

    // ===== Engine 1: Groq Whisper API (whisper-large-v3-turbo) =====
    async transcribeWithGroq(file, onProgress) {
      const apiKey = (this.settings.groqApiKey || "").trim();
      if (!apiKey) {
        throw new Error("No Groq API key saved. Open ⚙️ AI Settings to paste your free key from console.groq.com.");
      }

      if (onProgress) onProgress(15, "Uploading audio to Groq Whisper (large-v3-turbo)...");

      const form = new FormData();
      form.append("file", file, file.name || "audio.mp3");
      form.append("model", GROQ_MODEL);
      form.append("language", "de");
      form.append("response_format", "verbose_json");
      form.append("timestamp_granularities[]", "word");
      form.append("timestamp_granularities[]", "segment");

      if (onProgress) onProgress(45, "Groq AI transcribing German words...");

      const res = await fetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`
        },
        body: form
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (data && data.error && data.error.message) || `Groq API error (HTTP ${res.status})`;
        throw new Error(msg);
      }

      if (onProgress) onProgress(92, "Building synchronized German transcript...");
      const title = (file.name || "German Audio").replace(/\.[^/.]+$/, "");
      const transcript = this.normalizeGroqResponse(data, title, file.name);
      if (onProgress) onProgress(100, "Done!");
      return transcript;
    }

    normalizeGroqResponse(data, title, audioFilename) {
      const rawSegments = Array.isArray(data.segments) ? data.segments : [];
      const rawWords = Array.isArray(data.words) ? data.words : [];

      const segments = rawSegments
        .map((s, idx) => ({
          id: idx,
          start: Number((s.start || 0).toFixed(2)),
          end: Number((s.end || 0).toFixed(2)),
          text: (s.text || "").trim(),
          translation: "",
          word_ids: []
        }))
        .filter((s) => s.text.length > 0);

      // Re-index segments cleanly after filtering empty ones
      segments.forEach((s, i) => { s.id = i; });

      const words = [];
      if (rawWords.length > 0 && segments.length > 0) {
        rawWords.forEach((w) => {
          const text = (w.word || "").trim();
          if (!text) return;
          const ws = Number((w.start || 0).toFixed(3));
          const we = Number(Math.max(ws + 0.04, w.end || ws + 0.1).toFixed(3));
          const mid = (ws + we) / 2;

          // Find best matching segment by midpoint
          let segIdx = segments.findIndex((s) => mid >= s.start - 0.15 && mid <= s.end + 0.15);
          if (segIdx === -1) {
            // Fallback to nearest segment start
            segIdx = 0;
            let bestDist = Infinity;
            segments.forEach((s, idx) => {
              const d = Math.abs(mid - (s.start + s.end) / 2);
              if (d < bestDist) {
                bestDist = d;
                segIdx = idx;
              }
            });
          }

          const wid = words.length;
          words.push({ id: wid, w: text, s: ws, e: we, seg: segIdx });
          segments[segIdx].word_ids.push(wid);
        });
      } else if (segments.length > 0 && global.LinguaFloatParsers) {
        // Fallback if word timestamps weren't returned
        return global.LinguaFloatParsers.normalizeTranscriptJson(
          { meta: { title, audio_file: audioFilename, duration_sec: data.duration || 0 }, segments, words: [] },
          title
        );
      } else if (data.text) {
        return global.LinguaFloatParsers.parsePlainText(data.text, title);
      }

      const durationSec = Number(
        (data.duration || (segments.length ? segments[segments.length - 1].end : 0)).toFixed(2)
      );

      return {
        meta: {
          title,
          audio_file: audioFilename || "",
          language: data.language || "de",
          duration_sec: durationSec,
          word_count: words.length,
          segment_count: segments.length,
          engine: "groq-whisper-large-v3-turbo"
        },
        segments,
        words
      };
    }

    // ===== Engine 2: In-Browser Whisper (Transformers.js Web Worker) =====
    async decodeAudioTo16kMono(file) {
      const arrayBuffer = await file.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const decodeCtx = new AudioCtx();
      let decoded;
      try {
        decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
      } finally {
        if (decodeCtx.close) decodeCtx.close().catch(() => {});
      }

      const targetRate = 16000;
      const length = Math.ceil(decoded.duration * targetRate);
      const offline = new OfflineAudioContext(1, length, targetRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(0);
      const rendered = await offline.startRendering();
      return {
        pcm: rendered.getChannelData(0),
        duration: decoded.duration
      };
    }

    ensureWorker() {
      if (this.worker) return this.worker;
      this.worker = new Worker("./web/whisper-worker.js", { type: "module" });
      return this.worker;
    }

    async transcribeWithLocalWhisper(file, onProgress) {
      if (location.protocol === "file:") {
        throw new Error(
          "In-Browser Whisper requires HTTPS (like your Render URL) because browsers block module Web Workers on file://."
        );
      }

      if (onProgress) onProgress(5, "Decoding audio to 16 kHz PCM...");
      const { pcm, duration } = await this.decodeAudioTo16kMono(file);

      const worker = this.ensureWorker();
      const jobId = `job_${Date.now()}`;
      const modelId = this.settings.localModel || "Xenova/whisper-base";

      const output = await new Promise((resolve, reject) => {
        const onMessage = (e) => {
          const msg = e.data || {};
          if (msg.type === "progress") {
            if (onProgress) onProgress(msg.pct || 20, msg.message || "Working...");
          } else if (msg.type === "result" && msg.id === jobId) {
            cleanup();
            resolve(msg.output);
          } else if (msg.type === "error" && (!msg.id || msg.id === jobId)) {
            cleanup();
            reject(new Error(msg.message || "Local Whisper failed"));
          }
        };

        const onError = (err) => {
          cleanup();
          reject(new Error(err.message || "Whisper Web Worker error"));
        };

        const cleanup = () => {
          worker.removeEventListener("message", onMessage);
          worker.removeEventListener("error", onError);
        };

        worker.addEventListener("message", onMessage);
        worker.addEventListener("error", onError);

        // Transfer PCM buffer to worker (zero-copy)
        const copy = new Float32Array(pcm);
        worker.postMessage(
          { id: jobId, audio: copy, modelId, language: "german" },
          [copy.buffer]
        );
      });

      const title = (file.name || "German Audio").replace(/\.[^/.]+$/, "");
      return this.normalizeLocalWhisperOutput(output, title, file.name, duration, modelId);
    }

    normalizeLocalWhisperOutput(output, title, audioFilename, durationSec, modelId) {
      const chunks = Array.isArray(output && output.chunks) ? output.chunks : [];
      if (!chunks.length) {
        const rawText = (output && output.text) ? output.text.trim() : "";
        if (!rawText) {
          throw new Error("Whisper did not detect any speech in this audio file.");
        }
        return global.LinguaFloatParsers.parsePlainText(rawText, title);
      }

      // Group word-level chunks into clean German sentence paragraphs
      const segments = [];
      const words = [];
      let currentWords = [];

      const flushSegment = () => {
        if (!currentWords.length) return;
        const segIdx = segments.length;
        const start = currentWords[0].s;
        const end = currentWords[currentWords.length - 1].e;
        const wordIds = [];
        currentWords.forEach((cw) => {
          const wid = words.length;
          words.push({ id: wid, w: cw.w, s: cw.s, e: cw.e, seg: segIdx });
          wordIds.push(wid);
        });
        segments.push({
          id: segIdx,
          start: Number(start.toFixed(2)),
          end: Number(end.toFixed(2)),
          text: currentWords.map((cw) => cw.w).join(" "),
          translation: "",
          word_ids: wordIds
        });
        currentWords = [];
      };

      chunks.forEach((ch) => {
        const wText = (ch.text || "").trim();
        if (!wText) return;
        const ts = Array.isArray(ch.timestamp) ? ch.timestamp : [0, 0];
        const ws = Number((ts[0] != null ? ts[0] : 0).toFixed(3));
        const we = Number((ts[1] != null ? ts[1] : ws + 0.35).toFixed(3));

        // Break paragraph if there's a long pause (>1.4s) before this word
        if (currentWords.length > 0 && ws - currentWords[currentWords.length - 1].e > 1.4) {
          flushSegment();
        }

        currentWords.push({ w: wText, s: ws, e: Math.max(ws + 0.05, we) });

        // Break paragraph on sentence-ending punctuation or length cap
        if (/[.!?]["”']?$/.test(wText) || currentWords.length >= 20) {
          flushSegment();
        }
      });
      flushSegment();

      const finalDuration = Number(
        (durationSec || (segments.length ? segments[segments.length - 1].end : 0)).toFixed(2)
      );

      return {
        meta: {
          title,
          audio_file: audioFilename || "",
          language: "de",
          duration_sec: finalDuration,
          word_count: words.length,
          segment_count: segments.length,
          engine: `local-${modelId}`
        },
        segments,
        words
      };
    }
  }

  global.LinguaFloatTranscriber = new TranscriberEngine();
})(window);
