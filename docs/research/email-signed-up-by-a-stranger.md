# When a stranger signs up with someone else's email

Researched 2026-12-26 for the access screens (#26) and #45. Question: a stranger signs up with Anna's email. Is it safe that Anna's link leads to sign-in, and that a password reset is her way to take the account? Points marked **Inference** are our own reasoning, not a source's words.

## Short answer

The plan is sound for the first version, as long as uploading and inviting stay blocked until the email is confirmed.

1. **Requiring sign-in to confirm is an established pattern.** It closes #45: Anna can no longer confirm the stranger's sign-up by pressing a button.
2. **A reset is the right way for Anna to take the account**, because ours already does the cleanup that OWASP and Microsoft ask for.
3. **The strictest advice goes further**: do not let anyone use an account before its email is confirmed. We knowingly do less.

## What the sources say

- The attack is called account pre-hijacking. A [study of 75 popular services](https://arxiv.org/abs/2205.10174) found at least 35 open to some form of it.
- Its root cause is letting an account be used before the email is proved. [Microsoft](https://www.microsoft.com/en-us/msrc/blog/2022/05/pre-hijacking-attacks) and [OWASP](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.md) both recommend verifying first.
- Where that is not done, Microsoft asks that a password reset end all other sessions and tokens and cancel pending email changes. OWASP asks for the same cleanup when the owner claims a never-verified sign-up through a reset.
- Laravel requires sign-in to confirm an email. Its [documentation](https://laravel.com/docs/12.x/verification) puts the link behind the `auth` middleware, and [its code](https://github.com/laravel/framework/blob/12.x/src/Illuminate/Foundation/Auth/EmailVerificationRequest.php) refuses a link that belongs to a different person than the one signed in.
- After a password change, [OWASP ASVS 7.4.3](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x16-V7-Session-Management.md) asks for the *option* to end all other sessions. Letting the person choose meets it.

## How our plan compares

| Advice | Ours |
| --- | --- |
| Verify before the account can be used | Partly: uploading and inviting are blocked, the rest is open |
| A reset replaces the password and ends all sessions | Yes |
| A reset cancels pending email changes | Nothing to cancel: the email cannot be changed |
| A reset removes linked sign-ins | Nothing to remove: only a password exists |
| Confirming needs the right person signed in | Planned in #26 |

**Inference:** before a reset the stranger holds an empty **Workspace** and cannot upload or invite, so Anna inherits nothing harmful.

## What remains

- **Up to 10 minutes after the reset, the stranger's access token still works.** [ADR 0002](../adr/0002-two-token-session.md) accepts this. The stranger could see what Anna uploads in that time. ASVS 7.4.1 asks for an ended session to stop working at once.
- **An invitation must not be accepted by the stranger's account.** If Anna's address is invited while an unconfirmed account holds it, being signed in to that account must not be enough. To settle in #13.
- **If Google sign-in or changing the email is added**, a reset must clean those up too.
- Microsoft also suggests deleting unconfirmed accounts regularly. Not needed now: a reset already frees the address. To consider in #20.
