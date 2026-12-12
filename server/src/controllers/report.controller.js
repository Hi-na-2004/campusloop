import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { Report } from '../models/Report.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logger } from '../utils/logger.js';
import { invalidateUser } from '../middleware/cache.js';
import { metKey } from '../sockets/matchmaking.js';
import { getIO } from '../sockets/index.js';
import { isDemoEmail } from '../services/demo.js';

export const createReport = asyncHandler(async (req, res) => {
  const { reportedSocketUserId, reason } = req.body;
  const reporterId = req.user.id;

  if (reportedSocketUserId === reporterId) throw new AppError(400, 'You cannot report yourself');

  // Only people who were actually matched recently can report each other.
  let met = false;
  try {
    met = (await redis.exists(metKey(reporterId, reportedSocketUserId))) === 1;
  } catch (err) {
    logger.warn('report pairing check failed:', err.message);
  }
  if (!met) throw new AppError(403, 'You can only report someone you were recently matched with');

  try {
    await Report.create({ reporter: reporterId, reported: reportedSocketUserId, reason });
  } catch (err) {
    if (err?.code === 11000) throw new AppError(409, 'You already reported this person');
    throw err;
  }

  const target = await User.findByIdAndUpdate(reportedSocketUserId, { $inc: { reportCount: 1 } }, { new: true });
  if (target && target.reportCount >= env.REPORT_BAN_THRESHOLD && !target.isBanned && !isDemoEmail(target.email)) {
    await User.updateOne({ _id: target._id }, { isBanned: true });
    await invalidateUser(target._id);
    // Kick every live socket of the banned user, on any API instance (via the Redis adapter).
    getIO()?.in(`user:${target._id}`).disconnectSockets(true);
    logger.warn(`user ${target._id} auto-banned after ${target.reportCount} reports`);
  }

  res.status(201).json({ message: 'Report received. Thank you for helping keep CampusLoop safe.' });
});
