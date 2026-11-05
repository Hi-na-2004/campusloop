import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toSessionUser } from '../middleware/auth.js';
import { invalidateUser } from '../middleware/cache.js';

/** Public profile: no email. Cached for 5 minutes by cacheResponse(). */
export const getProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new AppError(400, 'Invalid user id');

  const user = await User.findById(id).lean();
  if (!user || !user.isVerified || user.isBanned) throw new AppError(404, 'User not found');

  res.json({ user: { id: String(user._id), name: user.name, bio: user.bio || '', createdAt: user.createdAt } });
});

export const updateMe = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.bio !== undefined) updates.bio = req.body.bio;

  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true });
  if (!user) throw new AppError(404, 'User not found');

  await invalidateUser(user._id); // drop stale auth + profile cache entries
  res.json({ user: toSessionUser(user) });
});
