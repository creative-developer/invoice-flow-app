# InvoiceFlow: App Spec for AI Builders

> **Original product idea, no longer updated.** Before using anything here, check `docs/adr/`, `GLOSSARY.md` and the GitHub issues (closed map tickets and feature specs). Where they differ from this file, they win, including over passages marked **Agreed for MVP**. Use this file only for what they do not cover.

Nov 18, 2026 · updated Dec 22, 2026 with the MVP decisions · @Serik

## How to use this spec

InvoiceFlow is a portfolio web app: users upload invoice PDFs, AI extracts the fields, a person checks them, and the data exports to CSV. Feed this spec to an AI coding tool (Claude Code, Cursor, v0) one part at a time, never the whole doc in one prompt.

**Reading guide** — The confirmed choices in the stack section take precedence over illustrative examples throughout this document. Keep the examples for feature discussions. Resolve open questions during feature planning before implementing the affected behavior.

Passages marked **Agreed for MVP** record the product decisions of December 22, 2026 and take precedence over older examples. They settle product behavior. Database schema, API contracts and test scenarios still belong in the feature specifications.

1. Paste sections 2 to 5 (overview, stack, design system, data model) as shared context in every session.
2. Build one screen per prompt by pasting that screen's description.
3. Use the ready prompts in section 12.

InvoiceFlow is a working name. Rename it before you publish.

## Product overview

InvoiceFlow turns a batch of invoice PDFs into checked, exportable data, so a bookkeeper reviews instead of typing. Typing one invoice by hand takes about 4 minutes; the target here is under 30 seconds of review per invoice.

**Users:** bookkeepers, accountants and small business owners who handle 50 to 500 supplier invoices a month.

**Core flow**

1. The user uploads PDFs or photos (drag and drop, up to 20 files, 10 MB each).
2. A background job reads the text, and AI maps it into invoice fields.
3. Code checks the math and dates and flags fields with low confidence.
4. The user fixes flagged fields next to the PDF and approves the invoice.
5. The user exports approved invoices to CSV (generic, QuickBooks Online or Xero columns) and can download the same file later from the export history.
6. The user asks questions across all invoices in a chat.

**Main path (Agreed for MVP):** Upload → Processing → AI extraction → Validation → Needs review or Ready → Human approval → Approved → Export. Build this path end to end before handling rare cases.

**Invoice statuses**

These are working labels. Processing, review, export history and payment can overlap. The rules below are agreed; the full transition table, the way export status is stored and the counts remain open (Q03).

| Status       | Meaning                                                                                                    | Next step                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Uploaded     | File stored, job queued                                                                                    | Processing starts automatically               |
| Processing   | Text reading and AI extraction running                                                                     | Wait, status updates live                     |
| Needs review | A check failed, a field is below 70% confidence (example threshold), or approved data was edited and saved | User fixes or re-checks fields, then approves |
| Ready        | All checks passed                                                                                          | User approves, one by one or in bulk          |
| Approved     | Current data confirmed by a person                                                                         | Export; still editable                        |
| Exported     | Included in a CSV export                                                                                   | None required; still editable                 |
| Failed       | Processing error, such as an unreadable file or no invoice found                                           | Retry or delete                               |

**Approval and editing rules (Agreed for MVP)**

- The original document never changes. Users edit only the extracted data.
- Ready means the automatic checks passed. It never replaces human approval, because checks cannot prove that the data matches the original.
- Save and Approve are different actions.
- Approved and Exported do not lock an invoice. Users edit it on the same review screen, with no separate page and no Reopen step.
- Saving a change to previously approved data moves the invoice to Needs review, even when all checks pass. **Save & Approve** saves and confirms the current data in one step.
- Blocking errors prevent approval, never saving.
- Manual edits run the normal server-side checks. They do not start AI extraction again.
- Changed data needs a new approval before it can be exported again. Earlier export files stay as they were.
- These rules apply to all extracted data. There is no separate list of critical fields and no special rule for the due date.

**Payment status (Agreed for MVP):** Paid or Unpaid is separate from processing, approval and export, and changing it does not affect approval. Users set it by hand. Overdue and Due in 7 days are calculated from the due date and payment status.

**Workspaces and roles (Agreed for MVP)**

A workspace isolates one company's data, and its members share the invoices. A user can belong to several workspaces with a different role in each. The subscription and limits belong to the workspace. The server checks membership and permissions on every request; hiding a control in the UI is not enough.

| Capability                                               | Owner | Member    |
| -------------------------------------------------------- | ----- | --------- |
| Upload, edit, approve, delete and export invoices        | Yes   | Yes       |
| Mark invoices as Paid or Unpaid                          | Yes   | Yes       |
| Dashboard, Vendors, AI Chat, Profile, workspace switcher | Yes   | Yes       |
| Workspace settings (name, currency, date format)         | Edit  | Read only |
| Members, Billing, Danger zone                            | Yes   | Hidden    |

**Membership:** an email invitation is Pending until accepted, then Active. The Owner can suspend access (Suspended) or remove a member (Removed). Neither action deletes the person's account.

**Demo mode (shared account proposal, Q02):** a "Try demo" button signs visitors into a shared demo workspace with 25 seeded invoices on the Pro plan. It resets every night at 00:00 UTC and allows 5 uploads per visitor per day. Visitor isolation and upload permissions remain unresolved. Use synthetic samples for public trials until private uploads are safe.

**Out of scope for v1:** paying vendors, bank integrations and reconciliation, automatic sync with external accounting systems, a full activity log, multi-step approval chains, email inbox import, native mobile apps.

## Tech stack and architecture

The monorepo contains a Next.js web app and a FastAPI modular monolith. FastAPI exposes the contract through Pydantic and OpenAPI. Orval generates the web client from `apps/api/openapi.json`. The two apps manage their dependencies independently.

**Confirmed choices** — Next.js and TypeScript, FastAPI, PostgreSQL, SQLAlchemy 2.0 Async with asyncpg, Alembic, application-owned JWT authentication, Orval, Cloudflare R2, Resend and Pencil.dev. Other tools below are planning options unless already required by the repository.

The browser can continue working after upload while the backend processes each document and reports progress. The job runner, broker and update mechanism remain open. The frontend may combine Feature-Sliced Design (FSD) with business modules. Its internal structure is still undecided.

