/**
 * LinguaFloat Web — Always-on-Top Floating Mini-Window
 * Uses Chrome/Edge Document Picture-in-Picture API (true OS Always-on-Top window)
 * with automatic fallback to a compact chromeless popup window when on file:// or unsupported browsers.
 */
(function (global) {
  const PIP_STYLES = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0b0f17; color: #f3f4f6;
      user-select: none;
    }
    body.light { background: #f8fafc; color: #0f172a; }
    .pip-wrap {
      display: flex; flex-direction: column; height: 100%; padding: 10px 12px; gap: 8px;
    }
    .pip-top {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .pip-title-wrap {
      display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;
    }
    .pip-badge {
      background: #f59e0b; color: #0b0f17; font-weight: 800; font-size: 10px;
      padding: 2px 6px; border-radius: 5px; flex-shrink: 0;
    }
    .pip-title {
      font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      opacity: 0.85;
    }
    .pip-mini-tools { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
    .pip-btn {
      background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14);
      color: inherit; border-radius: 5px; padding: 3px 7px; font-size: 11px; font-weight: 600;
      cursor: pointer;
    }
    body.light .pip-btn { background: #ffffff; border-color: rgba(15,23,42,0.15); }
    .pip-btn.active { border-color: #f59e0b; color: #f59e0b; }
    .pip-body {
      flex: 1; overflow-y: auto; display: flex; flex-direction: column; justify-content: center; gap: 4px;
      padding: 4px 2px;
    }
    .pip-words { font-size: 15.5px; line-height: 1.5; }
    .pip-word { padding: 1px 2px; border-radius: 3px; }
    .pip-word.noun-m { color: #60a5fa; font-weight: 600; }
    .pip-word.noun-f { color: #f87171; font-weight: 600; }
    .pip-word.noun-n { color: #4ade80; font-weight: 600; }
    body.light .pip-word.noun-m { color: #2563eb; }
    body.light .pip-word.noun-f { color: #dc2626; }
    body.light .pip-word.noun-n { color: #16a34a; }
    .pip-word.active { background: #f59e0b; color: #0b0f17 !important; font-weight: 700; }
    .pip-trans { font-size: 12px; opacity: 0.72; font-style: italic; }
    .pip-controls {
      display: flex; align-items: center; gap: 8px; padding-top: 4px;
      border-top: 1px solid rgba(255,255,255,0.08);
    }
    body.light .pip-controls { border-top-color: rgba(15,23,42,0.1); }
    .pip-play {
      width: 28px; height: 28px; border-radius: 50%; border: none;
      background: #f59e0b; color: #0b0f17; font-size: 12px; font-weight: 700; cursor: pointer;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .pip-progress {
      flex: 1; height: 5px; background: rgba(255,255,255,0.14); border-radius: 99px; overflow: hidden;
    }
    body.light .pip-progress { background: rgba(15,23,42,0.14); }
    .pip-progress-fill { height: 100%; width: 0%; background: #f59e0b; transition: width 0.08s linear; }
    .pip-time { font-family: ui-monospace, monospace; font-size: 10.5px; opacity: 0.75; flex-shrink: 0; }
  `;

  class FloatingMiniWindow {
    constructor(app) {
      this.app = app;
      this.win = null;
      this.isAlwaysOnTop = false;
      this.els = null;
    }

    isOpen() {
      return Boolean(this.win && !this.win.closed);
    }

    async toggle() {
      if (this.isOpen()) {
        this.close();
        return { open: false };
      }
      return this.open();
    }

    async open() {
      // 1. Prefer Chrome/Edge Document Picture-in-Picture (true Windows Always-on-Top)
      if ("documentPictureInPicture" in window) {
        try {
          const pipWin = await window.documentPictureInPicture.requestWindow({
            width: 430,
            height: 175
          });
          this.win = pipWin;
          this.isAlwaysOnTop = true;
          this.mountUI(pipWin);
          pipWin.addEventListener("pagehide", () => this.onClosed());
          return { open: true, mode: "pip" };
        } catch (err) {
          console.warn("[Float] Document PiP unavailable, falling back to popup:", err);
        }
      }

      // 2. Fallback: compact chromeless popup window (works even on file://)
      const popup = window.open(
        "",
        "LinguaFloatMini",
        "popup=yes,width=430,height=185,left=40,top=40,resizable=yes"
      );
      if (!popup) {
        return { open: false, blocked: true };
      }
      this.win = popup;
      this.isAlwaysOnTop = false;
      this.mountUI(popup);
      popup.addEventListener("beforeunload", () => this.onClosed());
      return { open: true, mode: "popup" };
    }

    mountUI(targetWin) {
      const doc = targetWin.document;
      doc.title = "LinguaFloat DE — Floating Player";
      doc.head.innerHTML = "";
      const style = doc.createElement("style");
      style.textContent = PIP_STYLES;
      doc.head.appendChild(style);

      doc.body.className = this.app.theme === "light" ? "light" : "";
      doc.body.innerHTML = `
        <div class="pip-wrap">
          <div class="pip-top">
            <div class="pip-title-wrap">
              <span id="pip-seg" class="pip-badge">§ 1</span>
              <span id="pip-title" class="pip-title">LinguaFloat</span>
            </div>
            <div class="pip-mini-tools">
              <button id="pip-speed" class="pip-btn" title="Speed">1.0x</button>
              <button id="pip-loop" class="pip-btn" title="Loop §">🔁</button>
              <button id="pip-en" class="pip-btn" title="Toggle English">EN</button>
            </div>
          </div>
          <div class="pip-body">
            <div id="pip-words" class="pip-words"></div>
            <div id="pip-trans" class="pip-trans" style="display:none;"></div>
          </div>
          <div class="pip-controls">
            <button id="pip-prev" class="pip-btn" title="Previous §">⏮</button>
            <button id="pip-play" class="pip-play" title="Play / Pause">▶</button>
            <button id="pip-replay" class="pip-btn" title="Replay §">↺</button>
            <button id="pip-next" class="pip-btn" title="Next §">⏭</button>
            <div class="pip-progress"><div id="pip-fill" class="pip-progress-fill"></div></div>
            <span id="pip-time" class="pip-time">0:00</span>
          </div>
        </div>
      `;

      this.els = {
        seg: doc.getElementById("pip-seg"),
        title: doc.getElementById("pip-title"),
        speed: doc.getElementById("pip-speed"),
        loop: doc.getElementById("pip-loop"),
        en: doc.getElementById("pip-en"),
        words: doc.getElementById("pip-words"),
        trans: doc.getElementById("pip-trans"),
        prev: doc.getElementById("pip-prev"),
        play: doc.getElementById("pip-play"),
        replay: doc.getElementById("pip-replay"),
        next: doc.getElementById("pip-next"),
        fill: doc.getElementById("pip-fill"),
        time: doc.getElementById("pip-time")
      };

      this.els.play.addEventListener("click", () => this.app.togglePlayPause());
      this.els.prev.addEventListener("click", () => this.app.jumpRelativeSegment(-1));
      this.els.next.addEventListener("click", () => this.app.jumpRelativeSegment(1));
      this.els.replay.addEventListener("click", () => {
        const idx = this.app.activeSegmentIndex >= 0 ? this.app.activeSegmentIndex : 0;
        this.app.clickParagraph(idx);
      });
      this.els.speed.addEventListener("click", () => {
        this.app.cyclePlaybackSpeed();
        this.syncState();
      });
      this.els.loop.addEventListener("click", () => {
        this.app.cycleLoopMode();
        this.syncState();
      });
      this.els.en.addEventListener("click", () => {
        this.app.toggleTranslation();
        this.syncState();
      });

      targetWin.addEventListener("keydown", (e) => {
        if (e.code === "Space") {
          e.preventDefault();
          this.app.togglePlayPause();
        } else if (e.code === "KeyR") {
          e.preventDefault();
          this.app.clickParagraph(this.app.activeSegmentIndex >= 0 ? this.app.activeSegmentIndex : 0);
        } else if (e.code === "ArrowDown" || e.code === "KeyJ") {
          e.preventDefault();
          this.app.jumpRelativeSegment(1);
        } else if (e.code === "ArrowUp" || e.code === "KeyK") {
          e.preventDefault();
          this.app.jumpRelativeSegment(-1);
        }
      });

      this.syncState();
    }

    syncState() {
      if (!this.isOpen() || !this.els) return;
      const doc = this.win.document;
      doc.body.className = this.app.theme === "light" ? "light" : "";

      const segIdx = this.app.activeSegmentIndex >= 0 ? this.app.activeSegmentIndex : 0;
      const seg = this.app.segments[segIdx];

      this.els.seg.textContent = `§ ${segIdx + 1}`;
      this.els.title.textContent = this.app.currentLesson ? this.app.currentLesson.title : "LinguaFloat";
      this.els.play.textContent = this.app.isPlaying ? "⏸" : "▶";
      this.els.speed.textContent = `${this.app.speeds[this.app.speedIndex]}x`;
      this.els.loop.textContent = this.app.btnCycleLoop ? this.app.btnCycleLoop.textContent : "🔁";
      this.els.loop.classList.toggle("active", this.app.loopModes[this.app.loopModeIndex] > 0);
      this.els.en.classList.toggle("active", this.app.translationEnabled);

      this.els.words.innerHTML = "";
      const segWords = this.app.words.filter((w) => w.seg === segIdx);
      if (segWords.length) {
        segWords.forEach((w) => {
          const span = doc.createElement("span");
          span.className = "pip-word";
          if (this.app.gendersEnabled && w.gender) span.classList.add(`noun-${w.gender}`);
          if (w.id === this.app.activeWordIndex) span.classList.add("active");
          span.textContent = w.w;
          this.els.words.appendChild(span);
          this.els.words.appendChild(doc.createTextNode(" "));
        });
      } else if (seg) {
        this.els.words.textContent = seg.text;
      }

      if (this.app.translationEnabled && seg && seg.translation) {
        this.els.trans.style.display = "block";
        this.els.trans.textContent = seg.translation;
      } else {
        this.els.trans.style.display = "none";
      }
    }

    syncProgress(current, total) {
      if (!this.isOpen() || !this.els) return;
      this.els.time.textContent = this.app.formatTime(current);
      if (total > 0) {
        const pct = Math.min(100, Math.max(0, (current / total) * 100));
        this.els.fill.style.width = `${pct}%`;
      }
    }

    close() {
      if (this.win && !this.win.closed) {
        this.win.close();
      }
      this.onClosed();
    }

    onClosed() {
      this.win = null;
      this.els = null;
      this.isAlwaysOnTop = false;
      if (this.app && typeof this.app.onFloatClosed === "function") {
        this.app.onFloatClosed();
      }
    }
  }

  global.LinguaFloatPiP = FloatingMiniWindow;
})(window);
