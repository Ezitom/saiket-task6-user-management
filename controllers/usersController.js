const userStore = require('../data/userStore');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const MAX_PG_INT = 2147483647;
const ALLOWED_STATUSES = ['Active', 'Inactive'];
const DEFAULT_STATUS = 'Active';

function parseUserId(rawId) {
  if (typeof rawId !== 'string' || !POSITIVE_INT_REGEX.test(rawId)) {
    return { error: 'User ID must be a positive integer' };
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id > MAX_PG_INT) {
    return { error: 'User ID must be a positive integer' };
  }
  return { id };
}

function validateUserPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }

  const { name, email, age, status } = body;

  if (typeof name !== 'string') {
    return { error: 'Name is required and must be a string' };
  }
  const trimmedName = name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 50) {
    return { error: 'Name must be between 2 and 50 characters' };
  }

  if (typeof email !== 'string') {
    return { error: 'Email is required and must be a string' };
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return { error: 'Email must be a valid email address' };
  }

  if (typeof age !== 'number' || !Number.isInteger(age) || age < 1 || age > 120) {
    return { error: 'Age is required and must be an integer between 1 and 120' };
  }

  let validatedStatus = DEFAULT_STATUS;
  if (status !== undefined) {
    if (typeof status !== 'string' || !ALLOWED_STATUSES.includes(status)) {
      return {
        error: `Status must be one of: ${ALLOWED_STATUSES.join(', ')}`,
      };
    }
    validatedStatus = status;
  }

  return {
    data: {
      name: trimmedName,
      email: normalizedEmail,
      age,
      status: validatedStatus,
    },
  };
}

async function getAllUsers(req, res, next) {
  try {
    const users = await userStore.getAll();
    return res.status(200).json(users);
  } catch (err) {
    return next(err);
  }
}

async function getUserById(req, res, next) {
  const { error: idError, id } = parseUserId(req.params.id);
  if (idError) {
    return res.status(400).json({ error: idError });
  }

  try {
    const user = await userStore.getById(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.status(200).json(user);
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  const { error, data } = validateUserPayload(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const createdUser = await userStore.create(data);
    return res.status(201).json(createdUser);
  } catch (err) {
    if (err.code === 'DUPLICATE_EMAIL') {
      return res.status(409).json({ error: err.message });
    }
    return next(err);
  }
}

async function updateUser(req, res, next) {
  const { error: idError, id } = parseUserId(req.params.id);
  if (idError) {
    return res.status(400).json({ error: idError });
  }

  const { error, data } = validateUserPayload(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const updatedUser = await userStore.update(id, data);
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.status(200).json(updatedUser);
  } catch (err) {
    if (err.code === 'DUPLICATE_EMAIL') {
      return res.status(409).json({ error: err.message });
    }
    return next(err);
  }
}

async function deleteUser(req, res, next) {
  const { error: idError, id } = parseUserId(req.params.id);
  if (idError) {
    return res.status(400).json({ error: idError });
  }

  try {
    const deleted = await userStore.remove(id);
    if (!deleted) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
};

