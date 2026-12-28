const { Op } = require('sequelize');
const db = require('../models');

const { Order, TicketCategory } = db;

// Pesanan belum dibayar yang sudah melewati batas pembayaran.
const overdue = () => ({
  status_order: 'MENUNGGU_PEMBAYARAN',
  batas_pembayaran: { [Op.lte]: new Date() }
});

/**
 * Mengubah pesanan yang lewat batas menjadi KEDALUWARSA dan mengembalikan kuotanya (FR-37).
 * Baris `category` harus sudah dikunci (FOR UPDATE) oleh transaksi pemanggil.
 */
async function expireInCategory(category, transaction) {
  const [, orders] = await Order.update({ status_order: 'KEDALUWARSA' }, {
    where: { ...overdue(), id_kategori_tiket: category.id_kategori_tiket },
    returning: true,
    transaction
  });

  const jumlah = orders.reduce((total, order) => total + order.jumlah_tiket, 0);
  if (jumlah > 0) await category.update({ terjual: category.terjual - jumlah }, { transaction });
}

/**
 * Memproses pesanan kedaluwarsa sebelum data dibaca. Vercel (serverless) tidak menjalankan
 * penjadwal terus-menerus, jadi pemeriksaan dilakukan saat pesanan diakses (FR-37).
 * Cakupan dapat dibatasi, contoh: { order: { id_user: 1 } } atau { category: { id_event: 1 } }.
 */
async function expireOverdue({ order = {}, category = {} }) {
  const affected = await TicketCategory.findAll({
    attributes: ['id_kategori_tiket'],
    where: category,
    include: [{
      model: Order, as: 'orders', attributes: [], where: { ...overdue(), ...order }, required: true
    }],
    group: ['TicketCategory.id_kategori_tiket'],
    order: [['id_kategori_tiket', 'ASC']]
  });

  for (const { id_kategori_tiket: id } of affected) {
    await db.sequelize.transaction(async (transaction) => {
      const locked = await TicketCategory.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (locked) await expireInCategory(locked, transaction);
    });
  }
}

module.exports = { expireInCategory, expireOverdue };
