import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Message } from '../models/Message.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { conversationKey } from '../services/friends.js';
import { emitToUsers } from '../services/presence.js';
import { matchesSignature } from '../middleware/upload.js';
import { getIO } from '../sockets/index.js';

const toDTO = (m) => ({
  id: String(m._id),
  sender: String(m.sender),
  recipient: String(m.recipient),
  text: m.text || '',
  attachment: m.attachment?.storedName
    ? { name: m.attachment.originalName, mime: m.attachment.mime, size: m.attachment.size, url: `/files/${m.attachment.storedName}` }
    : null,
  createdAt: m.createdAt,
  readAt: m.readAt,
});

async function createAndDeliver({ me, friendId, text = '', attachment }) {
  const message = await Message.create({
    conversation: conversationKey(me, friendId),
    sender: me,
    recipient: friendId,
    text,
    attachment,
  });
  const dto = toDTO(message);
  // Both users' rooms: the other person sees it live, and so do my other open tabs/devices.
  emitToUsers(getIO(), [me, friendId], 'dm-message', dto);
  return dto;
}

/** Newest-first pagination by _id: pass the oldest id you have as ?before= to load older ones. */
export const listMessages = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 50);
  const filter = { conversation: conversationKey(req.user.id, req.params.friendId) };
  if (req.query.before && mongoose.isValidObjectId(req.query.before)) filter._id = { $lt: req.query.before };

  const rows = await Message.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = rows.length > limit;
  res.json({ messages: rows.slice(0, limit).reverse().map(toDTO), hasMore });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const dto = await createAndDeliver({ me: req.user.id, friendId: req.params.friendId, text: req.body.text });
  res.status(201).json({ message: dto });
});

export const uploadAttachment = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new AppError(400, 'No file received');

  try {
    if (!(await matchesSignature(file.path, file.mimetype))) {
      throw new AppError(415, 'That file does not look like what it claims to be.');
    }
  } catch (err) {
    await fs.promises.unlink(file.path).catch(() => {});
    throw err;
  }

  const caption = String(req.body?.text || '').trim().slice(0, 2000);
  const dto = await createAndDeliver({
    me: req.user.id,
    friendId: req.params.friendId,
    text: caption,
    attachment: {
      storedName: file.filename,
      originalName: path.basename(file.originalname).slice(0, 120),
      mime: file.mimetype,
      size: file.size,
    },
  });
  res.status(201).json({ message: dto });
});

export const markRead = asyncHandler(async (req, res) => {
  const result = await Message.updateMany(
    { conversation: conversationKey(req.user.id, req.params.friendId), recipient: req.user.id, readAt: null },
    { readAt: new Date() }
  );
  res.json({ updated: result.modifiedCount });
});

export const unreadSummary = asyncHandler(async (req, res) => {
  const rows = await Message.aggregate([
    { $match: { recipient: new mongoose.Types.ObjectId(req.user.id), readAt: null } },
    { $group: { _id: '$sender', count: { $sum: 1 } } },
  ]);
  res.json({ unread: Object.fromEntries(rows.map((r) => [String(r._id), r.count])) });
});

export const sharedMedia = asyncHandler(async (req, res) => {
  const rows = await Message.find({
    conversation: conversationKey(req.user.id, req.params.friendId),
    'attachment.storedName': { $exists: true },
  })
    .sort({ _id: -1 })
    .limit(60)
    .lean();
  res.json({ media: rows.map(toDTO) });
});

const FILE_NAME = /^[0-9a-f-]{36}\.(png|jpg|gif|webp|pdf|txt)$/;

/** Only the two people in the conversation can fetch an attachment. */
export const serveFile = asyncHandler(async (req, res) => {
  const { name } = req.params;
  if (!FILE_NAME.test(name)) throw new AppError(404, 'File not found');

  const msg = await Message.findOne({
    'attachment.storedName': name,
    $or: [{ sender: req.user.id }, { recipient: req.user.id }],
  }).lean();
  if (!msg) throw new AppError(404, 'File not found');

  const { mime, originalName } = msg.attachment;
  res.set({
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, max-age=3600',
  });
  // Images render inline; everything else is forced to download.
  if (!mime.startsWith('image/')) res.attachment(originalName);
  res.sendFile(path.resolve(env.UPLOAD_DIR, name), { dotfiles: 'deny' }, (err) => {
    if (err && !res.headersSent) res.status(404).json({ status: 'error', message: 'File not found' });
  });
});
