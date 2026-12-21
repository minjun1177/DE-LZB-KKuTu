# DE LZB KKuTu

> Rule the words! KKuTu Online

**KKuTu** is an online game that brings together several word games such as word chain, initial consonant quiz, and crossword puzzles. This repository is a modified server based on JJoriping's [KKuTu](https://github.com/JJoriping/KKuTu).
The **web server** (portal, login, shop) and the **game server** (lobby, game rooms) run separately and share **PostgreSQL** and **Redis**.

```text
 Browser ──HTTP──▶ Web Server (lib/Web, KKT_PORTAL_HTTP_PORT)
    │                 │  └─ ws + x-kkutu-web-key ─┐
    │                 ▼                           ▼
    │           PostgreSQL / Redis ◀── Game Server Master (lib/Game, MAIN_PORTS)  : Lobby
    └──WebSocket──────────────────────▶ Game Server Worker   (ROOM_PORTS + channel) : Game Room
```

---

## Quickstart

| Requirement | Version | Notes |
| --- | --- | --- |
| **Node.js** | 20 or higher | Uses built-in `fetch` |
| **PostgreSQL** | 13 or higher | Dictionary, users, shop |
| **Redis** | 5 or higher | **Required** — sessions, rankings, session secret key |
| **Docker + Compose v2** | Optional | Only required for Option A |

```bash
# 1. Clone the repository
git clone https://github.com/minjun1177/DE-LZB-KKuTu.git && cd DE-LZB-KKuTu

# 2. Start everything with Docker (DB, Redis, game server, web server)
./docker-setup.sh up

# 3. Open http://localhost/ in your browser
```

---

## Installation / Usage

### Option A — Docker

```bash
./docker-setup.sh up        # Build and run; prints the URL when ready
./docker-setup.sh logs      # View web/game logs
./docker-setup.sh down      # Stop (keeps DB data)
```

**Windows:** Run `docker-setup.bat` with the same arguments. For details, see [`docs/DOCKER.md`](./docs/DOCKER.md).

### Option B — Direct installation on Linux

```bash
# 1. Create the database and import the dump
sudo -u postgres createdb main
sudo -u postgres psql --quiet main < ./db.sql

# 2. Copy the config templates and fill them in (see Configuration below)
cp Server/lib/sub/global.inc.json Server/lib/sub/global.json
cp Server/lib/sub/auth.inc.json   Server/lib/sub/auth.json

# 3. Install dependencies and build client scripts
cd Server/lib
npm ci --omit=optional
npx grunt default pack

# 4. Start the servers (2 game servers + 1 web server; logs in Server/*.log)
cd ..
./server-start-linux.sh
```

| Script (`Server/`) | Description |
| --- | --- |
| `server-start-linux.sh` | Start game servers and web server in the background |
| `server-stop-linux.sh` | Stop running servers |
| `server-restart-linux.sh` | Stop and restart servers |
| `server-grunt-linux.sh` | Stop → build client → start |

**Manual run:** From `Server/`, run `node lib/Game/cluster.js <server number> <worker count>`, `node lib/Web/cluster.js <worker count>`.

**Important:** The game server and web server must read the **same `global.json`** to connect to each other. Restart both after updating code.

---

## Configuration / Environment Variables

Configuration files live in `Server/lib/sub/` and are not tracked by git. See [`docs/CONFIGURATION.ko.md`](./docs/CONFIGURATION.ko.md) (Korean) for all options.

| File | Template | Contents |
| --- | --- | --- |
| `global.json` | `global.inc.json` | Ports, DB connection, admins, bans, webhooks |
| `auth.json` | `auth.inc.json` | OAuth provider keys (providers left blank are disabled) |
| `pub.txt` | Included in repo | Enables **public mode** if present; internal-network dev mode if absent |

| Key (`global.json`) | Default | Description |
| --- | --- | --- |
| `PG_PASSWORD` | None | PostgreSQL password (**must** be changed) |
| `PASS` | None | Admin password (**must** be changed) |
| `ADMIN` | `[]` | List of admin user IDs |
| `MAIN_PORTS` / `ROOM_PORTS` | `[8080]` / `[8496]` | Lobby port / starting game room port per game server |
| `KKT_PORTAL_HTTP_PORT` | `80` | Web server port |
| `GAME_SERVER_HOST` | `127.0.0.2` | Address used by the web server to connect to the game server (do not use for other purposes) |
| `SESSION_SECRET` | Auto-generated | If left empty, a random value is generated and stored in Redis |

| Environment Variable | Default | Description |
| --- | --- | --- |
| `KKT_SV_NAME` | None | Server name prepended to the page title |
| `KKT_SESSION_SECRET` | None | Session secret key taking precedence over `SESSION_SECRET` |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Redis URL |

**Cloudflare:** Game ports are not proxied, so set the DNS status to `DNS only`.

---

## Project Structure

```text
DE-LZB-KKuTu/
├── Dockerfile, docker-compose.yml     # Docker image and stack
├── docker-setup.sh, docker-setup.bat  # Docker helper scripts
├── db.sql                             # PostgreSQL dump
├── deploy/                            # global.json / auth.json for Docker
├── docs/                              # Architecture, configuration, and Docker docs
└── Server/
    ├── server-*-linux.sh              # Start / stop / restart / build
    ├── data/                          # Example nginx configs, etc.
    └── lib/
        ├── package.json, Gruntfile.js
        ├── const.js                   # Game rules and constants
        ├── Game/                      # Game server (cluster → master / slave, games/)
        ├── Web/                       # Web server (routes/, auth/, views/, lang/, public/)
        │   └── lib/                   # Client script sources (built to public/js by grunt)
        └── sub/                       # Shared modules and configuration files
```

---

## Compatibility / License

| Item | Details |
| --- | --- |
| **OS** | Linux (direct install), Windows / macOS (Docker) |
| **Source code** | [GNU GPL v3](./LICENSE) |
| **Images & audio** | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — attribution may be omitted when operating KKuTu using code from this repository |
| **Dictionary data** | Includes [WordNet](https://wordnet.princeton.edu/) data, so users must be informed of its license when operating a server |
| **Original work** | [JJoriping/KKuTu](https://github.com/JJoriping/KKuTu) · [KKuTu Wiki](https://github.com/JJoriping/KKuTu/wiki) |
