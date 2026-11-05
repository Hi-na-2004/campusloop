import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export async function connectDB() {
  mongoose.set('strictQuery', true);
  mongoose.connection.on('error', (err) => logger.error('mongo error:', err.message));
  mongoose.connection.on('disconnected', () => logger.warn('mongo disconnected'));
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
  logger.info('mongo connected');
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
