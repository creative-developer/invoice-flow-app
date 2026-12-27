# The session is two tokens in HttpOnly cookies, not checked in the database on every request

A signed-in browser holds two `HttpOnly` cookies: an access token that lives 10 minutes and is checked only by its signature, and a refresh token that renews it and is checked in the database. We kept this pair, close to how Supabase works, instead of one session cookie looked up on every request. No script on the page can read either token.

## Considered Options

- **One session cookie, checked in the database on every request.** Sign-out would take effect at once everywhere, and the web app would need no refresh. In a local test the check added about 1 ms to a request. We chose not to look the session up each time.
- **Tokens in `localStorage`, as Supabase's browser library does by default.** Any script that gets into the page could copy them.

## Consequences

- After sign-out, a copied access token keeps working for up to 10 minutes. The same holds for other devices after "sign out on all devices", "sign out on the other devices" or a password reset. Only "sign out on the other devices" looks the current session up, so that a device already signed out cannot use it to end the session that is left. Changing the password ends no session: the person chooses afterwards whether to sign out on the other devices.
- The browser must renew the session, and everything that sets or clears its cookies takes turns across tabs. Otherwise a late answer to a refresh undoes a sign-out. The rules are in `apps/web/docs/WEB-ARCHITECTURE.md`.
- The previous refresh token must work until the new one is used. Otherwise a lost answer to a refresh signs the person out.
- That rule notices fewer thefts, and we accept it. If a thief uses a stolen refresh token before the person uses the token that replaced it, both get working tokens, and both can stay signed in until the session expires, up to 30 days. Signing out on that device or on all devices, "sign out on the other devices" from another one, or a password reset ends the session earlier. A password change alone does not. We did not switch off the other replacements once one is used, because that would complicate the rule for two tabs that refresh together.
