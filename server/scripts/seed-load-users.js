/*
 * Creates N verified users and prints one JWT per line (CSV with a "token" header) to STDOUT.
 * Diagnostics go to STDERR so you can redirect stdout straight into the Artillery payload file:
 *
 *   docker compose exec -T api node scripts/seed-load-users.js 200 > scripts/loadtest/tokens.csv
 */
import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';

const count = Number(process.argv[2] || 100);
const domain = env.ALLOWED_COLLEGE_DOMAINS.split(',')[0]?.trim() || 'example.edu';

if (!env.JWT_SECRET) {
  console.error('JWT_SECRET is not set');
  process.exit(1);
}

await mongoose.connect(env.MONGO_URI);
const passwordHash = await bcrypt.hash('LoadTest#1234', 8);

console.log('token');
for (let i = 1; i <= count; i += 1) {
  const email = `loaduser${i}@${domain}`;
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { name: `Load User ${i}`, passwordHash, isVerified: true, isBanned: false } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log(jwt.sign({ sub: String(user._id) }, env.JWT_SECRET, { expiresIn: '1d' }));
}
console.error(`seeded ${count} users @${domain}`);
await mongoose.disconnect();
