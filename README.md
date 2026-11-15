# DE LZB KKuTu

> 글자로 놀자! 끄투 온라인 — Rule the words! KKuTu Online

**끄투**는 끝말잇기·자음퀴즈·십자말풀이 등 여러 단어 게임을 모은 온라인 게임이며, 이 저장소는 쪼리핑님의 [KKuTu](https://github.com/JJoriping/KKuTu)를 고쳐 만든 서버입니다.
**웹 서버**(포털·로그인·상점)와 **게임 서버**(로비·게임 방)가 따로 뜨고, **PostgreSQL**과 **Redis**를 함께 씁니다.

```text
 브라우저 ──HTTP──▶ 웹 서버 (lib/Web, KKT_PORTAL_HTTP_PORT)
    │                 │  └─ ws + x-kkutu-web-key ─┐
    │                 ▼                           ▼
    │           PostgreSQL / Redis ◀── 게임 서버 마스터 (lib/Game, MAIN_PORTS)  : 로비
    └──WebSocket──────────────────────▶ 게임 서버 워커   (ROOM_PORTS + 채널)    : 게임 방
```

---

## Quickstart

| 필요한 것 | 버전 | 비고 |
| --- | --- | --- |
| **Node.js** | 20 이상 | 내장 `fetch`를 씁니다 |
| **PostgreSQL** | 13 이상 | 사전·사용자·상점 |
| **Redis** | 5 이상 | **필수** — 세션, 랭킹, 세션 비밀 키 |
| **Docker + Compose v2** | 선택 | Option A에서만 필요 |

```bash
# 1. 저장소 받기
git clone https://github.com/minjun1177/DE-LZB-KKuTu.git && cd DE-LZB-KKuTu

# 2. Docker로 한 번에 띄우기 (DB, Redis, 게임 서버, 웹 서버)
./docker-setup.sh up

# 3. 브라우저에서 http://localhost/ 접속
```

---

## Installation / Usage

### Option A — Docker

```bash
./docker-setup.sh up        # 빌드 후 실행, 준비되면 주소를 알려 줍니다
./docker-setup.sh logs      # 웹/게임 로그 보기
./docker-setup.sh down      # 종료 (DB는 남김)
```

**Windows:** `docker-setup.bat`을 같은 인자로 실행합니다. 자세한 내용은 [`docs/DOCKER.md`](./docs/DOCKER.md).

### Option B — Linux에 직접 설치

```bash
# 1. DB를 만들고 덤프를 넣습니다
sudo -u postgres createdb main
sudo -u postgres psql --quiet main < ./db.sql

# 2. 설정 파일을 양식에서 복사해 채웁니다 (아래 Configuration 참고)
cp Server/lib/sub/global.inc.json Server/lib/sub/global.json
cp Server/lib/sub/auth.inc.json   Server/lib/sub/auth.json

# 3. 의존성을 설치하고 클라이언트 스크립트를 빌드합니다
cd Server/lib
npm ci --omit=optional
npx grunt default pack

# 4. 서버를 켭니다 (게임 서버 2개 + 웹 서버 1개, 로그는 Server/*.log)
cd ..
./server-start-linux.sh
```

| 스크립트 (`Server/`) | 하는 일 |
| --- | --- |
| `server-start-linux.sh` | 게임 서버와 웹 서버를 백그라운드로 실행 |
| `server-stop-linux.sh` | 실행 중인 서버 종료 |
| `server-restart-linux.sh` | 종료 후 다시 실행 |
| `server-grunt-linux.sh` | 종료 → 클라이언트 빌드 → 실행 |

**직접 실행:** `Server/`에서 `node lib/Game/cluster.js <서버 번호> <워커 수>`, `node lib/Web/cluster.js <워커 수>`.

**Important:** 게임 서버와 웹 서버는 **같은 `global.json`**을 읽어야 서로 연결됩니다. 코드를 올린 뒤에는 둘 다 다시 시작하세요.

---

## Configuration / Environment Variables

설정 파일은 `Server/lib/sub/`에 두며 git에 올라가지 않습니다. 전체 항목은 [`docs/CONFIGURATION.ko.md`](./docs/CONFIGURATION.ko.md).

| 파일 | 양식 | 내용 |
| --- | --- | --- |
| `global.json` | `global.inc.json` | 포트, DB 접속, 관리자, 차단, 웹후크 |
| `auth.json` | `auth.inc.json` | OAuth 제공자 키 (비워 둔 제공자는 꺼짐) |
| `pub.txt` | 저장소에 포함 | 있으면 **공개 모드**, 없으면 내부망 전용 개발 모드 |

| 항목 (`global.json`) | 기본값 | 설명 |
| --- | --- | --- |
| `PG_PASSWORD` | 없음 | **반드시** 바꿔야 하는 PostgreSQL 비밀번호 |
| `PASS` | 없음 | **반드시** 바꿔야 하는 관리 비밀번호 |
| `ADMIN` | `[]` | 관리자 사용자 ID 목록 |
| `MAIN_PORTS` / `ROOM_PORTS` | `[8080]` / `[8496]` | 게임 서버별 로비 포트 / 게임 방 시작 포트 |
| `KKT_PORTAL_HTTP_PORT` | `80` | 웹 서버 포트 |
| `GAME_SERVER_HOST` | `127.0.0.2` | 웹 서버가 게임 서버에 붙을 때 쓰는 주소 (다른 용도로 쓰지 마세요) |
| `SESSION_SECRET` | 자동 생성 | 비우면 무작위 값을 만들어 Redis에 보관 |

| 환경 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `KKT_SV_NAME` | 없음 | 페이지 제목 앞에 붙는 서버 이름 |
| `KKT_SESSION_SECRET` | 없음 | `SESSION_SECRET`보다 먼저 쓰는 세션 비밀 키 |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Redis 주소 |

**Cloudflare:** 게임 포트는 프록시되지 않으므로 DNS 상태를 `DNS only`로 두세요.

---

## Project Structure

```text
DE-LZB-KKuTu/
├── Dockerfile, docker-compose.yml     # Docker 이미지와 스택
├── docker-setup.sh, docker-setup.bat  # Docker 실행 도우미
├── db.sql                             # PostgreSQL 덤프
├── deploy/                            # Docker용 global.json / auth.json
├── docs/                              # 구조·설정·Docker 문서
└── Server/
    ├── server-*-linux.sh              # 실행 / 종료 / 재시작 / 빌드
    ├── data/                          # nginx 설정 예시 등
    └── lib/
        ├── package.json, Gruntfile.js
        ├── const.js                   # 게임 규칙과 상수
        ├── Game/                      # 게임 서버 (cluster → master / slave, games/)
        ├── Web/                       # 웹 서버 (routes/, auth/, views/, lang/, public/)
        │   └── lib/                   # 클라이언트 스크립트 원본 (grunt가 public/js로 빌드)
        └── sub/                       # 공용 모듈과 설정 파일
```

---

## Compatibility / License

| 항목 | 내용 |
| --- | --- |
| **OS** | Linux (직접 설치), Windows / macOS (Docker) |
| **소스 코드** | [GNU GPL v3](./LICENSE) |
| **이미지·소리** | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — 이 저장소의 코드로 끄투를 운영할 때는 저작자 표시를 생략할 수 있습니다 |
| **사전 자료** | [WordNet](https://wordnet.princeton.edu/) 자료가 들어 있으므로 운영 시 사용자에게 라이선스를 안내해야 합니다 |
| **원작** | [JJoriping/KKuTu](https://github.com/JJoriping/KKuTu) · [KKuTu Wiki](https://github.com/JJoriping/KKuTu/wiki) |
