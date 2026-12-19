const express = require('express');
const authController = require('../controller/authController');
const authenticate = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { loginLimiter } = require('../middleware/rateLimiter');
const { registerRules, loginRules, refreshRules } = require('../validators/authValidator');

const router = express.Router();

router.post('/register', registerRules, validate, authController.register);
router.post('/login', loginLimiter, loginRules, validate, authController.login);
router.post('/refresh', refreshRules, validate, authController.refresh);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);

module.exports = router;
