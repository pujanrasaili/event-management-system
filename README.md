# Event Management System (Backend)

A simple backend built with **Node.js, Express, and MongoDB (Atlas)** using **Mongoose**.
Supports user **registration/login** (JWT auth) and **event creation**.

## Folder Structure

```
Event Management System/
├── src/
│   ├── config/
│   │   └── db.js              # MongoDB Atlas connection
│   ├── models/
│   │   ├── User.js            # User schema (with password hashing)
│   │   └── Event.js           # Event schema
│   ├── controllers/
│   │   ├── authController.js  # Register/Login logic
│   │   └── eventController.js # Create/Get event logic
│   ├── routes/
│   │   ├── authRoutes.js
│   │   └── eventRoutes.js
│   ├── middleware/
│   │   └── authMiddleware.js  # JWT route protection
│   ├── utils/
│   │   └── generateToken.js
│   └── server.js              # App entry point
├── .env                        # Your local secrets (not committed)
├── .env.example                 # Template for .env
├── .gitignore
├── package.json
└── README.md
```

## 1. Setup MongoDB Atlas

1. Go to https://www.mongodb.com/cloud/atlas and create a free cluster.
2. Under **Database Access**, create a database user (username + password).
3. Under **Network Access**, add only your current IP address for local development. For a deployed API, allow only the trusted IP addresses or network ranges required by the hosting environment. Avoid allowing access from all IP addresses (`0.0.0.0/0`).
4. Click **Connect > Drivers**, copy the connection string. It looks like:
   ```
   mongodb+srv://<username>:<password>@<cluster-url>/?retryWrites=true&w=majority
   ```
5. Paste it into `.env` as `MONGO_URI`, replacing `<username>` and `<password>` with your actual credentials, and add a database name before the `?` (e.g. `/eventDB?`).

## 2. Install dependencies

Already installed for you, but if you copy this folder elsewhere, run:

```bash
npm install
```

## 3. Configure environment variables

Edit `.env` (already created) and set your real Atlas connection string and a JWT secret:

```
PORT=5000
MONGO_URI=mongodb+srv://yourUser:yourPassword@cluster0.xxxxx.mongodb.net/eventDB?retryWrites=true&w=majority
JWT_SECRET=any_long_random_string
```

## 4. Run the server

```bash
npm run dev     # with Node.js watch mode (auto-restart), or
npm start        # plain node
```

You should see:
```
MongoDB Connected: cluster0-xxxxx.mongodb.net
Server running on port 5000
```

## API Endpoints

### Auth

| Method | Endpoint             | Access  | Body                                   |
|--------|-----------------------|---------|-----------------------------------------|
| POST   | `/api/auth/register`  | Public  | `{ "name", "email", "password" }`       |
| POST   | `/api/auth/login`     | Public  | `{ "email", "password" }`               |

Both return a JWT `token` — copy it for the next step.

### Events

| Method | Endpoint          | Access               | Body                                                   |
|--------|--------------------|-----------------------|----------------------------------------------------------|
| POST   | `/api/events`      | Private (needs token) | `{ "title", "description", "location", "date" }`         |
| GET    | `/api/events`      | Public                | —                                                          |
| GET    | `/api/events/:id`  | Public                | —                                                          |

For the **private** route, send the token in the header:
```
Authorization: Bearer <your_token_here>
```

## Example: Testing with curl

```bash
# Register
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Ram","email":"ram@example.com","password":"123456"}'

# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ram@example.com","password":"123456"}'

# Create event (replace TOKEN)
curl -X POST http://localhost:5000/api/events \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{"title":"Tech Meetup","description":"A meetup for devs","location":"Kathmandu","date":"2026-08-15"}'

# Get all events
curl http://localhost:5000/api/events
```

You can also test with **Postman** or **Thunder Client** (VS Code extension) instead of curl.

## 👨‍💻 Author
**Pujan Rasaili**
