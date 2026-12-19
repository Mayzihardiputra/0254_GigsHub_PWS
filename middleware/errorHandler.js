const AppError = require('../utils/AppError');

// 404 untuk route yang tidak terdaftar.
function notFound(req, res) {
  res.status(404).json({
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`
  });
}

// Penanganan error terpusat. Format badan error: { message, errors } (SRS 4.4).
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Error yang sengaja dilempar aplikasi.
  if (err instanceof AppError) {
    const body = { message: err.message };
    if (err.errors) body.errors = err.errors;
    return res.status(err.statusCode).json(body);
  }

  // Body JSON tidak valid.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Format JSON pada body request tidak valid.' });
  }

  // Pelanggaran constraint unik (misal email ganda).
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      message: 'Data sudah ada (melanggar batasan unik).',
      errors: err.errors.map((e) => ({ field: e.path, message: e.message }))
    });
  }

  // Validasi level model Sequelize.
  if (err.name === 'SequelizeValidationError') {
    return res.status(422).json({
      message: 'Validasi data gagal.',
      errors: err.errors.map((e) => ({ field: e.path, message: e.message }))
    });
  }

  // Data masih direferensikan tabel lain / referensi tidak ada.
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(409).json({ message: 'Data masih berelasi dengan data lain.' });
  }

  console.error(err);
  return res.status(500).json({
    message: process.env.NODE_ENV === 'production'
      ? 'Terjadi kesalahan pada server.'
      : err.message || 'Terjadi kesalahan pada server.'
  });
}

module.exports = { notFound, errorHandler };
