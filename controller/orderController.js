const crypto = require('crypto');
const { Op, fn, col } = require('sequelize');
const { matchedData } = require('express-validator');
const db = require('../models');
const AppError = require('../utils/AppError');
const { findOwnedEvent } = require('../utils/eventAccess');
const { expireInCategory, expireOverdue } = require('../utils/orderExpiry');
const { buildOrderCode, generateTicketCode } = require('../utils/orderCode');
const { contains, buildPagination } = require('../utils/query');

const {
  Order, TicketCategory, Event, User
} = db;

const PAYMENT_LIMIT_MS = 30 * 60 * 1000; // 30 menit (SRS 2.7)

const SALES_CLOSED_MESSAGE = {
  BELUM_DIJUAL: 'Penjualan tiket belum dibuka.',
  DITUTUP: 'Penjualan tiket sudah ditutup.',
  HABIS: 'Tiket sudah habis.'
};

const EVENT_FIELDS = [
  'id_event', 'judul', 'nama_venue', 'kota', 'alamat_venue', 'tanggal_mulai', 'tanggal_selesai', 'poster_url', 'status'
];

// Kategori tiket dan event yang disertakan pada data pesanan.
const ticketInclude = () => ({
  model: TicketCategory,
  as: 'ticket_category',
  attributes: ['id_kategori_tiket', 'nama_kategori'],
  required: true,
  include: [{ model: Event, as: 'event', attributes: EVENT_FIELDS, required: true }]
});

// Pesanan milik User yang login dan belum dihapus dari riwayat (FR-34).
const visibleOrder = (user, extra = {}) => ({ id_user: user.id_user, is_hidden: false, ...extra });

async function findMyOrder(id, user) {
  const order = await Order.findOne({
    where: visibleOrder(user, { id_order: id }),
    attributes: { exclude: ['is_hidden'] },
    include: [ticketInclude()]
  });
  if (!order) throw new AppError(404, 'Pesanan tidak ditemukan.');
  return order;
}

/**
 * Mengunci event, kategori tiket, lalu pesanan. Semua proses memakai urutan yang sama
 * agar tidak terjadi deadlock. Event cukup dikunci SHARE karena datanya hanya dibaca,
 * sehingga pesanan pada kategori berbeda tetap dapat diproses bersamaan.
 */
async function lockTicket(idKategori, transaction) {
  const target = await TicketCategory.findByPk(idKategori, { attributes: ['id_event'], transaction });
  if (!target) throw new AppError(404, 'Kategori tiket tidak ditemukan.');

  const event = await Event.findByPk(target.id_event, { transaction, lock: transaction.LOCK.SHARE });
  const category = await TicketCategory.findByPk(idKategori, { transaction, lock: transaction.LOCK.UPDATE });
  if (!event || !category) throw new AppError(404, 'Kategori tiket tidak ditemukan.');
  return { event, category };
}

async function lockMyOrder(id, user, transaction) {
  const where = visibleOrder(user, { id_order: id });
  const target = await Order.findOne({ where, attributes: ['id_kategori_tiket'], transaction });
  if (!target) throw new AppError(404, 'Pesanan tidak ditemukan.');

  const { event, category } = await lockTicket(target.id_kategori_tiket, transaction);
  const order = await Order.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
  if (!order) throw new AppError(404, 'Pesanan tidak ditemukan.');
  return { event, category, order };
}

/**
 * POST /api/orders
 * Membuat pesanan. Baris kategori dikunci (SELECT ... FOR UPDATE) sehingga pesanan yang
 * datang bersamaan diproses bergantian dan kuota tidak pernah terlampaui (FR-32, FR-33).
 */
async function create(req, res) {
  const { id_kategori_tiket: idKategori, jumlah_tiket: jumlah } = matchedData(req, { locations: ['body'] });

  const idOrder = await db.sequelize.transaction(async (transaction) => {
    const { event, category } = await lockTicket(idKategori, transaction);
    if (!event.is_active || event.status !== 'PUBLISHED') {
      throw new AppError(404, 'Kategori tiket tidak ditemukan.');
    }

    // Kuota dari pesanan yang kedaluwarsa dikembalikan sebelum sisa kuota diperiksa.
    await expireInCategory(category, transaction);

    if (category.status_penjualan !== 'DIJUAL') {
      throw new AppError(409, SALES_CLOSED_MESSAGE[category.status_penjualan]);
    }
    if (jumlah > category.maks_per_pesanan) {
      throw new AppError(422, 'Validasi input gagal.', [{
        field: 'jumlah_tiket',
        message: `Maksimal ${category.maks_per_pesanan} tiket per pesanan.`
      }]);
    }
    if (jumlah > category.sisa_kuota) {
      throw new AppError(409, `Sisa kuota tidak mencukupi. Tersisa ${category.sisa_kuota} tiket.`);
    }

    const now = new Date();
    const order = await Order.create({
      // Kode sementara; kode akhir memakai id_order yang baru tersedia setelah disimpan.
      kode_order: crypto.randomBytes(12).toString('hex'),
      id_user: req.user.id_user,
      id_kategori_tiket: idKategori,
      jumlah_tiket: jumlah,
      harga_satuan: category.harga,
      total_harga: (category.harga * jumlah).toFixed(2),
      batas_pembayaran: new Date(now.getTime() + PAYMENT_LIMIT_MS)
    }, { transaction });

    await order.update({ kode_order: buildOrderCode(order.id_order, now) }, { transaction });
    await category.update({ terjual: category.terjual + jumlah }, { transaction });
    return order.id_order;
  });

  return res.status(201).json({
    message: 'Pesanan berhasil dibuat. Selesaikan pembayaran dalam 30 menit.',
    data: await findMyOrder(idOrder, req.user)
  });
}

