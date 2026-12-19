const express = require('express');

const router = express.Router();

// Daftar modul route beserta prefix-nya.
// Diekspor juga agar test dapat mencocokkan route dengan dokumentasi OpenAPI.
const modules = [
  { prefix: '/auth', router: require('./authRoutes') }
];

modules.forEach(({ prefix, router: moduleRouter }) => router.use(prefix, moduleRouter));

module.exports = router;
module.exports.modules = modules;
