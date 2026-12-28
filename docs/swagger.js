const express = require('express');
const base = require('./openapi.json');

// openapi.json berisi info umum dan autentikasi; fitur lain disimpan per file di docs/modules.
const modules = [
  require('./modules/event.json'),
  require('./modules/lineup.json'),
  require('./modules/ticketCategory.json'),
  require('./modules/order.json'),
  require('./modules/review.json'),
  require('./modules/chatbot.json')
];

const openapi = {
  ...base,
  tags: [...base.tags, ...modules.flatMap((item) => item.tags)],
  components: {
    ...base.components,
    schemas: Object.assign({}, base.components.schemas, ...modules.map((item) => item.schemas))
  },
  paths: Object.assign({}, base.paths, ...modules.map((item) => item.paths))
};

const router = express.Router();
const swaggerCDN = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0';

// Dokumen OpenAPI mentah (bisa diimpor ke Postman).
router.get('/openapi.json', (req, res) => {
  res.json(openapi);
});

// Swagger UI memakai aset dari CDN agar tidak bergantung pada file statis di Vercel.
router.get('/api-docs', (req, res) => {
  res.type('html').send(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GigsHub API - Swagger UI</title>
  <link rel="stylesheet" href="${swaggerCDN}/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${swaggerCDN}/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      SwaggerUIBundle({
        url: '/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
        validatorUrl: null
      });
    };
  </script>
</body>
</html>`);
});

module.exports = router;