/**
 * GET /api/orders
 * Riwayat pesanan User, dengan pencarian kode order / judul event dan filter status (FR-34, FR-39).
 */
async function getMine(req, res) {
  const {
    q, status, page, limit
  } = matchedData(req, { locations: ['query'] });
  await expireOverdue({ order: { id_user: req.user.id_user } });

  const where = visibleOrder(req.user);
  if (status) where.status_order = status;
  if (q) where[Op.or] = [{ kode_order: contains(q) }, { '$ticket_category.event.judul$': contains(q) }];

  const { rows, count } = await Order.findAndCountAll({
    where,
    attributes: { exclude: ['is_hidden'] },
    include: [ticketInclude()],
    order: [['id_order', 'DESC']],
    limit,
    offset: (page - 1) * limit,
    subQuery: false
  });

  return res.status(200).json({
    message: 'Riwayat pesanan berhasil diambil.',
    data: rows,
    pagination: buildPagination(count, page, limit)
  });
}

/**
 * GET /api/orders/:id
 * Detail pesanan milik User (FR-34).
 */
async function getDetail(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  await expireOverdue({ order: { id_order: id, id_user: req.user.id_user } });

  return res.status(200).json({
    message: 'Detail pesanan berhasil diambil.',
    data: await findMyOrder(id, req.user)
  });
}

/**
 * PATCH /api/orders/:id/pay
 * Pembayaran simulasi: status menjadi LUNAS dan kode E-Ticket diterbitkan (FR-35).
 */
async function pay(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });

  // Diproses di luar transaksi pembayaran agar status KEDALUWARSA tetap tersimpan
  // meskipun pembayarannya ditolak.
  await expireOverdue({ order: { id_order: id, id_user: req.user.id_user } });

  await db.sequelize.transaction(async (transaction) => {
    const { event, order } = await lockMyOrder(id, req.user, transaction);
    const now = new Date();

    if (order.status_order === 'KEDALUWARSA'
      || (order.status_order === 'MENUNGGU_PEMBAYARAN' && order.batas_pembayaran <= now)) {
      throw new AppError(409, 'Batas pembayaran sudah lewat. Silakan buat pesanan baru.');
    }
    if (order.status_order !== 'MENUNGGU_PEMBAYARAN') {
      throw new AppError(409, `Pesanan berstatus ${order.status_order} tidak dapat dibayar.`);
    }
    if (!event.is_active || event.status !== 'PUBLISHED') {
      throw new AppError(409, 'Pesanan tidak dapat dibayar karena event sudah selesai atau dibatalkan.');
    }

    await order.update({
      status_order: 'LUNAS',
      tanggal_bayar: now,
      kode_eticket: generateTicketCode()
    }, { transaction });
  });

  return res.status(200).json({
    message: 'Pembayaran berhasil (simulasi). E-Ticket sudah terbit.',
    data: await findMyOrder(id, req.user)
  });
}

/**
 * PATCH /api/orders/:id/cancel
 * Membatalkan pesanan yang belum dibayar dan mengembalikan kuota dalam satu transaksi (FR-36).
 */
async function cancel(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  await expireOverdue({ order: { id_order: id, id_user: req.user.id_user } });

  await db.sequelize.transaction(async (transaction) => {
    const { category, order } = await lockMyOrder(id, req.user, transaction);
    if (order.status_order !== 'MENUNGGU_PEMBAYARAN') {
      throw new AppError(409, `Pesanan berstatus ${order.status_order} tidak dapat dibatalkan.`);
    }

    await order.update({ status_order: 'DIBATALKAN' }, { transaction });
    await category.update({ terjual: category.terjual - order.jumlah_tiket }, { transaction });
  });

  return res.status(200).json({
    message: 'Pesanan berhasil dibatalkan.',
    data: await findMyOrder(id, req.user)
  });
}

/**
 * DELETE /api/orders/:id
 * Menyembunyikan pesanan DIBATALKAN / KEDALUWARSA dari riwayat (soft-delete, FR-38).
 */
