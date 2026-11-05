import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { areFriends } from '../services/friends.js';

/** For routes with :friendId. Rejects ids that are malformed or not an accepted friend. */
export const requireFriend = asyncHandler(async (req, res, next) => {
  const { friendId } = req.params;
  if (!mongoose.isValidObjectId(friendId)) throw new AppError(400, 'Invalid user id');
  if (!(await areFriends(req.user.id, friendId))) throw new AppError(403, 'You can only do this with your friends');
  next();
});
