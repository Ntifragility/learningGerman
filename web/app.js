/**
 * LinguaFloat Web — Pure Static German Learning & Shadowing Engine
 * Zero backend required: runs directly from index.html (file://) or any static host.
 */
(function () {
  const { BUILTIN_LESSONS } = window.LinguaFloatDemos;
  const {
    parseSubtitles,
    parsePlainText,
    normalizeTranscriptJson,
    classifyNounGender
  } = window.LinguaFloatParsers;
  const storage = window.LinguaFloatStorage;

  class LinguaFloatWebApp {
    constructor() {
      // Lesson & Playback State
      this.savedLessons = [];
      this.currentLesson = null;
      this.currentAudioObjectUrl = null;
      this.words = [];
      this.segments = [];
      this.wordDOMElements = [];
      this.parrafoDOMElements = [];

      this.activeWordIndex = -1;
      this.activeSegmentIndex = -1;
      this.activePlayerType = "tts"; // "audio" | "tts"
      this.isPlaying = false;

      // Synthetic clock for TTS / no-audio mode
      this.clockStartPerf = 0;
      this.clockOffsetSec = 0;
      this.clockDurationSec = 16.5;

      // Study Controls State
      this.speeds = [0.5, 0.75, 1.0, 1.25, 1.5];
      this.speedIndex = 2; // 1.0x
      this.autoScrollEnabled = true;
      this.isUserBrowsing = false;
      this.gendersEnabled = true;
      this.translationEnabled = false;
      this.isTranslatingBatch = false;
      this.isTickerMode = false;
      this.fontSizePx = 18;
      this.theme = "dark";

      // Loop & A-B Range State
      this.loopModes = [0, 1, 2, Infinity];
      this.loopModeIndex = 0;
      this.currentSegmentRepeats = 0;
      this.lastLoopSeekTime = 0;
      this.loopRange = null; // { start, end }
      this.rangeAnchor = -1;
      this.rangeFocus = -1;
      this.abSelectionStep = 0;
      this.abPendingStart = -1;
      this.rangeLoopCount = 0;

      // Translation Cache (persisted in localStorage)
      this.translationCache = storage.loadTranslationCache();
      this.pendingRenameLesson = null;
      this.toastTimer = null;

      // PWA Install, Local Folder Bridge, Always-on-Top Floating Window & Dual AI Transcriber
      this.deferredInstallPrompt = null;
      this.localFolder = new window.LinguaFloatLocalFolder(storage, window.LinguaFloatParsers);
      this.floatWindow = new window.LinguaFloatPiP(this);
      this.transcriber = window.LinguaFloatTranscriber;
      this.pendingTranscribeFile = null;
      this.pendingTranscribeFolderItem = null;
      this.isTranscribingAudio = false;

      this.cacheDOM();
      this.loadPreferences();
      this.init();
    }

    cacheDOM() {
      this.appShell = document.getElementById("app-shell");
      this.sidebar = document.getElementById("sidebar");
      this.sidebarBackdrop = document.getElementById("sidebar-backdrop");
      this.btnToggleSidebar = document.getElementById("btn-toggle-sidebar");
      this.btnCloseSidebar = document.getElementById("btn-close-sidebar");

      this.btnInstallPwa = document.getElementById("btn-install-pwa");
      this.btnNewTextLesson = document.getElementById("btn-new-text-lesson");
      this.btnLinkFolder = document.getElementById("btn-link-folder");
      this.btnImportFiles = document.getElementById("btn-import-files");
      this.fileInput = document.getElementById("file-input");
      this.sidebarDropzone = document.getElementById("sidebar-dropzone");
      this.dropOverlay = document.getElementById("drop-overlay");
      this.librarySearch = document.getElementById("library-search");
      this.localFolderSection = document.getElementById("local-folder-section");
      this.folderSectionTitle = document.getElementById("folder-section-title");
      this.folderCount = document.getElementById("folder-count");
      this.btnRefreshFolder = document.getElementById("btn-refresh-folder");
      this.btnUnlinkFolder = document.getElementById("btn-unlink-folder");
      this.btnReconnectFolder = document.getElementById("btn-reconnect-folder");
      this.folderLessonsList = document.getElementById("folder-lessons-list");
      this.savedLessonsList = document.getElementById("saved-lessons-list");
      this.builtinLessonsList = document.getElementById("builtin-lessons-list");
      this.savedCount = document.getElementById("saved-count");
      this.builtinCount = document.getElementById("builtin-count");

      this.headerTitle = document.getElementById("header-title");
      this.playerModeBadge = document.getElementById("player-mode-badge");
      this.lessonStats = document.getElementById("lesson-stats");

      this.btnCycleSpeed = document.getElementById("btn-cycle-speed");
      this.btnCycleLoop = document.getElementById("btn-cycle-loop");
      this.btnAbLoop = document.getElementById("btn-ab-loop");
      this.btnToggleGender = document.getElementById("btn-toggle-gender");
      this.btnToggleTranslation = document.getElementById("btn-toggle-translation");
      this.btnToggleScroll = document.getElementById("btn-toggle-scroll");
      this.btnFontDec = document.getElementById("btn-font-dec");
      this.btnFontInc = document.getElementById("btn-font-inc");
      this.btnToggleTheme = document.getElementById("btn-toggle-theme");
      this.btnAiSettings = document.getElementById("btn-ai-settings");
      this.btnFloatPip = document.getElementById("btn-float-pip");
      this.btnToggleTicker = document.getElementById("btn-toggle-ticker");
      this.btnShortcutsHelp = document.getElementById("btn-shortcuts-help");

      this.tickerBar = document.getElementById("ticker-bar");
      this.btnTickerPlay = document.getElementById("btn-ticker-play");
      this.btnTickerExpand = document.getElementById("btn-ticker-expand");
      this.tickerSegBadge = document.getElementById("ticker-seg-badge");
      this.tickerWordsMount = document.getElementById("ticker-words-mount");

      this.transcriptContainer = document.getElementById("transcript-container");
      this.audio = document.getElementById("audio-engine");

      this.btnPrevSeg = document.getElementById("btn-prev-seg");
      this.btnPlayPause = document.getElementById("btn-play-pause");
      this.btnReplaySeg = document.getElementById("btn-replay-seg");
      this.btnNextSeg = document.getElementById("btn-next-seg");
      this.timeDisplay = document.getElementById("time-display");
      this.rangeBadge = document.getElementById("range-badge");
      this.statusHint = document.getElementById("status-hint");
      this.progressContainer = document.getElementById("progress-container");
      this.progressFill = document.getElementById("progress-fill");

      // Popover
      this.expressionPopover = document.getElementById("expression-popover");
      this.popoverDeText = document.getElementById("popover-de-text");
      this.popoverEnText = document.getElementById("popover-en-text");
      this.btnPopoverSpeak = document.getElementById("btn-popover-speak");
      this.btnClosePopover = document.getElementById("btn-close-popover");

      // New Text Lesson Modal
      this.textLessonModal = document.getElementById("text-lesson-modal");
      this.newLessonTitle = document.getElementById("new-lesson-title");
      this.newLessonText = document.getElementById("new-lesson-text");
      this.newLessonAudio = document.getElementById("new-lesson-audio");
      this.textLessonError = document.getElementById("text-lesson-error");
      this.btnCloseTextModal = document.getElementById("btn-close-text-modal");
      this.btnCancelTextModal = document.getElementById("btn-cancel-text-modal");
      this.btnSaveTextLesson = document.getElementById("btn-save-text-lesson");

      // Rename Modal
      this.renameModal = document.getElementById("rename-modal");
      this.renameInput = document.getElementById("rename-input");
      this.renameError = document.getElementById("rename-error");
      this.btnCloseRename = document.getElementById("btn-close-rename");
      this.btnCancelRename = document.getElementById("btn-cancel-rename");
      this.btnConfirmRename = document.getElementById("btn-confirm-rename");

      // Shortcuts Modal
      this.shortcutsModal = document.getElementById("shortcuts-modal");
      this.btnCloseShortcuts = document.getElementById("btn-close-shortcuts");
      this.btnOkShortcuts = document.getElementById("btn-ok-shortcuts");

      // AI Settings Modal
      this.aiSettingsModal = document.getElementById("ai-settings-modal");
      this.groqApiKeyInput = document.getElementById("groq-api-key-input");
      this.defaultAiEngine = document.getElementById("default-ai-engine");
      this.localWhisperModel = document.getElementById("local-whisper-model");
      this.btnCloseAiSettings = document.getElementById("btn-close-ai-settings");
      this.btnCancelAiSettings = document.getElementById("btn-cancel-ai-settings");
      this.btnSaveAiSettings = document.getElementById("btn-save-ai-settings");

      // Transcribe Raw Audio Modal
      this.transcribeModal = document.getElementById("transcribe-modal");
      this.transcribeFilename = document.getElementById("transcribe-filename");
      this.transcribeFilesize = document.getElementById("transcribe-filesize");
      this.transcribePicker = document.getElementById("transcribe-picker");
      this.btnRunGroq = document.getElementById("btn-run-groq");
      this.groqCardSub = document.getElementById("groq-card-sub");
      this.btnRunLocal = document.getElementById("btn-run-local");
      this.btnOpenAiFromTranscribe = document.getElementById("btn-open-ai-from-transcribe");
      this.btnPasteTextInstead = document.getElementById("btn-paste-text-instead");
      this.transcribeProgressBox = document.getElementById("transcribe-progress-box");
      this.transcribeStatusText = document.getElementById("transcribe-status-text");
      this.transcribePctText = document.getElementById("transcribe-pct-text");
      this.transcribeProgressFill = document.getElementById("transcribe-progress-fill");
      this.transcribeError = document.getElementById("transcribe-error");
      this.btnCloseTranscribe = document.getElementById("btn-close-transcribe");
      this.btnCancelTranscribe = document.getElementById("btn-cancel-transcribe");

      // In-App Confirm Modal
      this.confirmModal = document.getElementById("confirm-modal");
      this.confirmModalTitle = document.getElementById("confirm-modal-title");
      this.confirmModalMessage = document.getElementById("confirm-modal-message");
      this.btnCloseConfirm = document.getElementById("btn-close-confirm");
      this.btnCancelConfirm = document.getElementById("btn-cancel-confirm");
      this.btnOkConfirm = document.getElementById("btn-ok-confirm");
      this.pendingConfirmResolve = null;

      this.toastEl = document.getElementById("toast");
    }

    loadPreferences() {
      const prefs = storage.loadPrefs();
      if (prefs.theme === "light" || prefs.theme === "dark") {
        this.theme = prefs.theme;
      }
      if (typeof prefs.fontSizePx === "number") {
        this.fontSizePx = Math.max(13, Math.min(28, prefs.fontSizePx));
      }
      if (typeof prefs.gendersEnabled === "boolean") {
        this.gendersEnabled = prefs.gendersEnabled;
      }
      if (typeof prefs.translationEnabled === "boolean") {
        this.translationEnabled = prefs.translationEnabled;
      }
      if (typeof prefs.speedIndex === "number" && this.speeds[prefs.speedIndex]) {
        this.speedIndex = prefs.speedIndex;
      }

      this.applyTheme();
      this.applyFontSize();
      this.btnCycleSpeed.textContent = `${this.speeds[this.speedIndex]}x`;
      this.btnToggleGender.classList.toggle("active", this.gendersEnabled);
      this.btnToggleTranslation.classList.toggle("active", this.translationEnabled);
      this.transcriptContainer.classList.toggle("genders-enabled", this.gendersEnabled);
    }

    savePreferences() {
      storage.savePrefs({
        theme: this.theme,
        fontSizePx: this.fontSizePx,
        gendersEnabled: this.gendersEnabled,
        translationEnabled: this.translationEnabled,
        speedIndex: this.speedIndex
      });
    }

    async init() {
      this.bindEvents();
      this.registerPWA();
      await this.restoreLocalFolder();
      await this.refreshLibrary();
      // Load most recent saved lesson, or first built-in starter lesson
      const initial = this.savedLessons[0] || BUILTIN_LESSONS[0];
      if (initial) {
        this.loadLesson(initial);
      }
      this.startSyncLoop();
    }

    registerPWA() {
      // Register Service Worker only on secure origins (https:// or localhost) so file:// never logs errors
      const isSecureContextForSW =
        location.protocol === "https:" ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1";

      if (isSecureContextForSW && "serviceWorker" in navigator) {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
          console.warn("[PWA] Service Worker registration skipped:", err);
        });
      }

      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        this.deferredInstallPrompt = e;
        if (this.btnInstallPwa) {
          this.btnInstallPwa.hidden = false;
        }
      });

      window.addEventListener("appinstalled", () => {
        this.deferredInstallPrompt = null;
        if (this.btnInstallPwa) this.btnInstallPwa.hidden = true;
        this.showToast("LinguaFloat installed! You can now pin it to your Taskbar.");
      });
    }

    async triggerPwaInstall() {
      if (!this.deferredInstallPrompt) return;
      this.deferredInstallPrompt.prompt();
      const choice = await this.deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === "accepted") {
        this.btnInstallPwa.hidden = true;
      }
      this.deferredInstallPrompt = null;
    }

    async restoreLocalFolder() {
      const state = await this.localFolder.restoreSavedHandle();
      if (state.linked) {
        this.renderLocalFolderSection();
      }
    }

    async handleLinkFolder() {
      if (!this.localFolder.isSupported()) {
        this.showToast("Direct folder linking requires Chrome or Edge on desktop.");
        return;
      }
      try {
        const res = await this.localFolder.pickFolder();
        this.renderLocalFolderSection();
        this.showToast(`Linked "${res.name}" (${res.count} items found)`);
      } catch (err) {
        if (err && err.name !== "AbortError") {
          this.showToast(`Folder error: ${err.message}`);
        }
      }
    }

    async handleReconnectFolder() {
      try {
        const ok = await this.localFolder.reconnectSavedFolder();
        this.renderLocalFolderSection();
        if (ok) this.showToast(`Reconnected "${this.localFolder.dirHandle.name}"`);
      } catch (err) {
        this.showToast("Could not reconnect folder.");
      }
    }

    async handleRefreshFolder() {
      if (!this.localFolder.dirHandle) return;
      if (this.localFolder.needsPermission) {
        await this.handleReconnectFolder();
        return;
      }
      await this.localFolder.scanFolder();
      this.renderLocalFolderSection();
      this.showToast(`Rescanned "${this.localFolder.dirHandle.name}"`);
    }

    async handleUnlinkFolder() {
      await this.localFolder.unlinkFolder();
      this.renderLocalFolderSection();
      this.showToast("Local folder unlinked");
    }

    renderLocalFolderSection() {
      if (!this.localFolder.dirHandle) {
        this.localFolderSection.hidden = true;
        return;
      }
      this.localFolderSection.hidden = false;
      this.folderSectionTitle.textContent = `📁 ${this.localFolder.dirHandle.name}`;
      this.btnReconnectFolder.hidden = !this.localFolder.needsPermission;

      const query = (this.librarySearch.value || "").trim().toLowerCase();
      const items = this.localFolder.folderLessons.filter((item) =>
        item.title.toLowerCase().includes(query)
      );
      this.folderCount.textContent = String(items.length);
      this.folderLessonsList.innerHTML = "";

      if (this.localFolder.needsPermission) {
        this.folderLessonsList.innerHTML =
          '<div class="empty-hint">Click above to grant read access to your local folder.</div>';
        return;
      }

      if (!items.length) {
        this.folderLessonsList.innerHTML =
          '<div class="empty-hint">No .mp3/.m4a or .json/.srt/.vtt files found in this folder.</div>';
        return;
      }

      items.forEach((item) => {
        const card = document.createElement("div");
        card.className = "lesson-card";
        if (this.currentLesson && this.currentLesson.id === item.id) {
          card.classList.add("active");
        }

        const info = document.createElement("div");
        info.className = "lesson-card-info";

        const title = document.createElement("div");
        title.className = "lesson-card-title";
        title.textContent = item.title;

        const meta = document.createElement("div");
        meta.className = "lesson-card-meta";
        const badges = [];
        if (item.hasAudio) badges.push("🎧 Disk Audio");
        if (item.hasTranscript) badges.push("📄 Transcript");
        meta.textContent = badges.join(" · ");

        info.appendChild(title);
        info.appendChild(meta);
        card.appendChild(info);

        card.addEventListener("click", async () => {
          try {
            if (item.hasAudio && !item.hasTranscript && item.audioEntry) {
              const audioFile = await item.audioEntry.handle.getFile();
              this.closeMobileSidebar();
              this.openTranscribeModal(audioFile, item);
              return;
            }
            const lesson = await this.localFolder.loadFolderLesson(item);
            this.loadLesson(lesson);
            this.renderLocalFolderSection();
            this.closeMobileSidebar();
          } catch (err) {
            this.showToast(`Could not open "${item.title}": ${err.message}`);
          }
        });

        this.folderLessonsList.appendChild(card);
      });
    }

    async toggleFloatWindow() {
      const res = await this.floatWindow.toggle();
      this.btnFloatPip.classList.toggle("active", Boolean(res && res.open));
      if (res && res.open) {
        if (res.mode === "pip") {
          this.showToast("Floating Always-on-Top window active!");
        } else {
          this.showToast("Pop-out mini-player opened!");
        }
      } else if (res && res.blocked) {
        this.showToast("Popup blocked — switching to Compact Ticker Mode");
        if (!this.isTickerMode) this.toggleTickerMode();
      }
    }

    onFloatClosed() {
      if (this.btnFloatPip) {
        this.btnFloatPip.classList.remove("active");
      }
    }

    bindEvents() {
      // Sidebar toggle
      this.btnToggleSidebar.addEventListener("click", () => this.toggleSidebar());
      this.btnCloseSidebar.addEventListener("click", () => this.closeMobileSidebar());
      this.sidebarBackdrop.addEventListener("click", () => this.closeMobileSidebar());

      // PWA Install & Local Folder
      if (this.btnInstallPwa) {
        this.btnInstallPwa.addEventListener("click", () => this.triggerPwaInstall());
      }
      if (this.btnLinkFolder) {
        this.btnLinkFolder.addEventListener("click", () => this.handleLinkFolder());
      }
      if (this.btnReconnectFolder) {
        this.btnReconnectFolder.addEventListener("click", () => this.handleReconnectFolder());
      }
      if (this.btnRefreshFolder) {
        this.btnRefreshFolder.addEventListener("click", () => this.handleRefreshFolder());
      }
      if (this.btnUnlinkFolder) {
        this.btnUnlinkFolder.addEventListener("click", () => this.handleUnlinkFolder());
      }

      // Import & Drag-and-Drop
      this.btnImportFiles.addEventListener("click", () => this.fileInput.click());
      this.sidebarDropzone.addEventListener("click", () => this.fileInput.click());
      this.fileInput.addEventListener("change", (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length) this.handleImportedFiles(files);
      });

      this.bindDragAndDrop();

      // Search
      this.librarySearch.addEventListener("input", () => {
        this.renderLibraryLists();
        this.renderLocalFolderSection();
      });

      // Header title click to rename custom lesson
      this.headerTitle.addEventListener("click", () => {
        if (this.currentLesson && !this.currentLesson.isBuiltin) {
          this.openRenameModal(this.currentLesson);
        }
      });

      // Toolbar Controls
      this.btnCycleSpeed.addEventListener("click", () => this.cyclePlaybackSpeed());
      this.btnCycleLoop.addEventListener("click", () => this.cycleLoopMode());
      this.btnAbLoop.addEventListener("click", () => this.toggleAbMode());
      this.btnToggleGender.addEventListener("click", () => this.toggleGenderHighlighting());
      this.btnToggleTranslation.addEventListener("click", () => this.toggleTranslation());
      this.btnToggleScroll.addEventListener("click", () => this.handleScrollButtonClick());
      this.btnFontDec.addEventListener("click", () => this.adjustFontSize(-2));
      this.btnFontInc.addEventListener("click", () => this.adjustFontSize(2));
      this.btnToggleTheme.addEventListener("click", () => this.toggleTheme());
      if (this.btnAiSettings) {
        this.btnAiSettings.addEventListener("click", () => this.openAiSettingsModal());
      }
      if (this.btnFloatPip) {
        this.btnFloatPip.addEventListener("click", () => this.toggleFloatWindow());
      }
      this.btnToggleTicker.addEventListener("click", () => this.toggleTickerMode());
      this.btnTickerExpand.addEventListener("click", () => this.toggleTickerMode());
      this.btnTickerPlay.addEventListener("click", () => this.togglePlayPause());

      // Player Dock Controls
      this.btnPlayPause.addEventListener("click", () => this.togglePlayPause());
      this.btnPrevSeg.addEventListener("click", () => this.jumpRelativeSegment(-1));
      this.btnNextSeg.addEventListener("click", () => this.jumpRelativeSegment(1));
      this.btnReplaySeg.addEventListener("click", () => {
        const idx = this.activeSegmentIndex >= 0 ? this.activeSegmentIndex : 0;
        this.clickParagraph(idx);
      });
      this.progressContainer.addEventListener("click", (e) => this.handleProgressClick(e));
      this.rangeBadge.addEventListener("click", () => this.clearLoopRange());
      this.statusHint.addEventListener("click", () => {
        if (this.isUserBrowsing && this.activeSegmentIndex !== -1) {
          this.isUserBrowsing = false;
          this.updateScrollButtonState();
          this.scrollToSegment(this.activeSegmentIndex, true);
          this.statusHint.textContent = `§ ${this.activeSegmentIndex + 1} playing`;
        }
      });

      // Manual browsing detection
      this.transcriptContainer.addEventListener("wheel", (e) => {
        if (Math.abs(e.deltaY) > 2) this.onUserInitiatedScroll();
      }, { passive: true });
      this.transcriptContainer.addEventListener("touchmove", () => this.onUserInitiatedScroll(), { passive: true });

      // Text Selection -> Translate Popover
      this.transcriptContainer.addEventListener("mouseup", () => this.handleTextSelection());
      this.btnClosePopover.addEventListener("click", () => this.hideExpressionPopover());
      this.btnPopoverSpeak.addEventListener("click", () => {
        const text = this.popoverDeText.textContent.trim();
        if (text) this.speakGermanPhrase(text);
      });
      document.addEventListener("mousedown", (e) => {
        if (!this.expressionPopover.hidden && !this.expressionPopover.contains(e.target)) {
          this.hideExpressionPopover();
        }
      });

      // New Text Lesson Modal
      this.btnNewTextLesson.addEventListener("click", () => this.openTextLessonModal());
      this.btnCloseTextModal.addEventListener("click", () => this.closeTextLessonModal());
      this.btnCancelTextModal.addEventListener("click", () => this.closeTextLessonModal());
      this.btnSaveTextLesson.addEventListener("click", () => this.createTextLesson());

      // Rename Modal
      this.btnCloseRename.addEventListener("click", () => this.closeRenameModal());
      this.btnCancelRename.addEventListener("click", () => this.closeRenameModal());
      this.btnConfirmRename.addEventListener("click", () => this.confirmRenameLesson());
      this.renameInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") this.confirmRenameLesson();
        if (e.key === "Escape") this.closeRenameModal();
      });

      // Shortcuts Modal
      this.btnShortcutsHelp.addEventListener("click", () => {
        this.shortcutsModal.hidden = false;
      });
      this.btnCloseShortcuts.addEventListener("click", () => {
        this.shortcutsModal.hidden = true;
      });
      this.btnOkShortcuts.addEventListener("click", () => {
        this.shortcutsModal.hidden = true;
      });

      // AI Settings Modal
      this.btnCloseAiSettings.addEventListener("click", () => { this.aiSettingsModal.hidden = true; });
      this.btnCancelAiSettings.addEventListener("click", () => { this.aiSettingsModal.hidden = true; });
      this.btnSaveAiSettings.addEventListener("click", () => this.saveAiSettings());

      // Transcribe Raw Audio Modal
      this.btnCloseTranscribe.addEventListener("click", () => this.closeTranscribeModal());
      this.btnCancelTranscribe.addEventListener("click", () => this.closeTranscribeModal());
      this.btnRunGroq.addEventListener("click", () => this.runAudioTranscription("groq"));
      this.btnRunLocal.addEventListener("click", () => this.runAudioTranscription("local"));
      this.btnOpenAiFromTranscribe.addEventListener("click", () => this.openAiSettingsModal());
      this.btnPasteTextInstead.addEventListener("click", () => {
        const file = this.pendingTranscribeFile;
        this.closeTranscribeModal();
        this.openTextLessonModal(file ? file.name.replace(/\.[^/.]+$/, "") : "");
      });

      // In-App Confirm Modal
      this.btnCloseConfirm.addEventListener("click", () => this.resolveConfirmModal(false));
      this.btnCancelConfirm.addEventListener("click", () => this.resolveConfirmModal(false));
      this.btnOkConfirm.addEventListener("click", () => this.resolveConfirmModal(true));

      // Audio Events
      this.audio.addEventListener("play", () => {
        this.isPlaying = true;
        this.updatePlayButtons();
      });
      this.audio.addEventListener("pause", () => {
        this.isPlaying = false;
        this.updatePlayButtons();
      });
      this.audio.addEventListener("ended", () => {
        this.isPlaying = false;
        this.updatePlayButtons();
      });
      this.audio.addEventListener("timeupdate", () => this.onSyncTick());

      // Global Hotkeys
      window.addEventListener("keydown", (e) => this.handleGlobalKeyDown(e));
    }

    bindDragAndDrop() {
      let dragDepth = 0;

      window.addEventListener("dragenter", (e) => {
        e.preventDefault();
        dragDepth++;
        this.dropOverlay.hidden = false;
      });

      window.addEventListener("dragover", (e) => {
        e.preventDefault();
      });

      window.addEventListener("dragleave", (e) => {
        e.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) {
          this.dropOverlay.hidden = true;
        }
      });

      window.addEventListener("drop", (e) => {
        e.preventDefault();
        dragDepth = 0;
        this.dropOverlay.hidden = true;
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length) {
          this.handleImportedFiles(files);
        }
      });
    }

    // ===== Sidebar & Theme =====
    toggleSidebar() {
      if (window.innerWidth <= 900) {
        const isOpen = this.appShell.classList.toggle("mobile-sidebar-open");
        this.sidebarBackdrop.hidden = !isOpen;
      } else {
        this.appShell.classList.toggle("sidebar-collapsed");
      }
    }

    closeMobileSidebar() {
      this.appShell.classList.remove("mobile-sidebar-open");
      this.sidebarBackdrop.hidden = true;
    }

    toggleTheme() {
      this.theme = this.theme === "dark" ? "light" : "dark";
      this.applyTheme();
      this.savePreferences();
    }

    applyTheme() {
      document.documentElement.setAttribute("data-theme", this.theme);
      this.btnToggleTheme.textContent = this.theme === "dark" ? "☀️" : "🌙";
      this.btnToggleTheme.title = this.theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme";
      if (this.floatWindow) this.floatWindow.syncState();
    }

    adjustFontSize(delta) {
      this.fontSizePx = Math.max(13, Math.min(28, this.fontSizePx + delta));
      this.applyFontSize();
      this.savePreferences();
      this.showToast(`Text size: ${this.fontSizePx}px`);
    }

    applyFontSize() {
      document.documentElement.style.setProperty("--reader-font-size", `${this.fontSizePx}px`);
    }

    showToast(msg) {
      if (!this.toastEl) return;
      this.toastEl.textContent = msg;
      this.toastEl.hidden = false;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.toastEl.hidden = true;
      }, 2600);
    }

    // ===== Library Management (IndexedDB + Built-in) =====
    async refreshLibrary() {
      this.savedLessons = await storage.listLessons();
      this.renderLibraryLists();
    }

    renderLibraryLists() {
      const query = (this.librarySearch.value || "").trim().toLowerCase();

      const filteredSaved = this.savedLessons.filter((l) =>
        (l.title || "").toLowerCase().includes(query)
      );
      const filteredBuiltin = BUILTIN_LESSONS.filter((l) =>
        (l.title || "").toLowerCase().includes(query) ||
        (l.description || "").toLowerCase().includes(query)
      );

      this.savedCount.textContent = String(filteredSaved.length);
      this.builtinCount.textContent = String(filteredBuiltin.length);

      this.savedLessonsList.innerHTML = "";
      if (!filteredSaved.length) {
        this.savedLessonsList.innerHTML = query
          ? '<div class="empty-hint">No matching saved lessons.</div>'
          : '<div class="empty-hint">Import files or create a text lesson — saved locally in your browser.</div>';
      } else {
        filteredSaved.forEach((lesson) => {
          this.savedLessonsList.appendChild(this.buildLessonCard(lesson));
        });
      }

      this.builtinLessonsList.innerHTML = "";
      filteredBuiltin.forEach((lesson) => {
        this.builtinLessonsList.appendChild(this.buildLessonCard(lesson));
      });
    }

    buildLessonCard(lesson) {
      const card = document.createElement("div");
      card.className = "lesson-card";
      if (this.currentLesson && this.currentLesson.id === lesson.id) {
        card.classList.add("active");
      }

      const info = document.createElement("div");
      info.className = "lesson-card-info";

      const title = document.createElement("div");
      title.className = "lesson-card-title";
      title.textContent = lesson.title;

      const meta = document.createElement("div");
      meta.className = "lesson-card-meta";
      const dur = this.formatTime(lesson.transcript && lesson.transcript.meta ? lesson.transcript.meta.duration_sec : 0);
      const wordsCount = lesson.transcript && lesson.transcript.meta ? lesson.transcript.meta.word_count : 0;
      const modeIcon = lesson.hasAudio || lesson.audioBlob ? "🎧" : "🔊";
      meta.textContent = `${modeIcon} ${dur} · ${wordsCount} words`;

      info.appendChild(title);
      info.appendChild(meta);
      card.appendChild(info);

      if (!lesson.isBuiltin) {
        const actions = document.createElement("div");
        actions.className = "lesson-card-actions";

        const btnRename = document.createElement("button");
        btnRename.className = "mini-action-btn";
        btnRename.title = "Rename lesson";
        btnRename.textContent = "✏️";
        btnRename.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openRenameModal(lesson);
        });

        const btnExport = document.createElement("button");
        btnExport.className = "mini-action-btn";
        btnExport.title = "Export transcript JSON";
        btnExport.textContent = "⬇️";
        btnExport.addEventListener("click", (e) => {
          e.stopPropagation();
          this.exportLessonJson(lesson);
        });

        const btnDelete = document.createElement("button");
        btnDelete.className = "mini-action-btn";
        btnDelete.title = "Delete lesson";
        btnDelete.textContent = "🗑️";
        btnDelete.addEventListener("click", (e) => {
          e.stopPropagation();
          this.deleteSavedLesson(lesson);
        });

        actions.appendChild(btnRename);
        actions.appendChild(btnExport);
        actions.appendChild(btnDelete);
        card.appendChild(actions);
      }

      card.addEventListener("click", () => {
        this.loadLesson(lesson);
        this.closeMobileSidebar();
      });

      return card;
    }

    async handleImportedFiles(files) {
      const audioFile = files.find(
        (f) => f.type.startsWith("audio/") || /\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i.test(f.name)
      );
      const jsonFile = files.find((f) => /\.json$/i.test(f.name));
      const subFile = files.find((f) => /\.(srt|vtt)$/i.test(f.name));
      const txtFile = files.find((f) => /\.txt$/i.test(f.name));

      try {
        let transcript = null;
        let baseTitle = "";

        if (jsonFile) {
          const raw = await jsonFile.text();
          baseTitle = jsonFile.name.replace(/_transcript\.json$/i, "").replace(/\.json$/i, "");
          transcript = normalizeTranscriptJson(JSON.parse(raw), baseTitle);
        } else if (subFile) {
          const raw = await subFile.text();
          baseTitle = subFile.name.replace(/\.(srt|vtt)$/i, "");
          transcript = parseSubtitles(raw, baseTitle);
        } else if (txtFile) {
          const raw = await txtFile.text();
          baseTitle = txtFile.name.replace(/\.txt$/i, "");
          transcript = parsePlainText(raw, baseTitle);
        } else if (audioFile && this.currentLesson && !this.currentLesson.isBuiltin) {
          // Attach audio directly to the currently open custom lesson!
          const updated = Object.assign({}, this.currentLesson, {
            hasAudio: true,
            audioName: audioFile.name,
            audioBlob: audioFile
          });
          await storage.saveLesson(updated);
          await this.refreshLibrary();
          this.loadLesson(updated);
          this.showToast(`Attached audio "${audioFile.name}" to lesson`);
          return;
        } else if (audioFile) {
          // Audio-only: open Dual-AI Transcribe Modal (Groq Whisper or In-Browser Whisper)!
          this.openTranscribeModal(audioFile);
          return;
        }

        if (!transcript || !transcript.segments.length) {
          this.showToast("Could not find any segments in the imported file.");
          return;
        }

        const title = (transcript.meta && transcript.meta.title) || baseTitle || (audioFile ? audioFile.name : "Imported Lesson");
        const saved = await storage.saveLesson({
          title,
          hasAudio: Boolean(audioFile),
          audioName: audioFile ? audioFile.name : null,
          audioBlob: audioFile || null,
          transcript
        });

        await this.refreshLibrary();
        this.loadLesson(saved);
        this.showToast(`Saved "${title}" to browser library`);
      } catch (err) {
        console.error(err);
        this.showToast(`Import error: ${err.message || "Invalid file"}`);
      }
    }

    openAiSettingsModal() {
      const s = this.transcriber.settings;
      this.groqApiKeyInput.value = s.groqApiKey || "";
      this.defaultAiEngine.value = s.defaultEngine || "auto";
      this.localWhisperModel.value = s.localModel || "Xenova/whisper-base";
      this.aiSettingsModal.hidden = false;
    }

    saveAiSettings() {
      this.transcriber.saveSettings({
        groqApiKey: this.groqApiKeyInput.value.trim(),
        defaultEngine: this.defaultAiEngine.value,
        localModel: this.localWhisperModel.value
      });
      this.aiSettingsModal.hidden = true;
      if (!this.transcribeModal.hidden) {
        this.updateTranscribeModalCards();
      }
      this.showToast("AI transcription settings saved locally");
    }

    openTranscribeModal(audioFile, folderItem = null) {
      this.pendingTranscribeFile = audioFile;
      this.pendingTranscribeFolderItem = folderItem;
      this.transcribeFilename.textContent = audioFile.name;
      const mb = (audioFile.size / (1024 * 1024)).toFixed(1);
      const hasLinkedFolder = Boolean(this.localFolder && this.localFolder.dirHandle);
      const stemName = (folderItem ? folderItem.title : audioFile.name.replace(/\.[^/.]+$/, ""));
      const destHint = hasLinkedFolder
        ? `Will save ${stemName}_transcript.json directly into "${this.localFolder.dirHandle.name}"`
        : "No folder linked — will save in browser library (or link a folder first)";
      this.transcribeFilesize.textContent = `${mb} MB · ${destHint}`;
      this.transcribePicker.hidden = false;
      this.transcribeProgressBox.hidden = true;
      this.transcribeError.hidden = true;
      this.updateTranscribeModalCards();
      this.transcribeModal.hidden = false;
    }

    updateTranscribeModalCards() {
      if (this.transcriber.hasGroqKey()) {
        this.groqCardSub.textContent = "Key saved ✓ · ~2 sec · Word-level German accuracy (Free Tier)";
      } else {
        this.groqCardSub.textContent = "Paste your free key from console.groq.com in ⚙️ Settings";
      }
    }

    closeTranscribeModal() {
      if (this.isTranscribingAudio) return;
      this.transcribeModal.hidden = true;
      this.pendingTranscribeFile = null;
      this.pendingTranscribeFolderItem = null;
    }

    async runAudioTranscription(engine) {
      if (!this.pendingTranscribeFile || this.isTranscribingAudio) return;

      if (engine === "groq" && !this.transcriber.hasGroqKey()) {
        this.transcribeError.textContent = "Please paste your free Groq API key in ⚙️ AI Settings first (or click In-Browser Whisper for zero-key offline transcription).";
        this.transcribeError.hidden = false;
        return;
      }

      const audioFile = this.pendingTranscribeFile;
      const folderItem = this.pendingTranscribeFolderItem;
      const hasLinkedFolder = Boolean(this.localFolder && this.localFolder.dirHandle);

      // IMPORTANT: Request Chrome/Edge readwrite permission NOW inside the user click gesture
      // (before awaiting network/AI transcription, which would expire user activation!)
      let canWriteToFolder = false;
      if (hasLinkedFolder) {
        canWriteToFolder = await this.localFolder.ensureWritePermission();
      }

      this.isTranscribingAudio = true;
      this.transcribeError.hidden = true;
      this.transcribePicker.hidden = true;
      this.transcribeProgressBox.hidden = false;
      this.btnCancelTranscribe.disabled = true;
      this.btnCloseTranscribe.disabled = true;

      const updateProgress = (pct, msg) => {
        const clamped = Math.min(100, Math.max(0, Math.round(pct)));
        this.transcribeProgressFill.style.width = `${clamped}%`;
        this.transcribePctText.textContent = `${clamped}%`;
        if (msg) this.transcribeStatusText.textContent = msg;
      };

      updateProgress(5, engine === "groq" ? "Connecting to Groq Whisper..." : "Starting local Whisper AI...");

      try {
        const transcript = await this.transcriber.transcribe(audioFile, engine, updateProgress);
        const title = (transcript.meta && transcript.meta.title) || audioFile.name.replace(/\.[^/.]+$/, "");
        const targetStem = folderItem ? folderItem.title : title;

        let loadedLesson = null;
        let savedMessage = `Transcribed "${title}"!`;

        // If a Linked Local Folder is connected & writable, write <name>_transcript.json directly to disk!
        if (hasLinkedFolder && canWriteToFolder) {
          try {
            updateProgress(97, `Saving ${targetStem}_transcript.json to "${this.localFolder.dirHandle.name}"...`);
            const { filename, item } = await this.localFolder.saveTranscriptToFolder(
              targetStem,
              transcript,
              folderItem ? null : audioFile
            );
            if (item) {
              loadedLesson = await this.localFolder.loadFolderLesson(item);
            }
            savedMessage = `Saved ${filename} directly into "${this.localFolder.dirHandle.name}"!`;
          } catch (writeErr) {
            console.warn("[LocalFolder] Could not write JSON to folder, falling back to browser storage:", writeErr);
          }
        }

        if (!loadedLesson) {
          loadedLesson = await storage.saveLesson({
            title,
            hasAudio: true,
            audioName: audioFile.name,
            audioBlob: audioFile,
            transcript
          });
          savedMessage = hasLinkedFolder
            ? `Folder write permission was not granted — saved "${title}" to browser library instead.`
            : `Transcribed "${title}"! Saved to browser library.`;
        }

        this.isTranscribingAudio = false;
        this.btnCancelTranscribe.disabled = false;
        this.btnCloseTranscribe.disabled = false;
        this.closeTranscribeModal();

        await this.refreshLibrary();
        this.renderLocalFolderSection();
        this.loadLesson(loadedLesson);
        this.showToast(savedMessage);
      } catch (err) {
        console.error("[Transcribe]", err);
        this.isTranscribingAudio = false;
        this.btnCancelTranscribe.disabled = false;
        this.btnCloseTranscribe.disabled = false;
        this.transcribePicker.hidden = false;
        this.transcribeProgressBox.hidden = true;
        this.transcribeError.textContent = err.message || "Transcription failed.";
        this.transcribeError.hidden = false;
      }
    }

    openTextLessonModal(prefillTitle) {
      this.newLessonTitle.value = prefillTitle || "";
      this.newLessonText.value = "";
      this.newLessonAudio.value = "";
      this.textLessonError.hidden = true;
      this.textLessonModal.hidden = false;
      setTimeout(() => this.newLessonTitle.focus(), 40);
    }

    closeTextLessonModal() {
      this.textLessonModal.hidden = true;
    }

    async createTextLesson() {
      const title = this.newLessonTitle.value.trim() || "Custom German Lesson";
      const rawText = this.newLessonText.value.trim();
      const audioFile = this.newLessonAudio.files && this.newLessonAudio.files[0] ? this.newLessonAudio.files[0] : null;

      if (!rawText) {
        this.textLessonError.textContent = "Please paste some German text first.";
        this.textLessonError.hidden = false;
        return;
      }

      const transcript = parsePlainText(rawText, title);
      const saved = await storage.saveLesson({
        title,
        hasAudio: Boolean(audioFile),
        audioName: audioFile ? audioFile.name : null,
        audioBlob: audioFile,
        transcript
      });

      this.closeTextLessonModal();
      await this.refreshLibrary();
      this.loadLesson(saved);
      this.showToast(`Created "${title}"`);
    }

    openRenameModal(lesson) {
      this.pendingRenameLesson = lesson;
      this.renameInput.value = lesson.title || "";
      this.renameError.hidden = true;
      this.renameModal.hidden = false;
      setTimeout(() => {
        this.renameInput.focus();
        this.renameInput.select();
      }, 40);
    }

    closeRenameModal() {
      this.renameModal.hidden = true;
      this.pendingRenameLesson = null;
    }

    async confirmRenameLesson() {
      if (!this.pendingRenameLesson) return;
      const newTitle = this.renameInput.value.trim();
      if (!newTitle) {
        this.renameError.textContent = "Title cannot be empty.";
        this.renameError.hidden = false;
        return;
      }

      const updated = Object.assign({}, this.pendingRenameLesson, { title: newTitle });
      if (updated.transcript && updated.transcript.meta) {
        updated.transcript.meta.title = newTitle;
      }

      await storage.saveLesson(updated);
      if (this.currentLesson && this.currentLesson.id === updated.id) {
        this.currentLesson = updated;
        this.headerTitle.textContent = newTitle;
      }
      this.closeRenameModal();
      await this.refreshLibrary();
      this.showToast(`Renamed to "${newTitle}"`);
    }

    showConfirmDialog({ title = "Confirm Action", message = "", confirmText = "Confirm", danger = true } = {}) {
      return new Promise((resolve) => {
        this.pendingConfirmResolve = resolve;
        this.confirmModalTitle.textContent = title;
        this.confirmModalMessage.textContent = message;
        this.btnOkConfirm.textContent = confirmText;
        this.btnOkConfirm.className = danger ? "btn-danger" : "btn-primary";
        this.confirmModal.hidden = false;
        setTimeout(() => this.btnOkConfirm.focus(), 30);
      });
    }

    resolveConfirmModal(result) {
      this.confirmModal.hidden = true;
      if (this.pendingConfirmResolve) {
        const fn = this.pendingConfirmResolve;
        this.pendingConfirmResolve = null;
        fn(Boolean(result));
      }
    }

    async deleteSavedLesson(lesson) {
      const confirmed = await this.showConfirmDialog({
        title: "🗑️ Delete Saved Lesson",
        message: `Remove "${lesson.title}" from your browser library? This will not delete files in your Linked Local Folder.`,
        confirmText: "Delete",
        danger: true
      });
      if (!confirmed) return;
      await storage.deleteLesson(lesson.id);
      await this.refreshLibrary();
      if (this.currentLesson && this.currentLesson.id === lesson.id) {
        const fallback = this.savedLessons[0] || BUILTIN_LESSONS[0];
        if (fallback) this.loadLesson(fallback);
      }
      this.showToast(`Deleted "${lesson.title}"`);
    }

    exportLessonJson(lesson) {
      const jsonStr = JSON.stringify(lesson.transcript, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(lesson.title || "lesson").replace(/[^\w\-]+/g, "_")}_transcript.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ===== Load Lesson & Render Transcript =====
    loadLesson(lesson) {
      this.pause();

      if (this.currentAudioObjectUrl) {
        URL.revokeObjectURL(this.currentAudioObjectUrl);
        this.currentAudioObjectUrl = null;
      }

      this.currentLesson = lesson;
      this.headerTitle.textContent = lesson.title;
      this.headerTitle.classList.toggle("editable", !lesson.isBuiltin);
      this.headerTitle.title = lesson.isBuiltin ? "Built-in starter lesson" : "Click to rename lesson";

      const meta = (lesson.transcript && lesson.transcript.meta) || {};
      this.lessonStats.textContent = `${meta.segment_count || lesson.transcript.segments.length} paragraphs · ${meta.word_count || lesson.transcript.words.length} words`;

      if (lesson.audioBlob) {
        this.activePlayerType = "audio";
        this.currentAudioObjectUrl = URL.createObjectURL(lesson.audioBlob);
        this.audio.src = this.currentAudioObjectUrl;
        this.audio.playbackRate = this.speeds[this.speedIndex];
        this.audio.load();
        this.playerModeBadge.textContent = "🎧 Audio Sync";
      } else {
        this.activePlayerType = "tts";
        this.audio.removeAttribute("src");
        this.audio.load();
        this.clockOffsetSec = 0;
        this.playerModeBadge.textContent = "🔊 German TTS";
      }

      this.renderTranscript(lesson.transcript);
      this.renderLibraryLists();
      if (this.floatWindow) this.floatWindow.syncState();
      this.statusHint.textContent = "Ready • Click any paragraph to play";
    }

    renderTranscript(data) {
      this.words = data.words || [];
      this.segments = data.segments || [];
      this.clockDurationSec = (data.meta && data.meta.duration_sec) ||
        (this.segments.length ? this.segments[this.segments.length - 1].end : 0);

      this.transcriptContainer.innerHTML = "";
      const inner = document.createElement("div");
      inner.className = "transcript-inner";
      this.transcriptContainer.appendChild(inner);

      this.wordDOMElements = [];
      this.parrafoDOMElements = [];

      this.segments.forEach((seg, sIdx) => {
        const parrafoEl = document.createElement("article");
        parrafoEl.className = "parrafo";
        parrafoEl.dataset.segId = String(sIdx);

        const metaRow = document.createElement("div");
        metaRow.className = "parrafo-meta";

        const tag = document.createElement("span");
        tag.className = "parrafo-tag";
        tag.textContent = `§ ${sIdx + 1} · ${this.formatTime(seg.start)}`;
        metaRow.appendChild(tag);
        parrafoEl.appendChild(metaRow);

        const textContainer = document.createElement("div");
        textContainer.className = "parrafo-text";
        parrafoEl.appendChild(textContainer);

        const transContainer = document.createElement("div");
        transContainer.className = "parrafo-translation";
        if (seg.translation) {
          transContainer.textContent = seg.translation;
        }
        transContainer.hidden = !this.translationEnabled;
        parrafoEl.appendChild(transContainer);

        parrafoEl.addEventListener("click", (e) => {
          // Don't interrupt if user just highlighted text to translate
          const sel = window.getSelection();
          if (sel && !sel.isCollapsed && sel.toString().trim().length >= 2) return;

          if (e.shiftKey) {
            this.handleShiftClickParagraph(sIdx);
          } else {
            this.handleParagraphClick(sIdx);
          }
        });

        inner.appendChild(parrafoEl);
        this.parrafoDOMElements.push(parrafoEl);
      });

      this.words.forEach((w, wIdx) => {
        w.id = wIdx;
        const span = document.createElement("span");
        span.className = "word";
        span.dataset.id = String(wIdx);
        span.textContent = w.w;

        const gender = classifyNounGender(w.w);
        w.gender = gender;
        if (gender) {
          span.classList.add(`noun-${gender}`);
          span.title = gender === "m" ? "der (Masculine)" : gender === "f" ? "die (Feminine)" : "das (Neuter)";
        }

        const parentParrafo = this.parrafoDOMElements[w.seg];
        if (parentParrafo) {
          const textCont = parentParrafo.querySelector(".parrafo-text");
          textCont.appendChild(span);
          textCont.appendChild(document.createTextNode(" "));
        }

        this.wordDOMElements.push(span);
      });

      this.activeWordIndex = -1;
      this.activeSegmentIndex = -1;
      this.isUserBrowsing = false;
      this.currentSegmentRepeats = 0;
      this.clearLoopRange(true);
      this.updateScrollButtonState();

      if (this.segments.length > 0) {
        this.setActiveSegment(0, true);
      }
      if (this.translationEnabled) {
        this.fetchLessonTranslationsIfNeeded();
      }
      this.updateProgressUI(0, this.getTotalDuration());
    }

    // ===== Sync Engine (60fps RAF + Binary Search) =====
    startSyncLoop() {
      const rafTick = () => {
        if (!document.hidden) {
          this.onSyncTick();
        }
        requestAnimationFrame(rafTick);
      };
      requestAnimationFrame(rafTick);

      setInterval(() => {
        if (this.isPlaying) this.onSyncTick();
      }, 60);
    }

    onSyncTick() {
      const currentTime = this.getCurrentPlaybackTime();
      const totalDuration = this.getTotalDuration();

      if (this.isPlaying) {
        this.syncStep(currentTime);
      }

      if (!document.hidden) {
        this.updateProgressUI(currentTime, totalDuration);
      }
    }

    getCurrentPlaybackTime() {
      if (this.activePlayerType === "audio" && this.audio && this.audio.src) {
        return this.audio.currentTime || 0;
      }
      if (this.isPlaying) {
        const elapsed = ((performance.now() - this.clockStartPerf) / 1000) * this.speeds[this.speedIndex];
        const t = this.clockOffsetSec + elapsed;
        if (t >= this.clockDurationSec) {
          return this.clockDurationSec;
        }
        return t;
      }
      return this.clockOffsetSec;
    }

    getTotalDuration() {
      if (this.activePlayerType === "audio" && this.audio && this.audio.duration && !Number.isNaN(this.audio.duration)) {
        return this.audio.duration;
      }
      return this.clockDurationSec || 0;
    }

    findWordAtTime(t) {
      let low = 0;
      let high = this.words.length - 1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        const w = this.words[mid];
        if (t < w.s) {
          high = mid - 1;
        } else if (t > w.e) {
          low = mid + 1;
        } else {
          return mid;
        }
      }
      if (high >= 0 && high < this.words.length) {
        if (t >= this.words[high].s && t <= this.words[high].e + 0.25) {
          return high;
        }
      }
      return -1;
    }

    syncStep(currentTime) {
      if (!this.words.length) return;

      const now = performance.now();
      const canLoopSeek = (now - this.lastLoopSeekTime) > 280;

      // In Audio mode, enforce A-B and single-segment loops by timestamp
      if (this.activePlayerType === "audio") {
        if (this.loopRange !== null && canLoopSeek) {
          const endSeg = this.segments[this.loopRange.end];
          const startSeg = this.segments[this.loopRange.start];
          if (endSeg && startSeg && currentTime >= endSeg.end - 0.08) {
            const maxLoops = this.loopModes[this.loopModeIndex] > 0 ? this.loopModes[this.loopModeIndex] : Infinity;
            if (this.rangeLoopCount < maxLoops) {
              this.rangeLoopCount++;
              this.lastLoopSeekTime = now;
              this.seekTo(startSeg.start);
              this.setActiveSegment(this.loopRange.start, true);
              const targetStr = maxLoops === Infinity ? "∞" : maxLoops;
              this.statusHint.textContent = `§ ${this.loopRange.start + 1}–${this.loopRange.end + 1} (Loop ${this.rangeLoopCount}/${targetStr})`;
              return;
            } else {
              this.rangeLoopCount = 0;
              this.pause();
              this.statusHint.textContent = `Completed § ${this.loopRange.start + 1}–${this.loopRange.end + 1}`;
              return;
            }
          }
        } else if (this.activeSegmentIndex !== -1 && this.loopModes[this.loopModeIndex] > 0 && canLoopSeek) {
          const curSeg = this.segments[this.activeSegmentIndex];
          const maxLoops = this.loopModes[this.loopModeIndex];
          if (curSeg && currentTime >= curSeg.end - 0.08) {
            if (this.currentSegmentRepeats < maxLoops) {
              this.currentSegmentRepeats++;
              this.lastLoopSeekTime = now;
              this.seekTo(curSeg.start);
              const targetStr = maxLoops === Infinity ? "∞" : maxLoops;
              this.statusHint.textContent = `§ ${this.activeSegmentIndex + 1} (Loop ${this.currentSegmentRepeats}/${targetStr})`;
              return;
            } else {
              this.currentSegmentRepeats = 0;
            }
          }
        }
      }

      const newWordIndex = this.findWordAtTime(currentTime);
      if (newWordIndex !== this.activeWordIndex && newWordIndex !== -1) {
        this.highlightWord(newWordIndex);
      }
    }

    highlightWord(wordIdx) {
      if (this.activeWordIndex !== -1 && this.wordDOMElements[this.activeWordIndex]) {
        this.wordDOMElements[this.activeWordIndex].classList.remove("active");
      }
      if (wordIdx !== -1 && this.wordDOMElements[wordIdx]) {
        this.wordDOMElements[wordIdx].classList.add("active");
        const w = this.words[wordIdx];
        if (w) {
          this.setActiveSegment(w.seg);
          if (this.isTickerMode) {
            this.updateTickerDisplay(w.seg, wordIdx);
          }
        }
      }
      this.activeWordIndex = wordIdx;
      if (this.floatWindow) this.floatWindow.syncState();
    }

    syncWordByCharIndex(segId, charIndex) {
      const segWords = this.words.filter((w) => w.seg === segId);
      if (!segWords.length) return;
      let cursor = 0;
      for (let i = 0; i < segWords.length; i++) {
        const w = segWords[i];
        const len = w.w.length;
        if (charIndex >= cursor && charIndex <= cursor + len + 1) {
          this.highlightWord(w.id);
          return;
        }
        cursor += len + 1;
      }
    }

    // ===== Playback Controls (Audio + German Web Speech TTS) =====
    play() {
      if (!this.segments.length) return;
      this.isPlaying = true;
      this.updatePlayButtons();

      if (this.activePlayerType === "audio" && this.audio && this.audio.src) {
        this.audio.playbackRate = this.speeds[this.speedIndex];
        this.audio.play().catch(() => {});
        return;
      }

      // TTS / Clock mode: speak current segment and advance smoothly!
      const segIdx = this.activeSegmentIndex >= 0 ? this.activeSegmentIndex : 0;
      this.speakSegmentTTS(segIdx);
    }

    speakSegmentTTS(segIdx) {
      if (segIdx < 0 || segIdx >= this.segments.length) {
        this.pause();
        return;
      }

      const seg = this.segments[segIdx];
      this.setActiveSegment(segIdx, true);
      this.clockOffsetSec = seg.start;
      this.clockStartPerf = performance.now();

      const firstWord = this.words.find((w) => w.seg === segIdx);
      if (firstWord) this.highlightWord(firstWord.id);

      if (!("speechSynthesis" in window)) {
        // Pure visual clock fallback if browser lacks speechSynthesis
        this.statusHint.textContent = `Reading § ${segIdx + 1} (visual sync)`;
        return;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(seg.text);
      utterance.lang = "de-DE";
      utterance.rate = this.speeds[this.speedIndex];

      // Pick a German voice if available
      const voices = window.speechSynthesis.getVoices() || [];
      const deVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("de"));
      if (deVoice) utterance.voice = deVoice;

      utterance.onboundary = (event) => {
        if (!this.isPlaying) return;
        if (event.name === "word") {
          this.syncWordByCharIndex(segIdx, event.charIndex);
        }
      };

      utterance.onend = () => {
        if (!this.isPlaying) return;

        // Handle A-B Range Loop in TTS mode
        if (this.loopRange) {
          if (segIdx < this.loopRange.end) {
            this.speakSegmentTTS(segIdx + 1);
            return;
          }
          const maxLoops = this.loopModes[this.loopModeIndex] > 0 ? this.loopModes[this.loopModeIndex] : Infinity;
          if (this.rangeLoopCount < maxLoops) {
            this.rangeLoopCount++;
            const targetStr = maxLoops === Infinity ? "∞" : maxLoops;
            this.statusHint.textContent = `§ ${this.loopRange.start + 1}–${this.loopRange.end + 1} (Loop ${this.rangeLoopCount}/${targetStr})`;
            this.speakSegmentTTS(this.loopRange.start);
            return;
          }
          this.rangeLoopCount = 0;
          this.pause();
          this.statusHint.textContent = `Completed § ${this.loopRange.start + 1}–${this.loopRange.end + 1}`;
          return;
        }

        // Handle Single-Segment Loop in TTS mode
        const maxLoops = this.loopModes[this.loopModeIndex];
        if (maxLoops > 0 && this.currentSegmentRepeats < maxLoops) {
          this.currentSegmentRepeats++;
          const targetStr = maxLoops === Infinity ? "∞" : maxLoops;
          this.statusHint.textContent = `§ ${segIdx + 1} (Loop ${this.currentSegmentRepeats}/${targetStr})`;
          this.speakSegmentTTS(segIdx);
          return;
        }
        this.currentSegmentRepeats = 0;

        // Advance to next paragraph automatically
        if (segIdx + 1 < this.segments.length) {
          this.speakSegmentTTS(segIdx + 1);
        } else {
          this.pause();
          this.statusHint.textContent = "Lesson complete • Click any § to replay";
        }
      };

      window.speechSynthesis.speak(utterance);
      this.statusHint.textContent = `Speaking § ${segIdx + 1} of ${this.segments.length}`;
    }

    speakGermanPhrase(text) {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE";
      u.rate = this.speeds[this.speedIndex];
      const voices = window.speechSynthesis.getVoices() || [];
      const deVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("de"));
      if (deVoice) u.voice = deVoice;
      window.speechSynthesis.speak(u);
    }

    pause() {
      this.isPlaying = false;
      if (this.activePlayerType === "audio" && this.audio) {
        try { this.audio.pause(); } catch (e) {}
      }
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      this.updatePlayButtons();
    }

    togglePlayPause() {
      if (this.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
    }

    updatePlayButtons() {
      const icon = this.isPlaying ? "⏸" : "▶";
      this.btnPlayPause.textContent = icon;
      this.btnTickerPlay.textContent = icon;
      if (this.floatWindow) this.floatWindow.syncState();
    }

    seekTo(seconds) {
      seconds = Math.max(0, seconds);
      if (this.activePlayerType === "audio" && this.audio && this.audio.src) {
        try { this.audio.currentTime = seconds; } catch (e) {}
      } else {
        this.clockOffsetSec = seconds;
        this.clockStartPerf = performance.now();
      }
    }

    handleProgressClick(e) {
      const rect = this.progressContainer.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const total = this.getTotalDuration();
      if (total <= 0) return;

      const targetTime = ratio * total;
      if (this.activePlayerType === "audio") {
        this.seekTo(targetTime);
        this.syncStep(targetTime);
      } else {
        const wIdx = this.findWordAtTime(targetTime);
        const segIdx = wIdx !== -1 ? this.words[wIdx].seg : 0;
        this.clickParagraph(segIdx);
      }
    }

    clickParagraph(segIdx) {
      if (segIdx < 0 || segIdx >= this.segments.length) return;
      this.isUserBrowsing = false;
      this.currentSegmentRepeats = 0;
      this.updateScrollButtonState();

      const targetStart = this.segments[segIdx].start;
      this.pause();
      this.setActiveSegment(segIdx, true);
      this.seekTo(targetStart);

      const firstWord = this.words.find((w) => w.seg === segIdx);
      if (firstWord) this.highlightWord(firstWord.id);

      this.play();
      this.statusHint.textContent = `§ ${segIdx + 1} (${this.formatTime(targetStart)})`;
    }

    jumpRelativeSegment(delta) {
      const next = Math.max(0, Math.min(this.segments.length - 1, (this.activeSegmentIndex < 0 ? 0 : this.activeSegmentIndex) + delta));
      this.clickParagraph(next);
    }

    cyclePlaybackSpeed() {
      this.speedIndex = (this.speedIndex + 1) % this.speeds.length;
      const speed = this.speeds[this.speedIndex];
      this.btnCycleSpeed.textContent = `${speed}x`;
      if (this.audio && this.audio.src) {
        this.audio.playbackRate = speed;
      }
      this.savePreferences();
      this.showToast(`Speed: ${speed}x`);
    }

    updateProgressUI(current, total) {
      this.timeDisplay.textContent = `${this.formatTime(current)} / ${this.formatTime(total)}`;
      if (total > 0) {
        const pct = Math.min(100, Math.max(0, (current / total) * 100));
        this.progressFill.style.width = `${pct}%`;
      } else {
        this.progressFill.style.width = "0%";
      }
      if (this.floatWindow) this.floatWindow.syncProgress(current, total);
    }

    // ===== Scroll & Active Segment =====
    onUserInitiatedScroll() {
      if (!this.isUserBrowsing) {
        this.isUserBrowsing = true;
        this.updateScrollButtonState();
        this.statusHint.textContent = "Browsing • Click here to snap back";
      }
    }

    handleScrollButtonClick() {
      if (this.isUserBrowsing) {
        this.isUserBrowsing = false;
        this.autoScrollEnabled = true;
        this.updateScrollButtonState();
        if (this.activeSegmentIndex !== -1) {
          this.scrollToSegment(this.activeSegmentIndex, true);
          this.statusHint.textContent = `Auto-scroll ON (§ ${this.activeSegmentIndex + 1})`;
        }
      } else {
        this.autoScrollEnabled = !this.autoScrollEnabled;
        this.updateScrollButtonState();
        this.statusHint.textContent = this.autoScrollEnabled ? "Auto-scroll ON" : "Auto-scroll OFF";
        if (this.autoScrollEnabled && this.activeSegmentIndex !== -1) {
          this.scrollToSegment(this.activeSegmentIndex, true);
        }
      }
    }

    updateScrollButtonState() {
      this.btnToggleScroll.classList.toggle("active", this.autoScrollEnabled);
      this.btnToggleScroll.classList.toggle("browsing", this.isUserBrowsing);
    }

    scrollToSegment(segIdx, smooth = true) {
      const el = this.parrafoDOMElements[segIdx];
      if (!el) return;
      const container = this.transcriptContainer;
      const elRect = el.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const targetTop = container.scrollTop + (elRect.top - containerRect.top) - 24;
      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior: smooth ? "smooth" : "auto"
      });
    }

    setActiveSegment(segIdx, forceScroll = false) {
      if (segIdx === this.activeSegmentIndex && !forceScroll) return;
      if (this.activeSegmentIndex !== -1 && this.parrafoDOMElements[this.activeSegmentIndex]) {
        this.parrafoDOMElements[this.activeSegmentIndex].classList.remove("active-parrafo");
      }
      if (segIdx !== -1 && this.parrafoDOMElements[segIdx]) {
        this.parrafoDOMElements[segIdx].classList.add("active-parrafo");
        if (!document.hidden && this.autoScrollEnabled && (!this.isUserBrowsing || forceScroll)) {
          this.scrollToSegment(segIdx, true);
        }
      }
      this.activeSegmentIndex = segIdx;
      if (this.isTickerMode) {
        this.updateTickerDisplay(segIdx, this.activeWordIndex);
      }
    }

    // ===== Noun Gender & Looping =====
    toggleGenderHighlighting() {
      this.gendersEnabled = !this.gendersEnabled;
      this.btnToggleGender.classList.toggle("active", this.gendersEnabled);
      this.transcriptContainer.classList.toggle("genders-enabled", this.gendersEnabled);
      this.savePreferences();
      this.statusHint.textContent = this.gendersEnabled ? "Noun genders ON" : "Noun genders OFF";
    }

    cycleLoopMode() {
      this.loopModeIndex = (this.loopModeIndex + 1) % this.loopModes.length;
      const mode = this.loopModes[this.loopModeIndex];
      this.currentSegmentRepeats = 0;

      this.btnCycleLoop.classList.toggle("looping", mode > 0);
      if (mode === 0) {
        this.btnCycleLoop.textContent = "🔁";
        this.statusHint.textContent = "Loop §: OFF";
      } else if (mode === Infinity) {
        this.btnCycleLoop.textContent = "🔁 ∞";
        this.statusHint.textContent = "Loop §: Infinite (Shadowing)";
      } else {
        this.btnCycleLoop.textContent = `🔁 ${mode}x`;
        this.statusHint.textContent = `Loop §: Repeat ${mode}x`;
      }
    }

    toggleAbMode() {
      if (this.loopRange) {
        this.clearLoopRange();
        return;
      }
      if (this.abSelectionStep === 0) {
        this.abSelectionStep = 1;
        this.abPendingStart = -1;
        this.btnAbLoop.classList.add("range-active");
        this.statusHint.textContent = "A–B: Click Start paragraph [A]";
      } else {
        this.abSelectionStep = 0;
        this.abPendingStart = -1;
        this.btnAbLoop.classList.remove("range-active");
        this.updateLoopRangeUI();
        this.statusHint.textContent = "A–B cancelled";
      }
    }

    handleParagraphClick(segIdx) {
      if (this.abSelectionStep === 1) {
        this.abPendingStart = segIdx;
        this.abSelectionStep = 2;
        this.updateLoopRangeUI();
        this.statusHint.textContent = `A–B: [A] = § ${segIdx + 1}. Now click End paragraph [B]`;
        return;
      }
      if (this.abSelectionStep === 2) {
        const start = Math.min(this.abPendingStart, segIdx);
        const end = Math.max(this.abPendingStart, segIdx);
        this.abSelectionStep = 0;
        this.abPendingStart = -1;
        this.setLoopRange(start, end);
        this.clickParagraph(start);
        return;
      }
      this.clickParagraph(segIdx);
    }

    handleShiftClickParagraph(segIdx) {
      let anchor = this.activeSegmentIndex >= 0 ? this.activeSegmentIndex : 0;
      if (this.loopRange) anchor = this.loopRange.start;
      const start = Math.min(anchor, segIdx);
      const end = Math.max(anchor, segIdx);
      this.setLoopRange(start, end);
      this.clickParagraph(start);
    }

    setLoopRange(startIdx, endIdx) {
      if (!this.segments.length) return;
      const start = Math.max(0, Math.min(startIdx, endIdx));
      const end = Math.min(this.segments.length - 1, Math.max(startIdx, endIdx));
      this.loopRange = { start, end };
      if (this.rangeAnchor === -1) {
        this.rangeAnchor = start;
        this.rangeFocus = end;
      }
      this.rangeLoopCount = 0;
      this.updateLoopRangeUI();
      this.statusHint.textContent = `Looping § ${start + 1}–${end + 1}`;
    }

    clearLoopRange(silent = false) {
      this.loopRange = null;
      this.rangeAnchor = -1;
      this.rangeFocus = -1;
      this.abSelectionStep = 0;
      this.abPendingStart = -1;
      this.rangeLoopCount = 0;
      this.updateLoopRangeUI();
      if (!silent) this.statusHint.textContent = "A–B loop cleared";
    }

    extendLoopRangeByArrow(delta) {
      if (!this.segments.length) return;
      const maxIdx = this.segments.length - 1;

      if (!this.loopRange) {
        const anchor = this.activeSegmentIndex >= 0 ? this.activeSegmentIndex : 0;
        this.rangeAnchor = anchor;
        this.rangeFocus = Math.max(0, Math.min(maxIdx, anchor + delta));
      } else {
        if (this.rangeAnchor === -1) this.rangeAnchor = this.loopRange.start;
        if (this.rangeFocus === -1) this.rangeFocus = this.loopRange.end;
        this.rangeFocus = Math.max(0, Math.min(maxIdx, this.rangeFocus + delta));
      }

      const start = Math.min(this.rangeAnchor, this.rangeFocus);
      const end = Math.max(this.rangeAnchor, this.rangeFocus);
      this.setLoopRange(start, end);
      this.scrollToSegment(this.rangeFocus, true);
    }

    updateLoopRangeUI() {
      this.btnAbLoop.classList.toggle("range-active", Boolean(this.loopRange) || this.abSelectionStep > 0);
      if (this.loopRange) {
        this.rangeBadge.hidden = false;
        this.rangeBadge.textContent = `🔁 § ${this.loopRange.start + 1}–${this.loopRange.end + 1} ✕`;
      } else {
        this.rangeBadge.hidden = true;
      }

      this.parrafoDOMElements.forEach((el, idx) => {
        el.classList.remove("in-loop-range");
        const tag = el.querySelector(".parrafo-tag");
        if (tag) {
          tag.querySelectorAll(".loop-range-badge").forEach((b) => b.remove());
        }

        if (this.loopRange && idx >= this.loopRange.start && idx <= this.loopRange.end) {
          el.classList.add("in-loop-range");
          if (tag) {
            if (idx === this.loopRange.start) {
              const bA = document.createElement("span");
              bA.className = "loop-range-badge";
              bA.textContent = "A";
              tag.prepend(bA);
            }
            if (idx === this.loopRange.end) {
              const bB = document.createElement("span");
              bB.className = "loop-range-badge";
              bB.textContent = "B";
              tag.appendChild(bB);
            }
          }
        } else if (!this.loopRange && this.abSelectionStep === 2 && idx === this.abPendingStart && tag) {
          const bA = document.createElement("span");
          bA.className = "loop-range-badge";
          bA.textContent = "A?";
          tag.prepend(bA);
        }
      });
    }

    // ===== Client-Side Translation (MyMemory CORS API + Local Cache) =====
    async translateGermanToEnglish(text) {
      const cleaned = (text || "").trim();
      if (!cleaned) return "";
      if (this.translationCache[cleaned]) {
        return this.translationCache[cleaned];
      }

      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleaned)}&langpair=de|en`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const translated = data && data.responseData && data.responseData.translatedText
        ? data.responseData.translatedText.trim()
        : "";
      if (!translated) throw new Error("Empty translation");

      this.translationCache[cleaned] = translated;
      storage.saveTranslationCache(this.translationCache);
      return translated;
    }

    toggleTranslation() {
      this.translationEnabled = !this.translationEnabled;
      this.btnToggleTranslation.classList.toggle("active", this.translationEnabled);
      this.savePreferences();

      this.transcriptContainer.querySelectorAll(".parrafo-translation").forEach((el) => {
        el.hidden = !this.translationEnabled;
      });

      if (this.translationEnabled) {
        this.statusHint.textContent = "English subtitles ON";
        this.fetchLessonTranslationsIfNeeded();
      } else {
        this.statusHint.textContent = "English subtitles OFF";
      }
    }

    async fetchLessonTranslationsIfNeeded() {
      if (!this.segments.length || this.isTranslatingBatch) return;

      const missingIndices = [];
      this.segments.forEach((seg, idx) => {
        if (!seg.translation || !seg.translation.trim()) {
          missingIndices.push(idx);
        }
      });

      if (!missingIndices.length) return;

      this.isTranslatingBatch = true;
      this.statusHint.textContent = "Translating paragraphs (DE ➔ EN)...";

      missingIndices.forEach((idx) => {
        const tEl = this.parrafoDOMElements[idx] && this.parrafoDOMElements[idx].querySelector(".parrafo-translation");
        if (tEl) {
          tEl.textContent = "Translating...";
          tEl.classList.add("translating");
        }
      });

      let translatedAny = false;
      for (const idx of missingIndices) {
        const seg = this.segments[idx];
        const tEl = this.parrafoDOMElements[idx] && this.parrafoDOMElements[idx].querySelector(".parrafo-translation");
        try {
          const tr = await this.translateGermanToEnglish(seg.text);
          seg.translation = tr;
          translatedAny = true;
          if (tEl) {
            tEl.textContent = tr;
            tEl.classList.remove("translating");
          }
        } catch (err) {
          if (tEl) {
            tEl.textContent = "(Offline — translation unavailable)";
            tEl.classList.remove("translating");
          }
        }
      }

      // Persist newly fetched translations directly to Linked Folder JSON or IndexedDB
      if (translatedAny && this.currentLesson && !this.currentLesson.isBuiltin) {
        try {
          if (this.currentLesson.isFolderItem && this.localFolder && this.localFolder.dirHandle) {
            const targetStem = this.currentLesson.stem || this.currentLesson.title;
            await this.localFolder.saveTranscriptToFolder(targetStem, this.currentLesson.transcript);
          } else {
            await storage.saveLesson(this.currentLesson);
          }
        } catch (e) {}
      }

      this.statusHint.textContent = translatedAny ? "English translations ready" : "Translation offline";
      this.isTranslatingBatch = false;
    }

    handleTextSelection() {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      const rawText = sel.toString().trim();
      if (!rawText || rawText.length < 2 || rawText.length > 220) return;

      try {
        const range = sel.getRangeAt(0);
        if (!this.transcriptContainer.contains(range.commonAncestorContainer)) return;
        this.showExpressionPopover(rawText, range.getBoundingClientRect());
      } catch (e) {}
    }

    async showExpressionPopover(text, rect) {
      this.popoverDeText.textContent = text;
      this.popoverEnText.textContent = "Translating...";
      this.expressionPopover.hidden = false;

      const popW = 280;
      let left = rect.left + rect.width / 2 - popW / 2;
      left = Math.max(12, Math.min(left, window.innerWidth - popW - 12));
      let top = rect.top - 96;
      if (top < 16) top = rect.bottom + 10;

      this.expressionPopover.style.left = `${left}px`;
      this.expressionPopover.style.top = `${top}px`;

      try {
        const translated = await this.translateGermanToEnglish(text);
        this.popoverEnText.textContent = translated;
      } catch (err) {
        this.popoverEnText.textContent = "(Offline — check internet connection)";
      }
    }

    hideExpressionPopover() {
      this.expressionPopover.hidden = true;
    }

    // ===== Compact Ticker Mode =====
    toggleTickerMode() {
      this.isTickerMode = !this.isTickerMode;
      this.appShell.classList.toggle("ticker-active", this.isTickerMode);
      this.tickerBar.hidden = !this.isTickerMode;
      this.btnToggleTicker.classList.toggle("active", this.isTickerMode);

      if (this.isTickerMode) {
        const segIdx = this.activeSegmentIndex >= 0 ? this.activeSegmentIndex : 0;
        this.updateTickerDisplay(segIdx, this.activeWordIndex);
      }
    }

    updateTickerDisplay(segIdx, wordIdx) {
      if (segIdx < 0 || segIdx >= this.segments.length) return;
      this.tickerSegBadge.textContent = `§ ${segIdx + 1}`;
      const segWords = this.words.filter((w) => w.seg === segIdx);
      this.tickerWordsMount.innerHTML = "";
      segWords.forEach((w) => {
        const span = document.createElement("span");
        span.className = "word";
        if (this.gendersEnabled && w.gender) span.classList.add(`noun-${w.gender}`);
        if (w.id === wordIdx) span.classList.add("active");
        span.textContent = w.w;
        this.tickerWordsMount.appendChild(span);
        this.tickerWordsMount.appendChild(document.createTextNode(" "));
      });
    }

    // ===== Keyboard Shortcuts =====
    handleGlobalKeyDown(e) {
      if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;

      const anyModalOpen = !this.textLessonModal.hidden || !this.renameModal.hidden || !this.shortcutsModal.hidden || !this.aiSettingsModal.hidden || !this.transcribeModal.hidden || !this.confirmModal.hidden;
      if (anyModalOpen) {
        if (e.key === "Escape") {
          this.textLessonModal.hidden = true;
          this.renameModal.hidden = true;
          this.shortcutsModal.hidden = true;
          this.aiSettingsModal.hidden = true;
          this.closeTranscribeModal();
          this.resolveConfirmModal(false);
        }
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        this.togglePlayPause();
      } else if (e.code === "KeyE") {
        e.preventDefault();
        this.toggleTranslation();
      } else if (e.code === "KeyR") {
        e.preventDefault();
        this.clickParagraph(this.activeSegmentIndex >= 0 ? this.activeSegmentIndex : 0);
      } else if (e.code === "ArrowDown" || e.code === "KeyJ") {
        e.preventDefault();
        if (e.shiftKey) {
          this.extendLoopRangeByArrow(1);
        } else {
          this.jumpRelativeSegment(1);
        }
      } else if (e.code === "ArrowUp" || e.code === "KeyK") {
        e.preventDefault();
        if (e.shiftKey) {
          this.extendLoopRangeByArrow(-1);
        } else {
          this.jumpRelativeSegment(-1);
        }
      } else if (e.code === "BracketRight") {
        e.preventDefault();
        this.cyclePlaybackSpeed();
      } else if (e.code === "KeyT") {
        e.preventDefault();
        this.toggleTickerMode();
      } else if (e.code === "KeyF") {
        e.preventDefault();
        this.toggleFloatWindow();
      } else if (e.code === "KeyL") {
        e.preventDefault();
        this.toggleAbMode();
      } else if (e.key === "?") {
        e.preventDefault();
        this.shortcutsModal.hidden = false;
      } else if (e.code === "Escape") {
        if (!this.expressionPopover.hidden) {
          this.hideExpressionPopover();
        } else if (this.loopRange || this.abSelectionStep > 0) {
          this.clearLoopRange();
        }
      }
    }

    formatTime(sec) {
      if (Number.isNaN(sec) || sec < 0) return "0:00";
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${s.toString().padStart(2, "0")}`;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.linguaFloat = new LinguaFloatWebApp();
  });
})();
