import { Router } from 'express';
import { serveFile } from '../controllers/message.controller.js';
import { auth } from '../middleware/auth.js';

const router = Router();
router.get('/:name', auth, serveFile);
export default router;
