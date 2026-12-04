// ElevenLabs: Aufbau einer Sprech-Anfrage. Ohne Browser-Abhängigkeiten, damit die App (stimme.js)
// und das Erzeuger-Skript am PC (tools/voice-build.mjs) genau dieselben Anfragen und Schlüssel verwenden.

export const NUM = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn',
  'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn', 'zwanzig',
  'einundzwanzig', 'zweiundzwanzig', 'dreiundzwanzig', 'vierundzwanzig'];

/** Ziffern als Zahlwörter, damit die Stimme sie sicher deutsch liest. */
export const spoken = (text) => text.replace(/\d+/g, (d) => NUM[Number(d)] || d);

/** Aus einem Sprech-Teil ({text} oder {ipa, sy, text}) den Auftrag machen. Gleich für Ansage und Vorbereitung. */
export function toJob(p, speed = 0.9) {
  const sp = p.speed || speed;
  if (p.ipa) return { ipa: p.ipa, sy: p.sy, speed: sp, alt: p.text }; // alt: Schreibweise für Stimmen ohne Lautschrift
  if (p.text) return { text: p.text, speed: sp };
  return null;
}

/** Ablage-Schlüssel eines Auftrags (ohne Stimme davor). */
export const jobKey = (job) => `|${job.speed || 1}|${job.ipa ? 'p:' + job.ipa : 't:' + job.text}`;

/** voice: {id, model, format, settings, languageCode, context} wie in voice/config.json bzw. voice/index.json */
export const elevenUrl = (voice) => `https://api.elevenlabs.io/v1/text-to-speech/${voice.id}?output_format=${voice.format || 'mp3_44100_64'}`;

export function elevenBody(voice, job, plainOnly = false) {
  const text = spoken(job.text || job.alt || (job.sy || []).map(([t]) => t).join(', '));
  const settings = { ...(voice.settings || {}) };
  // Grundtempo der Stimme mal Tempo des Auftrags (0.9 = normal, Silben langsamer)
  settings.speed = Math.max(0.7, Math.min(1.2, Number((((settings.speed || 1) * (job.speed || 0.9)) / 0.9).toFixed(2))));
  const body = { text, model_id: voice.model || 'eleven_multilingual_v2', voice_settings: settings };
  if (plainOnly) return body;
  if (voice.languageCode && body.model_id !== 'eleven_multilingual_v2') body.language_code = voice.languageCode;
  // einzelne Wörter und Silben: ein deutscher Satz davor, damit die Stimme sicher deutsch spricht
  if (voice.context && (job.ipa || !/\s/.test(text.trim()))) body.previous_text = voice.context;
  return body;
}
