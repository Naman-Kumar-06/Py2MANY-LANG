# Py2Many Web Transpiler

## Overview

This is a web-based Python code transpiler that converts Python code to C++, Rust, or Go using the [py2many](https://github.com/Naman-Kumar-06/PY2MANY_BACKEND) tool. Users write Python code in a browser-based editor, select a target language, and get transpiled output. The app also maintains a history of past transpilations stored in PostgreSQL.

The project follows a monorepo structure with three main directories:
- `client/` — React frontend (SPA)
- `server/` — Express backend (API + static serving)
- `shared/` — Shared types, schemas, and route definitions used by both client and server

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend (client/)
- **Framework**: React with TypeScript, built with Vite
- **Routing**: Wouter (lightweight client-side router) — single page at `/`, plus a 404 catch-all
- **State/Data Fetching**: TanStack React Query for server state management. Custom hooks in `client/src/hooks/use-transpile.ts` wrap the API calls
- **UI Components**: shadcn/ui component library (new-york style) with Radix UI primitives, styled with Tailwind CSS using CSS variables for theming
- **Code Editing**: `react-simple-code-editor` with PrismJS for syntax highlighting
- **Animations**: Framer Motion for UI transitions
- **Theme**: Dark developer-centric "Deep Space" theme with electric cyan primary and soft purple secondary colors. Uses JetBrains Mono for code and Outfit for UI text
- **Layout**: Resizable panel layout with Python input editor on the left, generated output on the right, and a collapsible history sidebar
- **Path aliases**: `@/` maps to `client/src/`, `@shared/` maps to `shared/`

### Backend (server/)
- **Framework**: Express 5 on Node.js, running via `tsx` in development
- **API Design**: Two endpoints defined in `shared/routes.ts`:
  - `POST /api/transpile` — Accepts Python code + target language, writes to temp file, runs `py2many` CLI tool via `child_process.exec`, reads output file, returns generated code
  - `GET /api/history` — Returns all past transpilation records
- **Transpilation**: Shells out to `python3 -m py2many` with appropriate language flags. The tool must be available in the Python environment
- **Development**: Vite dev server middleware handles HMR and serves the frontend in dev mode (`server/vite.ts`)
- **Production**: Static files served from `dist/public` after build (`server/static.ts`)
- **Build**: Custom build script (`script/build.ts`) that uses Vite for client and esbuild for server, outputting to `dist/`

### Shared Code (shared/)
- **Schema** (`shared/schema.ts`): Drizzle ORM table definitions and Zod validation schemas. Single `history` table
- **Routes** (`shared/routes.ts`): API contract definitions with Zod schemas for input/output validation, used by both client and server for type safety

### Database
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Connection**: `node-postgres` (pg) Pool, configured via `DATABASE_URL` environment variable
- **Schema Management**: `drizzle-kit push` for schema synchronization (no migration files needed for dev)
- **Tables**:
  - `history` — stores transpilation records with fields: `id` (serial PK), `pythonCode` (text), `targetLanguage` (text, default 'cpp'), `generatedCode` (text, nullable), `status` (text: 'success' or 'error'), `createdAt` (timestamp)

### Key Design Decisions

1. **Shared route contracts**: Both client and server import from `shared/routes.ts`, ensuring API types stay in sync without code generation
2. **CLI-based transpilation**: Rather than embedding py2many as a library, the server shells out to the Python CLI tool. This is simpler but requires py2many to be installed in the environment
3. **No authentication**: The app is open — no auth layer is implemented
4. **Session-less**: No session management despite `connect-pg-simple` being in dependencies

## External Dependencies

- **PostgreSQL**: Required for the history table. Connection string via `DATABASE_URL` environment variable
- **py2many**: Python package that must be installed and accessible via `python3 -m py2many`. This is the core transpilation engine
- **Python 3**: Required runtime for py2many
- **Google Fonts**: Loads JetBrains Mono, Outfit, and several other font families from Google Fonts CDN
- **npm packages of note**: Express 5, Drizzle ORM, TanStack React Query, shadcn/ui (Radix), Framer Motion, PrismJS, react-simple-code-editor, wouter, date-fns, Zod
