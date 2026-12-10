/**
 * LinguaFloat Web - Transcript Parsers (.json, .srt, .vtt, plain text)
 * and German Noun Gender Classifier (der=m, die=f, das=n)
 */
(function (global) {
  function parseTimestampToSeconds(ts) {
    // Supports HH:MM:SS,mmm | HH:MM:SS.mmm | MM:SS.mmm
    const clean = ts.trim().replace(",", ".");
    const parts = clean.split(":").map(Number);
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return parts[0] || 0;
  }

  function distributeWordsInSegment(text, start, end, segIdx, startWordId) {
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];

    const totalDur = Math.max(0.2, end - start);
    const totalChars = tokens.reduce((sum, t) => sum + Math.max(2, t.length), 0);
    let cursor = start;

    return tokens.map((token, idx) => {
      const weight = Math.max(2, token.length) / totalChars;
      const dur = totalDur * weight;
      const wStart = Number(cursor.toFixed(3));
      const wEnd = idx === tokens.length - 1
        ? Number(end.toFixed(3))
        : Number((cursor + dur).toFixed(3));
      cursor += dur;
      return {
        id: startWordId + idx,
        w: token,
        s: wStart,
        e: Math.max(wStart + 0.05, wEnd),
        seg: segIdx
      };
    });
  }

  /**
   * Parse SRT or WebVTT subtitle text into LinguaFloat transcript format
   */
  function parseSubtitles(rawText, title) {
    const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    const lines = normalized.split("\n");
    const segments = [];
    const words = [];
    let wordId = 0;

    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();
      // Skip WEBVTT header, NOTE blocks, empty lines, and numeric cue indices
      if (!line || line.startsWith("WEBVTT") || line.startsWith("NOTE") || /^\d+$/.test(line)) {
        i++;
        continue;
      }

      const timeMatch = line.match(
        /(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/
      );
      if (timeMatch) {
        const start = parseTimestampToSeconds(timeMatch[1]);
        const end = Math.max(start + 0.2, parseTimestampToSeconds(timeMatch[2]));
        i++;
        const textLines = [];
        while (i < lines.length && lines[i].trim() !== "") {
          // Strip HTML/VTT tags like <i>, <c>, etc.
          const cleaned = lines[i].replace(/<[^>]+>/g, "").trim();
          if (cleaned) textLines.push(cleaned);
          i++;
        }

        const segText = textLines.join(" ").trim();
        if (segText) {
          const segIdx = segments.length;
          const segWords = distributeWordsInSegment(segText, start, end, segIdx, wordId);
          wordId += segWords.length;
          words.push(...segWords);
          segments.push({
            id: segIdx,
            start: Number(start.toFixed(2)),
            end: Number(end.toFixed(2)),
            text: segText,
            word_ids: segWords.map((w) => w.id)
          });
        }
      } else {
        i++;
      }
    }

    const durationSec = segments.length ? segments[segments.length - 1].end : 0;
    return {
      meta: {
        title: title || "Subtitle Lesson",
        language: "de",
        duration_sec: durationSec,
        word_count: words.length,
        segment_count: segments.length
      },
      segments,
      words
    };
  }

  /**
   * Parse plain German text (pasted by user) into timed paragraphs for TTS / reading
   */
  function parsePlainText(rawText, title) {
    const blocks = rawText
      .replace(/\r\n/g, "\n")
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    // If the user pasted one giant paragraph, split nicely by sentences
    const rawParagraphs = [];
    blocks.forEach((block) => {
      if (block.length > 220) {
        const sentences = block.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [block];
        sentences.forEach((s) => {
          const trimmed = s.trim();
          if (trimmed) rawParagraphs.push(trimmed);
        });
      } else {
        rawParagraphs.push(block);
      }
    });

    const segments = [];
    const words = [];
    let cursor = 0;
    let wordId = 0;

    rawParagraphs.forEach((text, segIdx) => {
      const tokens = text.split(/\s+/).filter(Boolean);
      if (!tokens.length) return;
      const start = Number(cursor.toFixed(2));
      const segWordIds = [];

      tokens.forEach((token) => {
        const dur = Math.max(0.24, Math.min(0.85, 0.16 + token.length * 0.045));
        const wStart = Number(cursor.toFixed(3));
        const wEnd = Number((cursor + dur).toFixed(3));
        words.push({
          id: wordId,
          w: token,
          s: wStart,
          e: wEnd,
          seg: segIdx
        });
        segWordIds.push(wordId);
        wordId++;
        cursor += dur + 0.05;
      });

      const end = Number(cursor.toFixed(2));
      segments.push({
        id: segIdx,
        start,
        end,
        text,
        word_ids: segWordIds
      });
      cursor += 0.35;
    });

    return {
      meta: {
        title: title || "Custom German Text",
        language: "de",
        duration_sec: Number(cursor.toFixed(2)),
        word_count: words.length,
        segment_count: segments.length
      },
      segments,
      words
    };
  }

  /**
   * Normalize any LinguaFloat JSON transcript (ensures words have ids & meta is populated)
   */
  function normalizeTranscriptJson(data, fallbackTitle) {
    if (!data || !Array.isArray(data.segments)) {
      throw new Error("Invalid transcript JSON: missing 'segments' array.");
    }

    const segments = data.segments.map((seg, idx) => ({
      id: typeof seg.id === "number" ? seg.id : idx,
      start: Number(seg.start || 0),
      end: Number(seg.end || 0),
      text: seg.text || "",
      translation: seg.translation || "",
      word_ids: Array.isArray(seg.word_ids) ? seg.word_ids : []
    }));

    let words = [];
    if (Array.isArray(data.words) && data.words.length > 0) {
      words = data.words.map((w, idx) => ({
        id: idx,
        w: w.w || "",
        s: Number(w.s || 0),
        e: Number(w.e || 0),
        seg: typeof w.seg === "number" ? w.seg : 0
      }));
    } else {
      // Generate word-level timings from segments if words array is absent
      let wordId = 0;
      segments.forEach((seg, segIdx) => {
        const segWords = distributeWordsInSegment(seg.text, seg.start, seg.end, segIdx, wordId);
        wordId += segWords.length;
        seg.word_ids = segWords.map((w) => w.id);
        words.push(...segWords);
      });
    }

    const lastEnd = segments.length ? segments[segments.length - 1].end : 0;
    const meta = Object.assign(
      {
        title: fallbackTitle || "Imported Lesson",
        language: "de",
        duration_sec: lastEnd,
        word_count: words.length,
        segment_count: segments.length
      },
      data.meta || {}
    );
    if (!meta.word_count) meta.word_count = words.length;
    if (!meta.segment_count) meta.segment_count = segments.length;
    if (!meta.duration_sec) meta.duration_sec = lastEnd;

    return { meta, segments, words };
  }

  // German Noun Gender Classifier (der=m, die=f, das=n)
  const MASC_NOUNS = new Set([
    "mann", "tag", "name", "tisch", "vater", "junge", "sohn", "freund", "hund",
    "baum", "weg", "stuhl", "morgen", "abend", "monat", "kaffee", "tee", "apfel",
    "lehrer", "kopf", "arm", "fuß", "satz", "arzt", "herbst", "sommer", "winter",
    "frühling", "berg", "ort", "schüler", "bruder", "onkel", "kollege", "chef",
    "text", "absatz", "montag", "dienstag", "mittwoch", "donnerstag", "freitag",
    "samstag", "sonntag", "laptop", "spaziergang", "cappuccino", "apfelkuchen",
    "kuchen", "zug", "bus", "film", "kurs", "beruf", "plan", "anfang", "erfolg"
  ]);

  const FEM_NOUNS = new Set([
    "frau", "mutter", "zeit", "hand", "nacht", "stadt", "sprache", "schule",
    "frage", "musik", "tür", "sonne", "straße", "katze", "tasche", "blume",
    "welt", "schwester", "tochter", "küche", "wohnung", "ärztin", "lehrerin",
    "stunde", "woche", "seite", "minuten", "antwort", "idee", "nummer", "familie",
    "echtzeit", "ruhe", "milch", "hafermilch", "karte", "aufgabe", "aufgaben",
    "pause", "mittagspause", "freizeit", "arbeit", "luft", "bank", "post", "reise"
  ]);

  const NEUT_NOUNS = new Set([
    "kind", "haus", "auto", "buch", "wasser", "bild", "fenster", "wort",
    "jahr", "auge", "land", "brot", "geld", "zimmer", "spiel", "essen",
    "mädchen", "problem", "beispiel", "ende", "glas", "hotel", "bett",
    "leben", "ziel", "thema", "deutsch", "herz", "wetter", "audio", "stück",
    "café", "büro", "homeoffice", "team", "unternehmen", "handy", "licht",
    "gespräch", "treffen", "projekt", "meer", "fahrrad", "ticket", "kleid"
  ]);

  function classifyNounGender(rawWord) {
    if (!rawWord) return null;
    const clean = rawWord.replace(/^[„“"'\(\[\{]+|[.,!?:;"'\)\]\}]+$/g, "");
    if (!clean || clean.length < 2) return null;
    if (!/^[A-ZÄÖÜ]/.test(clean)) return null;

    const lower = clean.toLowerCase();

    if (/(ung|heit|keit|schaft|tion|sion|tät|ik|ie|enz|anz|ur)$/.test(lower)) {
      return "f";
    }
    if (/(ling|ismus|ist|ant|ent|eur|iker|or)$/.test(lower)) {
      return "m";
    }
    if (/(chen|lein|ment|um|ma|tum)$/.test(lower)) {
      return "n";
    }

    if (MASC_NOUNS.has(lower)) return "m";
    if (FEM_NOUNS.has(lower)) return "f";
    if (NEUT_NOUNS.has(lower)) return "n";

    return null;
  }

  global.LinguaFloatParsers = {
    parseSubtitles,
    parsePlainText,
    normalizeTranscriptJson,
    classifyNounGender
  };
})(window);
