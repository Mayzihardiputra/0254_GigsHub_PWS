const { Op } = require('sequelize');
const { matchedData } = require('express-validator');
const db = require('../models');
const AppError = require('../utils/AppError');
const { findOwnedEvent, findReadableEvent } = require('../utils/eventAccess');
const { contains, equalsIgnoreCase } = require('../utils/query');

const { Lineup } = db;

const formatJam = (date) => new Date(date).toLocaleTimeString('id-ID', {
  hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'
});

/**
 * Validasi jadwal lineup (FR-20): selesai > mulai, berada dalam jadwal event,
 * dan tidak bentrok dengan lineup lain pada panggung yang sama.
 */
async function assertSchedule(event, lineup, transaction, excludeId = null) {
  const mulai = new Date(lineup.waktu_mulai);
  const selesai = new Date(lineup.waktu_selesai);
  const fail = (field, message) => {
    throw new AppError(422, 'Validasi jadwal lineup gagal.', [{ field, message }]);
  };

  if (selesai <= mulai) {
    fail('waktu_selesai', 'Waktu selesai harus lebih besar dari waktu mulai.');
  }
  if (mulai < event.tanggal_mulai) {
    fail('waktu_mulai', 'Waktu mulai lebih awal dari jadwal event.');
  }
  if (selesai > event.tanggal_selesai) {
    fail('waktu_selesai', 'Waktu selesai melewati jadwal event.');
  }

  // Dua jadwal bentrok bila: mulai A < selesai B DAN selesai A > mulai B.
  const where = {
    id_event: event.id_event,
    panggung: equalsIgnoreCase(lineup.panggung),
    waktu_mulai: { [Op.lt]: selesai },
    waktu_selesai: { [Op.gt]: mulai }
  };
  if (excludeId) where.id_lineup = { [Op.ne]: excludeId };

  const bentrok = await Lineup.findOne({ where, transaction });
  if (bentrok) {
    fail('waktu_mulai', `Bentrok dengan ${bentrok.nama_artis} di ${bentrok.panggung} `
      + `(${formatJam(bentrok.waktu_mulai)}-${formatJam(bentrok.waktu_selesai)} WIB).`);
  }
}

async function findLineup(id, transaction) {
  const lineup = await Lineup.findByPk(id, { transaction });
  if (!lineup) throw new AppError(404, 'Lineup tidak ditemukan.');
  return lineup;
}

/**
 * GET /api/events/:id/lineups
 * Rundown event, dapat dicari menurut artis/genre dan difilter per panggung (FR-21, FR-24).
 */
async function getByEvent(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const { q, panggung } = matchedData(req, { locations: ['query'] });
  await findReadableEvent(id, req.user);

  const where = { id_event: id };
  if (q) where[Op.or] = [{ nama_artis: contains(q) }, { genre: contains(q) }];
  if (panggung) where.panggung = equalsIgnoreCase(panggung);

  const lineups = await Lineup.findAll({
    where,
    order: [['waktu_mulai', 'ASC'], ['urutan_tampil', 'ASC']]
  });

  return res.status(200).json({ message: 'Daftar lineup berhasil diambil.', data: lineups });
}

/**
 * POST /api/events/:id/lineups
 * Menambah lineup pada event milik Organizer (FR-19).
 */
async function create(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });

  const lineup = await db.sequelize.transaction(async (transaction) => {
    // Event dikunci agar dua request bersamaan tidak lolos cek bentrok sekaligus.
    const event = await findOwnedEvent(id, req.user, { transaction, lock: transaction.LOCK.UPDATE });
    await assertSchedule(event, data, transaction);
    return Lineup.create({ ...data, id_event: id }, { transaction });
  });

  return res.status(201).json({ message: 'Lineup berhasil ditambahkan.', data: lineup });
}

/**
 * PUT /api/lineups/:id
 * Mengubah lineup dengan validasi jadwal yang sama (FR-22).
 */
async function update(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });
  if (Object.keys(data).length === 0) throw new AppError(422, 'Tidak ada data yang diubah.');

  const lineup = await db.sequelize.transaction(async (transaction) => {
    const { id_event: idEvent } = await findLineup(id, transaction);
    const event = await findOwnedEvent(idEvent, req.user, { transaction, lock: transaction.LOCK.UPDATE });

    // Dibaca ulang setelah event terkunci agar memakai data terbaru.
    const current = await findLineup(id, transaction);
    await assertSchedule(event, { ...current.toJSON(), ...data }, transaction, id);
    return current.update(data, { transaction });
  });

  return res.status(200).json({ message: 'Lineup berhasil diperbarui.', data: lineup });
}

/**
 * DELETE /api/lineups/:id
 * Menghapus lineup; ditolak bila event sudah SELESAI (FR-23).
 */
async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });

  const lineup = await findLineup(id);
  const event = await findOwnedEvent(lineup.id_event, req.user);
  if (event.status === 'SELESAI') {
    throw new AppError(409, 'Lineup pada event yang sudah SELESAI tidak dapat dihapus.');
  }

  await lineup.destroy();
  return res.status(200).json({ message: 'Lineup berhasil dihapus.' });
}

module.exports = {
  getByEvent, create, update, remove
};
