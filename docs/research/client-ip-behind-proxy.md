# Finding the real client IP behind a hosting proxy

Researched 2026-12-22 for the per-IP limits (10 sign-ups an hour, 50 wrong passwords in 15 minutes). Hosting is not chosen yet. Points marked **Inference** are our own reasoning, not a source's words.

## Short answer

The spec default is right as a safe starting point, but it is not enough to launch with.

- **It resists forging.** A stranger's `X-Forwarded-For` is ignored.
- **Behind a host's proxy, it counts everyone as one person.** Every connection comes from the proxy. Until the proxy is configured, 10 sign-ups an hour would be the limit for the whole product.
- **"A configured proxy" does not fit every host.** Railway publishes no stable proxy addresses, and we found none documented for Fly.io, Render or Cloud Run. There, the thing to configure is one header that the host itself controls.

Recommendation:

1. Keep one function in the API that returns the client's address. Both limits use it.
2. By default it returns the connection's address (`request.client.host`) and trusts no proxy.
3. When the host is chosen, configure **one** of these, never both:
   - **Proxy address known** (VPS with Caddy or nginx): set `FORWARDED_ALLOW_IPS` to that address. No code needed.
   - **Proxy address not known** (Fly.io, Railway, Render): name the host's own client header in a setting, for example `CLIENT_IP_HEADER=Fly-Client-IP`. This is a small addition to the API.
4. Never set `FORWARDED_ALLOW_IPS=*` as a shortcut.
5. Make sure nobody can reach the API except through the proxy.
6. Count IPv6 by its `/64` prefix.

### Proposed spec wording

> The client's IP is the connection's address, unless the deployment configures its proxy. The deployment configures either the proxy's addresses, or the one header in which the host itself writes the client's address. Any other forwarded address is ignored. The API must be reachable only through that proxy. IPv4 is counted by full address and IPv6 by its /64 prefix. Launch is blocked until the pre-launch check passes on the real host.

## What our server does today

Read from the installed uvicorn 0.58.0 and fastapi-cli 0.0.34.

