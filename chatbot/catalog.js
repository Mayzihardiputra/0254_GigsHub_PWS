const db = require('../models');
const { normalize, toWords, hasPhrase } = require('./text');

const { Event, Lineup } = db;

/**
 * Event yang boleh diketahui User: PUBLISHED dan SELESAI. Event DRAFT tidak pernah dimuat,
 * sehingga tidak mungkin muncul pada jawaban chatbot.
 */
async function loadEvents() {
  return Event.findAll({
    where: { is_active: true, status: ['PUBLISHED', 'SELESAI'] },
    include: [{ model: Lineup, as: 'lineups', attributes: ['nama_artis', 'panggung', 'waktu_mulai', 'waktu_selesai'] }],
    order: [['tanggal_mulai', 'DESC'], ['id_event', 'DESC'], [{ model: Lineup, as: 'lineups' }, 'waktu_mulai', 'ASC']],
    limit: 200
  });
}

const isUpcoming = (event) => event.status === 'PUBLISHED' && event.tanggal_selesai >= new Date();

/**
 * Mencari event yang disebut dalam pertanyaan. Judul boleh tidak lengkap asalkan minimal
 * dua kata dan 60% judulnya disebut, misalnya "rock night" untuk "Jakarta Rock Night".
 * `full` bernilai TRUE bila judul disebut lengkap.
 */
function findMentionedEvent(text, events) {
  const words = new Set(toWords(text));
  let best = null;
  let tie = false;

  events.forEach((event) => {
    const title = normalize(event.judul);
    const titleWords = [...new Set(toWords(title))];
    const found = titleWords.filter((word) => words.has(word)).length;
    const full = hasPhrase(text, title);
    if (!full && (found < 2 || found / titleWords.length < 0.6)) return;

    // Judul lengkap yang terpanjang diutamakan; berikutnya kecocokan terbesar.
    const score = full ? 100 + title.length : found / titleWords.length;
    if (!best || score > best.score) {
      best = { event, full, score };
      tie = false;
    } else if (score === best.score && !(isUpcoming(best.event) && !isUpcoming(event))) {
      if (isUpcoming(event) && !isUpcoming(best.event)) best = { event, full, score };
      else tie = true;
    }
  });

  return best && !(tie && !best.full) ? best : null;
}

// Artis yang namanya disebut lengkap, beserta event tempat ia tampil.
function findMentionedArtist(text, events) {
  for (const event of [...events].sort((a, b) => isUpcoming(b) - isUpcoming(a))) {
    const lineup = event.lineups.find((item) => hasPhrase(text, normalize(item.nama_artis)));
    if (lineup) return { event, lineup };
  }
  return null;
}

// Nilai kolom (genre atau kota) yang disebut dalam pertanyaan.
function findMentionedValue(text, events, column) {
  const event = events.find((item) => hasPhrase(text, normalize(item[column])));
  return event ? event[column] : null;
}

// Kata dari nama event, artis, genre, dan kota untuk perbaikan salah ketik.
function buildVocabulary(events) {
  return events.flatMap((event) => [
    event.judul, event.genre, event.kota, ...event.lineups.map((lineup) => lineup.nama_artis)
  ]).flatMap((text) => toWords(normalize(text)));
}

module.exports = {
  loadEvents, isUpcoming, findMentionedEvent, findMentionedArtist, findMentionedValue, buildVocabulary
};
