import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { User } from '../models/User.js';
import { Friendship } from '../models/Friendship.js';
import { invalidateUser } from '../middleware/cache.js';
import { conversationKey } from './friends.js';
import { logger } from '../utils/logger.js';

/**
 * Demo mode lets anyone (for example a recruiter) try the app without a college email.
 * A fixed set of demo accounts exists; each "Try demo" click hands out the next one
 * (round robin through a Redis counter), so two browser tabs get two different accounts
 * that can random-match, call and message each other. The demo accounts are friends with
 * each other, so friend calls and direct messages work right away.
 */
export const DEMO_DOMAIN = 'demo.campusloop';
const DEMO_NAMES = ['Aarav (demo)', 'Diya (demo)', 'Kabir (demo)', 'Meera (demo)'];

export const isDemoEmail = (email) => String(email || '').toLowerCase().endsWith(`@${DEMO_DOMAIN}`);
const demoEmail = (i) => `demo${i + 1}@${DEMO_DOMAIN}`;

let demoUsers = null; // cached after the first call: [{ _id, email, name }]

async function ensureDemoUsers() {
  if (demoUsers) return demoUsers;

  // Demo accounts never log in with a password, so the hash is of a random secret.
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  const users = [];
  for (let i = 0; i < DEMO_NAMES.length; i += 1) {
    const user = await User.findOneAndUpdate(
      { email: demoEmail(i) },
      { $setOnInsert: { name: DEMO_NAMES[i], email: demoEmail(i), passwordHash, isVerified: true } },
      { upsert: true, new: true }
    ).lean();
    users.push(user);
  }

  demoUsers = users;
  logger.info(`demo mode: ${users.length} demo accounts ready`);
  return demoUsers;
}

/** Every pair of demo accounts is an accepted friendship (restored each time, since demo users can unfriend). */
async function ensureDemoFriendships(users) {
  for (let a = 0; a < users.length; a += 1) {
    for (let b = a + 1; b < users.length; b += 1) {
      await Friendship.updateOne(
        { pair: conversationKey(users[a]._id, users[b]._id) },
        {
          $set: { status: 'accepted' },
          $setOnInsert: { requester: users[a]._id, recipient: users[b]._id },
        },
        { upsert: true }
      );
    }
  }
  await Promise.all(users.map((u) => redis.del(`friends:${u._id}`).catch(() => {})));
}

/** Returns the next demo user, reset to a clean state (name, bio, never banned). */
export async function nextDemoUser() {
  if (!env.DEMO_MODE) return null;
  const users = await ensureDemoUsers();
  await ensureDemoFriendships(users);

  let slot;
  try {
    slot = (await redis.incr('demo:next')) % users.length;
  } catch {
    slot = crypto.randomInt(users.length);
  }
  const base = users[slot];

  // Anyone can edit a demo profile, so put it back every time it is handed out.
  const user = await User.findByIdAndUpdate(
    base._id,
    { name: DEMO_NAMES[slot], bio: 'Demo account for trying CampusLoop.', isBanned: false, reportCount: 0, isVerified: true },
    { new: true }
  );
  await invalidateUser(user._id);
  return user;
}
