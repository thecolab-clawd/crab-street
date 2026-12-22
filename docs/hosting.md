# Hosting

One Node process serves the game files and the matches on one port. There is no database and nothing is written to disk.

```sh
npm ci
npm run build
PORT=8080 npm start        # http://127.0.0.1:8080
```

Or with Docker, which runs as a non-root user and listens on all interfaces inside the container:

```sh
docker build -t crab-street .
docker run --rm -p 127.0.0.1:8080:8080 --read-only --cap-drop ALL crab-street
```

## Rooms live in memory

- **Run exactly one process per address.** Two processes behind a load balancer do not share rooms, so half of all room codes would "not exist". To grow, use a bigger core or run separate sites. More cores do not help one process.
- **Restarting ends every match.** Deploy when it is quiet. `/healthz` returns `{"ok":true,"rooms":n,"players":n}`; players 0 is a good moment.
- Host close to the players. In simulated tests at 80 ms of ping your own player is almost never corrected; at 200 ms the ball and other players still drift from the truth and are eased back. There is an optional setting, "Steady a slow line" under Settings, Play, off by default, which holds a player's own buttons back about 4 ticks on a slow line for a steadier picture.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Address to listen on. Keep the default behind a proxy or tunnel on the same machine. |
| `PORT` | `8080` | |
| `ORIGINS` | `same` | Which web pages may open a game connection. `same`: only pages from this host (compares `Origin` with `Host`). Or a comma-separated list such as `https://play.example.com`. Or `any`. |
| `TRUST_PROXY_HEADER` | off | Header holding the player's address, for example `x-forwarded-for`. See below. |
| `MAX_PER_ADDRESS` | `16` | Connections from one address (one /64 for IPv6). |
| `MAX_CONNECTIONS` | `800` | |
| `MAX_ROOMS` | `60` | About what one core can carry if every room is full; see below. |
| `PUBLIC_DIR` | `dist/public` | The built client. |
| `RTC_STUN`, `RTC_TURN`, ... | public STUN | Facecam only. See [facecam.md](facecam.md). |

## Limits that come with it

- One address may have a tenth of `MAX_ROOMS` standing at once, or a quarter of `MAX_PER_ADDRESS` if that is more. A dropped player's room counts until it expires.
- Making a room or guessing a wrong code costs one try, joining half, coming back a quarter. An address has 20 tries (or `MAX_PER_ADDRESS` if larger) and earns one every two seconds.
- Every frame a client sends counts against its limits, pings and pongs included. A client that floods is told so and cut off a second later.
- Whoever starts a private room can lock it and remove people from it between matches. Quick matches have nobody in charge.
- With IPv6 the limits are per /64, and eight times as much per /48.
- Requests that dribble in are cut off after a few seconds, idle ones after 30.

## Behind a reverse proxy

The proxy handles HTTPS. It must pass WebSocket upgrades on `/ws`, keep the original `Host` header (or set `ORIGINS`), and not cut quiet connections in under a minute.

**Set `TRUST_PROXY_HEADER`.** Without it every player appears to come from the proxy, and the sixteen-per-address limit applies to all of them together. Set it only when the server cannot be reached except through the proxy, or anyone could invent an address. The last value in the header is used: the one your own proxy added. The server logs one warning if it sees `X-Forwarded-For` and this is not set.

Caddy does all of it by default:

```
play.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_buffering off;
    proxy_read_timeout 120s;
}
# in the http block:
# map $http_upgrade $connection_upgrade { default upgrade; '' close; }
```

Both with `TRUST_PROXY_HEADER=x-forwarded-for`. Tunnels work the same way; use the header your provider documents for the visitor's address. Do not recompress: the server already sends brotli or gzip.

## What it needs

Measured with `tools/netbots.mjs --lite` over local sockets, on a shared machine that was busy with other work, so treat these as cautious:

| Load | Server CPU | Snapshots per second (30 wanted for six players, 60 for a duel) | Down per player |
|---|---|---|---|
| 1 room, 6 players | 4% of a core | 30.0 | 6.5 KB/s |
| 10 rooms, 60 players | 19-21% | 30.0 | 6.4 KB/s |
| 20 rooms, 120 players | 23-26% | 29.7 | 6.5 KB/s |
| 30 rooms, 180 players | 38% | 28.9 | 6.1 KB/s |
| 40 duels, 80 players | 49% | 55.6 | 10.6 KB/s |

That is about 1.3% of a core per full room. Runs with 40 and 60 rooms fell to about 24 snapshots per second because the machine had no CPU left to give, so more than 30 full rooms on one core is an estimate, not a measurement. Nearly all of the cost is sending and receiving small messages, not the simulation. Memory levelled off near 215 MB over about 170 rooms and fell to 90 MB once they had expired.

Set `MAX_ROOMS` so that a core stays under about half to two thirds busy: a late simulation tick is felt by everyone in the room.

## Privacy

Player addresses are kept only as a keyed hash in memory, for the connection limits, and are never logged or sent to anyone. Names, looks and room codes disappear with the room.

## Checking a deployment

```sh
node tools/netbots.mjs --url wss://play.example.com/ws --players 6 --seconds 60
node tools/netbots.mjs --url wss://play.example.com/ws --code CDFG --players 5   # join a room you made
```

For load tests, start a test server with larger `MAX_ROOMS`, `MAX_CONNECTIONS` and `MAX_PER_ADDRESS`, then use `--rooms 40 --lite`.
