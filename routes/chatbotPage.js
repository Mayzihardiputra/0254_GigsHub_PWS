const fs = require('fs');
const path = require('path');
const express = require('express');

const router = express.Router();

// Halaman dibaca sekali saat server dimulai. Path ditulis langsung agar ikut dibawa bundler Vercel.
const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'chatbot.html'), 'utf8');

// Tampilan chatbot. Login dan pertanyaan tetap diproses oleh /api.
router.get('/chatbot', (req, res) => {
  res.type('html').send(page);
});

module.exports = router;
