# Sign-up, sign-in and password recovery

How the API behaves today, in one place. The reasons are in #12 and #27; the code is in `apps/api/app/modules/auth/` and `apps/api/app/use_cases/sign_up.py`. Update this file when the behaviour changes.

## The whole flow

```mermaid
flowchart TD
    signup[Sign up] --> session[Signed in, email not confirmed]
    signup -. message .-> confirmlink[Confirmation link, 24 hours]
    confirmlink -->|button pressed, on any device| confirmed[Confirmed email]
    signin[Sign in] --> check{Password right and no limit reached?}
    check -->|yes| session
    check -->|no| refused[Refused; a wrong password is counted]
    session -->|every 10 minutes| refresh[Refresh: both tokens replaced]
    refresh --> session
    session --> change[Change password]
    change --> kept[Only this session stays, reset link cancelled]
    forgot[Forgot password] -. message .-> resetlink[Reset link, 1 hour]
    resetlink -->|new password| done[Email confirmed, all sessions ended, block lifted]
    done --> signin
```

## What each action ends

| Action | Sessions | Reset link | Wrong-password count and block |
|---|---|---|---|
| Sign in | Kept | Kept | Cleared |
| Sign out | The current one ends | Kept | Kept |
| Sign out on all devices | All end | Kept | Kept |
| Change password | All others end | **Cancelled** | Kept |
| Reset password | All end | Used up | Cleared |

- An ended session cannot be refreshed, but its access token works until it expires, up to 10 minutes.
- A session lasts 1 day, or 30 days with "Remember me", counted from sign-in. Refreshing does not extend it.
- A refresh token works once. Using it again more than 10 seconds later ends the session.
- A new message cancels the previous link of the same kind.

## Why changing the password cancels the reset link

People change a password when they fear that someone else has access, perhaps to their mail. A reset link sent earlier would let that person replace the new password for up to an hour. A wrong current password cancels nothing.

## Limits

| What is counted | Limit |
|---|---|
| Wrong passwords in a row for one email | The 10th blocks it for 1 hour, each further 10th for 24 hours |
| Wrong passwords from one IP | 50 in 15 minutes |
| Sign-ups from one IP | 10 an hour |
| Messages of each kind to one address | 1 a minute, 5 an hour |

During a block even the correct password is refused, at sign-in and when changing it. Open sessions and a reset by link still work.

## Order of locks

Requests about one person can arrive together. When changing this code, lock in this order, or two of them can deadlock:

1. the wrong-password counters: the email's, then the IP's
2. the person
3. the reset link

`reset_password` therefore looks up whose link it is first, and uses it up only after locking the person. If a password change got there first, the reset is refused with `link_expired`.

## Accepted for now

- A stranger can keep blocking password sign-in for someone's email. They gain no access; open sessions and a reset still work (#27).
- Someone who confirms a sign-up that a stranger made with their address gives the stranger's session a **Confirmed email** (#45).
- Expired sessions, links and counters are not deleted yet (#46).