| Layer        | Choice                                                                     | Notes                                                                                                                                      |
| ------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend     | Next.js (App Router), TypeScript strict                                    | SSG for the landing page, client components for the app                                                                                    |
| UI           | Tailwind CSS, shadcn/ui, lucide-react icons                                | Light and dark themes                                                                                                                      |
| Client data  | TanStack Query                                                             | Query keys per resource, optimistic updates on field edits                                                                                 |
| Forms        | React Hook Form + Zod                                                      | Generating Zod schemas with Orval is an option to evaluate.                                                                                |
| Tables       | TanStack Table                                                             | Server-side sorting and pagination                                                                                                         |
| PDF viewer   | react-pdf (pdf.js)                                                         | Page thumbnails, zoom, box overlay                                                                                                         |
| API          | Python 3.14, FastAPI, Pydantic v2                                          | Proposed modules include auth, workspaces, invoices, files, extraction, vendors, exports, chat, billing, usage                             |
| Type sharing | OpenAPI + Orval                                                            | Generate TypeScript types and the client via `make openapi`. Orval was chosen for its maturity and community. Query hooks remain optional. |
| Database     | PostgreSQL                                                                 | SQLAlchemy 2.0 Async, asyncpg and Alembic migrations. Evaluate search extensions separately.                                               |
| Auth         | Application-owned JWT authentication                                       | FastAPI issues and validates tokens and verifies workspace membership. Session details and Google sign-in remain open.                     |
| Email        | Resend                                                                     | Password resets and invitations. Review digests are optional. Use Mailpit locally.                                                         |
| Files        | Cloudflare R2                                                              | Private bucket, presigned upload and download URLs via boto3                                                                               |
| Jobs         | Open (Q08)                                                                 | Celery with Redis is one candidate. A separate worker could share the backend codebase.                                                    |
| PDF parsing  | Open (Q04)                                                                 | Evaluate PyMuPDF for positioned words and PNG rendering. Review licensing before adoption.                                                 |
| AI           | Open (Q04)                                                                 | Evaluate providers, extraction, chat, embeddings and frameworks separately.                                                                |
| Realtime     | Open (Q08)                                                                 | SSE via FastAPI with optional Redis pub/sub is one possible approach.                                                                      |
| Payments     | Stripe Checkout (test mode), Customer Portal, webhooks (Stripe Python SDK) | Free and Pro plans                                                                                                                         |
| API docs     | FastAPI built-in Swagger UI                                                | Public `/docs` page                                                                                                                        |
| Tests        | Vitest (web), pytest + httpx (api), Playwright (e2e)                       | E2E runs in GitHub Actions                                                                                                                 |
| Code quality | uv, ruff, mypy strict                                                      | Runs in CI on every pull request                                                                                                           |
| Monitoring   | Sentry, Langfuse, Amplitude                                                | Errors, LLM traces and cost, product analytics                                                                                             |
| Deploy       | Coolify on one VPS, Docker                                                 | Staging and production; all services in one internal Docker network                                                                        |

**Folder structure**

Illustrative layout. The application roots and contract path are established. Module folders and generated output details may change.

```text
apps/
  web/           Next.js app (Node 22, pnpm)
    lib/api/generated/  current generated SDK location
  api/           FastAPI app (Python, managed with uv)
    openapi.json        API contract
    app/
      main.py
      core/      config, database session, auth, errors
      modules/   auth, workspaces, invoices, files, extraction,
                 vendors, exports, chat, billing, usage
      use_cases/ actions that involve several modules, such as sign-up
      worker/    optional background process within the monolith
    migrations/  Alembic
    tests/       pytest
```

**Module rules for the API** (Agreed for MVP)

The API is one application with one database, split into modules. Create a module when a feature first needs it; the sign-up slice needs only `auth` and `workspaces`.

1. **Each module has a public API.** Other code imports a module only through its `public.py`. Models, queries and services stay internal. Public functions describe a specific action or question (`create_workspace_for_owner`), and return plain data objects, never database models. Expose a function only when another module needs it.
2. **Each table belongs to one module.** Only that module reads or writes it. Other modules store the row's id and ask the owner for the data. Foreign keys between modules' tables are allowed; SQLAlchemy relationships between them are not.
3. **No circular dependencies.** If `workspaces` uses `auth`, then `auth` does not use `workspaces`, directly or through other modules.
4. **Use cases connect modules.** A module may call another module's public API for a simple one-way need, such as `workspaces` asking `auth` for the current user. When an action changes data in several modules, or a direct call would create a cycle, it becomes a use case in `app/use_cases/`. A use case calls public APIs in order and holds no rules of its own. Its API route lives beside it, because modules never import use cases.
5. **One action, one transaction.** Public functions receive the database session and do not commit. The code that starts the action, a use case or a single-module route, commits once, so everything is saved or nothing is. Emails and other external calls happen after the commit.
6. **`core/` knows nothing about modules.** Dependencies point one way: use cases → modules → core.
7. **CI enforces the boundaries.** Import Linter fails the build on an import of another module's internals, a cycle between modules, or an upward import. It cannot see raw SQL against another module's table, so review covers that.

Example: sign-up is a use case. It calls `auth` to create the user, then `workspaces` to create the workspace, commits, and sends the confirmation email. If creating the workspace fails, no user is left behind.

Events between modules are not used for now. Add them when one action needs several independent reactions.

## Design system

Pencil.dev is the design reference. Review the designated `.pen` file before selecting final tokens, layouts or components. The values and screen dimensions below preserve the original design proposal.

Clean, dense B2B style in the spirit of Linear and the Stripe dashboard: neutral surfaces, one accent color, numbers easy to scan.

| Token             | Value                                                                    |
| ----------------- | ------------------------------------------------------------------------ |
| Base palette      | Tailwind zinc (neutral grays)                                            |
| Primary           | indigo-600 `#4F46E5`, hover indigo-700                                   |
| Success           | green-600 `#16A34A`                                                      |
| Warning           | amber-600 `#D97706`                                                      |
| Danger            | red-600 `#DC2626`                                                        |
| Info              | blue-600 `#2563EB`                                                       |
| Confidence colors | green at 90% and above, amber 70 to 89%, red below 70%                   |
| Font              | Inter; sizes 12, 14, 16, 20, 24, 30 px                                   |
| Numbers           | `tabular-nums`, right-aligned, currency code + 2 decimals (USD 1,240.00) |
| Dates             | 18 Nov 2026 by default; display follows the workspace date format        |
| Spacing           | 4 px grid                                                                |
| Radius            | 8 px on cards, inputs and buttons                                        |
| Borders           | 1 px zinc-200 (light), zinc-800 (dark)                                   |
| Breakpoints       | 375 mobile, 768 tablet, 1280 desktop                                     |

**Layout:** sidebar 240 px (collapses to 64 px icons), content max width 1280 px. The review screen uses the full width.

**Components (shadcn/ui):** Button, Input, Select, Combobox, Dialog, Sheet, DropdownMenu, Tabs, Badge, Tooltip, Progress, Skeleton, Toast (sonner), Command (Cmd+K search), Resizable panels.

**Rules for every screen**

- Four states for any data view: loading (skeleton, not a spinner), empty (message + action), error (message + Retry), populated.
- Status badges use the same color per status everywhere.
- Every action shows feedback within 100 ms: a pressed state, a toast or an inline change.
- Keyboard: visible focus ring, all actions reachable without a mouse.
- WCAG AA contrast in both themes.

## Data model

Proposed PostgreSQL schema for discussion. Users are global, workspaces define the tenant boundary, and membership links the two. Scope all tenant data and operations to an authorized workspace. The tables, status fields, AI metadata and indexes below are examples pending feature specifications.

