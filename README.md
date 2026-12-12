# CampusLoop

Random 1-on-1 video chat for verified college students (Omegle-style, but only for people with an allow-listed college email).

![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Socket.IO](https://img.shields.io/badge/Socket.IO-WebRTC-010101?style=flat-square&logo=socket.io)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=flat-square&logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

**Live demo:** LIVE_URL_PLACEHOLDER

No college email? Click **Try live demo** on the landing or login page. Each click signs you in as a different demo account, so open a second tab (or an incognito window), click it again, and you can random-match, call and message yourself. The free server sleeps when idle, so the first visit can take about a minute to wake up.

## Screenshots

### Landing page
<img width="1892" height="932" alt="Screenshot 2026-11-05 145349" src="https://github.com/user-attachments/assets/0838fd13-0c76-4f8f-8946-534af4274224" />

### login
<img width="1530" height="832" alt="Screenshot 2026-11-05 145359" src="https://github.com/user-attachments/assets/01789f3b-f050-4b99-ad44-7f76d6e0bf33" />

### Friends calling
<img width="1902" height="962" alt="Screenshot 2026-11-05 143740" src="https://github.com/user-attachments/assets/630346a7-d855-4799-8fb6-db6257adf542" />
<img width="1562" height="403" alt="Screenshot 2026-11-05 144556" src="https://github.com/user-attachments/assets/6994566b-c397-4703-bda9-a5b17cdc6f40" />

### Chats with media and emojis
<img width="1403" height="876" alt="Screenshot 2026-11-05 145209" src="https://github.com/user-attachments/assets/b33fb458-1123-4314-a023-0ad4328aea96" />


## Features

- Sign-up restricted to allow-listed college email domains, verified with a 6-digit OTP (Redis, 5-minute TTL)
- JWT auth (httpOnly cookie, plus the token in the response body for the Socket.IO handshake)
- Random matchmaking through a Redis queue, safe across multiple API instances
- WebRTC video/audio, text chat sidebar, skip, mute, camera toggle, report, leave
- Reports with auto-ban at 3 reports from 3 different users
- **Friends:** send requests by email or from a random chat ("Add friend"), accept/decline, remove
- **Live presence:** see which friends are online right now, updated in real time across all API instances
- **Direct video calls to friends:** rings every open tab/device of the friend; first to accept wins
- **Call timer** on every call, automatic hang-up handling when the partner leaves or the connection drops
- **Direct messages with history** (stored in MongoDB, paginated, unread counts)
- **File sharing** (images, PDF, text up to 10 MB) with a **shared media** view per conversation
- **Emoji picker** in direct messages and in call chat
- Redis-backed rate limiting, response and user-lookup caching
- Docker Compose stack: MongoDB, Redis, API (scalable), client, nginx

## Architecture

```
                         +-------------------+
 Browser  --HTTP/WS-->   |   nginx :80       |
 (React + WebRTC)        |  /      -> client |
        ^                |  /api   -> api    |
        |                |  /socket.io -> api|
        |                +----+---------+----+
        |                     |         |
   P2P media (SRTP)           v         v
   STUN / TURN         +-----------+  +--------+
        |              | client    |  | api x N|  <- docker compose --scale api=3
        |              | (nginx +  |  | Express|
        |              |  SPA)     |  |Socket.IO
        v              +-----------+  +---+----+
   other browser                          |
                         +----------------+----------------+
                         v                                 v
                   +-----------+                    +-----------+
                   |  MongoDB  |                    |   Redis   |
                   | users,    |                    | OTP, cache, rate limits,
                   | reports   |                    | queue, pairings,
                   +-----------+                    | Socket.IO adapter pub/sub
                                                    +-----------+
```

Media never touches the server. The API only relays signaling (offer, answer, ICE candidates).

## Tech stack

React 18, Vite, Tailwind CSS, React Router, Axios, socket.io-client · Node.js 20, Express, Mongoose, Socket.IO, JWT, bcrypt, Nodemailer, Zod, Multer · Redis (node-redis v4, @socket.io/redis-adapter, express-rate-limit + rate-limit-redis) · WebRTC · Docker, nginx.

## Folder structure

```
campusloop/
├── client/            React app (Vite). Dockerfile builds, then serves with nginx
│   └── src/{pages,components,hooks,context,lib}
├── server/
│   ├── src/{config,models,routes,controllers,middleware,services,sockets,utils}, app.js, index.js
│   └── scripts/seed-load-users.js      creates verified users + JWTs for load tests
├── nginx/nginx.conf   reverse proxy (HTTP + WebSocket upgrade)
├── scripts/loadtest/  socket-load.yml, rate-limit-test.sh, cache-stats.sh
└── docker-compose.yml
```

## Environment variables

### server/.env

| Variable | Description |
|---|---|
| PORT | API port (default 5000) |
| NODE_ENV | `development` logs OTPs to the console when SMTP is not set. `production` requires SMTP |
| MONGO_URI | Mongo connection string (Docker overrides it with `mongodb://mongo:27017/campusloop`) |
| REDIS_URL | Redis URL (Docker overrides it with `redis://redis:6379`) |
| JWT_SECRET | Required, 16+ characters |
| JWT_EXPIRES_IN | Token and cookie lifetime, e.g. `7d`, `12h` |
| CLIENT_URL | Comma-separated allowed origins (CORS). The auth cookie gets `Secure` when production and an origin is `https://` |
| ALLOWED_COLLEGE_DOMAINS | Comma-separated. `example.edu` also allows `cs.example.edu` |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS | SMTP server for OTP email |
| EMAIL_FROM | From header |
| UPLOAD_DIR | Where chat attachments are stored (Docker mounts the `uploads_data` volume at `/app/uploads`) |

### client/.env (read at build time by Vite)

| Variable | Description |
|---|---|
| VITE_API_URL | API base. `/api` works in Docker and in `npm run dev` (Vite proxies it) |
| VITE_SOCKET_URL | Leave empty for same-origin |
| VITE_TURN_URL | Optional. One URL or a comma-separated list |
| VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL | TURN credentials |

## Run with Docker

```bash
cp server/.env.example server/.env      # then set JWT_SECRET
cp client/.env.example client/.env
docker compose up --build
```

Open http://localhost. With no SMTP configured the OTP is printed in the API logs: `docker compose logs -f api`.

Camera access requires HTTPS or `localhost`. For other hosts, put TLS in front of nginx.

## Run locally (no Docker for the app)

Needs Node 20, MongoDB and Redis running locally.

```bash
cp server/.env.example server/.env && cp client/.env.example client/.env
cd server && npm install && npm run dev      # terminal 1
cd client && npm install && npm run dev      # terminal 2 -> http://localhost:5173
```

To test a call alone, open one normal and one incognito window with two accounts.

## Scaling

```bash
docker compose up --build --scale api=3
```

- Socket.IO uses WebSocket only, so no sticky sessions are needed.
- The Redis adapter fans events out across instances, and `fetchSockets()` sees sockets on all of them.
- Rate limit counters, the matchmaking queue and pairings live in Redis, so all replicas share them.
- Every API response has an `X-Instance` header (container id) so you can see load balancing.
- nginx resolves `api` at startup. After changing the replica count run `docker compose restart nginx`.

## Matchmaking design

- Waiting sockets are in the Redis list `queue:waiting`.
- "Pop a waiter, or join the queue if empty" is one Lua script. Without it two users arriving together can both see an empty queue and wait forever.
- Stale ids (closed tab, crashed instance) are dropped after a `fetchSockets()` check. The same user in two tabs never matches themselves. The same two users are not re-paired within 60 seconds.
- A pairing is stored as `partner:<socketId> = <partnerSocketId>|<roomId>` in both directions. Signaling and chat are relayed to that partner only, and the server attaches the roomId.


## Friends, calls and messaging

**Friends.** A `Friendship` document has a unique sorted `pair` key, so A→B and B→A can never both exist. If B sends a request to someone who already asked B, it auto-accepts. The accepted-friend id list is cached in Redis (`friends:<id>`) and invalidated on accept/remove, because presence, calls and messages all need it.

**Presence.** A user is online if any socket sits in their `user:<id>` room. Checked with `io.in(rooms).fetchSockets()` through the Redis adapter, so it is correct across all API instances and cannot go stale after a crash. Friends get `friend-status` events when someone connects or their last socket closes (a second open tab does not flip them offline).

**Direct calls.** `call-friend` checks friendship and presence, stores `call:<callId>` in Redis (35 s TTL) and rings all of the friend's devices. `call-accept` claims the call with an atomic `DEL`, so two devices accepting at once cannot both win. The accepted call is paired with the same Redis pairing used by random chat, so signaling, in-call chat and reporting work the same way.

**Messages and files.** Messages persist in MongoDB (cursor pagination by `_id`). Attachments are checked three times: allow-listed MIME type, real file signature (a fake `.png` is rejected and deleted) and a 10 MB limit. Files are stored under random names, are only served to the two people in the conversation, and non-images always download instead of rendering.

### Socket events

| Direction | Event |
|---|---|
| client → server | `find-partner`, `skip`, `leave`, `offer`, `answer`, `ice-candidate`, `chat-message`, `call-friend`, `call-accept`, `call-reject`, `call-cancel` |
| server → client | `waiting`, `matched {roomId, initiator, partnerName, partnerId, kind}`, `partner-left`, `offer`, `answer`, `ice-candidate`, `chat-message`, `call-ringing`, `incoming-call`, `call-ended`, `call-declined`, `call-failed`, `friend-status`, `friend-request`, `friend-accepted`, `friends-changed`, `dm-message` |

### REST API

| Route | Purpose |
|---|---|
| POST `/api/auth/signup`, `/verify-otp`, `/resend-otp`, `/login`, `/logout` · GET `/api/auth/me` | Auth |
| GET/PATCH `/api/users/:id`, `/api/users/me` | Profile (cached) |
| GET `/api/friends` · GET `/api/friends/requests` | Friends with online flag; pending requests |
| POST `/api/friends/request` `{userId \| email}` | Send request |
| POST `/api/friends/requests/:id/accept` · DELETE `/api/friends/requests/:id` · DELETE `/api/friends/:userId` | Accept, decline/cancel, unfriend |
| GET `/api/messages/unread` · GET/POST `/api/messages/:friendId` · POST `.../read` · GET `.../media` · POST `.../attachments` | Messaging |
| GET `/api/files/:name` | Download an attachment (participants only) |
| POST `/api/reports` | Report a matched user |

## Load testing

```bash
# 1. create users and tokens (API must be running)
docker compose exec -T api node scripts/seed-load-users.js 300 > scripts/loadtest/tokens.csv

# 2. socket load (ramps concurrent authenticated sockets that emit find-partner)
npx artillery run scripts/loadtest/socket-load.yml

# 3. rate limiting: 20 rapid logins -> expect 401 x5 then 429
./scripts/loadtest/rate-limit-test.sh

# 4. cache hit ratio
./scripts/loadtest/cache-stats.sh
```

The seeded users are `loaduser<N>@<first allowed domain>`. They are real accounts in your database: delete them afterwards.

## TURN server (coturn)

STUN alone fails for many users on campus or mobile networks. Run coturn on a public host:

```bash
docker run -d --name coturn --network host coturn/coturn \
  -n --log-file=stdout --fingerprint --lt-cred-mech \
  --realm=turn.example.com --user=campus:CHANGE_ME \
  --listening-port=3478 --min-port=49152 --max-port=65535 \
  --external-ip=YOUR_PUBLIC_IP
```

Open UDP/TCP 3478 and UDP 49152-65535. Then in `client/.env`:

```
VITE_TURN_URL=turn:turn.example.com:3478
VITE_TURN_USERNAME=campus
VITE_TURN_CREDENTIAL=CHANGE_ME
```

and rebuild the client (`docker compose up --build client`). Add `turns:` on 5349 with a certificate for networks that block UDP.

## Deploy for free (Render + MongoDB Atlas + Upstash)

The live demo runs as **one** Render web service: Express serves the built React app, the REST API and Socket.IO from the same origin, so the auth cookie stays first-party and no CORS setup is needed.

1. **MongoDB Atlas:** create a free M0 cluster, add a database user, allow access from `0.0.0.0/0` (Render's free plan has no fixed IP) and copy the `mongodb+srv://...` connection string.
2. **Upstash:** create a free Redis database and copy its `rediss://...` URL (TLS).
3. **Render:** New -> Blueprint -> select this repo. [`render.yaml`](render.yaml) creates the service; paste `MONGO_URI` and `REDIS_URL` when asked.

What the blueprint sets:

| Variable | Value | Why |
|---|---|---|
| `CLIENT_DIST` | `../client/dist` | Express serves the built SPA |
| `FILE_STORAGE` | `gridfs` | Render's free disk is wiped on restart, so attachments go to MongoDB GridFS |
| `DEMO_MODE`, `VITE_DEMO_MODE` | `true` | One-click demo accounts (they are friends with each other, reset on each login and never auto-banned) |
| `JWT_SECRET` | generated | Random secret created by Render |

Email sign-up needs SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`). Without it, production sign-up returns a message pointing to the demo. Free-plan limits: the service sleeps after 15 minutes without traffic, and it runs a single instance (the multi-instance setup is shown with Docker Compose below).

## Deployment notes

- Put TLS in front (Caddy, Cloudflare, or a certbot-enabled nginx). Set `NODE_ENV=production`, configure SMTP and an `https://` entry in `CLIENT_URL`.
- Use a strong `JWT_SECRET` and a managed or password-protected Mongo and Redis. The compose file does not expose their ports.
- Block `/api/health/cache-stats` at nginx if the site is public.

## Known limitations

- Logout clears the cookie and caches but a stolen JWT stays valid until it expires (no token revocation list).
- TURN credentials in `VITE_*` are visible in the JS bundle. For production generate short-lived credentials with the coturn REST API.
- Cache stats count keyspace hits and misses for the whole Redis server (rate limiter and queue included), not only the profile cache.
- The API trusts one proxy hop (`trust proxy 1`). Change it if you add another proxy (e.g. Cloudflare).
- A partner who drops in the few milliseconds between being picked and paired is handled by a 25-second client connect timeout that skips automatically.
- Moderation is report-based only. There is no automated content detection.
- Attachments are stored on a Docker volume. All replicas on one host share it. For several hosts, switch to object storage such as S3.
- Calls and messages only reach people who are online or open the app later. There are no push notifications.
- In-call chat from random matches is not stored. Only friend direct messages persist.
- Calls are 1-to-1 only (no group calls).

## How to measure scaling and cache improvements

**Rate limiting across instances.** Run `--scale api=3`, then `rate-limit-test.sh`. The 429s start after exactly 5 attempts even though requests hit different replicas (check the `X-Instance` header). That proves the counters are shared in Redis.

**Cache hit ratio.**
1. `docker compose exec redis redis-cli CONFIG RESETSTAT`
2. Log in in the browser, copy your user id from `GET /api/auth/me`, and call `GET /api/users/<id>` repeatedly. The first response has `X-Cache: MISS`, the next ones `X-Cache: HIT` for 5 minutes.
3. Run `./scripts/loadtest/cache-stats.sh`. Compare the hit ratio with the cache disabled (comment out `cacheResponse` in `user.routes.js`): the same traffic should show more Mongo queries and a lower ratio.

**Latency.** Use `curl -w "%{time_total}\n" -o /dev/null -s -b cookies.txt http://localhost/api/users/<id>` before and after warming the cache. The HIT path skips MongoDB.

**Socket scaling.** Run the Artillery test with `--scale api=1`, then `--scale api=3`. Compare Artillery's `engine.socketio.emit_rate`, connection errors and `vusers.failed`, and watch per-container CPU with `docker stats`. Each socket's `X-Instance` spread shows how connections are distributed.
