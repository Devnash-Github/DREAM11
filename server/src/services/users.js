import mongoose from 'mongoose';
import { User } from '../db/models.js';
import { AppError } from '../middleware/errors.js';
import { presignDownload, s3Enabled } from './s3.js';

export const findById = (id) => (mongoose.isValidObjectId(id) ? User.findById(id) : null);
export const findByEmail = (email) => User.findOne({ email: email.toLowerCase() });

/** Shape sent to the client — never includes passwordHash. */
export async function publicUser(u) {
  let avatar = u.avatarUrl;
  if (avatar?.startsWith('avatars/')) avatar = s3Enabled ? await presignDownload(avatar) : null;
  return {
    id: String(u._id), name: u.name, email: u.email, avatar,
    hasPassword: Boolean(u.passwordHash), hasGoogle: Boolean(u.googleId), createdAt: u.createdAt,
    role: u.role === 'admin' ? 'admin' : 'user', // UI hint only; the server re-checks on every admin request
  };
}

/** A verified Google subject is the identity; email alone cannot grant access to an existing account. */
export async function upsertGoogleUser({ sub, email, name, picture }) {
  const lower = email.toLowerCase();
  const bySubject = await User.findOne({ googleId: sub });
  if (bySubject) return bySubject;
  if (await User.exists({ email: lower })) throw new AppError(409, 'An account with this email exists. Log in with your password and link Google in Profile.');
  try {
    return await User.create({ email: lower, name: name || lower.split('@')[0], avatarUrl: picture, googleId: sub });
  } catch (err) {
    if (err.code !== 11000) throw err;
    const concurrent = await User.findOne({ googleId: sub });
    if (concurrent) return concurrent;
    throw new AppError(409, 'An account with this email exists. Log in with your password and link Google in Profile.');
  }
}

export async function linkGoogleUser(userId, { sub, email }) {
  const user = await User.findById(userId);
  if (!user || user.email !== email.toLowerCase()) throw new AppError(409, 'Google email must match your account email');
  if (user.googleId && user.googleId !== sub) throw new AppError(409, 'This account is linked to another Google account');
  if (await User.exists({ googleId: sub, _id: { $ne: user._id } })) throw new AppError(409, 'This Google account is already linked');
  try {
    const linked = await User.findOneAndUpdate({ _id: user._id, $or: [{ googleId: { $exists: false } }, { googleId: sub }] },
      { $set: { googleId: sub } }, { new: true });
    if (!linked) throw new AppError(409, 'This account is linked to another Google account');
    return linked;
  } catch (err) {
    if (err.code === 11000) throw new AppError(409, 'This Google account is already linked');
    throw err;
  }
}
