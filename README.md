# Nohonu

![TypeScript](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Ffrontend%2Fpackage-lock.json&query=packages%5Bnode_modules%2Ftypescript%5D.version&label=TypeScript&color=3178C6)
![React](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Ffrontend%2Fpackage-lock.json&query=packages%5Bnode_modules%2Freact%5D.version&label=React&color=61DAFB&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Ffrontend%2Fpackage-lock.json&query=packages%5Bnode_modules%2Fvite%5D.version&label=Vite&color=646CFF&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Ffrontend%2Fpackage-lock.json&query=packages%5Bnode_modules%2Ftailwindcss%5D.version&label=Tailwind%20CSS&color=06B6D4&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Fbackend%2Fpackage-lock.json&query=packages%5Bnode_modules%2Fexpress%5D.version&label=Express&color=000000&logo=express)
![Prisma](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Fbackend%2Fpackage-lock.json&query=packages%5Bnode_modules%2Fprisma%5D.version&label=Prisma&color=2D3748&logo=prisma)
![libSQL](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpxmr%2Fnohonu%2Fmain%2Fbackend%2Fpackage-lock.json&query=packages%5Bnode_modules%2F%40libsql%2Fclient%5D.version&label=libSQL&color=003B57&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![CI](https://img.shields.io/github/actions/workflow/status/pxmr/nohonu/check.yml?label=CI&logo=githubactions&logoColor=white)
![License](https://img.shields.io/badge/License-AGPL--3.0-red)
![Website](https://img.shields.io/website?url=https%3A%2F%2Fnohonu.com%2F&label=nohonu.com&up_message=online&down_message=offline)

Nohonu is an open-source platform for deploying and discovering static sites. Sites are hosted on public user
profiles, so the platform doubles as a community gallery: visitors can browse what others have built and star the
projects they like. The project is licensed AGPL-3.0 and self-hostable, running on a single VPS with Docker and no
managed database.

## Project Structure

```txt
nohonu/
├── frontend/   # Frontend (React)
├── backend/    # Backend (Node.js + Express)
└── deploy/     # Docker Compose + Caddy
```

## Technology Stack

### Frontend

- **React** 19 - UI framework
- **TypeScript** 6.0 - Type safety
- **Vite** - Build tool and dev server
- **Tailwind CSS** 4 - Utility-first CSS framework
- **TanStack Router** - Client-side routing
- **TanStack Query** - Server state
- **Recharts** - Charts
- **Lucide React** - Icon library
- **Fontsource** - Font packages

### Backend

- **Node.js** - Runtime
- **Express** 5 - HTTP server
- **TypeScript** 6.0 - Type safety
- **Prisma** + libSQL/SQLite - Database
- **Vitest** - Test suite (usecase layer)

### Deployment

- **Docker Compose** - Multi-container orchestration
- **Caddy** - Reverse proxy with automatic HTTPS

## Local Development

**Requirements:** Node.js 24+, Deno 2.x (optional).

```bash
# Install dependencies (root + backend + frontend)
npm run install:all

# Run both backend and frontend together
npm run dev
```

This uses [concurrently](https://github.com/open-cli-tools/concurrently) to run both dev servers in one terminal, with prefixed output and `--kill-others` so they stop together.

You can also run them separately:

```bash
npm run dev:backend
npm run dev:frontend
```

Frontend: <http://localhost:5173>
Backend: <http://localhost:8080>

The backend `npm run dev` applies pending Prisma migrations before starting. Note: `prisma migrate dev` may prompt for a migration name when the schema changes — with `concurrently`, stdin isn't forwarded by default, so restart the backend in its own terminal if that happens.

## Docker Deployment

```bash
docker compose -f deploy/docker-compose.yml up --build -d
```

See [deploy/README.md](deploy/README.md) for detailed deployment instructions with Caddy reverse proxy setup.
See [frontend/README.md](frontend/README.md) for frontend development details.

## License

Nohonu is released under the [AGPL-3.0-or-later](LICENSE) license. See [NOTICE](NOTICE) for copyright and contact details.
