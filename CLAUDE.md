# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with this experimental repository.

## Overview

**Andrej** is an experimental chat application designed to test consuming Trinity packages (McLuhan and Hume) as external dependencies rather than as part of a monorepo.

**Status:** ⚠️ Experimental - This project may be deleted at any time. Use it to validate architectural decisions.

## Project Goals

1. **Test external package consumption** - Can McLuhan/Hume packages be published and consumed as npm dependencies?
2. **Validate Effect patterns** - Do the Effect.Service patterns work cleanly across repository boundaries?
3. **Explore chat architecture** - What's the cleanest way to build a chat app with Effect and local state?
4. **Measure integration friction** - What's required to consume Trinity packages from an external app?

## Quick Start

```bash
# Install dependencies
bun install

# Start development server
bun run dev

# Type check
bun run typecheck

# Lint & format
bun run lint
bun run format:fix

# Build for production
bun run build
```

## Architecture

### Current Structure (Local State)

```
src/
├── types.ts              # Domain types (ChatMessage, ChatSession)
├── chat-service.ts       # Effect.Service for chat operations
├── server.ts             # Bun HTTP server with endpoints
└── index.ts              # Public exports
```

### Chat Service

The `ChatService` implements local in-memory chat with Effect patterns:
- `createSession()` - Create new chat session
- `getSession(id)` - Retrieve session by ID
- `addMessage(sessionId, content, role)` - Add message to session
- `listSessions()` - List all sessions

### HTTP Endpoints

- `GET /sessions` - List all sessions
- `POST /sessions` - Create new session
- `GET /sessions/:id` - Get session details
- `POST /sessions/:id/messages` - Add message to session

## Consuming Trinity Packages

### Current State

The app currently has no Trinity dependencies. To add them:

**Option 1: Local Path Dependencies (Development)**
```json
{
  "dependencies": {
    "effect-ai-sdk": "../Trinity/McLuhan/packages/effect-ai-sdk"
  }
}
```

**Option 2: Published npm Packages (Production)**
```json
{
  "dependencies": {
    "effect-ai-sdk": "^0.1.0"
  }
}
```

### Adding AI Responses

To add AI-powered responses using effect-ai-sdk:

1. Install effect-ai-sdk dependency
2. Create an `AiService` that uses effect-ai-sdk
3. Update ChatService to optionally generate AI responses
4. Add OpenRouter/other provider configuration

Example pattern (not yet implemented):
```typescript
import { generateText } from "effect-ai-sdk"

export class AiService extends Effect.Service<AiService>()(
  "AiService",
  {
    effect: Effect.fn(function* (config: AiConfig) {
      return {
        generateResponse: (messages: ChatMessage[]) =>
          generateText({
            model: config.model,
            messages: transformMessages(messages),
            system: "You are a helpful assistant"
          })
      } satisfies AiServiceApi
    })
  }
) {}
```

## Development Notes

### Effect.Service Pattern

All services follow Trinity conventions:
- Use `Effect.Service<T>()` with `Effect.fn()`
- Define API contracts as `interface`
- Return services satisfying the interface
- Use `Data.TaggedError` for errors

### Error Handling

```typescript
// Catch errors with type safety
Effect.catchTag("SessionNotFoundError", (err) => {
  // err.sessionId is available
})
```

### Testing Patterns

Currently no tests, but when adding:
- Use Vitest (configured in package.json)
- No mocking - use real services
- Provide layers for dependency injection

## Next Experiments

- [ ] Integrate effect-ai-sdk for AI responses
- [ ] Add effect-supermemory for conversation history
- [ ] Test consuming multiple Trinity packages together
- [ ] Measure package size and performance
- [ ] Validate TypeScript types across boundaries
- [ ] Create simple UI (HTML/JavaScript)

## Common Commands

```bash
# Watch mode development
bun run dev --watch

# Type check in watch mode
bun run typecheck

# Test after changes
bun run test

# Format code
bun run format:fix

# Full quality check
bun run typecheck && bun run lint && bun run build
```

## Troubleshooting

### "Cannot find module 'effect-ai-sdk'"

If you've added the dependency but it's not resolving:

```bash
# Clear cache and reinstall
rm -rf node_modules bun.lock
bun install
```

### Type errors from Trinity packages

Ensure the path dependency points to the correct Trinity location and that you've run `bun install` in Trinity first:

```bash
cd ../Trinity/McLuhan && bun install
cd ../../andrej && bun install
```

## Cleanup

To delete this experimental project:

```bash
cd /Users/paul/Projects
rm -rf andrej
```

No dependencies on Trinity are created by keeping this separate.

## Key Files

- `src/types.ts` - Domain models
- `src/chat-service.ts` - Core chat logic
- `src/server.ts` - HTTP server
- `package.json` - Dependencies and scripts
- `tsconfig.json` - TypeScript configuration
- `biome.jsonc` - Code quality rules

## Philosophy

This experiment validates that Trinity packages can be:
1. **Published independently** - Each McLuhan/Hume package has semantic versioning
2. **Consumed externally** - No monorepo coupling required
3. **Type-safe** - Full TypeScript support across boundaries
4. **Effect-native** - Effect.Service patterns work cleanly

If this works well, it proves Trinity's architecture is modular and production-ready.
