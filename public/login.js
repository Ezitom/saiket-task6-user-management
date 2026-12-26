(function () {
  const THEME_KEY = 'theme';
  const AUTH_STATUS_ENDPOINT = '/api/auth/status';
  const LOGIN_ENDPOINT = '/api/auth/login';

  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const loginForm = document.getElementById('login-form');
  const usernameInput = document.getElementById('login-username');
  const passwordInput = document.getElementById('login-password');
  const passwordToggle = document.getElementById('password-toggle');
  const loginError = document.getElementById('login-error');
  const loginStatus = document.getElementById('login-status');
  const loginSubmit = document.getElementById('login-submit');

  let countdownTimer = null;
  let remainingSeconds = 0;
  let isSubmitting = false;

  function getCurrentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (err) {
      // Ignore storage errors so theme toggling still works for the session.
    }
  }

  function setError(message) {
    if (message) {
      loginError.textContent = message;
      loginError.hidden = false;
    } else {
      loginError.textContent = '';
      loginError.hidden = true;
    }
  }

  function setStatus(message) {
    if (message) {
      loginStatus.textContent = message;
      loginStatus.hidden = false;
    } else {
      loginStatus.textContent = '';
      loginStatus.hidden = true;
    }
  }

  function formatDuration(totalSeconds) {
    const safeSeconds = Math.max(0, Math.floor(totalSeconds));
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function clearCountdown() {
    if (countdownTimer !== null) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function updateLockoutUI() {
    if (remainingSeconds <= 0) {
      clearCountdown();
      loginSubmit.disabled = isSubmitting;
      loginSubmit.textContent = isSubmitting ? 'Signing in...' : 'Sign in';
      setStatus('');
      return;
    }

    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Locked';
    setStatus(`Try again in ${formatDuration(remainingSeconds)}`);
  }

  function startLockoutCountdown(seconds) {
    clearCountdown();
    remainingSeconds = Math.max(0, Math.ceil(Number(seconds) || 0));
    updateLockoutUI();

    if (remainingSeconds <= 0) {
      return;
    }

    countdownTimer = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        clearCountdown();
        setError('');
        updateLockoutUI();
        return;
      }
      updateLockoutUI();
    }, 1000);
  }

  function formatAttemptsRemaining(attemptsRemaining) {
    if (typeof attemptsRemaining !== 'number' || attemptsRemaining <= 0) {
      return '';
    }
    const noun = attemptsRemaining === 1 ? 'attempt' : 'attempts';
    return `${attemptsRemaining} ${noun} left before lockout.`;
  }

  async function syncAuthStatus() {
    try {
      const response = await fetch(AUTH_STATUS_ENDPOINT, {
        headers: {
          Accept: 'application/json',
        },
      });
      if (!response.ok) {
        return;
      }
      const data = await response.json();
      if (data && data.authenticated) {
        window.location.replace('/');
        return;
      }
      if (data && data.locked && data.retryAfter > 0) {
        setError('Too many failed attempts. Please wait before trying again.');
        startLockoutCountdown(data.retryAfter);
      } else if (
        data &&
        typeof data.attemptsRemaining === 'number' &&
        data.attemptsRemaining < 3 &&
        data.attemptsRemaining > 0
      ) {
        setStatus(formatAttemptsRemaining(data.attemptsRemaining));
      }
    } catch (err) {
      // Leave form interactive if status check fails.
    }
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    if (isSubmitting || remainingSeconds > 0) {
      return;
    }

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    setError('');
    if (!username || !password) {
      setError('Enter both username and password.');
      if (!username) {
        usernameInput.focus();
      } else {
        passwordInput.focus();
      }
      return;
    }

    isSubmitting = true;
    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Signing in...';

    try {
      const response = await fetch(LOGIN_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ username, password }),
      });

      const payload = await response.json().catch(() => ({}));

      if (response.status === 429) {
        const retryAfter = Number(payload.retryAfter) || Number(response.headers.get('Retry-After')) || 30;
        setError(payload.error || 'Too many failed attempts. Please wait before trying again.');
        startLockoutCountdown(retryAfter);
        return;
      }

      if (!response.ok) {
        setError(payload.error || 'Invalid username or password.');
        setStatus(formatAttemptsRemaining(payload.attemptsRemaining));
        passwordInput.value = '';
        passwordInput.focus();
        return;
      }

      clearCountdown();
      window.location.replace('/');
    } catch (err) {
      setError('Could not reach the server. Please try again.');
    } finally {
      isSubmitting = false;
      if (remainingSeconds <= 0) {
        loginSubmit.disabled = false;
        loginSubmit.textContent = 'Sign in';
      }
    }
  }

  applyTheme(getCurrentTheme());

  themeToggle.addEventListener('click', () => {
    const nextTheme = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    saveTheme(nextTheme);
  });

  passwordToggle.addEventListener('click', () => {
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    passwordToggle.setAttribute('aria-pressed', String(isHidden));
    passwordToggle.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
  });

  loginForm.addEventListener('submit', handleLoginSubmit);

  syncAuthStatus();
})();

