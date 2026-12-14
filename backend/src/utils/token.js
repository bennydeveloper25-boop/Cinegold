import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signToken(payload) {
  return jwt.sign(payload, env.auth.jwt.secret, { expiresIn: env.auth.jwt.expiresIn });
}

export function verifyToken(token) {
  return jwt.verify(token, env.auth.jwt.secret);
}