async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  await expireOverdue({ order: { id_order: id, id_user: req.user.id_user } });

  const order = await findMyOrder(id, req.user);
  if (!['DIBATALKAN', 'KEDALUWARSA'].includes(order.status_order)) {
    throw new AppError(409, 'Hanya pesanan DIBATALKAN atau KEDALUWARSA yang dapat dihapus dari riwayat.');
  }

  await order.update({ is_hidden: true });
  return res.status(200).json({ message: 'Pesanan berhasil dihapus dari riwayat.' });
}

// Ringkasan pesanan LUNAS pada satu event: tiket terjual, pendapatan, dan check-in (FR-34).
async function buildSummary(categoryIds) {
  const groups = await Order.findAll({
    attributes: [
      'status_checkin',
      [fn('COUNT', col('id_order')), 'pesanan'],
      [fn('SUM', col('jumlah_tiket')), 'tiket'],
      [fn('SUM', col('total_harga')), 'pendapatan']
    ],
    where: { id_kategori_tiket: categoryIds, status_order: 'LUNAS' },
    group: ['status_checkin'],
    raw: true
  });

  const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key]), 0);
  const sudah = groups.filter((row) => row.status_checkin === 'SUDAH');
  return {
    pesanan_lunas: sum(groups, 'pesanan'),
    tiket_terjual: sum(groups, 'tiket'),
    pendapatan: sum(groups, 'pendapatan'),
    pesanan_checkin: sum(sudah, 'pesanan'),
    tiket_checkin: sum(sudah, 'tiket')
  };
}

/**
 * GET /api/organizer/events/:id/orders
 * Pesanan pada event milik Organizer beserta ringkasan penjualan (FR-34, FR-41).
 */
async function getByEvent(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const {
    q, status, checkin, page, limit
  } = matchedData(req, { locations: ['query'] });
  await findOwnedEvent(id, req.user);
  await expireOverdue({ category: { id_event: id } });

  const categories = await TicketCategory.findAll({ attributes: ['id_kategori_tiket'], where: { id_event: id } });
  const categoryIds = categories.map((category) => category.id_kategori_tiket);

  const where = { id_kategori_tiket: categoryIds };
  if (status) where.status_order = status;
  if (checkin) where.status_checkin = checkin;
  if (q) where[Op.or] = [{ kode_order: contains(q) }, { '$user.nama$': contains(q) }];

  const [{ rows, count }, ringkasan] = await Promise.all([
    Order.findAndCountAll({
      where,
      attributes: { exclude: ['is_hidden'] },
      include: [
        { model: User, as: 'user', attributes: ['id_user', 'nama', 'email', 'no_telepon'] },
        { model: TicketCategory, as: 'ticket_category', attributes: ['id_kategori_tiket', 'nama_kategori'] }
      ],
      order: [['id_order', 'DESC']],
      limit,
      offset: (page - 1) * limit,
      subQuery: false
    }),
    buildSummary(categoryIds)
  ]);

  return res.status(200).json({
    message: 'Daftar pesanan event berhasil diambil.',
    ringkasan,
    data: rows,
    pagination: buildPagination(count, page, limit)
  });
}

/**
 * PATCH /api/organizer/orders/check-in
 * Mencatat kehadiran penonton berdasarkan kode E-Ticket (FR-40).
 */
async function checkIn(req, res) {
  const { kode_eticket: kode } = matchedData(req, { locations: ['body'] });

  const order = await Order.findOne({
    where: { kode_eticket: kode },
    attributes: { exclude: ['is_hidden'] },
    include: [
      { model: User, as: 'user', attributes: ['id_user', 'nama'] },
      {
        model: TicketCategory,
        as: 'ticket_category',
        attributes: ['id_kategori_tiket', 'nama_kategori'],
        include: [{ model: Event, as: 'event', attributes: ['id_event', 'id_organizer', 'judul', 'status'] }]
      }
    ]
  });

  if (!order) throw new AppError(404, 'Kode E-Ticket tidak ditemukan.');
  const { event } = order.ticket_category;
  if (event.id_organizer !== req.user.id_user) {
    throw new AppError(403, 'E-Ticket ini bukan untuk event Anda.');
  }
  if (order.status_order !== 'LUNAS') throw new AppError(409, 'Pesanan belum LUNAS.');
  if (event.status === 'DIBATALKAN') throw new AppError(409, 'Event sudah dibatalkan.');

  // Syarat BELUM ikut di WHERE agar dua petugas tidak dapat memakai tiket yang sama bersamaan.
  const waktu = new Date();
  const [updated] = await Order.update(
    { status_checkin: 'SUDAH', waktu_checkin: waktu },
    { where: { id_order: order.id_order, status_checkin: 'BELUM' } }
  );
  if (updated === 0) throw new AppError(409, 'E-Ticket sudah digunakan untuk check-in.');

  order.set({ status_checkin: 'SUDAH', waktu_checkin: waktu });
  return res.status(200).json({ message: 'Check-in berhasil.', data: order });
}

module.exports = {
  create, getMine, getDetail, pay, cancel, remove, getByEvent, checkIn
};
