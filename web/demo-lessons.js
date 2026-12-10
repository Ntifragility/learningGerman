/**
 * LinguaFloat Web - Built-in German Starter Lessons (A1, A2, B1)
 * Works 100% offline with built-in German Web Speech TTS & English translations.
 */
(function (global) {
  function buildTimedLesson(id, title, level, description, rawSegments) {
    const segments = [];
    const words = [];
    let cursor = 0.0;
    let wordId = 0;

    rawSegments.forEach((seg, segIdx) => {
      const tokens = seg.text.trim().split(/\s+/).filter(Boolean);
      const start = Number(cursor.toFixed(2));
      const segWordIds = [];

      tokens.forEach((token) => {
        // Estimate natural German speech duration per word (~0.32s base + length factor)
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
        text: seg.text.trim(),
        translation: seg.translation || "",
        word_ids: segWordIds
      });
      cursor += 0.35; // pause between paragraphs
    });

    return {
      id,
      title,
      level,
      description,
      isBuiltin: true,
      hasAudio: false,
      createdAt: 0,
      transcript: {
        meta: {
          title,
          level,
          language: "de",
          duration_sec: Number(cursor.toFixed(2)),
          word_count: words.length,
          segment_count: segments.length
        },
        segments,
        words
      }
    };
  }

  const BUILTIN_LESSONS = [
    buildTimedLesson(
      "builtin_a1_welcome",
      "A1 · Willkommen bei LinguaFloat",
      "A1",
      "Interactive introduction & daily morning routine",
      [
        {
          text: "Hallo und herzlich willkommen zum Deutschlernen.",
          translation: "Hello and a warm welcome to learning German."
        },
        {
          text: "Klicke einfach auf einen Absatz, um ihn sofort von vorne anzuhören.",
          translation: "Simply click on any paragraph to listen to it from the beginning immediately."
        },
        {
          text: "Der Text folgt dem Audio in Echtzeit und hebt jedes Wort hervor.",
          translation: "The text follows the audio in real time and highlights every word."
        },
        {
          text: "Jeden Morgen trinke ich einen heißen Kaffee in der Küche.",
          translation: "Every morning I drink a hot coffee in the kitchen."
        },
        {
          text: "Danach lese ich die Zeitung und plane meinen Tag mit Ruhe.",
          translation: "Afterwards I read the newspaper and plan my day calmly."
        },
        {
          text: "So kannst du schwierige Sätze ganz einfach wiederholen und üben.",
          translation: "This way you can easily repeat and practice difficult sentences."
        }
      ]
    ),
    buildTimedLesson(
      "builtin_a2_cafe",
      "A2 · Im Café in Berlin",
      "A2",
      "Ordering coffee, polite phrases, and everyday conversation",
      [
        {
          text: "Guten Tag! Haben Sie noch einen freien Tisch am Fenster?",
          translation: "Good day! Do you still have a free table by the window?"
        },
        {
          text: "Ja, natürlich. Der kleine Tisch dort drüben ist noch frei.",
          translation: "Yes, of course. The small table over there is still free."
        },
        {
          text: "Ich hätte gern einen Cappuccino mit Hafermilch und ein Stück Apfelkuchen.",
          translation: "I would like a cappuccino with oat milk and a piece of apple cake."
        },
        {
          text: "Möchten Sie noch ein Glas Wasser dazu? Das Wetter ist heute sehr warm.",
          translation: "Would you also like a glass of water with that? The weather is very warm today."
        },
        {
          text: "Ja, bitte, stilles Wasser. Die Sonne scheint heute wunderschön über der Stadt.",
          translation: "Yes, please, still water. The sun is shining beautifully over the city today."
        },
        {
          text: "Entschuldigung, kann ich bitte mit Karte zahlen? Vielen Dank!",
          translation: "Excuse me, can I pay by card, please? Thank you very much!"
        }
      ]
    ),
    buildTimedLesson(
      "builtin_b1_work",
      "B1 · Arbeiten im Büro & Homeoffice",
      "B1",
      "Workplace German, meetings, and modern work life",
      [
        {
          text: "Viele Unternehmen bieten heute eine flexible Mischung aus Büro und Homeoffice an.",
          translation: "Many companies today offer a flexible mix of office and remote work."
        },
        {
          text: "Am Montag beginnt unsere Woche meistens mit einer kurzen Besprechung im Team.",
          translation: "On Monday our week usually starts with a short team meeting."
        },
        {
          text: "Wir besprechen die wichtigsten Aufgaben, teilen unsere Ideen und setzen klare Ziele.",
          translation: "We discuss the most important tasks, share our ideas, and set clear goals."
        },
        {
          text: "Eine gute Kommunikation ist besonders wichtig, wenn die Kollegen in verschiedenen Städten arbeiten.",
          translation: "Good communication is especially important when colleagues work in different cities."
        },
        {
          text: "In der Mittagspause mache ich gern einen kurzen Spaziergang, um neue Energie zu sammeln.",
          translation: "During the lunch break I like to take a short walk to recharge my energy."
        },
        {
          text: "Am Ende des Tages schließe ich den Laptop und genieße die Freizeit mit meiner Familie.",
          translation: "At the end of the day I close the laptop and enjoy my free time with my family."
        }
      ]
    )
  ];

  global.LinguaFloatDemos = {
    BUILTIN_LESSONS,
    buildTimedLesson
  };
})(window);
