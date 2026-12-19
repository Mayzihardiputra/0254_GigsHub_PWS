require('dotenv').config({ quiet: true });

// Konfigurasi koneksi PostgreSQL untuk setiap environment.
// - development : PostgreSQL lokal (variabel DB_*)
// - production  : PostgreSQL cloud Supabase melalui connection string POSTGRES_URL (Vercel)
const common = {
  logging: false,
  timezone: '+07:00', // zona waktu Asia/Jakarta (SRS 2.7)
  define: {
    underscored: true,
    freezeTableName: true
  }
};

const development = {
  ...common,
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_DATABASE,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  dialect: process.env.DB_DIALECT || 'postgres'
};

const test = { ...development };

const production = {
  ...common,
  use_env_variable: 'POSTGRES_URL',
  dialect: 'postgres',
  pool: { max: 3, min: 0, idle: 10000, acquire: 30000 }
};

module.exports = { development, test, production };
