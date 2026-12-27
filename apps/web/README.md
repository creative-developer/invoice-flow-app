# web

The InvoiceFlow web app: Next.js, Tailwind CSS and shadcn/ui. [How the code is organised](docs/WEB-ARCHITECTURE.md).

Run it with `make web` from the repo root, its tests with `make test-web`, and its browser tests with `make test-e2e`.

## Adding components

```bash
pnpm dlx shadcn@latest add button
```

This puts the component in `src/shared/ui`. Import it from its file:

```tsx
import { Button } from "@shared/ui/button"
```
