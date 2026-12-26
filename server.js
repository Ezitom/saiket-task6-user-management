require('dotenv').config();
const path = require('path');
const express = require('express');
const usersRouter = require('./routes/users');
const {
  getRequiredAuthConfig,
  isAuthenticated,
  setSessionCookie,
  clearSessionCookie,
  getClientIp,
  getLockoutState,
  recordFailedAttempt,
  resetLockout,
  verifyCredentials,
} = require('./auth');

const authConfig = getRequiredAuthConfig();
if (authConfig.missing.length > 0) {
  console.error(
    `Missing required environment variables: ${authConfig.missing.join(', ')}`
  );
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);
app.use(express.json());

// Handle malformed JSON payloads
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  return next(err);
});

app.use(express.static(path.join(__dirname, 'public'), { index: false }));

function requireAuth(req, res, next) {
  if (!isAuthenticated(req, authConfig)) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  return next();
}

app.get('/api/auth/status', async (req, res, next) => {
  try {
    const ip = getClientIp(req);
    const lockout = await getLockoutState(ip);
    return res.status(200).json({
      authenticated: isAuthenticated(req, authConfig),
      locked: lockout.locked,
      retryAfter: lockout.retryAfter,
      attemptsRemaining: lockout.attemptsRemaining,
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const ip = getClientIp(req);
    const lockout = await getLockoutState(ip);

    if (lockout.locked) {
      res.setHeader('Retry-After', String(lockout.retryAfter));
      return res.status(429).json({
        error: 'Too many failed attempts. Please wait before trying again.',
        locked: true,
        retryAfter: lockout.retryAfter,
        attemptsRemaining: 0,
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { username, password } = body;

    if (!verifyCredentials(username, password, authConfig)) {
      const nextState = await recordFailedAttempt(ip);
      if (nextState.locked) {
        res.setHeader('Retry-After', String(nextState.retryAfter));
        return res.status(429).json({
          error: 'Too many failed attempts. Please wait before trying again.',
          locked: true,
          retryAfter: nextState.retryAfter,
          attemptsRemaining: 0,
        });
      }
      return res.status(401).json({
        error: 'Invalid username or password.',
        locked: false,
        retryAfter: 0,
        attemptsRemaining: nextState.attemptsRemaining,
      });
    }

    await resetLockout(ip);
    setSessionCookie(res, authConfig);
    return res.status(200).json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res);
  return res.status(200).json({ ok: true });
});

app.get('/login', (req, res) => {
  if (isAuthenticated(req, authConfig)) {
    return res.redirect('/');
  }
  return res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get(['/', '/index.html'], (req, res) => {
  if (!isAuthenticated(req, authConfig)) {
    return res.redirect('/login');
  }
  return res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use('/api/users', requireAuth, usersRouter);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Handle unexpected errors
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