| Table                      | Key fields                                                                                                                                                                                                                     | Purpose                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| users                      | id (application user ID), email, name, avatarurl                                                                                                                                                                               | Account                                                                                   |
| workspaces                 | id, name, ownerid, plan (free, pro), defaultcurrency, dateformat, stripecustomerid, stripesubscriptionid, periodresetsat                                                                                                       | Tenant and plan                                                                           |
| workspacemembers           | workspaceid, userid (empty until an invitation is accepted), invitedemail, role (owner, member), status (pending, active, suspended, removed)                                                                                  | Access and invitations                                                                    |
| files                      | id, storagepath, originalname, sizebytes, mime, pages, sha256, uploadedby                                                                                                                                                      | Original upload, never modified                                                           |
| vendors                    | id, name, normalizedname, taxid, address, email                                                                                                                                                                                | Supplier list                                                                             |
| invoices                   | id, vendorid, fileid, status, paymentstatus, invoicenumber, issuedate, duedate, currency, subtotal, taxamount, total, notes, confidenceoverall, extractionmethod (text, vision), modelused, approvedby, approvedat, exportedat | Main record                                                                               |
| invoicefields              | id, invoiceid, fieldkey, value, confidence (0 to 1), sourcepage, sourcetext, bbox (x, y, w, h), editedbyuser                                                                                                                   | Per-field confidence and source for the review screen                                     |
| approvedsnapshots          | invoiceid, data (fields and line items), approvedby, approvedat                                                                                                                                                                | Last approved version, used to highlight later changes                                    |
| lineitems                  | id, invoiceid, position, description, quantity, unitprice, amount, taxrate                                                                                                                                                     | Invoice rows                                                                              |
| validationissues           | id, invoiceid, rule, severity (error, warning), message, fieldkey, resolved                                                                                                                                                    | Results of the code checks                                                                |
| customfields               | id, key, label, description, type (text, number, date)                                                                                                                                                                         | Extra fields a workspace wants extracted, such as PO number                               |
| documentchunks             | id, invoiceid, content, page, embedding vector(1536)                                                                                                                                                                           | Semantic search for chat                                                                  |
| chatthreads / chatmessages | thread: id, userid, title; message: id, threadid, role, content, citations (invoice ids), tokensin, tokensout                                                                                                                  | Chat history                                                                              |
| aiusage                    | id, invoiceid (nullable), kind (extraction, chat, embedding), model, tokensin, tokensout, costusd, createdat                                                                                                                   | Cost tracking per workspace                                                               |
| exports                    | id, format (generic, quickbooks, xero), layout (per invoice, per line item), invoicecount, storagepath, createdby, createdat                                                                                                   | Export history; `storagepath` points to the original export file, which is kept unchanged |

Keeping the last approved version and the original export files is agreed. The table shapes are proposals, and the link between exports and invoices depends on Q03.

**Candidate indexes** — `invoices (workspace_id, status, issue_date)` for list filters and `invoices (workspace_id, vendor_id, invoice_number)` for duplicate detection. A unique constraint would prevent a user override. Resolve Q06 first. Trigram vendor matching and an HNSW index on embeddings depend on the search design.

**Validation rules** stored in `validation_issues.rule`: `totals_mismatch`, `line_items_mismatch`, `missing_required`, `due_before_issue`, `future_date`, `duplicate`, `invalid_currency`. These are candidates. The required fields, the split between errors and warnings, and tolerances remain open (Q14).

## Screens 1 to 3: landing, auth, app shell

Each screen below lists its route, layout, elements, states and API calls. Build them in this order.

### Screen 1. Landing page

**Route:** `/` (static, SSG). **Goal:** a client sees what the app does in 5 seconds and opens the demo.

1. **Header:** logo, links (Features, Pricing, GitHub), Sign in, primary button "Try live demo".
2. **Hero:** H1 "Turn invoice PDFs into clean data in minutes". Subtitle: "Upload invoices, let AI fill the fields, review what it flags, export to QuickBooks or Xero." Two buttons: "Try live demo" (primary) and "Sign up free". On the right, a 10-second looping video or screenshot of the review screen.
3. **How it works:** three steps in a row with icons: Upload, Review, Export. One line each.
4. **Features grid (6 cards):** AI extraction, confidence flags, math checks, chat with your invoices, CSV export for QuickBooks and Xero, team workspace.
5. **Pricing:** two cards. Free: 10 invoices a month, 1 user, no chat. Pro: $19 a month, 500 invoices, 5 users, chat.
6. **FAQ:** 4 questions (Which files work? Is my data used to train AI? What happens with scanned invoices? Can I cancel anytime?).
7. **Footer:** GitHub repo link, API docs link, "Built by Serdar Gurbanmyradov".

**Mobile:** hero stacks, video moves under the text, pricing cards stack.

### Screen 2. Sign in, sign up, reset password

**Routes:** `/sign-in`, `/sign-up`, `/reset-password`.

- Centered card, 400 px wide, logo on top.
- Fields: email, password (min 8 characters), name on sign up only. Zod checks inline under each field.
- Buttons: optional "Continue with Google" (Q10), primary submit, and a secondary "Continue with demo account".
- Links: "Forgot password?" and switch between sign in and sign up.
- Errors: wrong password shows "Email or password is incorrect" above the form; never say which one.
- After sign up: create the workspace "{Name}'s workspace" and redirect to `/invoices` with its empty state.
- **Demo mode banner** on every app screen: "You're in demo mode. Data resets every night. Sign up to keep your work." with a Sign up button.

### Screen 3. App shell (wraps every signed-in screen)

**Left sidebar (240 px):**

