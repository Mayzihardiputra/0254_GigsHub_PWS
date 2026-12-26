const express = require('express');

const router = express.Router();

// Daftar modul route beserta prefix-nya.
// Diekspor juga agar test dapat mencocokkan route dengan dokumentasi OpenAPI.
const modules = [
  { prefix: '/auth', router: require('./authRoutes') },
  { prefix: '/events', router: require('./eventRoutes') },
  { prefix: '/organizer', router: require('./organizerRoutes') },
  { prefix: '/lineups', router: require('./lineupRoutes') },
  { prefix: '/ticket-categories', router: require('./ticketCategoryRoutes') }
];

modules.forEach(({ prefix, router: moduleRouter }) => router.use(prefix, moduleRouter));

module.exports = router;
module.exports.modules = modules;
