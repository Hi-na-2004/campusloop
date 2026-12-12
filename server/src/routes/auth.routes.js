import { Router } from 'express';
import { signup, verifyOtp, resendOtp, login, demoLogin, logout, me } from '../controllers/auth.controller.js';
import { auth } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';
import { loginLimiter, otpLimiter, demoLimiter } from '../middleware/rateLimit.js';

const router = Router();

// otpLimiter guards every route that sends an email. verify-otp has its own attempt counter.
router.post('/signup', validate(schemas.signup), otpLimiter, signup);
router.post('/verify-otp', validate(schemas.verifyOtp), verifyOtp);
router.post('/resend-otp', validate(schemas.resendOtp), otpLimiter, resendOtp);
router.post('/login', validate(schemas.login), loginLimiter, login);
router.post('/demo', demoLimiter, demoLogin);
router.post('/logout', logout);
router.get('/me', auth, me);

export default router;