- Logo and workspace switcher (dropdown with the user's workspaces + "Create workspace"). Role and available sections follow the selected workspace.
- Nav: Invoices (badge with the Needs review count), Vendors, Exports, Chat
- Bottom: usage meter "7 of 10 invoices this month" with a thin progress bar, Settings, user menu (Profile, Theme: light, dark, system, Sign out)

**Top bar:** breadcrumb, Cmd+K search (finds invoices by number, vendor or amount), "Ask AI" button that opens the chat sheet, primary "Upload" button that opens the upload dialog.

**Behavior:**

- Badges and rows update without a reload. One SSE connection per tab is a candidate (Q08).
- Toasts appear bottom right.
- Below 768 px the sidebar becomes a drawer behind a menu button.
- Unknown routes show a 404 page with a link back to Invoices; crashes show an error page with Retry and a Sentry event id.

## Screens 4 to 6: invoices, upload, processing

### Screen 4. Invoices list (home screen)

**Route:** `/invoices`. **Goal:** see what needs attention and open it in one click.

**1. Stat cards (row of 4):**

Currency aggregation is open (Q05). The example totals below assume a single currency. Keep different currencies separate until conversion rules are defined. This applies to vendors, chat and exports too.

- Approved this month: sum of totals in the default currency + count
- Needs review: count, amber; click filters the table to this status
- Overdue: unpaid invoices past the due date, count + sum, red
- Due in 7 days: count + sum

**2. Filter bar:** search (invoice number, vendor, amount), status multi-select, vendor combobox, issue date range, amount min and max, "Clear filters". All filters live in URL query params, so a filtered view can be shared.

**3. Tabs:** All, Needs review, Ready, Approved, Exported, each with a count.

**4. Table columns:**

| Column         | Content                                                          |
| -------------- | ---------------------------------------------------------------- |
| Checkbox       | Row selection                                                    |
| Vendor         | Initials avatar + name                                           |
| Invoice #      | Monospace                                                        |
| Issue date     | 18 Nov 2026                                                      |
| Due date       | Red text when overdue                                            |
| Total          | Right-aligned, currency code                                     |
| Status         | Colored badge, spinner while Processing                          |
| Payment status | Paid or Unpaid badge, separate from Status                       |
| Confidence     | Small bar + percent                                              |
| Actions        | Menu: Open, Download PDF, Mark as Paid or Mark as Unpaid, Delete |

- Sort by any column. Server-side pagination: 25, 50 or 100 rows.
- Click a row to open the review screen.
- **Bulk bar** slides up from the bottom when rows are selected: "3 selected", Approve (only rows in Ready), Export (only rows whose current data is approved), Delete (asks to confirm). Invoices edited after approval are in Needs review, so they are approved from the review screen.

**States:**

- Loading: 8 skeleton rows and 4 skeleton cards.
- Empty workspace: illustration, "No invoices yet", buttons "Upload invoices" and "Load 10 sample invoices".
- No filter matches: "No invoices match these filters" + Clear filters.
- Error: "Couldn't load invoices" + Retry.

**API:** `GET /invoices?status=&vendorId=&from=&to=&q=&page=&pageSize=&sort=`, `GET /invoices/stats`, `POST /invoices/bulk-approve`, `DELETE /invoices/:id`.

### Screen 5. Upload dialog

**Opens from:** the top bar Upload button, the empty state, or dropping files anywhere on the app.

- **Drop zone:** dashed border, icon, "Drag PDFs, PNG or JPG here, or browse". Limits under it: "Up to 20 files, 10 MB each".
- **File list:** one row per file with name, size, progress bar, status (Uploading 45%, Queued, Processing, Done, Failed + reason), and a remove button.
- **Client checks:** file type, size and count before upload. Same SHA-256 as an earlier file shows "This file was already uploaded on 12 Nov" with Skip and Upload anyway.
- **Plan limit:** if the batch exceeds the remaining quota, show "You have 3 invoices left this month" with an Upgrade button (Owner only, since Members have no access to Billing), and upload only what fits.
- **Sample files:** link "No invoices handy? Use 5 sample PDFs".
- **Footer:** "Close" (uploads continue in the background, a toast reports when done) and "Go to invoices".

**Upload sequence:**

1. `POST /files/upload-urls` returns one presigned Cloudflare R2 URL per file.
2. The browser uploads each file straight to storage with progress.
3. `POST /invoices` with the file ids creates invoice rows and queues one job per file.

### Screen 6. Processing and failed states

There is no separate page for processing; it appears in two places.

- **In the list:** the status badge shows a spinner. A tooltip shows the current step: Reading text, Extracting fields, Checking, Done.
- **On the review screen:** the PDF loads on the left at once. The right panel shows the four steps as a checklist that ticks live, with skeleton fields under it.
- **Failed:** red badge with the reason, for example "Password-protected PDF" or "No invoice found in this file". Actions: Retry and Delete.
- **Target time:** under 20 seconds per invoice for text PDFs.

## Screen 7: review screen (Invoice Details)

The review screen is the hero of the portfolio: the PDF on the left, the extracted fields on the right, and every doubtful field marked so the user checks only those.

**Route:** `/invoices/[id]`.

**Layout**

- 1280 px and wider: two resizable panes, PDF 55% and fields 45%.
- 768 to 1279 px: PDF on top (collapsible, 50% height), fields below.
- Below 768 px: two tabs, "Document" and "Data".

**Top bar**

- Back arrow to the list (keeps the list's filters)
- Vendor name + invoice number, status badge
- Queue position "3 of 12 to review" with previous and next arrows
- Payment status badge
- Menu: Re-run extraction, Download PDF, Mark as Paid or Mark as Unpaid, Delete
- Primary button "Approve" (disabled while any error-level issue is open, with a tooltip saying why)
- When previously approved data has unsaved edits, two buttons replace it: "Save changes" and "Save & Approve" (see Editing after approval)

**Left pane: PDF viewer**

- Page thumbnails strip, zoom in and out, fit to width, page "1 of 2", rotate.
- When a field on the right gets focus, its source box is outlined on the PDF in the confidence color and scrolled into view.
- Clicking an outlined box on the PDF focuses its field on the right.
- Scanned files show a small "Read from image" tag, since vision extraction has no boxes.

**Right pane: fields, top to bottom**

1. **Issues panel** (only when issues exist): each issue on one line with a "Go to field" link. Example: "Subtotal 1,200.00 + tax 240.00 ≠ total 1,450.00". Errors block approval but not saving; warnings (such as "Due date is 90 days after issue date") do not.
2. **Duplicate warning:** "Possible duplicate of INV-2041 from 3 Nov" with Open and "Not a duplicate".
3. **Vendor:** combobox that matches existing vendors or offers "Create vendor 'Acme Ltd'"; tax ID; address.
4. **Invoice data:** invoice number, issue date, due date, currency (ISO select), payment terms, custom fields such as PO number.
5. **Line items:** editable table (description, quantity, unit price, amount, tax rate), add and remove rows, a live sum under it.
6. **Totals:** subtotal, tax, total, with a check icon when the math adds up.
7. **Notes:** free text.

**Every field shows**

- A confidence dot: green at 90% and above, amber 70 to 89%, red below 70%.
- A hover tooltip with the source: "Found on page 1: 'Total due USD 1,450.00'". After a manual change it reads "Manually edited".
- An "Edited" tag and an undo icon after a change.

**Saving before the first approval (proposal, Q07):** autosave 800 ms after the last keystroke with a "Saved" or "Saving..." label in the top bar. Every save re-runs the server-side checks, so issues disappear as the user fixes them. Saving never approves an invoice.

**Editing after approval (Agreed for MVP)**

Approved and exported invoices stay editable here. Autosave is off for them, because saving changes the status:

| Action         | Result                                                                     |
| -------------- | -------------------------------------------------------------------------- |
| Save changes   | Saves the edits and moves the invoice to Needs review                      |
| Save & Approve | Saves the edits and approves the current data, if the blocking checks pass |

If a blocking error remains, the user can still save the edits but cannot approve them.

While saved changes wait for approval:

- The issues area shows "This invoice was modified after approval. Review and approve it again."
- Changed fields are highlighted and show their previously approved values. The comparison uses the last approved version.
- A successful approval removes the notice and the highlights.

This is a temporary MVP design. Improving it is deferred.

**Keyboard shortcuts**

| Keys                | Action                                                          |
| ------------------- | --------------------------------------------------------------- |
| Tab / Shift+Tab     | Next / previous field                                           |
| J / K               | Next / previous flagged field                                   |
| Cmd or Ctrl + Enter | Approve (or Save & Approve) and open the next invoice to review |
| Cmd or Ctrl + S     | Save now                                                        |
| /                   | Previous / next page of the PDF                                 |
| ?                   | Show all shortcuts                                              |

**After approve:** toast "Approved. Opening the next invoice", then the next Needs review invoice loads. When none are left: "All caught up" with a button back to the list.

**API:** `GET /invoices/:id` (fields, line items, issues, signed file URL), `PATCH /invoices/:id`, `PUT /invoices/:id/line-items`, `POST /invoices/:id/approve`, `PUT /invoices/:id/payment-status`, `POST /invoices/:id/reextract`, `GET /invoices/:id/next-to-review`.

## Screens 8 to 12: chat, vendors, exports, settings, billing

### Screen 8. Chat

**Where:** a 420 px sheet from the right ("Ask AI" in the top bar), plus a full page at `/chat` with the thread list on the left.

- **Empty state:** three suggestion chips: "Total spent per vendor in October", "Which invoices are overdue?", "Invoices over $5,000 this year".
- **Messages:** the answer streams word by word. Tables in answers render as real tables. Each answer ends with source chips (vendor + invoice number) that open the review screen.
- **Controls:** Stop while streaming, Copy, Regenerate, New chat.
- **Answer rules (Agreed for MVP):** answers use only the current workspace's data, distinguish invoiced amounts from paid amounts, and link to the specific invoices they rely on.
- **Proposed accuracy rule (Q03, Q04):** sums, counts and filters come from database tools, never from the model's own math. The model calls `search_invoices(filters)`, `aggregate_invoices(groupBy, metric, filters)`, `get_invoice(id)` and `semantic_search(text)`. Only approved and ready invoices count in totals, and the answer says so.
- **Limits:** Pro and demo only. Free workspaces see the panel locked, with an Upgrade button for the Owner. 50 questions per user per day, then "Daily limit reached, resets at 00:00 UTC".
- **API:** `GET /chat/threads`, `POST /chat/threads`, `POST /chat/threads/:id/messages` (streaming transport open).

**How chat finds answers: hybrid retrieval (RAG + SQL)**

**Candidate design only (Q04)** — How chat retrieves and verifies data is not agreed. The following tools, eligibility rules, vector dimensions and retrieval settings are examples for evaluation.

The chat uses RAG with pgvector for questions whose answer sits in free text, and SQL tools for numbers and filters. RAG finds similar text but cannot add up 200 invoices reliably, so totals always come from SQL.

| Question                                     | Tool                         | Why                                                      |
| -------------------------------------------- | ---------------------------- | -------------------------------------------------------- |
| "Total spent per vendor in October?"         | `aggregate_invoices` (SQL)   | Exact sum over every invoice                             |
| "Which invoices are overdue?"                | `search_invoices` (SQL)      | Exact filter on due date and status                      |
| "Which invoices mention a late payment fee?" | `semantic_search` (pgvector) | The answer is in free text, not in a field               |
| "What are Acme's payment terms?"             | `semantic_search` (pgvector) | Finds the matching paragraph in the PDF                  |
| "Did any supplier charge for shipping?"      | `semantic_search` (pgvector) | Wording differs per invoice: freight, delivery, shipping |

**RAG flow**

1. **Index (worker, pipeline step 10):** split each invoice's text into chunks of about 800 tokens, embed each chunk, store it in `document_chunks` (`embedding vector(1536)`, HNSW index) with `invoice_id` and `page`.
2. **Retrieve (chat):** `semantic_search(text)` embeds the question, runs a cosine-distance query in pgvector filtered by `workspace_id`, and returns the top 8 chunks with their invoice ids.
3. **Answer:** the model writes the answer only from the returned chunks and SQL results, and cites each invoice it used as a source chip. If nothing relevant comes back, it says it found no matching invoices instead of guessing.

### Screen 9. Vendors

**Agreed for MVP:** invoices from the same supplier link to one shared Vendor within the workspace. How different spellings are matched and how duplicates are merged remains open (Q15).

**List** at `/vendors`: table with name, invoice count, total this year, last invoice date. Search and sort.

**Detail** at `/vendors/[id]`:

- Header: name, tax ID, address, email, Edit button.
- Stat cards: total this year, invoice count, average invoice amount.
- Bar chart: spend per month for the last 12 months.
- Invoices table, the same component as Screen 4 filtered to this vendor.
- Proposed "Merge vendor" action (Q15) for duplicates such as "ACME Ltd" and "Acme Limited": pick the vendor to keep, all invoices move to it.

**API:** `GET /vendors`, `GET /vendors/:id`, `PATCH /vendors/:id`, `POST /vendors/:id/merge`.

### Screen 10. Exports

**Route:** `/exports`.

- **New Export dialog:**
  1. Choose invoices: approved and not yet exported (default), a date range, or the rows selected on the list. Only invoices whose current data is approved can be exported.
  2. Choose format: Generic CSV, QuickBooks Online, Xero.
  3. Choose layout: one row per invoice, or one row per line item.
  4. Preview: the first 5 rows as a table.
  5. Download. The invoices are marked as Exported and stay editable, including after a bulk export.
- **Export History table (Agreed for MVP):** Date, Format, Layout, Invoices, Exported by, Download.
- **Download from history (Agreed for MVP):** every export keeps its original file. Download returns that exact file and never regenerates it from current data.
- **After an edit:** a previously exported invoice needs approval again before a new export. The old export does not change. How to store export status and show that an export is outdated remains open (Q03).
- **Empty state:** "No exports yet. Approve invoices first." with a link to the Ready tab.

**API:** `POST /exports/preview`, `POST /exports`, `GET /exports`, `GET /exports/:id/download`.

### Screen 11. Settings

**Route:** `/settings` with tabs.

| Tab         | Contents                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------------- |
| Profile     | Name, avatar upload, email, change password                                                                          |
| Workspace   | Name, default currency, date format. Owner edits, Member reads only                                                  |
| Members     | Invite by email, role select, status (Pending, Active, Suspended), suspend or remove a member (Owner only, Pro plan) |
| Extraction  | Custom fields: key, label, description for the AI, type. Example: "PO number, the purchase order reference, text"    |
| Danger zone | Delete workspace, typed confirmation (Owner only)                                                                    |

**Agreed for MVP:** the date format changes only how dates are displayed. The workspace currency never changes an invoice's currency. Tabs a Member cannot use are hidden. Access to the Extraction tab for Members is not agreed yet (Q10).

### Screen 12. Billing and usage

**Route:** `/settings/billing`. **Access:** Owner only; hidden from Members. The plan and limits belong to the workspace.

- **Plan card:** current plan, price, renewal date. Buttons: Upgrade to Pro (Stripe Checkout) or Manage billing (Stripe Customer Portal).
- **Usage meter:** "7 of 10 invoices this month, resets 1 Dec".
- **AI cost panel:** total cost in the last 30 days, average cost per invoice, a line chart of cost per day, and a table by kind (extraction, chat, embedding) with tokens and cost.
- **Stripe invoices:** list with date, amount, PDF link.

**API:** `GET /billing`, `POST /billing/checkout`, `POST /billing/portal`, `GET /usage?days=30`, `POST /webhooks/stripe`.

## AI extraction pipeline

**Illustrative pipeline (Q03, Q04, Q08)** — The provider, models, framework, parsing method, thresholds, retries and job infrastructure remain open. The following example retains the original processing steps, failure handling and cost controls for evaluation. Human approval remains mandatory. The pipeline runs on upload, on Retry and on an explicit Re-run extraction, never because of a manual edit.

1. **Load:** download the file from storage and count pages.
2. **Read text:** run PyMuPDF `page.get_text("words")` on each page and keep every word with its position.
3. **Pick the method:**
   - More than 50 characters per page: **text path**. Send the text, with page numbers, to the model.
   - 50 characters or fewer, or an image file: **vision path**. Render pages to PNG at 150 DPI and send the images.
4. **Extract:** a PydanticAI agent with `output_type=InvoiceExtraction` (a Pydantic model in `app/modules/extraction/schemas.py`), temperature 0. Each field returns `{ value, confidence, page, source_text }`. Workspace custom fields are added to the model at runtime with `pydantic.create_model`.
5. **Escalate:** start with a small, cheap model. If overall confidence is below 0.7, re-run once with the larger model and keep the better result.
6. **Locate sources:** match each `sourceText` against the stored text items (fuzzy match) to get the `bbox` for the PDF overlay.
7. **Check in code** (server side, also after every manual save; candidate rules, Q14):
   - subtotal + tax = total, tolerance 0.01
   - line item amounts sum to the subtotal
   - required fields present: vendor, invoice number, issue date, total, currency
   - due date on or after issue date; issue date not more than 30 days in the future
   - currency is a valid ISO 4217 code
   - no other invoice with the same vendor and number
8. **Match the vendor (candidate, Q15):** normalize the name (lowercase, strip Ltd, LLC, Inc, GmbH, punctuation), try an exact match, then pgtrgm similarity of 0.8 or higher, else create a new vendor.
9. **Set status:** any error-level issue or any field below 0.7 gives Needs review; otherwise Ready.
10. **Embed:** split the text into chunks of about 800 tokens, embed them, store in `document_chunks`.
11. **Log cost:** write tokens and `cost_usd` to `ai_usage` for each model call.
12. **Notify:** publish the new status over SSE to everyone in the workspace.

**Failure handling**

- Output fails Pydantic validation: PydanticAI retries once and sends the validation error back to the model.
- Transient failures could use up to three retries with exponential backoff. Report a readable failure when retries end. Avoid repeating permanent failures.
- Encrypted PDF or zero pages: fail at once, no model call.

**Cost guards**

- Monthly invoice quota per plan, checked before queueing.
- Max 10 pages per invoice; longer files ask the user to split them.
- Demo: 5 uploads per visitor per day, by IP and cookie.

**Privacy copy** — Verify what the selected providers receive, how long they retain data and whether they use it for training. Publish only verified claims covering extraction, search and chat.

## API endpoints

Proposed routes under `/api/v1`. Protected requests use application-issued JWTs. Public authentication flows, health checks and signed provider webhooks have separate access rules. For workspace operations, FastAPI verifies membership and resource ownership. A proposed `X-Workspace-Id` header identifies the selected workspace. The API publishes Pydantic schemas through OpenAPI for Orval. See `apps/api/openapi.json` for the current contract.

| Method                   | Path                                        | Purpose                                                                      |
| ------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------- |
| POST                     | /auth/register, /auth/login                 | Create an account or start a session                                         |
| POST                     | /auth/forgot-password, /auth/reset-password | Request a reset email via Resend or set a new password                       |
| GET                      | /me                                         | Current user + workspaces                                                    |
| POST                     | /workspaces                                 | Create workspace                                                             |
| PATCH                    | /workspaces/:id                             | Rename, default currency, date format                                        |
| GET, POST, PATCH, DELETE | /workspaces/:id/members                     | List, invite, suspend or restore, remove members (Owner only)                |
| POST                     | /invitations/:token/accept                  | Accept an invitation, Pending → Active                                       |
| POST                     | /files/upload-urls                          | Signed upload URLs for a batch                                               |
| POST                     | /invoices                                   | Create invoices from file ids, queue jobs                                    |
| GET                      | /invoices                                   | List with filters, sort, pagination                                          |
| GET                      | /invoices/stats                             | Stat cards                                                                   |
| GET                      | /invoices/:id                               | Full invoice for the review screen                                           |
| PATCH                    | /invoices/:id                               | Update fields, re-run checks; moves previously approved data to Needs review |
| PUT                      | /invoices/:id/line-items                    | Replace line items                                                           |
| POST                     | /invoices/:id/approve                       | Approve; Save & Approve sends the edits in the same request                  |
| PUT                      | /invoices/:id/payment-status                | Mark as Paid or Unpaid, without affecting approval                           |
| POST                     | /invoices/bulk-approve                      | Approve many Ready invoices                                                  |
| POST                     | /invoices/:id/reextract                     | Queue extraction again                                                       |
| GET                      | /invoices/:id/next-to-review                | Next Needs review invoice                                                    |
| DELETE                   | /invoices/:id                               | Delete invoice and file                                                      |
| GET                      | /events                                     | Optional status stream if SSE is selected                                    |
| GET                      | /vendors                                    | Vendor list                                                                  |
| GET, PATCH               | /vendors/:id                                | Vendor detail, edit                                                          |
| POST                     | /vendors/:id/merge                          | Merge another vendor into this one                                           |
| POST                     | /exports/preview                            | First 5 rows of an export                                                    |
| POST                     | /exports                                    | Create export file                                                           |
| GET                      | /exports                                    | Export history                                                               |
| GET                      | /exports/:id/download                       | Signed URL of the original export file                                       |
| GET, POST                | /chat/threads                               | List, create threads                                                         |
| POST                     | /chat/threads/:id/messages                  | Send message, stream reply if supported                                      |
| GET, POST, PATCH, DELETE | /custom-fields                              | Manage extraction fields                                                     |
| GET                      | /billing                                    | Plan, renewal, Stripe invoices                                               |
| POST                     | /billing/checkout                           | Stripe Checkout session                                                      |
| POST                     | /billing/portal                             | Stripe Customer Portal session                                               |
| GET                      | /usage                                      | AI usage and cost, `?days=30`                                                |
| POST                     | /webhooks/stripe                            | Subscription events (signature checked)                                      |
| GET                      | /health                                     | Uptime check                                                                 |

**Errors:** one shape everywhere: `{ code, message, details? }` with codes such as `QUOTA_EXCEEDED`, `NOT_FOUND`, `VALIDATION_FAILED`, `RATE_LIMITED`. The frontend maps each code to a user-facing message.

## Build order and prompts to paste

Original three-week planning estimate. Aim for a working demo by the end of week 2. Revisit timing and scope as the open questions are resolved.

**Priority (Agreed for MVP):** first complete the main path: upload → extraction → review and manual correction → approval → export → download from history. Then extend non-standard cases.

1. **Week 1, foundation:** monorepo and CI, database schema and migrations, auth and workspaces, app shell (Screen 3), upload dialog (Screen 5), first text PDF processing flow.
2. **Week 2, core value:** review screen (Screen 7) with editing after approval, basic code checks, exports with history (Screen 10), invoices list (Screen 4), processing states (Screen 6). Once the main path works: vendor matching, list filters, scanned documents, progress updates.
3. **Week 3, polish and launch:** chat (8), billing and usage (12), vendors (9), settings (11), landing page (1), demo seed + nightly reset, Playwright tests, README, 60-second video.

**Prompt 1: project context (start of every session)**

```text
You are a senior full-stack engineer building InvoiceFlow, a portfolio SaaS.
Read the spec below: product overview, tech stack, design system, data model.
Use confirmed decisions and the agreed feature spec. Flag unresolved choices.
Read the repository instructions and both instruction files for the relevant app.
Backend: Python 3.14, FastAPI modular monolith, Pydantic v2, SQLAlchemy 2.0 async, full type
hints, mypy strict, ruff. Frontend: TypeScript strict, no `any`.
Use PostgreSQL, application-owned JWT auth, R2 and Resend as appropriate.
The target web client uses Orval with apps/api/openapi.json. Check migration status.

[paste sections 2 to 5 here]
```

**Prompt 2: one screen**

```text
Build Screen [number]: [name].

[paste the screen description here]

Requirements:
- Use Next.js App Router in apps/web and the agreed UI components.
  Follow existing frontend conventions and use the generated API client.
- Implement loading, empty, error and populated states.
- Matching FastAPI router, service and Pydantic schemas in apps/api if
  endpoints are missing, with a pytest test for each new endpoint.
- Run make openapi from the repository root after changing the API contract.
- One Playwright test for the main path.

First list the files you will create or change, then write the code.
```

**Prompt 3: review pass after each screen**

```
Review the screen you just built against its spec section.
List anything missing or different, then fix it.
Check: all four states, keyboard access, mobile layout at 375 px,
error messages from the API error codes, no hardcoded data.
```

**Before you publish:** the demo account loads in one click, the README has a screenshot, a stack list and an architecture section, `/docs` (Swagger) is public, and the 60-second video walks through upload, review, approve, export and one chat question.

## Final stack and production plan

The December 10, 2026 plan has been updated with the latest architecture decisions. The infrastructure and performance figures below are planning assumptions to verify on staging.

### Key decisions

| Area              | Choice                                                               | Rationale                                                                                                                                                           |
| ----------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend language  | Python 3.14 and FastAPI                                              | One typed Python backend for the API and the extraction code.                                                                             |
| Architecture      | Modular monolith                                                     | One developer can maintain a single backend and database. Background processing may run separately.                                                                 |
| Server            | Proposed VPS with 4 vCPU, 8 GB RAM and 80 GB NVMe at $7.99/month     | Check pricing and capacity before deployment.                                                                                                                       |
| Deployment        | Coolify on a self-managed server                                     | Centralize deployments and demonstrate operations experience.                                                                                                       |
| Database and auth | PostgreSQL with SQLAlchemy Async and Alembic, application-owned JWTs | FastAPI controls persistence, identity and workspace access.                                                                                                        |
| Database access   | Through FastAPI                                                      | Keep database credentials out of the browser. Token transport remains open.                                                                                         |
| Files             | Cloudflare R2, private bucket                                        | The proposed direct browser transfer uses signed URLs and CORS for PUT and GET. Verify the existing configuration.                                                  |
| Backups           | Daily PostgreSQL backups to R2 in the original plan                  | Verify the schedule and test restoration.                                                                                                                           |
| CDN               | Cloudflare proxy                                                     | If using SSE, check buffering and test `Cache-Control: no-cache` end to end.                                                                                        |
| Streaming         | Open                                                                 | SSE is a candidate for one-way chat and status updates with reconnection.                                                                                           |
| Queue             | Open                                                                 | Celery and Redis are candidates for the extraction queue.                                                                                                           |
| AI library        | Open                                                                 | PydanticAI is one candidate for validated outputs, retries, tool use and streaming with OpenAI, Anthropic or Gemini.                                                |
| Models            | Open                                                                 | Compare an inexpensive default model such as Haiku or Flash with escalation below 0.7 confidence. Evaluate prompt caching and batch processing for nonurgent tasks. |
| Payments          | Stripe in test mode                                                  | Check for test credentials at startup. The original demonstration uses the test card `4242 4242 4242 4242`.                                                         |

**Before selecting a model** — Compare text extracted with PyMuPDF against direct PDF input on 20–30 representative invoices. Measure accuracy, latency and cost. If the search design uses text embeddings, evaluate capturing full page text for scans during extraction.

### Services on the server

| Service                | Public access                 | Planning notes                                                                       |
| ---------------------- | ----------------------------- | ------------------------------------------------------------------------------------ |
| Next.js                | Yes                           | Cloudflare serves static assets.                                                     |
| FastAPI                | Yes                           | Test two or three Uvicorn processes on four CPU cores.                               |
| Extraction worker      | No                            | Optional separate process running the same backend code.                             |
| Redis                  | No                            | Conditional candidate for jobs, pub/sub or caching.                                  |
| PostgreSQL             | No                            | Internal database access for the application.                                        |
| n8n                    | Authenticated only            | Demo automations.                                                                    |
| Langfuse               | Authenticated only            | Evaluate the resource cost of self-hosted v3 and ClickHouse against a hosted option. |
| Prometheus and Grafana | Grafana behind authentication | Allow roughly 1 GB of RAM in the initial estimate.                                   |
| Uptime Kuma            | Authenticated only            | Availability checks and alerts.                                                      |

Use private networking for internal services and isolate staging from production. Schedule cleanup of obsolete Docker images to control disk usage.

**Server preparation** — Verify ownership and dependencies before removing anything from the server. Preserve Coolify containers and persistent volumes. Host cleanup requires a separate maintenance plan.

### Full tool inventory

This inventory preserves the original options. Only the choices marked as confirmed in the architecture section are settled.

| Area                    | Tools and intended use                                                                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend                | Next.js, TypeScript, Tailwind, shadcn/ui, TanStack Query and Table, React Hook Form, Zod, Orval and react-pdf. Consider separately hosted Storybook and English/Russian UI localization. Multicurrency support remains open.                                                                     |
| Backend                 | Python 3.14, FastAPI, Pydantic v2, SQLAlchemy 2.0 Async, asyncpg, Alembic, uv, Ruff, mypy and application-owned JWTs. Evaluate PyMuPDF and boto3 for R2. Use Resend for invitations, password resets and possible review reminders.                                                              |
| AI                      | Candidates include PydanticAI, OpenAI embeddings, pgvector, SQL for numbers, RAG for text and Langfuse. Consider pytest accuracy checks against 20–30 reference invoices in CI. A future assistant could identify overdue invoices and draft vendor emails for explicit approval before sending. |
| Payments                | Stripe Checkout, Customer Portal, signature verification for webhooks and Stripe CLI for local tests.                                                                                                                                                                                            |
| Automation              | Self-hosted n8n, signed `invoice.approved` and `invoice.overdue` webhooks, API keys for n8n and a Webhooks section in Settings.                                                                                                                                                                  |
| Analytics               | Amplitude, GTM via dataLayer and Consent Mode, a consent banner using vanilla-cookieconsent or shadcn, and an event plan in the README.                                                                                                                                                          |
| Quality                 | Vitest, pytest, Playwright, Lighthouse CI, k6 and Renovate or Dependabot.                                                                                                                                                                                                                        |
| DevOps                  | GitHub Actions for tests, types, linting and image builds to GHCR. Coolify pulls images for staging and production. Cloudflare CDN, basic protection and API rate limiting.                                                                                                                      |
| Observability           | Sentry, Prometheus and Grafana for backlog, processing time, API latency and errors. Uptime Kuma for availability.                                                                                                                                                                               |
| Design                  | Pencil.dev and the selected `.pen` file. Map design tokens to Tailwind and review shadcn components against the design.                                                                                                                                                                          |
| AI-assisted development | Repository AGENTS.md and CLAUDE.md files, Claude Code planning mode, lint and test hooks, a possible `/review` checklist, skills and short architecture decisions.                                                                                                                               |
| Tasks                   | GitHub Issues and optionally GitHub Projects. The original three-stage plan suggests one issue per screen or feature and a separate pull request for each.                                                                                                                                       |

### What we are leaving out

| Item                                       | Reason                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Microservices and a second Node.js backend | FastAPI can cover the current backend responsibilities.                                                     |
| Kafka                                      | Current processing needs do not justify adding a distributed event platform. The queue choice remains open. |
| Kubernetes and Elasticsearch               | Neither has a demonstrated use case for this single-server plan.                                            |
| Application-level ClickHouse and sharding  | Start with workspace-scoped PostgreSQL data and measure actual load.                                        |
| WebSockets by default                      | Revisit the transport when progress and chat requirements are clear.                                        |
| Embedded n8n                               | Webhooks and the API can support external automation.                                                       |
| Live payments                              | The portfolio uses test mode. Review commercial and legal requirements before enabling live charges.        |

Add a tool when the team can explain the specific problem it solves.

### Performance

The original estimates below are hypotheses for staging tests with k6. They are unverified and should stay separate from measured results.

| Workload                                      | Initial estimate                                | Optimization hypothesis                              |
| --------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| Simple FastAPI requests                       | 500–1,500 requests/s                            | 3,000–6,000 requests/s for simple or cached requests |
| Heavy database queries such as filtered lists | Establish a baseline                            | 2–3× improvement                                     |
| Next.js SSR                                   | 100–300 requests/s                              | 300–600 requests/s with page caching                 |
| Invoice extraction                            | 30–60 invoices/minute with ten concurrent tasks | Measure provider limits and queue delay              |

Measure first. Candidate optimizations include uvloop and httptools in Uvicorn, Redis caching where justified, indexes guided by `EXPLAIN ANALYZE`, connection pooling or PgBouncer, two or three API processes and Cloudflare caching for public static content. Record measured k6 results in the README.

## Repository transition notes

The starter currently uses synchronous SQLModel and `@hey-api/openapi-ts`. Plan the move to SQLAlchemy Async and Orval separately. Preserve the existing authentication behavior during migration and keep the OpenAPI handoff between apps. This document describes the target stack. Updating it does not migrate the code.

## Risk register

These are risks to revisit during feature planning. The checks describe desired outcomes without prescribing implementation.

| ID      | Risk                                                     | What to verify                                                                                     |
| ------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| RISK-01 | Workspace data leaks                                     | Access checks cover files, processing, search, events and exports.                                 |
| RISK-02 | Shared demo exposes visitor data or allows abuse         | Test isolation, reset behavior, limits and restricted actions before opening uploads.              |
| RISK-03 | Unsafe or oversized uploads                              | Reject invalid content and bound processing work before expensive operations.                      |
| RISK-04 | Confident but inaccurate extraction                      | Measure critical-field errors and keep evidence available to reviewers.                            |
| RISK-05 | Re-extraction overwrites corrections                     | Preserve manual values and expose conflicts.                                                       |
| RISK-06 | One status hides approval, export or payment facts       | Test overlapping states, including edits after export, and their effect on counts and eligibility. |
| RISK-07 | Mixed currencies distort totals                          | Check dashboards, vendor reports, filters, exports and chat together.                              |
| RISK-08 | Duplicate prevention conflicts with legitimate overrides | Align user choices with persistence rules.                                                         |
| RISK-09 | Autosave loses concurrent edits                          | Test delayed responses, multiple tabs and approval during a save.                                  |
| RISK-10 | Repeated jobs duplicate work                             | Confirm retries cannot create extra invoices or double-count usage.                                |
| RISK-11 | AI costs exceed limits                                   | Define quota behavior for retries, long files, chat and demo traffic.                              |
| RISK-12 | Historical exports change after edits                    | Edit an exported invoice, then confirm its history download is still the original file.            |
| RISK-13 | Provider or telemetry exposure                           | Verify retention, training terms, deletion and logging before making privacy claims.               |
| RISK-14 | Accounting software rejects CSV files                    | Test actual imports for each supported template.                                                   |
| RISK-15 | VPS capacity is exhausted                                | Measure peak memory, storage, backlog and recovery under load.                                     |
| RISK-16 | Design and specification drift                           | Compare each screen with the designated Pencil revision, including failure states.                 |
| RISK-17 | Scope delays the core workflow                           | Demonstrate a complete upload-to-export path before expanding optional features.                   |

## Open questions for feature planning

| ID  | Decision to revisit                                                                                                                                                                                 | Needed before                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Q01 | Which FSD conventions and business module boundaries fit the frontend?                                                                                                                              | Establishing reusable frontend structure          |
| Q02 | Should a shared demo account use samples only, private visitor sessions or another form of isolation? How should resets and limits work?                                                            | Public demo access                                |
| Q03 | What is the full status transition table, including export after an edit? How is export status stored, and how is an outdated export shown? What happens when the amount of a paid invoice changes? | Finalizing statuses, filters, actions and reports |
| Q04 | Which AI provider, models, framework, extraction method, confidence policy and chat retrieval approach meet the evaluation goals?                                                                   | Selecting the AI implementation                   |
| Q05 | Which currencies are supported? How should conversion, exchange dates and mixed-currency totals work?                                                                                               | Monetary calculations and reporting               |
| Q06 | When can a user override a duplicate warning? How should repeated uploads and vendor merges affect matching?                                                                                        | Duplicate handling                                |
| Q07 | Should autosave apply before the first approval? How should concurrent edits, data version checks and re-extraction preserve the reviewer’s intent?                                                 | Editing and approval                              |
| Q08 | Which background job system, broker, retry policy and progress delivery mechanism are appropriate? How are AI failures, partly failed batches and exhausted limits handled?                         | Implementing asynchronous processing              |
| Q09 | Which CSV formats and row mappings are required? How do repeated exports work, and how long are export files kept?                                                                                  | Releasing CSV exports and accounting templates    |
| Q10 | How should JWT sessions, recovery and optional sign-in methods work? How long are invitations valid? Can Members use the Extraction settings tab?                                                   | Completing authentication and access              |
| Q11 | Which Pencil revision governs the UI? Which languages, themes and responsive variants ship first?                                                                                                   | Finalizing screen designs                         |
| Q12 | Where should specifications live and how should English and Russian editions stay aligned?                                                                                                          | Organizing project documentation                  |
| Q13 | Which features, plan limits and operational tools belong in the first public release?                                                                                                               | Release planning                                  |
| Q14 | Which fields are required? Which checks are errors and which are warnings? What rounding tolerance applies, and how are discounts, shipping and non-standard totals handled?                        | Finalizing validation                             |
| Q15 | How are different spellings of a vendor matched, and how are duplicate vendors merged?                                                                                                              | Vendor matching and merging                       |

Celery, Redis, SSE, PydanticAI, embeddings and pgvector remain candidates only. Resolve each relevant question during a focused feature discussion. Record the agreed behavior, examples, failure cases and acceptance tests in that feature’s specification.
