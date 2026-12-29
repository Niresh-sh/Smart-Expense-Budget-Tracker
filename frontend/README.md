# Smart Expense & Budget Tracker

This repository contains a React frontend and an Express/MongoDB backend for a
personal expense and budget tracker. The frontend is built with Vite, React,
Tailwind CSS, and Recharts. The backend provides authentication, expense
management, and dashboard aggregation endpoints.

## Project layout

- `Frontend/src/Pages/` contains the login, registration, and dashboard pages.
- `Frontend/src/Components/` contains reusable dashboard charts, cards, and
  navigation components.
- `Frontend/src/api/api.js` exports the shared Axios client used to call the
  backend.
- `Backend/Routes/` maps HTTP paths to middleware and controller functions.
- `Backend/Controllers/` implements authentication, expense, and dashboard
  request handling.
- `Backend/Models/` defines the MongoDB user and expense schemas.
- `Backend/Middleware/AuthMiddleware.js` verifies bearer tokens and places the
  authenticated user's ID and role on `req.user`.

## Run locally

Install dependencies in both application folders, then start each process in a
separate terminal from the repository root:

```powershell
cd Backend
npm install
npm run dev
```

```powershell
cd Frontend
npm install
npm run dev
```

Configure the backend before starting it:

```text
PORT=5000
MONGO_URI=<your MongoDB connection string>
JWT_SECRET=<your JWT signing secret>
```

The backend reads these values from `Backend/.env`. Do not commit credentials.
The frontend API client uses `http://localhost:5000/api` by default. To use a
different API root, set `VITE_API_URL` in `Frontend/.env`, for example:

```text
VITE_API_URL=http://localhost:5000/api
```

## Backend API

All paths below are relative to the `/api` prefix.

| Method | Path | Purpose | Authentication |
| --- | --- | --- | --- |
| `POST` | `/users/register` | Create an account | No |
| `POST` | `/users/login` | Verify credentials and return a JWT | No |
| `GET` | `/users/all` | Return the user list | No |
| `GET` | `/dashboard/dashboard` | Return the signed-in user's financial summary | Bearer token |
| `POST` | `/expenses/create` | Create an expense or income record | Bearer token |
| `GET` | `/expenses/get` | List the signed-in user's records | Bearer token |
| `PUT` | `/expenses/update/:id` | Update one of the signed-in user's records | Bearer token |
| `DELETE` | `/expenses/delete/:id` | Delete one of the signed-in user's records | Bearer token |

For authenticated requests, send the login token in the `Authorization` header
as `Bearer <token>`. Expense listing accepts optional `page`, `limit`, `search`,
`startDate`, `endDate`, `category`, `type`, `sortBy`, and `order` query
parameters.

The dashboard endpoint returns:

- `summary`: total income, total expenses, and their difference (`balance`).
- `categoryBreakdown`: expense totals grouped by category.
- `monthlyData`: income and expense totals grouped by year and month.

## Frontend status

The shared Axios client centralizes the API base URL. It does not currently
persist or attach a login token automatically, so authenticated API calls must
provide the `Authorization` header themselves.

The dashboard charts and summary cards currently use local sample values. The
login page is also a UI prototype and navigates to the dashboard without
calling the backend authentication endpoints. The API routes are available,
but these screens are not yet wired to them.

`Backend/Controllers/AdminDashboard.js` is currently empty and is not connected
to a route. The live user dashboard is handled by
`Backend/Controllers/DashboardController.js` through
`GET /api/dashboard/dashboard`.

## Useful commands

Run these commands from `Frontend/`:

```powershell
npm run lint
npm run build
```