- `fastapi run` and `fastapi dev` both have `--proxy-headers` (on by default) and `--forwarded-allow-ips` (empty by default) ([fastapi-cli source](https://github.com/fastapi/fastapi-cli/blob/0.0.34/src/fastapi_cli/cli.py)).
- When the option is empty, uvicorn reads the `FORWARDED_ALLOW_IPS` environment variable. If that is missing too, it trusts only `127.0.0.1` and `::1` ([uvicorn config](https://github.com/Kludex/uvicorn/blob/0.58.0/uvicorn/config.py)). If it is set but empty, uvicorn trusts nobody.
- Since 2026-12-23 empty is our default, set in the Dockerfile, `compose.yml` and `make api`. A start command that bypasses all three must set the variable itself. The API refuses to start with both `FORWARDED_ALLOW_IPS` and `CLIENT_IP_HEADER`.
- The header is used only when the **connecting** address is trusted. Uvicorn then reads the list from the right and takes the first address it does not trust. If all are trusted, it takes the leftmost ([uvicorn source](https://github.com/Kludex/uvicorn/blob/0.58.0/uvicorn/middleware/proxy_headers.py)).
- With `*`, it takes the **leftmost** entry, the one a client can write. Uvicorn's docs allow `*` only when every forwarded value can be trusted, for example because the proxy strips incoming headers ([uvicorn docs](https://uvicorn.dev/deployment/)).
- Uvicorn reads only `X-Forwarded-For`, not `X-Real-IP`, `Fly-Client-IP` or `CF-Connecting-IP`.
- It does not check that the value is an address. Our function must parse it with Python's `ipaddress`.

### Experiment

A scratch app ran on localhost with these versions and returned `request.client.host`. The caller was always `127.0.0.1`. "Uvicorn's default" means that `FORWARDED_ALLOW_IPS` is not set.

| Setting | Header sent | Address the app saw |
| --- | --- | --- |
| Empty `FORWARDED_ALLOW_IPS` (our default) | `6.6.6.6` | `127.0.0.1` (header ignored; checked on the API itself, 2026-12-23) |
| Uvicorn's default | `6.6.6.6` | `6.6.6.6` (localhost is trusted) |
| Uvicorn's default | `6.6.6.6, 203.0.113.7` | `203.0.113.7` |
| Uvicorn's default | `6.6.6.6, 203.0.113.7, 10.0.0.5` | `10.0.0.5` (an extra proxy hides the client) |
| Trust `127.0.0.1,10.0.0.0/8`, 4 workers | `6.6.6.6, 203.0.113.7, 10.0.0.5` | `203.0.113.7` (correct) |
| Trust only `10.0.0.5` (caller untrusted) | any of the above | `127.0.0.1` (header ignored) |
| `*`, or `0.0.0.0/0,::/0` | `6.6.6.6, 203.0.113.7` | `6.6.6.6` (**forged**) |
| Uvicorn's default | `junk` | `junk` (not checked) |
| `--no-proxy-headers` | any of the above | `127.0.0.1` |

Two separate `X-Forwarded-For` headers were joined and gave the same results. `--forwarded-allow-ips` won over the environment variable.

## Which address can be trusted

- For rate limits, use only addresses added by a trusted proxy. If the server can also be reached directly from the internet, no part of the list is safe ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For)).
- MDN gives two safe methods: count a known number of proxies from the right, or skip known proxy addresses from the right. Uvicorn does the second.
- The standard `Forwarded` header has the same weakness: every node on the way, including the client, can change it ([RFC 7239, 8.1](https://www.rfc-editor.org/rfc/rfc7239.html#section-8.1)).
- OWASP says to count failed logins against the account rather than the source IP ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)). The IP limit is a second layer, not the main one.

## Hosts compared

| Host | Header to use | What happens to a forged value | Proxy addresses | Fits uvicorn's setting? |
| --- | --- | --- | --- | --- |
| Fly.io | [`Fly-Client-IP`](https://docs.fly.io/networking/request-headers) | [Overwritten](https://community.fly.io/t/security-guidance-verifying-fly-proxy-socket-peers-and-forwarded-headers/28891) (Fly support, forum). In `X-Forwarded-For` it is kept on the left | Not a stable boundary, says the same reply | No. The rightmost `X-Forwarded-For` entry is the app's own address |
| Railway | [`X-Real-IP`](https://docs.railway.com/networking/public-networking/specs-and-limits) | [Overwritten](https://station.railway.com/questions/title-x-real-ip-header-trust-and-spoo-a8007be6) (Railway's forum bot; not in the docs) | No stable range published (same reply) | No |
| Render | [`CF-Connecting-IP`](https://render.com/articles/host-pocketbase-on-render) (Render article; not found in the docs) | [Request rejected](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1000/) by Cloudflare. In `X-Forwarded-For` it is kept on the left | Not found in the docs | No |
| Google Cloud Run, direct | Not documented for Cloud Run. The related [functions page](https://docs.cloud.google.com/functions/docs/reference/headers) lists `X-Forwarded-For` | Not documented | Not found | Unknown. Test before choosing |
| Cloud Run behind Google's load balancer | [`X-Forwarded-For`](https://docs.cloud.google.com/load-balancing/docs/https), second from the right | Kept on the left. Google adds the client, then its own address | Not checked | Only if both Google hops are listed |
| VPS with Caddy | `X-Forwarded-For` | [Ignored by default](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults) | Yours, so known | **Yes** |
| VPS with nginx | `X-Forwarded-For`, which you must set | [`$proxy_add_x_forwarded_for`](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) appends. `$remote_addr` replaces | Yours, so known | **Yes** |
| Cloudflare in front | [`CF-Connecting-IP`](https://developers.cloudflare.com/fundamentals/reference/http-headers/) | Request rejected. `X-Forwarded-For` is appended to | [Published](https://developers.cloudflare.com/fundamentals/concepts/cloudflare-ip-addresses/), changes rarely, shared by all customers | Partly, see below |

Notes:

- **Private networks skip the host's proxy.** Render and Railway both warn that private callers can set these headers themselves. Fly staff say listening only on IPv4 keeps other Fly machines out.
- **Cloudflare in front of another host** changes the answer. The host then sees Cloudflare as the client; [Fly's docs](https://docs.fly.io/networking/request-headers) say so about any proxy in front. Choose the header again and repeat the check.
- **Cloudflare's addresses are not proof.** Any Cloudflare customer can send traffic from them. Cloudflare says to authenticate its connection to your server (mutual TLS or a Tunnel) before using its headers for rate limits.
- **On a VPS, do not publish the API's port.** Docker's published ports [bypass the `ufw` firewall](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-and-ufw). Our `compose.yml` publishes 8000 for local work; production should not.

## IPv6

Count by `/64`, not by full address.

- One IPv6 customer controls far more than one address. [RFC 6177](https://www.rfc-editor.org/rfc/rfc6177.html) says sites should get at least one `/64`, and usually much more. Counting full addresses is therefore easy to dodge.
- Vendors differ. Cloudflare's [older rate limiting](https://developers.cloudflare.com/waf/reference/legacy/old-rate-limiting/) counts by `/64`; its current docs do not say. [Let's Encrypt](https://letsencrypt.org/docs/rate-limits/) limits new accounts per IP address and also per `/48`, with a much higher limit.
- **Inference:** `/64` is the best start, because it rarely joins separate customers. Someone holding a `/56` still gets 256 separate counts. If that is abused, add a second, higher limit on `/56`.
- Turn IPv4 written as IPv6 (`::ffff:203.0.113.7`) back into IPv4 first. Otherwise all such clients share one `/64`.

## Shared addresses

Offices and mobile networks put many people behind one IPv4 address. [RFC 6269, 13.1](https://www.rfc-editor.org/rfc/rfc6269.html#section-13.1) warns that one person's failed logins can block others who have not tried yet.

**Inference:** 50 wrong passwords is a loose limit. 10 sign-ups an hour could stop a class or an event. Show a clear "try again later" message, log each time a limit is hit, and keep the numbers in settings.

## Pre-launch check

Do this on the real host, and again after any change of host, proxy or CDN. The API should log the address it counts whenever a limit is hit. Use the sign-up limit: sign up 11 times with an email that is already taken. Do not use wrong passwords for one email: that also blocks the email from every address, so steps 2 and 3 would give false results.

1. **Your own address.** Look up your public IP on any "what is my IP" page. Trigger the sign-up limit from your laptop. The log must show that address (for IPv6, the same first four groups). An address starting with `10.`, `172.16.`–`172.31.`, `192.168.` or `100.64.`–`100.127.` is a proxy: **stop**.
2. **Two people.** While your laptop is blocked, try the same sign-up from a phone on mobile data. It must answer `email_taken`, not `too_many_attempts`.
3. **Forging.** While still blocked, send the request again with false headers. It must still answer `too_many_attempts`, and the log must never show `6.6.6.6`:

   ```sh
   curl -i -X POST https://API-ADDRESS/SIGN-UP-PATH \
     -H 'X-Forwarded-For: 6.6.6.6' -H 'X-Real-IP: 6.6.6.6' \
     -H 'Fly-Client-IP: 6.6.6.6' \
     -H 'Origin: https://WEB-APP-ADDRESS' -H 'Content-Type: application/json' \
     -d '{"name": "Test", "email": "TAKEN-EMAIL", "password": "A-VALID-PASSWORD"}'
   ```

   Repeat with `-H 'CF-Connecting-IP: 6.6.6.6'` alone. An error from Cloudflare (403) is also a pass. Match the path and body to the real endpoint.
4. **Back door.** Try to reach the API without the proxy: the server's own IP with port 8000, and any second address the host gives you. Each must fail.
5. **Settings.** `FORWARDED_ALLOW_IPS` must be set, even if empty, and must not be `*` or `0.0.0.0/0`.

## Open questions

- Which host? This decides the setting. A VPS with Caddy needs no extra code; Fly.io has the clearest written answer among the managed hosts.
- Cloud Run: we found no official text on forged values for a service without a load balancer.
- Fly.io, Railway and Render: the promises about forged values come from forum replies or an article, not reference docs. Nothing was tested on a real host.
