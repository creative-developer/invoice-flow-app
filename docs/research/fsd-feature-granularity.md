# How big a feature slice should be in Feature-Sliced Design

Researched 2026-12-25 for the web app conventions (#23). Compared with the target architecture in `apps/web/docs/WEB-ARCHITECTURE.md` ("the architecture doc" below). Points marked **Inference** are our own reasoning, not a source's words.

> **Not adopted.** The team chose topic-sized features (option A): most code lives in `features`, and screens only assemble ready components. See `apps/web/docs/WEB-ARCHITECTURE.md`. This note stays as background on what the FSD docs recommend.

## Short answer

**Use D with B: pages-first, and a flat feature per user action once an action is needed in a second place.**

1. A form, its mutation and its cache update start in the screen that uses them.
2. When a second screen, or the app shell, needs the same action, move it to `features/<verb-noun>`, for example `features/set-payment-status`.
3. Keep `features/` flat. Add topic folders (C) only when the flat list is hard to scan.
4. Do not use topic-sized features (A).

The architecture doc currently plans strict B: 13 features, most of them used on one screen. That is valid FSD, but it is the style that v2.1 moved away from.

### The options

| Option | What the sources say | Here |
| --- | --- | --- |
| A. `features/auth` holds many actions | Not forbidden: a docs example has [`features/auth`](https://fsd.how/docs/guides/issues/cross-imports/). But features should be [split by use case](https://fsd.how/docs/reference/slice-groups/), and a topic folder tends to become a home for the whole domain | No |
| B. One flat feature per action, always | Close to v2.0. Valid, but [no longer recommended](https://fsd.how/docs/guides/migration/from-v2-0/) as the starting point | Only as the naming rule |
| C. Per-action features in topic folders | [Allowed](https://fsd.how/docs/reference/slice-groups/), optional, meant for long lists | Later, if needed |
| D. Pages-first | [Recommended since v2.1](https://fsd.how/docs/guides/migration/from-v2-0/) | **Yes** |

## Which copy of the docs

The documentation repository names [fsd.how](https://github.com/feature-sliced/documentation) as its site. On 2026-12-25 `feature-sliced.design` still served older text for at least the Layers, Overview and Authentication pages. We link to `fsd.how` and note where the two differ. We read the [docs source](https://github.com/feature-sliced/documentation/tree/c944721bcf96857b04ba94856841b6c696d7ec91) of 2026-12-14.

## What a feature is

- A feature is a [reused implementation](https://fsd.how/docs/get-started/overview/) of something that brings the user value.
- The Layers page puts it bluntly: ["not everything needs to be a feature"](https://fsd.how/docs/reference/layers/#features). Its test is reuse on several pages.
- No target number is given. The same page warns that too many features hide the important ones, and says to optimise for a newcomer finding the large areas.
- **Not a feature:** a block used on one page, which [may stay in the page](https://fsd.how/docs/reference/layers/#pages), and something named after its place in the interface, such as a [header](https://fsd.how/docs/guides/examples/auth/).
- When two slices always change together, the docs suggest [merging them](https://fsd.how/docs/guides/issues/cross-imports/).

## Pages-first and extraction

- v2.1 says to start with pages and [possibly stop there](https://fsd.how/docs/guides/migration/from-v2-0/). Most interface and logic stays in the page; business logic moves down when several pages need it.
- The [release notes](https://github.com/feature-sliced/documentation/releases/tag/v2.1) name forms and data logic explicitly as things to keep in the page. The reasons given: one user flow stays in one folder, dead code is easier to delete, and people disagree about what a feature is.
- v2.1 has [no breaking changes](https://fsd.how/docs/guides/migration/from-v2-0/), so a v2.0 layout stays valid.
- Reuse is a signal, not a duty. The docs say copying is [sometimes more correct](https://fsd.how/docs/guides/migration/from-custom/) than sharing. The official [tutorial](https://fsd.how/docs/get-started/tutorial/) shows a favourite button on two pages and never creates a `features` layer.
- For actions reused across pages, the current Layers page says to move both the action and its interface [into `features`](https://fsd.how/docs/reference/layers/#widget).

## Topic folders (slice groups)

Officially allowed, with [these limits](https://fsd.how/docs/reference/slice-groups/):

- The folder has no `index.ts`, no segments and no shared code.
- Slices inside it stay isolated from each other, as if the folder did not exist.
- In `features` the docs are cautious, because an action often touches several entities. With two or three slices, stay flat.

## Steiger, the official linter

Checked in the source of [plugin 0.9.0](https://github.com/feature-sliced/steiger/tree/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src) and by running Steiger 0.11.0 on small sample projects. Every rule below is in the recommended set and reports an error.

| Rule | Threshold | Effect here |
| --- | --- | --- |
| [`insignificant-slice`](https://github.com/feature-sliced/steiger/blob/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src/insignificant-slice/README.md) | 0 or 1 slice uses it. Use only from `app` is accepted | Flags most of strict B |
| [`excessive-slicing`](https://github.com/feature-sliced/steiger/blob/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src/excessive-slicing/index.ts) | More than 20 ungrouped slices in a layer, or more than 20 in one group. The authors call 20 arbitrary | Not near it with D |
| [`forbidden-imports`](https://github.com/feature-sliced/steiger/blob/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src/forbidden-imports/README.md) | Any | Also catches imports between two slices of one group |
| [`no-segmentless-slices`](https://github.com/feature-sliced/steiger/blob/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src/no-segmentless-slices/README.md) | Any | This is what reported an `index.ts` in a topic folder |
| [`no-layer-public-api`](https://github.com/feature-sliced/steiger/blob/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src/no-layer-public-api/README.md) | Any | Forbids `features/index.ts`; it says nothing about topic folders |
| [`inconsistent-naming`](https://github.com/feature-sliced/steiger/blob/cbf6c1d23b0cf414bfe5c9384b6883127a236044/packages/steiger-plugin-fsd/src/inconsistent-naming/README.md) | Mixed singular and plural | Entities only |

**A layer named `screens` is not supported.** Steiger knows the standard names, optionally with a prefix such as `_pages` or `2_pages` ([issue 111](https://github.com/feature-sliced/steiger/issues/111)). In our sample, a feature used by two screens was reported as having no references, and a feature importing a screen was not reported at all. With `_pages`, the name the [Next.js guide](https://fsd.how/docs/guides/tech/with-nextjs/) recommends, both came out right.

## Auth and flows with several steps

- Sign-in and sign-up are simple pages that [need no decomposition](https://fsd.how/docs/guides/examples/auth/). They can share one page slice, and the tutorial does this too.
- A two-factor step stays in the same page slice as sign-in.
- Sign-in becomes a feature when it is a dialog reused on several pages. The older site says to make it a [widget](https://feature-sliced.design/docs/guides/examples/auth).
- Sign-out used in one or two places [need not be a feature](https://fsd.how/docs/guides/examples/auth/). It becomes one when it is reused and also does cleanup, errors and navigation.
- The `processes` layer for flows across pages is [deprecated](https://fsd.how/docs/reference/layers/#processes). Its contents go to `features` and `app`.

## Where mutations go

A mutation in `features` is **not required**.

- The TanStack Query guide gives two options: a hook in the `api` segment [near where it is used](https://fsd.how/docs/guides/tech/with-react-query/), shown in a page, or a function in `shared` or `entities` that the component calls. A later example has one in a feature.
- Code generated by Orval belongs in [`shared/api`](https://fsd.how/docs/guides/examples/api-requests/).
- Create, update and delete requests should [stay out of `entities`](https://fsd.how/docs/guides/issues/excessive-entities/).

## Our screens and actions

Numbers are lines of `docs/spec/product-spec.md`. The spec is frozen, so tickets win where noted. The placement is **Inference**.

| Action | Where it appears | Place |
| --- | --- | --- |
| Upload | Top bar, empty state, drop anywhere (313) | `features/upload-source-file` |
| Mark as Paid or Unpaid | List row menu (296), review menu (355) | `features/set-payment-status` |
| Delete invoice | Row menu (296), bulk bar (300), failed state (334), review menu (355) | `features/delete-invoice` |
| Export | Bulk bar (300), New Export dialog (472–477) | `features/create-export` |
| Approve | Bulk bar (300), review screen (356–357, 409) | See below |
| Download the PDF | Row menu (296), review menu (355) | A shared helper is probably enough |
| Retry extraction | Failed state (334), shown in the list or on review (330) | Decide in #15 |
| Sign in, sign up, reset password | One auth screen each (237–244) | Screens |
| Confirm the email by link | One page (#27) | Screen |
| Change password | Settings, Profile (491) | Screen |
| Sign out | User menu in the shell (253) | Shell, until a second place needs it |
| Edit an invoice, Save & Approve | Review screen (382–399) | Screen |
| Re-run extraction, "Not a duplicate", create vendor | Review screen (355, 369, 370) | Screen |
| Invite, suspend or remove a member | Settings, Members (493) | Screen |
| Merge vendors | Vendor page (464); moved to the review screen by #16 | Screen |

**Approve is less shared than it looks.** The list calls `POST /invoices/bulk-approve` (309) and only for Ready rows (300). The review screen calls `POST /invoices/:id/approve` (416), may save edits first (391) and opens the next invoice (414). **Inference:** the common part is mainly the cache update. Write both, then create `features/approve-invoice` if they really share code.

**Count (Inference).** D gives about 4 to 6 features. Strict B gives the 13 already listed, and roughly 26 once actions such as delete, retry and remove a member are added. That is over Steiger's limit of 20.

## Recommendation

Adopt D with B. One developer gains most from having a whole flow in one folder, and most actions here have exactly one home.

Rule for the doc: *an action starts in its screen; it moves to `features/<verb-noun>` when a second screen or the shell needs the same behaviour.* An action that is certain to have two homes from its first ticket, such as upload, may start as a feature.

**Trade-offs**

- `features/` no longer lists everything a person can do. Look at the screens as well.
- Extraction is a small refactoring later: move the files, add an `index.ts`, change imports.
- Screens may import generated code, so a renamed API field can touch a screen. Today only entities and features would change.
- "Is this the same action?" stays a judgement, as approval shows.

**Revisit when**

- `features/` passes about 10 slices and several share a topic: consider C. The number is ours; the docs give none.
- A second developer joins, or the same action is found copied in three places.
- Work starts on vendor pages, chat or billing, which are out of scope now (#2).

### What changes in the architecture doc

- **Section 3:** define `features` as an action needed in more than one place. Import rule 4 must let `screens` use generated code.
- **Section 7:** no change for this decision. Reads may stay in entities.
- **Section 8:** replace "one feature, one action" and the table of 13 with the rule above and the short list. Move the `sign-in` and `sign-up` examples to screens; the hook itself stays the same.
- **Section 9:** drop "no Orval requests in screens". Rewrite the approval example. The current docs also [discourage widgets](https://fsd.how/docs/reference/layers/#widget), while the older site does not; `invoice-table` has one user, so it can start in its screen.
- **Section 11:** add `screens` to `canUseGenerated`. If you want Steiger, rename the layer to `_pages`; otherwise check for single-use features in review.
- **Section 13:** step 4 becomes "put the action in its screen; extract it on second use".
- **Section 4:** the folder tree stays. If Steiger is adopted, it also rejects the name `shared/hooks`.

## Not confirmed

- When `feature-sliced.design` will match `fsd.how`, or whether it is meant to.
- An official rule for reuse between a screen and the app shell. The docs speak only of several pages; counting the shell as a second place is **Inference**.
- Where the button to resend the confirmation email and "sign out on all devices" will appear. The screens are not designed yet (#26).
- The official [examples repository](https://github.com/feature-sliced/examples) gives little evidence: its only app with per-action features is marked outdated.
- Steiger was run only on small samples, not on this app, which has no `src/` yet.
