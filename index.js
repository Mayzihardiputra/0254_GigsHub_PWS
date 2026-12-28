require('dotenv').config({ quiet: true });

const express = require('express');
const cors = require('cors');
const connectDatabase = require('./config/db');
const chatbotPage = require('./routes/chatbotPage');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Vercel berada di balik proxy; dibutuhkan agar rate limit membaca IP asli klien.
app.set('trust proxy', 1);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Info singkat API (tanpa database).
app.get('/', (req, res) => {
  res.json({
    name: 'GigsHub API',
    version: '1.0.0',
    docs: '/api-docs',
    openapi: '/openapi.json',
    chatbot: '/chatbot'
  });
});

// Dokumentasi dan halaman chatbot dapat dibuka tanpa koneksi database.
app.use(require('./docs/swagger'));
app.use(chatbotPage);

// Koneksi database dibuat sekali saat request pertama (cocok untuk serverless Vercel).
let databasePromise = null;
app.use(async (req, res, next) => {
  try {
    if (!databasePromise) databasePromise = connectDatabase();
    await databasePromise;
    return next();
  } catch (error) {
    console.error('Database initialization failed:', error.message);
    databasePromise = null; // coba lagi pada request berikutnya
    return res.status(503).json({ message: 'Database belum dapat diakses.' });
  }
});

app.use('/api', require('./routes/api'));

app.use(notFound);
app.use(errorHandler);

// Listener hanya dijalankan di lokal; Vercel cukup mengimpor app.
if (require.main === module && !process.env.VERCEL) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
    console.log(`Swagger UI: http://localhost:${port}/api-docs`);
  });
}

module.exports = app;
