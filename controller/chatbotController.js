const { matchedData } = require('express-validator');
const { answer } = require('../chatbot');

/**
 * POST /api/chatbot
 * Menjawab pertanyaan User tentang event, tiket, dan pesanannya berdasarkan aturan kata kunci.
 */
async function chat(req, res) {
  const { pesan, id_event: idEvent } = matchedData(req, { locations: ['body'] });
  const {
    intent, balasan, kartu = [], saran = [], id_event: eventDibahas = null
  } = await answer({ message: pesan, idEvent, user: req.user });

  return res.status(200).json({
    message: 'Pesan berhasil dijawab.',
    data: {
      intent, balasan, kartu, saran, id_event: eventDibahas
    }
  });
}

module.exports = { chat };
