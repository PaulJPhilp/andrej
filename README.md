# Andrej Chat App

An experimental chat application for testing Trinity package consumption as external dependencies.

## Getting Started

```bash
bun install
bun run dev
```

Server runs at `http://localhost:3000`

## Architecture

- **Local state** - In-memory chat sessions
- **Effect-native** - Uses Effect.Service patterns
- **Standalone** - Can optionally consume McLuhan/Hume packages

## Endpoints

- `GET /sessions` - List sessions
- `POST /sessions` - Create session
- `GET /sessions/:id` - Get session
- `POST /sessions/:id/messages` - Add message

## Status

⚠️ Experimental - May be deleted

See `CLAUDE.md` for detailed guidance.
