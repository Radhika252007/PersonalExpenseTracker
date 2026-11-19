import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import cfg from '../config.js';
import HttpError from '../errors/error.js';
import RefreshToken from '../models/RefreshToken.js';
import Budget from '../models/Budget.js';
import BudgetAlert from '../models/BudgetAlert.js';
import Category from '../models/Category.js';
import Recurring from '../models/Recurring.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { signRefreshToken, verifyRefreshToken } from '../utils/authTokens.js';
import { sendWelcomeEmail } from './email.service.js';

const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', cfg.bcryptRounds);

async function issueRefreshToken(userId, familyId = crypto.randomUUID()) {
  const { token, jti } = signRefreshToken(userId, familyId);
  await RefreshToken.create({
    jti,
    familyId,
    userId,
    expiresAt: new Date(Date.now() + cfg.refreshTtlMs),
  });
  return token;
}

async function registerUser({ email, username, password }) {
  const passwordHash = await bcrypt.hash(password, cfg.bcryptRounds);
  const existingUser = await User.findOne({ $or: [{ email }, { username }] });
  if (existingUser?.email === email) throw new HttpError(409, 'Email is already registered');
  if (existingUser?.username === username) throw new HttpError(409, 'Username is already taken');

  const user = new User({
    name: username,
    email,
    username,
    passwordHash,
  });

  try {
    await user.save();
  } catch (error) {
    if (error.code !== 11000) throw error;
    if (error.keyPattern?.email) throw new HttpError(409, 'Email is already registered');
    if (error.keyPattern?.username) throw new HttpError(409, 'Username is already taken');
    throw error;
  }

  const refreshToken = await issueRefreshToken(user.id);
  await sendWelcomeEmail(user);
  return { user, refreshToken };
}

async function loginUser(identifier, password) {
  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  });

  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !valid) throw new HttpError(401, 'Invalid credentials');

  const refreshToken = await issueRefreshToken(user.id);
  return { user, refreshToken };
}

async function refreshUserSession(token) {
  if (!token) return null;

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    return null;
  }

  if (!mongoose.isObjectIdOrHexString(payload.sub)) return null;

  const record = await RefreshToken.findOne({ jti: payload.jti });
  if (!record || record.expiresAt <= new Date()) return null;

  if (record.revoked) {
    await RefreshToken.updateMany(
      { familyId: record.familyId },
      { $set: { revoked: true } },
    );
    return null;
  }

  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: record._id, revoked: false, expiresAt: { $gt: new Date() } },
    { $set: { revoked: true } },
    { returnDocument: 'after' },
  );
  if (!claimed) {
    const current = await RefreshToken.findById(record._id);
    if (current?.revoked) {
      await RefreshToken.updateMany(
        { familyId: record.familyId },
        { $set: { revoked: true } },
      );
    }
    return null;
  }

  const user = await User.findById(claimed.userId);
  if (!user) return null;

  const refreshToken = await issueRefreshToken(user.id, claimed.familyId);
  return { user, refreshToken };
}

async function logoutUser(token) {
  if (!token) return;

  let familyId;
  try {
    familyId = verifyRefreshToken(token).fam;
  } catch {
    return;
  }
  if (!familyId) return;

  await RefreshToken.updateMany(
    { familyId },
    { $set: { revoked: true } },
  );
}

async function getUserById(userId) {
  if (!mongoose.isObjectIdOrHexString(userId)) return null;
  return User.findById(userId);
}

async function updateAccountProfile(userId, values) {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'User no longer exists');

  if (Object.hasOwn(values, 'name')) user.name = values.name;
  if (Object.hasOwn(values, 'email')) user.email = values.email;

  try {
    await user.save();
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) {
      throw new HttpError(409, 'Email is already registered');
    }
    throw error;
  }
  return user;
}

async function updatePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'User no longer exists');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new HttpError(401, 'Current password is incorrect');
  }

  const passwordHash = await bcrypt.hash(newPassword, cfg.bcryptRounds);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const update = await User.updateOne(
        { _id: userId, passwordHash: user.passwordHash },
        { $set: { passwordHash }, $inc: { authVersion: 1 } },
        { session },
      );
      if (update.modifiedCount !== 1) {
        throw new HttpError(409, 'Password has changed. Please sign in again.');
      }
      await RefreshToken.updateMany({ userId }, { $set: { revoked: true } }, { session });
    });
  } finally {
    await session.endSession();
  }
}

async function deleteAccount(userId, currentPassword) {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'User no longer exists');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new HttpError(401, 'Current password is incorrect');
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Transaction.deleteMany({ userId }).session(session);
      await Budget.deleteMany({ userId }).session(session);
      await BudgetAlert.deleteMany({ userId }).session(session);
      await Recurring.deleteMany({ userId }).session(session);
      await Category.deleteMany({ userId }).session(session);
      await RefreshToken.deleteMany({ userId }).session(session);
      await User.deleteOne({ _id: userId }).session(session);
    });
  } finally {
    await session.endSession();
  }
}

export {
  deleteAccount,
  getUserById,
  loginUser,
  logoutUser,
  refreshUserSession,
  registerUser,
  updateAccountProfile,
  updatePassword,
};
