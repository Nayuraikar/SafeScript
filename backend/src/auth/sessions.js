'use strict';

// Prototype session store. Tokens are unpredictable, expire after 12 hours,
// and are intentionally invalidated on backend restart.
const crypto = require('crypto');
const sessions = new Map();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function issueSession(user, role) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(token, { id: user.id, role, expiresAt });
  return { token, expiresAt: new Date(expiresAt).toISOString() };
}

function authenticate(req, res, next) {
  const value = req.get('authorization') || '';
  const match = value.match(/^Bearer ([A-Za-z0-9_-]{32,})$/);
  const session = match && sessions.get(match[1]);
  if (!session || session.expiresAt <= Date.now()) {
    if (match) sessions.delete(match[1]);
    return res.status(401).json({ error: 'Authentication required or session expired' });
  }
  req.auth = { id: session.id, role: session.role };
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'Insufficient role for this operation' });
    }
    return next();
  };
}

function clearSessionsForTests() {
  sessions.clear();
}

module.exports = { issueSession, authenticate, requireRole, clearSessionsForTests };
