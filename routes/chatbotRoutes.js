const express = require('express');
const chatbotController = require('../controller/chatbotController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { chatbotLimiter } = require('../middleware/rateLimiter');
const { chatRules } = require('../validators/chatbotValidator');

const router = express.Router();

router.post('/', chatbotLimiter, authenticate, authorize('USER'), chatRules, validate, chatbotController.chat);

module.exports = router;
