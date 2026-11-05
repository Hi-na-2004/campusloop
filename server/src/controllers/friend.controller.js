import { Friendship } from '../models/Friendship.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { conversationKey, getFriendIds, invalidateFriends } from '../services/friends.js';
import { emitToUsers, getOnlineUserIds } from '../services/presence.js';
import { getIO } from '../sockets/index.js';

async function acceptFriendship(friendship, accepterName) {
  friendship.status = 'accepted';
  await friendship.save();
  const requesterId = String(friendship.requester);
  const recipientId = String(friendship.recipient);
  await invalidateFriends(requesterId, recipientId);

  const io = getIO();
  emitToUsers(io, [requesterId], 'friend-accepted', { name: accepterName });
  emitToUsers(io, [requesterId, recipientId], 'friends-changed', {});
}

export const listFriends = asyncHandler(async (req, res) => {
  const ids = await getFriendIds(req.user.id);
  const users = await User.find({ _id: { $in: ids }, isBanned: false }).select('name bio').lean();
  const online = await getOnlineUserIds(getIO(), users.map((u) => String(u._id)));

  const friends = users
    .map((u) => ({ id: String(u._id), name: u.name, bio: u.bio || '', online: online.has(String(u._id)) }))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  res.json({ friends });
});

export const listRequests = asyncHandler(async (req, res) => {
  const me = req.user.id;
  const rows = await Friendship.find({ status: 'pending', $or: [{ requester: me }, { recipient: me }] })
    .populate('requester recipient', 'name')
    .sort({ createdAt: -1 })
    .lean();

  const shape = (row, other) => ({ id: String(row._id), user: { id: String(other._id), name: other.name }, createdAt: row.createdAt });
  res.json({
    incoming: rows.filter((r) => String(r.recipient._id) === me).map((r) => shape(r, r.requester)),
    outgoing: rows.filter((r) => String(r.requester._id) === me).map((r) => shape(r, r.recipient)),
  });
});

export const sendRequest = asyncHandler(async (req, res) => {
  const me = req.user.id;
  const { userId, email } = req.body;

  const target = userId ? await User.findById(userId) : await User.findOne({ email });
  if (!target || !target.isVerified || target.isBanned) throw new AppError(404, 'No student found with that email');
  if (String(target._id) === me) throw new AppError(400, 'You cannot add yourself');

  const pair = conversationKey(me, target._id);
  const existing = await Friendship.findOne({ pair });

  if (existing) {
    if (existing.status === 'accepted') throw new AppError(409, `You and ${target.name} are already friends`);
    if (String(existing.requester) === me) throw new AppError(409, 'You already sent this person a request');
    // They already asked us: sending a request back means "yes".
    await acceptFriendship(existing, req.user.name);
    return res.status(200).json({ message: `You and ${target.name} are now friends`, status: 'accepted' });
  }

  let friendship;
  try {
    friendship = await Friendship.create({ requester: me, recipient: target._id, pair });
  } catch (err) {
    if (err?.code === 11000) throw new AppError(409, 'A request already exists');
    throw err;
  }

  emitToUsers(getIO(), [String(target._id)], 'friend-request', {
    id: String(friendship._id),
    from: { id: me, name: req.user.name },
  });
  emitToUsers(getIO(), [me], 'friends-changed', {});
  res.status(201).json({ message: `Friend request sent to ${target.name}`, status: 'pending' });
});

export const acceptRequest = asyncHandler(async (req, res) => {
  const friendship = await Friendship.findOne({ _id: req.params.id, recipient: req.user.id, status: 'pending' });
  if (!friendship) throw new AppError(404, 'Request not found');
  await acceptFriendship(friendship, req.user.name);
  res.json({ message: 'Friend added' });
});

/** Decline (recipient) or cancel (requester) a pending request. */
export const removeRequest = asyncHandler(async (req, res) => {
  const me = req.user.id;
  const removed = await Friendship.findOneAndDelete({
    _id: req.params.id,
    status: 'pending',
    $or: [{ requester: me }, { recipient: me }],
  });
  if (!removed) throw new AppError(404, 'Request not found');
  emitToUsers(getIO(), [String(removed.requester), String(removed.recipient)], 'friends-changed', {});
  res.json({ message: 'Request removed' });
});

export const removeFriend = asyncHandler(async (req, res) => {
  const me = req.user.id;
  const other = req.params.userId;
  const removed = await Friendship.findOneAndDelete({ pair: conversationKey(me, other), status: 'accepted' });
  if (!removed) throw new AppError(404, 'You are not friends with this person');
  await invalidateFriends(me, other);
  emitToUsers(getIO(), [me, other], 'friends-changed', {});
  res.json({ message: 'Friend removed' });
});
