const pool = require('../db');

function createDuplicateEmailError() {
  const error = new Error('A user with this email already exists');
  error.code = 'DUPLICATE_EMAIL';
  return error;
}

async function getAll() {
  const { rows } = await pool.query(
    'SELECT id, name, email, age, status FROM users ORDER BY id ASC'
  );
  return rows;
}

async function getById(id) {
  const { rows } = await pool.query(
    'SELECT id, name, email, age, status FROM users WHERE id = $1',
    [id]
  );
  return rows[0] || null;
}

async function create({ name, email, age, status = 'Active' }) {
  const normalizedEmail = email.toLowerCase();
  try {
    const { rows } = await pool.query(
      'INSERT INTO users (name, email, age, status) VALUES ($1, $2, $3, $4) RETURNING id, name, email, age, status',
      [name, normalizedEmail, age, status]
    );
    return rows[0];
  } catch (err) {
    if (err.code === '23505') {
      throw createDuplicateEmailError();
    }
    throw err;
  }
}

async function update(id, { name, email, age, status = 'Active' }) {
  const normalizedEmail = email.toLowerCase();
  try {
    const { rows } = await pool.query(
      'UPDATE users SET name = $1, email = $2, age = $3, status = $4 WHERE id = $5 RETURNING id, name, email, age, status',
      [name, normalizedEmail, age, status, id]
    );
    return rows[0] || null;
  } catch (err) {
    if (err.code === '23505') {
      throw createDuplicateEmailError();
    }
    throw err;
  }
}

async function remove(id) {
  const { rows } = await pool.query(
    'DELETE FROM users WHERE id = $1 RETURNING *',
    [id]
  );
  return rows.length > 0;
}

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
};
