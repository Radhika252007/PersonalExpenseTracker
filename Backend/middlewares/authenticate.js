import mongoose from 'mongoose';
import User from '../models/User.js';
import { verifyAccessToken } from '../utils/authTokens.js';

export default async function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  let userId;
  let authVersion;
  try {
    const payload = verifyAccessToken(token);
    userId = payload.sub;
    authVersion = payload.ver ?? 0;
  } catch (err) {
    const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID';
    return res.status(401).json({ message: 'Invalid or expired token', code });
  }
  if (!mongoose.isObjectIdOrHexString(userId)) {
    return res.status(401).json({ message: 'Invalid or expired token', code: 'TOKEN_INVALID' });
  }

  try {
    const user = await User.findById(userId).select('authVersion');
    if (!user || authVersion !== user.authVersion) {
      return res.status(401).json({ message: 'User no longer exists', code: 'TOKEN_INVALID' });
    }
    req.userId = userId;
    next();
  } catch (err) {
    next(err);
  }
};