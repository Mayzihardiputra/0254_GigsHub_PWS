// Membuat akun demo Organizer dan User (SRS 2.6).
// Jalankan: npm run db:seed  (aman dijalankan berulang kali)
require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const db = require('../models');

const DEMO_PASSWORD = 'Password123';

const demoUsers = [
  { nama: 'GigsHub Organizer', email: 'organizer@gigshub.id', no_telepon: '081200000001', role: 'ORGANIZER' },
  { nama: 'Budi Santoso', email: 'user@gigshub.id', no_telepon: '081234567890', role: 'USER' }
];

(async () => {
  try {
    await db.sequelize.sync();
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

    for (const data of demoUsers) {
      const [user, created] = await db.User.findOrCreate({
        where: { email: data.email },
        defaults: { ...data, password_hash: passwordHash }
      });
      console.log(`${created ? 'Dibuat' : 'Sudah ada'}: ${user.email} (${user.role})`);
    }
    console.log(`Password akun demo: ${DEMO_PASSWORD}`);
  } catch (error) {
    console.error('Seeding gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
})();
