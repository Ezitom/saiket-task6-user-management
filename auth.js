const crypto = require('crypto');

const SESSION_COOKIE_NAME = 'rosterly_session';
const SESSION_TTL_SECONDS = 2 * 60 * 60;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
const ATTEMPTS_PER_LOCKOUT = 3;
const LOCKOUT_TIERS_SECONDS = [30, 60, 300, 900];

const lockoutStore = new Map();

function getRequiredAuthConfig() {
  const missing = [];
  const adminUsername =
    typeof process.env.ADMIN_USERNAME === 'string'
      ? process.env.ADMIN_USERNAME.trim()
      : '';
  const adminPassword =
    typeof process.env.ADMIN_PASSWORD === 'string'
      ? process.env.ADMIN_PASSWORD
      : '';
  const sessionSecret =
    typeof process.env.SESSION_SECRET === 'string'
      ? process.env.SESSION_SECRET.trim()
      : '';

  if (!adminUsername) {
    missing.push('ADMIN_USERNAME');
  }
  if (!adminPassword) {
    missing.push('ADMIN_PASSWORD');
  }
  if (!sessionSecret) {
    missing.push('SESSION_SECRET');
  }

  return { missing, adminUsername, adminPassword, sessionSecret };
}

function hashValue(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function safeEqual(a, b) {
  const hashA = hashValue(a);
  const hashB = hashValue(b);
  return crypto.timingSafeEqual(hashA, hashB);
}

function signPayload(encodedPayload, sessionSecret) {
  return crypto
    .createHmac('sha256', sessionSecret)
    .update(encodedPayload, 'utf8')
    .digest('base64url');
}

function createSessionToken(username, sessionSecret) {
  const payload = {
    u: username,
    exp: Date.now() + SESSION_TTL_MS,
    n: crypto.randomBytes(16).toString('hex'),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encodedPayload, sessionSecret);
  return `${encodedPayload}.${signature}`;
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return cookies;
  }

  const parts = cookieHeader.split(';');
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i].trim();
    if (!part) {
      continue;
    }
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch (err) {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function verifySessionToken(token, { adminUsername, sessionSecret }) {
  if (!token || typeof token !== 'string') {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }
  const [encodedPayload, receivedSig] = parts;
  if (!encodedPayload || !receivedSig) {
    return false;
  }

  const expectedSig = signPayload(encodedPayload, sessionSecret);
  if (!safeEqual(receivedSig, expectedSig)) {
    return false;
  }

  try {
    const decoded = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const payload = JSON.parse(decoded);
    if (!payload || typeof payload !== 'object') {
      return false;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return false;
    }
    if (typeof payload.u !== 'string' || !safeEqual(payload.u, adminUsername)) {
      return false;
    }
    return true;
  } catch (err) {
    return false;
  }
}

function isAuthenticated(req, authConfig) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  return verifySessionToken(token, authConfig);
}

function buildCookieHeader(value, maxAgeSeconds) {
  const segments = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (process.env.NODE_ENV === 'production') {
    segments.push('Secure');
  }
  return segments.join('; ');
}

function setSessionCookie(res, authConfig) {
  const token = createSessionToken(authConfig.adminUsername, authConfig.sessionSecret);
  res.setHeader('Set-Cookie', buildCookieHeader(token, SESSION_TTL_SECONDS));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', buildCookieHeader('', 0));
}

function getClientIp(req) {
  return req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function getLockoutState(ip) {
  const now = Date.now();
  const record = lockoutStore.get(ip);
  if (!record) {
    return {
      locked: false,
      retryAfter: 0,
      attemptsRemaining: ATTEMPTS_PER_LOCKOUT,
    };
  }

  if (record.lockUntil > now) {
    const retryAfter = Math.ceil((record.lockUntil - now) / 1000);
    return {
      locked: true,
      retryAfter,
      attemptsRemaining: 0,
    };
  }

  if (record.lockUntil > 0 && record.lockUntil <= now) {
    record.lockUntil = 0;
  }

  return {
    locked: false,
    retryAfter: 0,
    attemptsRemaining: Math.max(0, ATTEMPTS_PER_LOCKOUT - record.failedAttempts),
  };
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  let record = lockoutStore.get(ip);
  if (!record) {
    record = {
      failedAttempts: 0,
      lockUntil: 0,
      lockTier: 0,
    };
    lockoutStore.set(ip, record);
  }

  record.failedAttempts += 1;

  if (record.failedAttempts >= ATTEMPTS_PER_LOCKOUT) {
    const tierIndex = Math.min(record.lockTier, LOCKOUT_TIERS_SECONDS.length - 1);
    const durationSeconds = LOCKOUT_TIERS_SECONDS[tierIndex];
    record.lockUntil = now + durationSeconds * 1000;
    record.lockTier += 1;
    record.failedAttempts = 0;
    return {
      locked: true,
      retryAfter: durationSeconds,
      attemptsRemaining: 0,
    };
  }

  return {
    locked: false,
    retryAfter: 0,
    attemptsRemaining: ATTEMPTS_PER_LOCKOUT - record.failedAttempts,
  };
}

function resetLockout(ip) {
  lockoutStore.delete(ip);
}

function verifyCredentials(username, password, authConfig) {
  const suppliedUser = typeof username === 'string' ? username : '';
  const suppliedPass = typeof password === 'string' ? password : '';
  const userMatches = safeEqual(suppliedUser, authConfig.adminUsername);
  const passMatches = safeEqual(suppliedPass, authConfig.adminPassword);
  return userMatches && passMatches;
}

module.exports = {
  getRequiredAuthConfig,
  isAuthenticated,
  setSessionCookie,
  clearSessionCookie,
  getClientIp,
  getLockoutState,
  recordFailedAttempt,
  resetLockout,
  verifyCredentials,
};

