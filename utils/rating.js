const { fn, col } = require('sequelize');
const db = require('../models');

/**
 * Ringkasan rating satu event: rata-rata, jumlah ulasan, dan jumlah per bintang (FR-14, FR-44).
 */
async function getRatingSummary(idEvent) {
  const rows = await db.Review.findAll({
    attributes: ['rating', [fn('COUNT', col('id_review')), 'jumlah']],
    where: { id_event: idEvent },
    group: ['rating'],
    raw: true
  });

  const distribusi = {
    1: 0, 2: 0, 3: 0, 4: 0, 5: 0
  };
  rows.forEach((row) => { distribusi[row.rating] = Number(row.jumlah); });

  const jumlah = rows.reduce((total, row) => total + Number(row.jumlah), 0);
  const total = rows.reduce((sum, row) => sum + row.rating * Number(row.jumlah), 0);
  return {
    rata_rata_rating: jumlah > 0 ? Number((total / jumlah).toFixed(1)) : null,
    jumlah_ulasan: jumlah,
    distribusi_rating: distribusi
  };
}

module.exports = { getRatingSummary };
