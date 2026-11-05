import { Router } from 'express';
import { getProfile, updateMe } from '../controllers/user.controller.js';
import { auth } from '../middleware/auth.js';
import { cacheResponse, profileCacheKey } from '../middleware/cache.js';
import { validate, schemas } from '../middleware/validate.js';

const router = Router();

router.patch('/me', auth, validate(schemas.updateMe), updateMe);
router.get('/:id', auth, cacheResponse({ key: (req) => profileCacheKey(req.params.id), ttl: 300 }), getProfile);

export default router;
