# The API is a modular monolith with public module APIs and use cases

One developer maintains the API, so it is one application with one database, split into modules under `app/modules/`. Without rules, modules start using each other's tables and importing each other in circles, so modules talk only through small public APIs, and use cases join them when one action involves several.

## Rules

1. Other code imports a module only through its `public.py`. Public functions describe a specific action or question and return plain data, never database models. Expose a function only when another module needs it.
2. Each table belongs to one module, and only that module reads or writes it. Foreign keys between modules' tables are allowed; SQLAlchemy relationships between them are not.
3. No circular dependencies between modules, direct or indirect.
4. A simple one-way need is a direct call to another module's public API. An action that changes data in several modules, or that would create a cycle, is a use case in `app/use_cases/`, with its API route beside it. A use case calls public APIs in order and holds no rules of its own.
5. One action is one transaction. Public functions receive the session and do not commit; the use case or the single-module route commits once. Emails and other external calls happen after the commit. One exception: when a refused request must still save something, such as a counted attempt or the end of a session whose token was replayed, the refusal is a `SavedRefusal` (`app/core/errors.py`), and the database session commits it. Raise it only while the session holds nothing but what must be kept.
6. Dependencies point one way: use cases → modules → `core/`.
7. Import Linter enforces rules 1, 3 and 6 in CI.

Create a module when a feature first needs it.

## Considered Options

- **Events only between modules, with a separate schema for each.** Too heavy for one developer, and a user could briefly exist without a workspace. Events can be added when one action needs several independent reactions.
- **Modules without enforced boundaries.** Simplest at first, but circular imports appear as the code grows.

## Consequences

- Reading data from several modules takes several calls instead of one SQL join.
- A route cannot forget to save what a `SavedRefusal` keeps, but that commit is not visible in the route.
- Import Linter cannot see raw SQL against another module's table, so review must catch it.
