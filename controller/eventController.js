const { Op, fn, col } = require('sequelize');
const { matchedData } = require('express-validator');
const db = require('../models');
const AppError = require('../utils/AppError');
const { findOwnedEvent, findReadableEvent } = require('../utils/eventAccess');
const { expireOverdue } = require('../utils/orderExpiry');
const { contains, equalsIgnoreCase, buildPagination } = require('../utils/query');

const {
  Event, Lineup, TicketCategory, Order, Review, User
} = db;

// Perpindahan status yang diizinkan (FR-15).
const STATUS_TRANSITIONS = {
  DRAFT: ['PUBLISHED'],
  PUBLISHED: ['SELESAI', 'DIBATALKAN'],
  SELESAI: [],
  DIBATALKAN: []
};

function assertDateOrder(mulai, selesai) {
  if (new Date(selesai) < new Date(mulai)) {
    throw new AppError(422, 'Validasi input gagal.', [{
      field: 'tanggal_selesai',
      message: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.'
    }]);
  }
}

// Jadwal baru tidak boleh membuat lineup atau periode jual yang sudah ada menjadi tidak valid.
async function assertScheduleFitsChildren(event, mulai, selesai, transaction) {
  const lineupDiLuar = await Lineup.count({
    where: {
      id_event: event.id_event,
      [Op.or]: [{ waktu_mulai: { [Op.lt]: mulai } }, { waktu_selesai: { [Op.gt]: selesai } }]
    },
    transaction
  });
  if (lineupDiLuar > 0) {
    throw new AppError(409, `Jadwal tidak dapat diubah: ${lineupDiLuar} lineup berada di luar jadwal baru.`);
  }

  const kategoriMelewati = await TicketCategory.count({
    where: { id_event: event.id_event, akhir_jual: { [Op.gt]: mulai } },
    transaction
  });
  if (kategoriMelewati > 0) {
    throw new AppError(409, `Jadwal tidak dapat diubah: periode jual ${kategoriMelewati} kategori tiket melewati tanggal mulai baru.`);
  }
}

// Kondisi pencarian judul, venue, kota, atau nama artis (FR-17).
async function buildSearchCondition(q) {
  const lineups = await Lineup.findAll({
    attributes: ['id_event'],
    where: { nama_artis: contains(q) },
    group: ['id_event']
  });

  return {
    [Op.or]: [
      { judul: contains(q) },
      { nama_venue: contains(q) },
      { kota: contains(q) },
      { id_event: { [Op.in]: lineups.map((lineup) => lineup.id_event) } }
    ]
  };
}

async function findEventPage(where, { q, page, limit }, order) {
  const fullWhere = q ? { [Op.and]: [where, await buildSearchCondition(q)] } : where;

  const { rows, count } = await Event.findAndCountAll({
    where: fullWhere,
    include: [{ model: User, as: 'organizer', attributes: ['id_user', 'nama'] }],
    order,
    limit,
    offset: (page - 1) * limit
  });

  return { data: rows, pagination: buildPagination(count, page, limit) };
}

/**
 * GET /api/events
 * Katalog event PUBLISHED untuk User, dengan pencarian dan filter (FR-13, FR-17).
 */
async function getCatalog(req, res) {
  const params = matchedData(req, { locations: ['query'] });

  const where = { status: 'PUBLISHED', is_active: true };
  if (params.genre) where.genre = equalsIgnoreCase(params.genre);
  if (params.kota) where.kota = equalsIgnoreCase(params.kota);

  const result = await findEventPage(where, params, [['tanggal_mulai', 'ASC'], ['id_event', 'ASC']]);
  return res.status(200).json({ message: 'Katalog event berhasil diambil.', ...result });
}

/**
 * GET /api/organizer/events
 * Semua event milik Organizer yang login, pada semua status (FR-13, FR-17).
 */
async function getMine(req, res) {
  const params = matchedData(req, { locations: ['query'] });

  const where = { id_organizer: req.user.id_user, is_active: true };
  if (params.status) where.status = params.status;

  const result = await findEventPage(where, params, [['created_at', 'DESC'], ['id_event', 'DESC']]);
  return res.status(200).json({ message: 'Daftar event berhasil diambil.', ...result });
}

/**
 * GET /api/events/:id
 * Detail event beserta lineup, kategori tiket, harga terendah, dan rata-rata rating (FR-14).
 */
