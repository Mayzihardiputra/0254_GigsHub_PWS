const { rateLimit } = require('express-rate-limit');

// Maksimal 5 percobaan login per menit per alamat IP (NFR-16).
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Terlalu banyak percobaan login. Coba lagi dalam 1 menit.' }
});

module.exports = { loginLimiter };
