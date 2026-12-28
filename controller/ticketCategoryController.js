const { Op } = require('sequelize');
const { matchedData } = require('express-validator');
const db = require('../models');
const AppError = require('../utils/AppError');
const { findOwnedEvent, findReadableEvent } = require('../utils/eventAccess');
const { expireInCategory, expireOverdue } = require('../utils/orderExpiry');
const { contains, equalsIgnoreCase } = require('../utils/query');

const { TicketCategory, Order } = db;

// Periode jual harus berurutan dan berakhir sebelum event dimulai (FR-26).
function assertSalesPeriod(event, { mulai_jual: mulai, akhir_jual: akhir }) {
  const fail = (message) => {
    throw new AppError(422, 'Validasi periode jual gagal.', [{ field: 'akhir_jual', message }]);
  };

  if (new Date(akhir) <= new Date(mulai)) fail('Akhir jual harus lebih besar dari mulai jual.');
  if (new Date(akhir) > event.tanggal_mulai) fail('Akhir jual tidak boleh melewati tanggal mulai event.');
}

// Nama kategori unik dalam satu event, "VIP" dan "vip" dianggap sama (FR-26).
async function assertUniqueName(idEvent, nama, transaction, excludeId = null) {
  const where = { id_event: idEvent, nama_kategori: equalsIgnoreCase(nama) };
  if (excludeId) where.id_kategori_tiket = { [Op.ne]: excludeId };

  if (await TicketCategory.count({ where, transaction }) > 0) {
    throw new AppError(409, `Kategori tiket "${nama}" sudah ada pada event ini.`);
  }
}

async function findCategory(id, options = {}) {
  const category = await TicketCategory.findByPk(id, options);
  if (!category) throw new AppError(404, 'Kategori tiket tidak ditemukan.');
  return category;
}

/**
 * GET /api/events/:id/ticket-categories
 * Daftar kategori tiket beserta sisa kuota dan status penjualan (FR-27, FR-30).
 * User hanya melihat kategori yang aktif.
 */
async function getByEvent(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const { q, status } = matchedData(req, { locations: ['query'] });
  await findReadableEvent(id, req.user);
  await expireOverdue({ category: { id_event: id } }); // agar sisa_kuota akurat

  const where = { id_event: id };
  if (req.user.role === 'USER') where.is_active = true;
  if (q) where.nama_kategori = contains(q);

  const categories = await TicketCategory.findAll({
    where,
    order: [['harga', 'ASC'], ['id_kategori_tiket', 'ASC']]
  });

  // status_penjualan dihitung dari waktu server, jadi difilter setelah data diambil.
  const data = status
    ? categories.filter((category) => category.status_penjualan === status)
    : categories;

  return res.status(200).json({ message: 'Daftar kategori tiket berhasil diambil.', data });
}

/**
 * POST /api/events/:id/ticket-categories
 * Menambah kategori tiket dengan terjual = 0 (FR-25, FR-26).
 */
async function create(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });

  const category = await db.sequelize.transaction(async (transaction) => {
    const event = await findOwnedEvent(id, req.user, { transaction, lock: transaction.LOCK.UPDATE });
    assertSalesPeriod(event, data);
    await assertUniqueName(id, data.nama_kategori, transaction);
    return TicketCategory.create({ ...data, id_event: id }, { transaction });
  });

  return res.status(201).json({ message: 'Kategori tiket berhasil ditambahkan.', data: category });
}

/**
 * PUT /api/ticket-categories/:id
 * Kuota tidak boleh di bawah jumlah terjual, dan harga terkunci bila sudah ada pesanan (FR-28).
 */
async function update(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });
  if (Object.keys(data).length === 0) throw new AppError(422, 'Tidak ada data yang diubah.');

  const category = await db.sequelize.transaction(async (transaction) => {
    const { id_event: idEvent } = await findCategory(id, { transaction });
    const event = await findOwnedEvent(idEvent, req.user, { transaction, lock: transaction.LOCK.UPDATE });

    // Baris kategori dikunci agar nilai terjual tidak berubah selama pemeriksaan.
    const current = await findCategory(id, { transaction, lock: transaction.LOCK.UPDATE });

    await expireInCategory(current, transaction);

    if (data.kuota !== undefined && data.kuota < current.terjual) {
      throw new AppError(409, `Kuota tidak boleh kurang dari jumlah tiket terjual (${current.terjual}).`);
    }
    if (data.harga !== undefined && data.harga !== current.harga
      && await Order.count({ where: { id_kategori_tiket: id }, transaction }) > 0) {
      throw new AppError(409, 'Harga tidak dapat diubah karena kategori sudah memiliki pesanan.');
    }
    if (data.mulai_jual || data.akhir_jual) {
      assertSalesPeriod(event, {
        mulai_jual: data.mulai_jual || current.mulai_jual,
        akhir_jual: data.akhir_jual || current.akhir_jual
      });
    }
    if (data.nama_kategori) await assertUniqueName(idEvent, data.nama_kategori, transaction, id);

    return current.update(data, { transaction });
  });

  return res.status(200).json({ message: 'Kategori tiket berhasil diperbarui.', data: category });
}

/**
 * DELETE /api/ticket-categories/:id
 * Hanya untuk kategori yang belum memiliki pesanan (FR-29).
 */
async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });

  const category = await findCategory(id);
  await findOwnedEvent(category.id_event, req.user);

  if (await Order.count({ where: { id_kategori_tiket: id } }) > 0) {
    throw new AppError(409, 'Kategori sudah memiliki pesanan. Nonaktifkan penjualan dengan is_active = false.');
  }

  await category.destroy();
  return res.status(200).json({ message: 'Kategori tiket berhasil dihapus.' });
}

module.exports = {
  getByEvent, create, update, remove
};