async function getDetail(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const event = await findReadableEvent(id, req.user);
  await expireOverdue({ category: { id_event: id } }); // agar sisa_kuota akurat

  // User hanya melihat kategori tiket yang aktif (FR-27).
  const categoryWhere = { id_event: id };
  if (req.user.role === 'USER') categoryWhere.is_active = true;

  const [organizer, lineups, categories, rating] = await Promise.all([
    User.findByPk(event.id_organizer, { attributes: ['id_user', 'nama'] }),
    Lineup.findAll({ where: { id_event: id }, order: [['waktu_mulai', 'ASC'], ['urutan_tampil', 'ASC']] }),
    TicketCategory.findAll({ where: categoryWhere, order: [['harga', 'ASC'], ['id_kategori_tiket', 'ASC']] }),
    Review.findOne({
      attributes: [[fn('AVG', col('rating')), 'rata_rata'], [fn('COUNT', col('id_review')), 'jumlah']],
      where: { id_event: id },
      raw: true
    })
  ]);

  const hargaAktif = categories.filter((item) => item.is_active).map((item) => item.harga);

  return res.status(200).json({
    message: 'Detail event berhasil diambil.',
    data: {
      ...event.toJSON(),
      organizer,
      lineups,
      ticket_categories: categories,
      harga_terendah: hargaAktif.length ? Math.min(...hargaAktif) : null,
      rata_rata_rating: rating.rata_rata === null ? null : Number(Number(rating.rata_rata).toFixed(1)),
      jumlah_ulasan: Number(rating.jumlah)
    }
  });
}

/**
 * POST /api/events
 * Menambah event milik Organizer yang login (FR-11, FR-12).
 */
async function create(req, res) {
  const data = matchedData(req, { locations: ['body'] });
  assertDateOrder(data.tanggal_mulai, data.tanggal_selesai);

  const event = await Event.create({ ...data, id_organizer: req.user.id_user });
  return res.status(201).json({ message: 'Event berhasil dibuat.', data: event });
}

/**
 * PUT /api/events/:id
 * Mengubah data dan/atau status event (FR-15). Field yang tidak dikirim tidak berubah.
 */
async function update(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });
  if (Object.keys(data).length === 0) throw new AppError(422, 'Tidak ada data yang diubah.');

  const event = await db.sequelize.transaction(async (transaction) => {
    // Baris event dikunci agar jadwal tidak berubah bersamaan dengan penambahan lineup/tiket.
    const current = await findOwnedEvent(id, req.user, { transaction, lock: transaction.LOCK.UPDATE });

    if (data.status && data.status !== current.status
      && !STATUS_TRANSITIONS[current.status].includes(data.status)) {
      throw new AppError(409, `Status event tidak dapat diubah dari ${current.status} ke ${data.status}.`);
    }

    if (data.tanggal_mulai || data.tanggal_selesai) {
      const mulai = data.tanggal_mulai || current.tanggal_mulai;
      const selesai = data.tanggal_selesai || current.tanggal_selesai;
      assertDateOrder(mulai, selesai);
      await assertScheduleFitsChildren(current, mulai, selesai, transaction);
    }

    return current.update(data, { transaction });
  });

  return res.status(200).json({ message: 'Event berhasil diperbarui.', data: event });
}

/**
 * DELETE /api/events/:id
 * Soft-delete event; ditolak bila masih ada pesanan aktif (FR-16).
 */
async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  await findOwnedEvent(id, req.user);
  await expireOverdue({ category: { id_event: id } }); // pesanan kedaluwarsa bukan pesanan aktif

  await db.sequelize.transaction(async (transaction) => {
    const event = await findOwnedEvent(id, req.user, { transaction, lock: transaction.LOCK.UPDATE });

    const pesananAktif = await Order.count({
      where: { status_order: ['MENUNGGU_PEMBAYARAN', 'LUNAS'] },
      include: [{ model: TicketCategory, as: 'ticket_category', where: { id_event: id }, required: true }],
      transaction
    });
    if (pesananAktif > 0) {
      throw new AppError(409, 'Event tidak dapat dihapus karena masih memiliki pesanan aktif.');
    }

    await event.update({ is_active: false }, { transaction });
  });

  return res.status(200).json({ message: 'Event berhasil dihapus.' });
}

module.exports = {
  getCatalog, getMine, getDetail, create, update, remove
};
