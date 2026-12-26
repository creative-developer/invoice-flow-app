# Keeping a browser session, and how long to wait for the API

Researched 2026-12-26 for the web architecture. Question: how do others avoid signing a person out when the answer to a refresh is lost, should the token be tied to the device, and what timeout and retries are usual? Points marked **Inference** are our own reasoning, not a source's words.

> **Decided on 2026-12-26: option 2 below, the token pair**, with the access token still not checked in the database. We did not take our own recommendation of one session cookie. See [ADR 0002](../adr/0002-two-token-session.md). The rest of this note is background.

## Short answer

1. **Use one session cookie, checked in the database on every request.** Django, Rails and Better Auth do this by default. With no refresh, there is no refresh answer to lose.
2. **If we keep the token pair, accept the previous refresh token until the new one is used.** Supabase and Shopify do this. It fixes lost answers and still notices many replays.
3. **Do not tie the session to IP or browser name.** Real device binding (DBSC) exists but is not available in every browser. It can be added later.
4. **Wait 10 seconds for the API, and do not retry a read automatically after a timeout.**

## What we have

- The access token lives 10 minutes and is not checked against the session in the database.
- The refresh token works once. A replay more than 10 seconds later ends the session (#12, #27).

OWASP asks for more than this: once logout completes, no ID may be accepted, including one [issued by a renewal already in progress](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Session_Management_Cheat_Sheet.md).

**Inference:** a short access token mainly saves that database lookup. If we made the lookup anyway, the token pair would give us little.

## What we measured

In a throwaway copy of the API, on 2026-12-26:

- **Cost of the lookup.** 6,000 requests to `/me` each way, one at a time, 200,001 sessions, PostgreSQL on the same machine: median 4.56 ms without the check and 5.41 ms with it; 95th percentile 9.17 ms and 9.26 ms. A database on another server adds its network round trip.
- **Sign-out.** An old access token got `200` without the check and `401` with it.
- **Lost answer to a refresh, tried again after 10 seconds.** With today's rule the person was signed out. With option 2 they stayed signed in.

## One session cookie

| Product | What it does |
|---|---|
| Django | [Stores sessions in the database by default](https://docs.djangoproject.com/en/stable/topics/http/sessions/) |
| Rails authentication generator | [Finds a `Session` record by the ID in a signed `HttpOnly` cookie, and destroys the record on sign-out](https://github.com/rails/rails/blob/main/railties/lib/rails/generators/rails/authentication/templates/app/controllers/concerns/authentication.rb.tt) |
| Better Auth | [Keeps a session token in a cookie](https://www.better-auth.com/docs/concepts/session-management). Its optional cache avoids the lookup, but then a revoked session may stay active on other devices until the cache expires |

## Refresh tokens

| Product | After a token has been used |
|---|---|
| WorkOS | [Does not rotate by default for cookie-based browser sessions](https://workos.com/docs/authkit/session-resilience). Revoking the session is what ends it |
| Supabase | [10 seconds of reuse, and in addition the parent of the active token always works](https://supabase.com/docs/guides/auth/sessions), because a client may never have received the answer |
| Shopify | [The previous token works until the replacement is used](https://shopify.dev/changelog/posts/more-resilient-refreshes-for-expiring-offline-access-tokens), for at most 30 days |
| Clerk (OAuth) | [Up to 60 seconds, once, 30 recommended](https://clerk.com/changelog/2026-12-04-oauth-refresh-token-grace-period) |
| Okta | [30 seconds by default, 0 to 60](https://developer.okta.com/docs/guides/refresh-tokens/main/) (read in search results only) |

### Is rotation required?

- [RFC 9700, section 4.14.2](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14.2) requires rotation or sender-constrained tokens for **public OAuth clients**. **Inference:** we are not one. Our API issues the cookie to its own site, and page scripts cannot read it.
- Rotation notices a thief only if both sides use the token. [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html) says it is not sufficient to prevent abuse of a refresh token.
- Supabase says its reuse detection [does not guard against a session stolen from the person's device](https://supabase.com/docs/guides/auth/sessions).

## Tying the session to the device

| Way | Verdict |
|---|---|
| IP address or `User-Agent` | OWASP recommends it to [detect anomalies, and says a skilled attacker can bypass it](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Session_Management_Cheat_Sheet.md). **Inference:** ending sessions on a mismatch would sign people out when a phone moves from Wi-Fi to mobile data |
| [DBSC](https://developer.chrome.com/docs/web-platform/device-bound-session-credentials) | The browser holds a private key, in secure hardware when available, and proves it to renew a short-lived cookie. Without support it falls back to ordinary behaviour. Generally available in [Chrome on Windows](https://workspaceupdates.googleblog.com/2026/05/prevent-account-takeovers-with-DBSC-now-generally-available-in-the-Chrome-browser-for-Windows.html); we found no announced support in Firefox or Safari |

DBSC is described as additive, so one session cookie does not close this door.

## Options for us

| Option | Signed out because of a lost answer | Notices a replay | Work |
|---|---|---|---|
| One session cookie | Never | No | Rework part of the API (#33); the web client loses refresh |
| Previous token works until the new one is used | Not after one lost answer | Mostly | Small API change; refresh stays in the web client |
| Refresh token without rotation | Never | No | Small API change; refresh stays in the web client |
| Longer window, 30 to 60 seconds | If the connection is lost for longer | Mostly | One constant |

**Recommendation (Inference), not taken: one session cookie.** The cost is story 20 of #27: a replayed token no longer ends the session. A stolen cookie works until sign-out, a password change elsewhere, a reset, or the end of the 1 or 30 days.

If story 20 must stay, take the second option.

## Waiting for the API

- axios [waits without limit by default](https://github.com/axios/axios/blob/v1.x/lib/defaults/index.js) (`timeout: 0`).
- [ky](https://github.com/sindresorhus/ky#timeout) waits 10 seconds per attempt, retries twice, and does not retry after a timeout.
- [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/query-retries) retries reads 3 times, after 1, 2 and 4 seconds.
- [Nielsen Norman Group](https://www.nngroup.com/articles/response-times-3-important-limits/): about 10 seconds is the limit for keeping a person's attention.
- [AWS](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter) derives a timeout from measured latency, and warns that calls with side effects are not safe to retry unless they are idempotent. We have no production measurements yet.

**Our choice (Inference):**

| Case | Behaviour |
|---|---|
| Any ordinary request | Wait 10 seconds |
| A read fails quickly: no connection or `5xx` | Retry twice, after 1 and 2 seconds |
| A read times out | Show the error and a retry button |
| A request that changes data | Never retry automatically |
| File upload | Its own limit, set with that slice |

**Revisit when** real latency is measured, or when DBSC works in the browsers our customers use.
