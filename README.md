# Rosterly (`saiket-task6-user-management`)

A user management web app and REST API built with Node.js, Express, PostgreSQL (hosted on Supabase), and vanilla HTML, CSS, and JavaScript.

## Requirements

- Node.js (v18 or higher recommended)
- npm
- A Supabase project with a PostgreSQL database

## Project Structure

```text
saiket-task6-user-management/
  server.js                      Express app export, auth routes, protected routes, local startup
  auth.js                        Signed session cookies, timing-safe auth, Supabase IP lockout
  db.js                          PostgreSQL connection pool using pg and dotenv
  schema.sql                     Database table definitions and RLS setup
  vercel.json                    Vercel routing and cleanUrls configuration
  routes/
    users.js                     Route definitions for /api/users
  controllers/
    usersController.js           Request handling and input validation
  data/
    userStore.js                 Async PostgreSQL queries (getAll, getById, create, update, remove)
  public/
    index.html                   Rosterly dashboard markup and modals
    login.html                   Admin login page
    styles.css                   Flat light/dark themes and responsive layout
    app.js                       Dashboard state, validation, API calls, result popup
    login.js                     Login form handling, password toggle, lockout countdown
  .env.example                   Environment variable template
  .gitignore
  package.json
  package-lock.json
  README.md
```

## Setup

### 1. Install dependencies

```bash
cd saiket-task6-user-management
npm install
```

### 2. Configure `.env`

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Set all required variables in `.env`:

- `DATABASE_URL`: Supabase PostgreSQL connection string
- `ADMIN_USERNAME`: Admin login username
- `ADMIN_PASSWORD`: Admin login password
- `SESSION_SECRET`: Secret string used to sign session cookies

The server refuses to start if `ADMIN_USERNAME`, `ADMIN_PASSWORD`, or `SESSION_SECRET` is missing. `.env` is listed in `.gitignore` and must not be committed.

### 3. Run locally

```bash
npm start
```

For auto-reload during development:

```bash
npm run dev
```

Open `http://localhost:3000`. Unauthenticated requests redirect to `/login`.

## Live Link

[https://saiket-task6-user-management.onrender.com/](https://saiket-task6-user-management.onrender.com/)

## Deploying on Render

1. Connect the GitHub repository to a new Render Web Service.
2. Set the build and start commands:
   - Build command: `npm install`
   - Start command: `npm start`
3. Add these environment variables in Render:
   - `DATABASE_URL`
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD`
   - `SESSION_SECRET`
   - `NODE_ENV=production`
4. Deploy the service. Render serves the app at [https://saiket-task6-user-management.onrender.com/](https://saiket-task6-user-management.onrender.com/).

## Authentication and Security

- Credentials are checked on the server only using SHA-256 hashing and `crypto.timingSafeEqual`.
- Signed session cookies use Node `crypto` HMAC-SHA256 with `HttpOnly`, `SameSite=Strict`, `Secure` when `NODE_ENV=production`, and a 2-hour expiry.
- Every `/api/users` route requires a valid session and returns `401` otherwise.
- Express `trust proxy` is set to `1`.
- Failed login lockout is stored in Supabase (`login_attempts`: `ip`, `fail_count`, `locked_until`) and enforced on the server per IP:
  - 3 failed attempts: 30 seconds
  - Next 3 failed attempts: 1 minute
  - Next 3 failed attempts: 5 minutes
  - Every 3 failed attempts after that: 15 minutes
  - Successful login deletes the IP row and resets the count

## User Schema

| Field | Type | Rules |
| :--- | :--- | :--- |
| `id` | integer | Generated automatically by PostgreSQL, primary key |
| `name` | text | Required, trimmed, 2 to 50 characters |
| `email` | text | Required, valid email format, unique, stored in lowercase |
| `age` | integer | Required, between 1 and 120 (inclusive) |
| `status` | text | Optional (defaults to `Active`), `Active` or `Inactive` |

## API Endpoints

All errors are returned as JSON in the form `{ "error": "Error message" }`.

### Auth
- **GET** `/api/auth/status`: Returns session and lockout state for the caller IP.
- **POST** `/api/auth/login`: Authenticates admin credentials. Returns `200`, `401`, or `429`.
- **POST** `/api/auth/logout`: Clears the session cookie.

### Users (Protected)
- **GET** `/api/users`: Returns all users ordered by `id`.
- **GET** `/api/users/:id`: Returns one user, or `400`/`404`.
- **POST** `/api/users`: Creates a user (`name`, `email`, `age`, optional `status`). Returns `201`, or `400`/`409`.
- **PUT** `/api/users/:id`: Updates a user (`name`, `email`, `age`, optional `status`). Returns `200`, or `400`/`404`/`409`.
- **DELETE** `/api/users/:id`: Deletes a user. Returns `204`, or `400`/`404`.
