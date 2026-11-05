import { Router } from 'express';
import { createReport } from '../controllers/report.controller.js';
import { auth } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';

const router = Router();

router.post('/', auth, validate(schemas.report), createReport);

export default router;
