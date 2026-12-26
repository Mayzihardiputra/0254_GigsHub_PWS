const { Op } = require('sequelize');

// Karakter khusus LIKE (%, _, \) dari input user dianggap sebagai teks biasa.
const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

// Pencarian "mengandung kata", tidak membedakan huruf besar/kecil.
const contains = (text) => ({ [Op.iLike]: `%${escapeLike(text)}%` });

// Pencocokan persis, tidak membedakan huruf besar/kecil.
const equalsIgnoreCase = (text) => ({ [Op.iLike]: escapeLike(text) });

// Informasi halaman yang disertakan pada response daftar.
const buildPagination = (total, page, limit) => ({
  total,
  page,
  limit,
  total_pages: Math.ceil(total / limit)
});

module.exports = { contains, equalsIgnoreCase, buildPagination };
