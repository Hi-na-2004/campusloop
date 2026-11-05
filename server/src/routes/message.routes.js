import { Router } from 'express';
import {
  listMessages, markRead, sendMessage, sharedMedia, unreadSummary, uploadAttachment,
} from '../controllers/message.controller.js';
import { auth } from '../middleware/auth.js';
import { messageLimiter, uploadLimiter } from '../middleware/rateLimit.js';
import { requireFriend } from '../middleware/requireFriend.js';
import { uploadSingle } from '../middleware/upload.js';
import { schemas, validate } from '../middleware/validate.js';

const router = Router();
router.use(auth);

router.get('/unread', unreadSummary);
router.get('/:friendId', requireFriend, listMessages);
router.post('/:friendId', requireFriend, messageLimiter, validate(schemas.sendMessage), sendMessage);
router.post('/:friendId/read', requireFriend, markRead);
router.get('/:friendId/media', requireFriend, sharedMedia);
// Order matters: reject non-friends and over-limit users BEFORE multer writes anything to disk.
router.post('/:friendId/attachments', requireFriend, uploadLimiter, uploadSingle, uploadAttachment);

export default router;
