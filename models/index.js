'use strict';

const fs = require('fs');
const path = require('path');
const pg = require('pg');
const Sequelize = require('sequelize');

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || 'development';
const config = require(path.join(__dirname, '..', 'config', 'config.js'))[env];
const db = {};

let sequelize;
if (config.use_env_variable) {
  const connectionUrl = process.env[config.use_env_variable];
  if (!connectionUrl) {
    throw new Error(`Environment variable ${config.use_env_variable} belum diisi.`);
  }

  // sslmode di URL Supabase dihapus karena SSL diatur lewat dialectOptions.
  const url = new URL(connectionUrl);
  url.searchParams.delete('sslmode');

  sequelize = new Sequelize(url.toString(), {
    ...config,
    dialectModule: pg, // wajib agar bundler Vercel menyertakan driver pg
    dialectOptions: {
      ssl: { require: true, rejectUnauthorized: false }
    }
  });
} else {
  sequelize = new Sequelize(config.database, config.username, config.password, {
    ...config,
    dialectModule: pg
  });
}

// Memuat seluruh file model di folder ini secara otomatis.
fs.readdirSync(__dirname)
  .filter((file) => file.indexOf('.') !== 0 && file !== basename && file.slice(-3) === '.js')
  .forEach((file) => {
    const model = require(path.join(__dirname, file))(sequelize, Sequelize.DataTypes);
    db[model.name] = model;
  });

// Menjalankan definisi relasi antar model.
Object.keys(db).forEach((modelName) => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;
