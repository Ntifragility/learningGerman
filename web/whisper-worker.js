/**
 * LinguaFloat Web — In-Browser Whisper AI Web Worker (Transformers.js)
 * Runs quantized Whisper locally inside Chrome/Edge with permanent browser caching.
 * Loaded as a module worker so zero Vite/bundler step is required.
 */
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0";

env.allowLocalModels = false;
env.useBrowserCache = true;

let currentModelId = null;
let transcriberPromise = null;

async function getTranscriber(modelId) {
  if (transcriberPromise && currentModelId === modelId) {
    return transcriberPromise;
  }

  currentModelId = modelId;
  transcriberPromise = pipeline("automatic-speech-recognition", modelId, {
    dtype: {
      encoder_model: "q8",
      decoder_model_merged: "q8"
    },
    device: "wasm",
    progress_callback: (info) => {
      if (!info) return;
      if (info.status === "progress" && typeof info.progress === "number") {
        self.postMessage({
          type: "progress",
          stage: "download",
          pct: Math.round(info.progress),
          file: info.file || "",
          message: `Downloading model (${Math.round(info.progress)}%) — cached once...`
        });
      } else if (info.status === "initiate") {
        self.postMessage({
          type: "progress",
          stage: "download",
          pct: 5,
          file: info.file || "",
          message: `Loading ${info.file || "model"}...`
        });
      } else if (info.status === "ready") {
        self.postMessage({
          type: "progress",
          stage: "ready",
          pct: 45,
          message: "Whisper model ready! Transcribing German audio..."
        });
      }
    }
  });

  return transcriberPromise;
}

self.addEventListener("message", async (event) => {
  const { id, audio, modelId, language } = event.data || {};
  if (!audio) return;

  try {
    self.postMessage({
      type: "progress",
      id,
      stage: "init",
      pct: 10,
      message: "Preparing local Whisper AI model..."
    });

    const asr = await getTranscriber(modelId || "Xenova/whisper-base");

    self.postMessage({
      type: "progress",
      id,
      stage: "transcribe",
      pct: 55,
      message: "Transcribing German audio locally (CPU)..."
    });

    const output = await asr(audio, {
      language: language || "german",
      task: "transcribe",
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5
    });

    self.postMessage({
      type: "progress",
      id,
      stage: "done",
      pct: 100,
      message: "Transcription complete!"
    });

    self.postMessage({
      type: "result",
      id,
      output
    });
  } catch (err) {
    // Reset cached promise on failure so user can retry cleanly
    transcriberPromise = null;
    currentModelId = null;
    self.postMessage({
      type: "error",
      id,
      message: (err && err.message) ? err.message : String(err)
    });
  }
});
