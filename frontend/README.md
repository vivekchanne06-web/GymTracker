# GymTracker Frontend

The responsive web interface and installable Progressive
Web App (PWA) for GymTracker.

## Technology Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Axios
- Recharts
- Lucide React

## Features

- Responsive desktop and mobile layouts
- Workout dashboard
- Interactive workout tracking
- Exercise alternatives
- Set, weight, repetition and duration tracking
- Rest timer with persistence
- Optional cardio tracking
- Workout draft restoration
- Workout history and attendance calendar
- Body measurements and progress charts
- Light, dark and system themes
- Google sign-in and resumable onboarding
- Persistent HttpOnly cookie sessions
- Android PWA installation
- Offline application shell

## Folder Structure

```text
frontend/
├── public/
├── scripts/
│   ├── build-worker.mjs
│   └── worker.template.js
├── src/
│   ├── api/
│   ├── assets/
│   ├── components/
│   │   ├── common/
│   │   ├── layout/
│   │   ├── measurements/
│   │   ├── profile/
│   │   ├── ui/
│   │   └── workout/
│   ├── hooks/
│   ├── pages/
│   ├── services/
│   ├── types/
│   ├── utils/
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/
├── .env.example
├── package.json
└── vite.config.ts
```

## Application Architecture

```mermaid
flowchart TD
    A[User] --> B[Access Gate]
    B --> C[React Router]
    C --> D[Pages]
    D --> E[Custom Hooks]
    D --> F[UI Components]
    E --> G[API Services]
    G --> H[Axios Client]
    H --> I[Express REST API]
    I --> J[(MongoDB)]
```

## Environment Configuration

Create a `.env` file using `.env.example`.

```env
VITE_API_BASE_URL=/api
```

Never store OAuth secrets, session tokens or MongoDB credentials
in frontend environment variables.

## Development

```bash
npm ci
npm run dev
```

Development URL: http://localhost:5173

The Vite proxy forwards API requests to the Express
backend running on port 3000.

## Available Commands

| Command | Description |
| --- | --- |
| npm run dev | Start development server |
| npm run lint | Run ESLint |
| npm test | Run frontend unit tests |
| npm run build | Generate production build |
| npm run build:e2e | Generate isolated E2E build |
| npm run preview | Preview compiled frontend |

## Authentication

The AccessGate component verifies the current session
before rendering protected application pages.

Google sign-in creates a revocable server session with an HttpOnly cookie.
Sessions expire after 30 days or seven days of inactivity.

Authentication credentials are not stored in localStorage
or sessionStorage.

## Progressive Web App

The production build generates a versioned service worker.

Supported capabilities:

- Home screen installation
- Standalone application launch
- Static asset caching
- Offline application shell
- Controlled service worker updates

Sign in online first. A verified device can keep logging offline for up to
24 hours after verification. Reconnect to sync and resolve conflicts.
Export pending changes before clearing browser storage.

## Production Deployment

The compiled frontend is served directly by Express
from frontend/dist.

The frontend and REST API share the same production origin.

A separate frontend hosting service is not required.

## Documentation

- [Main project README](../README.md)
- [V2 local setup](../docs/v2/02-DEVELOPMENT-SETUP.md)
- [Release readiness](../docs/v2/17D-RELEASE-AUDIT.md)
- [Development progress](../DEVELOPMENT_PROGRESS.md)