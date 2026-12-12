import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';
import { env } from '../config/env.js';

/**
 * Where chat attachments live after they pass validation.
 * - disk:   the file stays in UPLOAD_DIR (a Docker volume shared by all replicas).
 * - gridfs: the file is copied into MongoDB GridFS and the temp file is deleted. Use this on
 *           hosts with a wiped disk (Render free plan), or with replicas on several machines.
 */
let bucket = null;
const gridfs = () => {
  bucket ??= new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'attachments' });
  return bucket;
};

/** Called after the signature check. `file` is the multer file object (already on disk). */
export async function persistUpload(file) {
  if (env.FILE_STORAGE !== 'gridfs') return;
  try {
    await pipeline(
      fs.createReadStream(file.path),
      gridfs().openUploadStream(file.filename, { metadata: { mime: file.mimetype } })
    );
  } finally {
    await fs.promises.unlink(file.path).catch(() => {});
  }
}

/** Streams a stored attachment to the response. Headers are set by the caller. */
export async function sendStoredFile(res, name) {
  const notFound = () => {
    if (!res.headersSent) res.status(404).json({ status: 'error', message: 'File not found' });
  };

  if (env.FILE_STORAGE === 'gridfs') {
    const [doc] = await gridfs().find({ filename: name }).limit(1).toArray();
    if (!doc) return notFound();
    res.set('Content-Length', String(doc.length));
    try {
      await pipeline(gridfs().openDownloadStream(doc._id), res);
    } catch {
      notFound();
    }
    return;
  }

  res.sendFile(path.resolve(env.UPLOAD_DIR, name), { dotfiles: 'deny' }, (err) => {
    if (err) notFound();
  });
}
