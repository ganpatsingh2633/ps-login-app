# Login System

A full-stack authentication learning project built with Node.js, Express, Firebase Cloud Firestore, and vanilla JavaScript. It demonstrates user registration, password hashing, cookie-based JWT authentication, protected API routes, session persistence, and rate limiting through a responsive browser interface.

## Features

- User signup with server-side validation and duplicate-email prevention.
- Secure password hashing using bcrypt with a cost factor of 10.
- Login with a generic error message for incorrect credentials.
- JWT authentication using HS256 with a 15-minute expiration.
- HttpOnly, SameSite=Lax authentication cookies; Secure in production.
- Protected profile endpoint that returns only the user's ID, name, and email.
- Logout that clears the authentication cookie.
- IP-based rate limiting for authentication endpoints.
- Responsive login and signup forms, password visibility toggles, loading states, and user feedback.
- Session restoration on page refresh while the authentication cookie remains valid.
- Same-origin frontend and backend integration without a separate frontend server.

## Tech Stack

| Technology | Purpose |
| --- | --- |
| Node.js | JavaScript runtime |
| Express.js | HTTP server, middleware, and REST APIs |
| Firebase Admin SDK / Cloud Firestore | Server-side database access |
| bcrypt | Password hashing and verification |
| jsonwebtoken | JWT signing and verification |
| cookie-parser | Reading request cookies |
| express-rate-limit | Request throttling |
| dotenv | Environment configuration |
| HTML, CSS, JavaScript | Responsive frontend |
| Nodemon | Development server restart |

## Project Structure

```text
login-system/
├── public/
│   └── index.html
├── src/
│   ├── config/
│   │   └── firebase.js
│   ├── middleware/
│   │   └── requireAuth.js
│   ├── routes/
│   │   ├── auth.js
│   │   └── health.routes.js
│   ├── app.js
│   └── server.js
├── credentials/             # Local only; excluded from Git
│   └── serviceAccountKey.json
├── .env                     # Local only; excluded from Git
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## Getting Started

### 1. Prerequisites

- A supported Node.js LTS release compatible with the project's dependencies, and npm.
- A Firebase project with Cloud Firestore enabled.
- Access to a Firebase service account authorized to use Firestore.
- Git and a terminal. VS Code is optional.

### 2. Clone and install

Replace `YOUR_USERNAME` with the repository owner's GitHub username.

```bash
git clone https://github.com/YOUR_USERNAME/login-system.git
cd login-system
npm ci
```

If a lockfile is not available, run `npm install` instead.

### 3. Configure Firebase

1. Open the [Firebase Console](https://console.firebase.google.com/) and create or select a project.
2. Enable Cloud Firestore. Use production-mode security rules unless you have a specific reason to change them.
3. Under Project settings → Service accounts, obtain a service account key for local development, if permitted by your organization.
4. Create a local `credentials/` directory and save the key as `credentials/serviceAccountKey.json`.
5. Keep this key outside `public/` and out of Git. The Admin SDK uses IAM permissions and is not restricted by Firestore client security rules. Use least-privilege credentials and managed identities for deployed environments where possible.

### 4. Configure environment variables

Copy `.env.example` to `.env`. For example, in PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the local `.env` file:

```dotenv
PORT=3000
NODE_ENV=development
firebase_key_path=./credentials/serviceAccountKey.json
JWT_SECRET=
APP_ORIGIN=http://localhost:3000
```

Generate a random 256-bit secret (64 hexadecimal characters):

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `JWT_SECRET` to the generated value in your private `.env` file. Do not commit the value or the Firebase key. Keep the example file free of real secrets. `APP_ORIGIN` must match the browser origin exactly when origin verification is enabled.

### 5. Start the application

Development mode:

```bash
npm run dev
```

Normal startup:

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). The Express server serves the HTML page directly; a separate Live Server instance is not needed.

Health check: [http://localhost:3000/api/health](http://localhost:3000/api/health).

## API Reference

| Method | Endpoint | Authentication | Success |
| --- | --- | --- | --- |
| GET | `/api/health` | No | 200 |
| POST | `/api/signup` | No | 201 |
| POST | `/api/login` | No | 200 |
| GET | `/api/me` | Valid token cookie | 200 |
| POST | `/api/logout` | Not required | 200 |

For JSON POST requests, use `Content-Type: application/json`. If testing outside a browser and strict origin verification is enabled, also set `Origin: http://localhost:3000`.

### Signup

`POST /api/signup`

```json
{
  "name": "Demo User",
  "email": "demo@example.com",
  "password": "ExamplePass123!"
}
```

Use dummy credentials for local testing. A successful response has HTTP status `201`:

```json
{
  "success": true,
  "message": "User registered successfully",
  "userId": "example-user-id"
}
```

Name, email, and password are required. Email addresses are normalized, and passwords must have at least eight characters and no more than 72 UTF-8 bytes. Duplicate emails return `409`.

### Login

`POST /api/login`

```json
{
  "email": "demo@example.com",
  "password": "ExamplePass123!"
}
```

A successful response returns `200` and sets the `token` cookie:

```json
{
  "success": true,
  "message": "Login successful"
}
```

Incorrect credentials return `401` with the same message for an unknown email or incorrect password. The JWT is not returned in the JSON response.

### Current user

`GET /api/me`

The browser sends the cookie automatically for same-origin requests. A successful response looks like:

```json
{
  "success": true,
  "user": {
    "id": "example-user-id",
    "name": "Demo User",
    "email": "demo@example.com"
  }
}
```

Missing, invalid, or expired authentication returns `401`. Password hashes are never included in this response.

### Logout

`POST /api/logout`

Clears the authentication cookie and returns `200`. No request body is required. Clearing a cookie does not revoke an already issued JWT; it may remain valid until expiration.

## Authentication Flow

```mermaid
flowchart TD
    A[Browser login form] --> B[Express login endpoint]
    B --> C[Find user in Firestore]
    C --> D[Verify password with bcrypt]
    D --> E[Sign short-lived JWT]
    E --> F[Set HttpOnly cookie]
    F --> G[Browser requests protected profile]
    G --> H[requireAuth verifies JWT]
    H --> I[Fetch and return safe profile fields]
```

On refresh, the frontend calls `loadMe()` to restore the profile if the cookie and JWT are still valid. No JWT is stored in localStorage or sessionStorage.

## Rate Limits

The baseline local configuration uses separate IP-based limits per endpoint:

| Endpoint | Requests | Window |
| --- | ---: | --- |
| `/api/signup` | 5 | 1 hour |
| `/api/login` | 5 | 15 minutes |
| `/api/me` | 100 | 15 minutes |
| `/api/logout` | 20 | 15 minutes |

Requests above these limits receive HTTP `429`. Additional account-based limits may apply if enabled. The default in-memory counters reset on server restart and are not shared between server instances.

## Manual Testing

Use the browser, Chrome DevTools, or an API client such as Thunder Client or Postman.

| Scenario | Expected result |
| --- | --- |
| Health endpoint | 200 |
| Valid signup | 201 |
| Invalid signup input | 400 |
| Duplicate email | 409 |
| Correct login | 200 and authentication cookie |
| Wrong email or password | 401 with generic message |
| Profile without cookie | 401 |
| Profile with valid cookie | 200, safe user fields only |
| Invalid or expired JWT | 401 |
| Refresh before session expiry | Profile restored |
| Logout then fetch profile | 200 then 401 |
| Exceed request quota | 429 |
| Inspect document.cookie | Authentication token absent |
| Mobile and desktop views | Responsive layout |

Inspect the login response and Application → Cookies in browser DevTools to verify HttpOnly, SameSite, expiration and the production Secure flag. Do not publish screenshots containing tokens or credentials.

## Security and Limitations

The project includes password hashing, short-lived signed tokens, restricted cookie access, server-side validation, response-field allowlisting and rate limiting. It is intended as an educational authentication implementation, not a production security certification.

Before deploying, verify CSRF/origin enforcement, centralized error handling, HTTPS, strong JWT secret configuration, dependency security, and Firestore IAM permissions. Consider a shared rate-limit store, account-based throttling, email verification, and JWT revocation where required. HttpOnly does not prevent all XSS or CSRF attacks, and IP throttling alone does not stop distributed attacks.

## Troubleshooting

| Issue | Check |
| --- | --- |
| Port 3000 already in use | Stop the conflicting development server or choose another port and update `APP_ORIGIN`. |
| Firebase initialization failure | Verify the key path, project, database and IAM permissions. |
| 403 Forbidden | Check the exact origin and configured origin middleware. |
| 401 Unauthorized | Check credentials, cookie storage, and expiration. |
| 429 Too Many Requests | Wait for the configured quota window to reset. |
| Frontend fails to connect | Open the page through Express rather than Live Server or `file://`. |

## Learning Outcomes

- Designing REST APIs and reusable Express middleware.
- Working with Firestore and preventing duplicate user records.
- Implementing password hashing and JWT verification.
- Managing browser cookies and protected routes.
- Integrating a vanilla JavaScript frontend with backend APIs.
- Testing authentication flows and applying basic security hardening.

## Project Status

Built as a hands-on backend development project with a same-origin frontend. The project can be run locally after configuring Firebase and environment variables. Production deployment and additional hardening are outside the current scope.
