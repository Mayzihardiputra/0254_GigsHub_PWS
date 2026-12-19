// Menyesuaikan struktur tabel database dengan model Sequelize.
// Jalankan: npm run db:sync
require('dotenv').config({ quiet: true });
const db = require('../models');

(async () => {
  try {
    await db.sequelize.authenticate();
    await db.sequelize.sync({ alter: true });
    console.log('Sinkronisasi tabel selesai:', Object.keys(db.sequelize.models).join(', '));
  } catch (error) {
    console.error('Sinkronisasi gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
})();
