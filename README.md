# FleetDesk - MERN transport management

A complete React + Express + MongoDB + Node.js application for a transport business.

## Roles and workflow

- **Admin:** sees every trip, inspects driver documents / vehicle / cargo, approves or rejects with reasons, manages staff accounts, adds drivers and vehicles, and monitors deliveries.
- **Dispatcher:** adds drivers and vehicles, assigns available resources, records goods / customer / route / schedule / fare / advance / instructions, submits trips, and tracks their own deliveries.
- Trip lifecycle: **Pending -> Approved -> In transit -> Completed**.
- An admin may reject a pending trip. Pending or approved trips may be cancelled.
- Pending, approved and in-transit trips reserve both the driver and vehicle. Completion, rejection and cancellation release them.
- Rejected/cancelled trips remain in history. Submit a new trip to correct a rejected shipment.
- Prices use INR, cargo weights use tonnes and distances use kilometres.
- Dates are stored in UTC and displayed in the viewer's local time zone.

## Requirements

- Node.js 20.19+ or 22.12+ (tested using Node 24).
- npm.
- MongoDB locally, Docker with Compose, or a MongoDB Atlas connection string.

## Start with persistent MongoDB

Open PowerShell in this project directory. Use npm.cmd on Windows if npm.ps1 is restricted.

1. Install dependencies:

   npm.cmd install

2. Prepare configuration:

   Copy-Item server/.env.example server/.env

   Edit server/.env:
   - Set MONGODB_URI to your database.
   - Replace JWT_SECRET with a random secret of at least 32 characters.
   - Set SEED_ADMIN_PASSWORD and SEED_DISPATCHER_PASSWORD (at least 10 characters).
   - Set CLIENT_ORIGIN to your frontend URL. Multiple origins can be comma-separated.

3. Start MongoDB, if using Docker:

   docker compose up -d

   Alternatively, start your local MongoDB service or use Atlas.

4. Create initial accounts and sample records:

   npm.cmd run seed

5. Start frontend and backend:

   npm.cmd run dev

6. Open http://localhost:5173

Seed login accounts:
- Admin: admin@fleetdesk.local
- Dispatcher: dispatcher@fleetdesk.local

Passwords are the SEED_ADMIN_PASSWORD / SEED_DISPATCHER_PASSWORD values you configured.
Seeding is non-destructive and does not reset existing passwords.
The example values are ChangeAdmin123! and ChangeDispatch123!; change them before deployment.

## Quick temporary demo

   npm.cmd install
   npm.cmd run build
   npm.cmd run demo

Open http://localhost:5000.

The demo runs a real temporary MongoDB process via mongodb-memory-server and loads sample data.
It may download the MongoDB binary on its first run. It needs network access for that download.
Demo accounts use ChangeAdmin123! and ChangeDispatch123!, respectively.
**Demo data is temporary and disappears when the process stops.** Use the persistent setup above for real records.
The demo server binds only to 127.0.0.1.

## Production build

   npm.cmd run build
   npm.cmd start

The Express server serves both /api and the compiled React app at http://localhost:5000.
Configure your real MongoDB URI and a strong JWT_SECRET in server/.env.
Use HTTPS through your hosting provider / reverse proxy and restrict database access.
Do not expose the example credentials on a public server.

## Tests

   npm.cmd test

API integration tests use an isolated MongoDB instance and do not touch your configured database.
Tests cover authentication, role restrictions, dispatcher isolation, validation, assignment conflicts,
mandatory inspection, valid transitions, rejection reasons, resource release and audit history.
The first test run may download MongoDB.

## Interface

- Overview with live trip totals, booked fare and fleet availability.
- Searchable trip list, status filter, detail view and CSV export.
- Inspection checklist, rejection notes and immutable per-trip event history.
- Driver directory with contact and licence expiry.
- Vehicle directory with load capacity and insurance expiry.
- Team creation available only to administrators.
- Responsive layout for desktop and mobile.

## Project structure

    client/src/main.jsx          React application and forms
    client/src/style.css         Responsive interface styles
    client/vite.config.js        Development API proxy
    server/src/app.js           Express routes, authentication and authorization
    server/src/models.js        MongoDB models and reservation indexes
    server/src/validation.js    Server-side input schemas
    server/src/index.js         Persistent database startup / frontend serving
    server/src/seed.js          Initial accounts and sample fleet
    server/src/demo.js          Temporary demo runtime
    server/test/workflow.test.js API integration tests
    docker-compose.yml          Persistent local MongoDB
    server/.env.example          Configuration template

## API

All routes except login and health require Authorization: Bearer <token>.

| Method | Route | Access / purpose |
| --- | --- | --- |
| GET | /api/health | Database readiness |
| POST | /api/auth/login | Email and password login |
| GET | /api/auth/me | Current user |
| GET, POST | /api/users | Admin: list / create accounts |
| GET, POST | /api/drivers | List / create driver records |
| GET, POST | /api/vehicles | List / create vehicle records |
| GET | /api/trips | Admin: all trips; dispatcher: own trips |
| POST | /api/trips | Submit a trip for inspection |
| PATCH | /api/trips/:id/review | Admin: approve / reject pending trip |
| PATCH | /api/trips/:id/status | Start, complete or cancel an authorized trip |

Security and business rules are enforced by the API, not just hidden UI buttons.
Passwords use bcrypt. JWT sessions expire in 8 hours and are kept in sessionStorage.
Database partial unique indexes prevent concurrent double assignments.
Trip state and its audit event are updated in a single atomic MongoDB operation.
History records are retained: no destructive delete endpoint is exposed.

## Scope

This project stores transport details and inspection decisions. Document verification is a manual
admin checklist; binary document uploads, live GPS, SMS/WhatsApp notifications, payment gateway
processing, password reset email, and GST invoice generation are not included.
Booked fare is the sum of approved, in-transit and completed trips, not collected revenue.
Resource reservation is exclusive until the trip closes; this is not an overlapping-date scheduler.
