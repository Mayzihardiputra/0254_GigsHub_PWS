const db = require('../models');

/**
 * Menguji koneksi lalu menyinkronkan model ke database.
 * Secara default hanya membuat tabel yang belum ada (tidak mengubah tabel lama).
 * Set DB_SYNC_ALTER=true untuk menyesuaikan struktur tabel dengan model.
 */
async function connectDatabase() {
  await db.sequelize.authenticate();
  console.log('Database connected successfully');

  const alter = process.env.DB_SYNC_ALTER === 'true';
  await db.sequelize.sync({ alter });
  console.log(`Database synchronized${alter ? ' (alter)' : ''}`);
}

module.exports = connectDatabase;
