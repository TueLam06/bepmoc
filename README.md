# Bếp Mộc Linh Đan

Online store for **Bếp Mộc Linh Đan**, a wooden kitchenware shop that also sells on Shopee Mall. Customers browse products, order with cash on delivery and track their orders. The shop manages products and orders from an admin dashboard, and a chatbot answers product questions.

**Live demo:** [bepmoclinhdan.pages.dev](https://bepmoclinhdan.pages.dev)

> The API runs on Render's free tier, so the first request after a period of inactivity can take up to a minute while the server wakes up.

| Chatbot | Guest order tracking |
|---|---|
| ![Chatbot recommending a product](.github/images/chat.png) | ![Tracking an order by order code and phone number](.github/images/track-order.png) |
| **Admin dashboard** | **Admin order detail** |
| ![Admin dashboard with revenue chart](.github/images/admin-dashboard.png) | ![Admin order detail with shipping fee](.github/images/admin-order.png) |

<sub>Screenshots use sample data, not real customers or orders.</sub>

The project started from **Stuff Corner**, my earlier course project (a generic electronics store). I reworked it around how this shop actually takes orders: product variants and SKUs, Vietnamese shipping addresses, a shipping fee confirmed by phone after the order, tracking codes, Excel order slips in the shop's format, and readable order codes. I also added the chatbot and the API tests.

The site is deployed but has not taken any orders yet. The shop's regular customers still buy on Shopee.

## Features

**Customers**
- Product catalog with categories, variants (size, set), sale prices and accent-insensitive Vietnamese search
- Cart for signed-in users and guests, checkout with cash on delivery
- Order history, order cancellation, and guest order tracking by order code and phone number
- Email notifications: order confirmation, shipping fee, and shipment with tracking code
- Account features: email verification, password reset, saved shipping address
- Shopping-assistant chatbot that recommends products from the store's catalog

**Shop staff (admin)**
- Product, variant and stock management, with images hosted on Cloudinary
- Order processing: status changes, shipping fee, tracking code, and an Excel order slip that follows the shop's own template
- Email to every admin, with the order slip attached, whenever a new order is placed
- Dashboard with revenue and daily order statistics, and user management

## How it works

### Placing an order

The client sends only product IDs, variant IDs and quantities. The server opens a PostgreSQL transaction, locks each product and variant row with `SELECT … FOR UPDATE`, and reads prices and stock from the database. If two people order the last item at once, the second request waits for the first and then fails with an out-of-stock error. Cancelling an order restores stock inside a transaction as well.

### Accounts

- Admin routes check the user's role in the database on each request instead of trusting the role in the JWT.
- Email-verification and password-reset tokens use their own secrets and include a hash of the current password. A reset link stops working after the password changes.
- Login, registration, checkout, order tracking and the chatbot are rate-limited.
- Guest order tracking uses POST, so phone numbers stay out of URLs and access logs.

### Chatbot (RAG)

- Each product's name, category, variants and description are embedded with Gemini (768 dimensions) and stored in PostgreSQL with pgvector.
- For each question the model gets a short list of every product on sale and the full descriptions of the 8 closest matches. The search query includes the customer's last two messages, which helps with follow-ups like "do you have a longer one?".
- The answer has to match a Zod schema. Product IDs in it are checked against the products on sale before anything is shown.
- Products are re-embedded only when their content hash changes. If the embedding API is down, the chatbot answers from the short product list alone.

### Tests and deployment

- 106 API tests (Jest and Supertest) run against a separate Neon database branch, rebuilt from `schema.sql` on each run. Emails and embeddings are mocked.
- Tests and seed scripts refuse to run if the database host is the production one.
- GitHub Actions deploys the client to Cloudflare Pages when client code changes on `main`.

## Architecture

```mermaid
flowchart LR
    Browser["React app<br/>(Cloudflare Pages)"] -->|REST / JSON| API["Express API<br/>(Render)"]
    API --> DB[("PostgreSQL + pgvector<br/>(Neon)")]
    API --> Gemini["Gemini<br/>chat + embeddings"]
    API --> Brevo["Brevo<br/>email"]
    API --> Cloudinary["Cloudinary<br/>images"]
```

| Layer | Technologies |
|---|---|
| Frontend | React 19, React Router, Vite, Tailwind CSS, DaisyUI |
| Backend | Node.js 24, Express 5, JWT, Zod, express-rate-limit, ExcelJS |
| Database | PostgreSQL on Neon, pgvector |
| AI | Gemini (LangChain for chat, REST API for embeddings) |
| Testing and CI | Jest, Supertest, GitHub Actions |

## Project structure

```
client/                React app
  src/api/             one module per API group; http.js is the only place that calls fetch
  src/pages/           one page per route
  src/admin/           admin layout, pages and API calls
  src/context/         auth and cart state
server/                Express API
  app.js               builds the app without listening, so tests can import it
  server.js            runs idempotent schema updates, then starts the server
  routes/              one file per API group, mounted under /api
  middleware/          authentication, admin check, rate limits
  utils/               email, tokens, embeddings, order slips, order codes
  db/schema.sql        full database schema
  tests/               Jest + Supertest API tests
```

## Running locally

Requirements: Node.js 24 and a PostgreSQL database with the `vector` extension available (a free [Neon](https://neon.tech) project works).

```bash
npm run install:all
cp server/.env.example server/.env   # then fill in DATABASE_URL, JWT_SECRET, ...
npm --prefix server run seed         # sample categories and products (fake data)
npm run dev                          # API on http://localhost:5000, app on http://localhost:5173
```

- Without `BREVO_API_KEY`, emails are printed to the console instead of being sent.
- Without `GEMINI_API_KEY`, everything except the chatbot works.
- With a Gemini key, run `npm --prefix server run embed` once to create the product embeddings for the chatbot.

## Tests

```bash
cp server/.env.test.example server/.env.test   # DATABASE_URL of an empty test database
npm --prefix server test
cd client && npm run lint && npm run build
```

The test database is dropped and rebuilt on every run, so it must not hold any real data.
