# In-Memory Key-Value Database

A small in-memory key-value database with lazy TTL expiry, snapshot restore and reproducible policy comparisons.

[Source on GitHub](https://github.com/divyansh-dev930/in-memory-database)

![In-Memory Key-Value Database interface](docs/preview.png)

## Try it

Run the starter batch. Save a snapshot, reset the cache, then restore. Compare the same trace at capacities 2 and 4. Try SET tmp value 3 and GET tmp after three seconds.

## Run locally

Use Node.js 24 LTS and a current browser. From the directory containing package.json, run the following commands in Windows PowerShell. The first Wrangler run downloads its CLI from npm.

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

Browser-local educational engine, up to 100 keys. Values are single tokens. A batch runs sequentially without rollback. This is not a networked Redis server. Clearing browser storage removes the saved snapshot.

Free hosting has quotas. Monitor usage and retain the source archive. No external analytics or third-party application code is required at runtime.
