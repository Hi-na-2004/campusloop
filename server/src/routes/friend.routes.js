import { Router } from 'express';
import { acceptRequest, listFriends, listRequests, removeFriend, removeRequest, sendRequest } from '../controllers/friend.controller.js';
import { auth } from '../middleware/auth.js';
import { friendLimiter } from '../middleware/rateLimit.js';
import { schemas, validate } from '../middleware/validate.js';

const router = Router();
router.use(auth);

router.get('/', listFriends);
router.get('/requests', listRequests);
router.post('/request', friendLimiter, validate(schemas.friendRequest), sendRequest);
router.post('/requests/:id/accept', friendLimiter, acceptRequest);
router.delete('/requests/:id', friendLimiter, removeRequest);
router.delete('/:userId', friendLimiter, removeFriend);

export default router;
