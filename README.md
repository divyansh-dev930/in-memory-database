# In-Memory Key-Value Database

Compare cache eviction policies in the browser and test a C++20 key-value server under simultaneous TCP clients.

![Application walkthrough](docs/system.png)

## Native store

Start the TCP service with `docker compose up --build` or run the following in Linux or WSL with GCC and Python 3.

```sh
g++ -std=c++20 -pthread -Wall -Wextra -Werror -O2 backend/server.cpp -o store
python3 backend/check.py ./store
./store 6380 10000
```

Use a second terminal with `nc 127.0.0.1 6380`. Enter one command per line.

```text
SET seat available 30000
CAS seat available reserved
GET seat
STATS
DEL seat
```

A 16-thread connection pool handles line framing. A mutex protects the map and LRU list together, including compare-and-swap (CAS). At capacity, a sweep removes expired entries before evicting the least recently used key. Reads can leave unrelated expired keys in STATS. Values are single tokens, TTL is in milliseconds, 0 disables expiry, and data disappears on restart. Use only on loopback. No authentication or replication is provided.

The TCP test races 12 contenders for one key, checks expiration, eviction and oversized lines, and times 1,000 pipelined GETs. The separate browser engine uses seconds and supports **Run atomically**, which stages a batch on a private copy. A malformed command rolls the entire batch back. It does not connect to the TCP server.

## Browser and Cloudflare edition

The web interface below runs its own JavaScript engine. Deploying it does not publish the TCP port.

## Try it

Run the starter batch. Save a snapshot, reset the cache, then restore. Compare the same trace at capacities 2 and 4. Try SET tmp value 3 and GET tmp after three seconds.

## Run the web edition locally

Use Node.js 24.12 or newer and a current browser. From the directory containing package.json, run the following commands in Windows PowerShell. The first Wrangler run downloads its CLI from npm.

```powershell
npm.cmd test
npm.cmd run dev
```

Open the localhost URL printed in the terminal. Stop with Ctrl+C. For a static-only preview use `py -m http.server 8080 --directory public` and open http://localhost:8080/ instead. Use a separate port for each project when previewing multiple sites. Avoid opening the HTML file directly.

## How it works

Map iteration stores recency order. FIFO preserves insertion order on reads. LRU and LFU reads reinsert keys, LFU breaks frequency ties by recency, and overwriting resets frequency. Eviction and expiry scans are linear in capacity. Each replay starts from empty storage. Absolute expiry timestamps survive snapshot restore.

## Deploy

Use Cloudflare Workers Free. Review the unique service name in wrangler.toml before deploying. Sign in with `npx.cmd wrangler@4 login`, verify your account with `npx.cmd wrangler@4 whoami`, then run `npm.cmd run deploy`. Only deploy to an unused service name or this project's previous deployment.

No backend or credentials required.

Copy the printed HTTPS URL to the GitHub About website field and add it above the Try it section after checking it on another device. Keep the same Worker name and account for updates. Pushing changes to GitHub alone does not refresh a CLI deployment.

## Boundaries

Browser-local educational engine, up to 100 keys. Values are single tokens. The standard batch runs sequentially. Atomic mode supports rollback. This is not a networked Redis server. Clearing browser storage removes the saved snapshot.

Free hosting has quotas. Monitor usage and retain the source archive. No external analytics or third-party application code is required at runtime.
