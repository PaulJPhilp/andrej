# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

**Andrej** is an experimental chat application testing the consumption of Trinity packages (effect-ai-sdk, effect-supermemory) as external dependencies rather than as part of a monorepo.

**Status:** ⚠️ Experimental - This project may be deleted at any time. Use it to validate architectural decisions.

## Project Goals

1. **Test external package consumption** - Can McLuhan/Hume packages be published and consumed as npm dependencies?
2. **Validate Effect patterns** - Do the Effect.Service patterns work cleanly across repository boundaries?
3. **Explore chat architecture** - What's the cleanest way to build a chat app with Effect, AI integration, and local state?
4. **Measure integration friction** - What's required to consume Trinity packages from an external app?

## Quick Start

```bash
# Install dependencies
bun install

# Start development server (runs HTTP server at http://localhost:3000)
bun run dev

# Type check
bun run typecheck

# Lint & format
bun run lint
bun run format:fix

# Run tests
bun run test

# Build for production
bun run build
```

## Architecture

### Current Structure

The app consists of two layers:

**Core Services (src/index.ts exports)**
- `ChatService` - Effect.Service for in-memory chat operations
- Domain types - `ChatMessage`, `ChatSession`, `ChatResponse`

**HTTP Server (src/server.ts)**
- Bun HTTP server running on port 3000
- Static file serving from `/public` directory (HTML/CSS/JavaScript UI)
- REST API for chat sessions and messages
- **Uses ChatService.Default for session management** - Demonstrates Effect.Service consumption pattern
- AI response generation via effect-ai-sdk with configurable providers
- Auto-starts on `bun run dev` (skipped when `NODE_ENV=test`)

### Chat Service

The `ChatService` (src/chat-service.ts:32-106) implements local in-memory chat using Effect patterns:
- `createSession()` - Creates new session with unique ID
- `getSession(id)` - Retrieves session by ID
- `addMessage(sessionId, content, role)` - Adds message to session, throws `SessionNotFoundError` if session doesn't exist
- `listSessions()` - Returns all active sessions

Uses `Ref<Map>` to manage in-memory state.

### HTTP Endpoints

**Session Management**
- `GET /sessions` - List all sessions
- `POST /sessions` - Create new session
- `GET /sessions/:id` - Get session with all messages

**Message Operations**
- `POST /sessions/:id/messages` - Add message to session
  - Input: `{ content: string, role?: string }`
  - Returns: `{ message: ChatMessage, aiResponse?: ChatMessage }`
  - Requires valid session ID
  - Auto-generates AI response (and returns both messages) only if role is "user" and `AI_API_KEY` is set
  - For "assistant" role messages, returns only the message without AI generation

### AI Integration

**AI Response Generation (src/server.ts:26-132)**

Uses `effect-ai-sdk` to generate responses via configurable providers (Anthropic/Claude by default):
- `initAIModel()` - Lazy-loads language model on first request
- `generateAIResponse()` - Generates response given message history
- Returns graceful fallback message if API key is missing or generation fails
- Converts chat messages to `effect-ai-sdk` Message format

Environment variables:
- `AI_PROVIDER` - Provider name (default: "anthropic")
- `AI_MODEL` - Model identifier (default: "claude-3-5-sonnet-20241022")
- `AI_API_KEY` - API key for the provider (required for AI responses)

If `AI_API_KEY` is not set, AI responses are disabled with a friendly message. The provider abstraction in effect-ai-sdk supports OpenAI, Anthropic, Google, and other providers with consistent model configuration.

### Trinity Package Dependencies

The app currently consumes:
```json
{
  "effect-ai-sdk": "../Trinity/McLuhan/packages/effect-ai-sdk",
  "effect-supermemory": "../Trinity/McLuhan/packages/effect-supermemory"
}
```

Both are configured as local path dependencies pointing to Trinity monorepo. For production, update to published versions:
```json
{
  "effect-ai-sdk": "^0.1.0",
  "effect-supermemory": "^0.1.0"
}
```

## Development Notes

### Server Architecture Pattern

The server now properly demonstrates Effect.Service consumption:

**How it works:**
1. `ChatService.Default` is initialized at startup with `await Effect.runPromise(ChatService.Default)`
2. Each HTTP request uses the service via `.pipe(Effect.provideService(ChatService, chatServiceLayer))`
3. Errors from ChatService (like `SessionNotFoundError`) are caught with `Effect.either()` for proper error handling
4. Type safety is maintained throughout the Effect stack

**Example from src/server.ts (line 217-231):**
```typescript
const addMessageResult = await Effect.runPromise(
  Effect.either(
    chatServiceLayer.addMessage(sessionId, body.content, messageRole).pipe(
      Effect.provideService(ChatService, chatServiceLayer)
    )
  )
)

if (Either.isLeft(addMessageResult)) {
  const error = addMessageResult.left
  if (error instanceof SessionNotFoundError) {
    return Response.json({ error: "Session not found" }, { status: 404 })
  }
}
```

This pattern demonstrates how external libraries built with Effect.Service can be cleanly consumed in standalone applications.

### Effect.Service Pattern

The `ChatService` (src/chat-service.ts:32-106) follows Trinity conventions:
- Service defined with `Effect.Service<T>()(...)` wrapping an `Effect.fn()` implementation
- API contract defined as `ChatServiceApi` interface
- Service returns implementation satisfying the interface
- Custom errors use `Data.TaggedError` for type safety

Example error handling:
```typescript
// SessionNotFoundError includes sessionId for context
Effect.catchTag("SessionNotFoundError", (err) => {
  // Access err.sessionId safely
})
```

### Code Quality

The project uses:
- **TypeScript** - Strict mode with exact optional properties (`exactOptionalPropertyTypes`)
- **Biome** - Linting and formatting (configured in biome.jsonc)
- **Vitest** - Unit testing framework

Biome is configured with the `biome:ultracite/core` preset, providing opinionated style rules.

### Testing

Tests are in `src/server.test.ts` using Vitest:
- Tests the AI response functions with mocked dependencies
- `initAIModel()` and `runEffect()` are mocked to avoid real API calls
- Either/Left/Right patterns tested for error handling
- Set `NODE_ENV=test` to prevent server auto-start

Run tests:
```bash
bun run test                              # Run all tests
bun run test -- --reporter=verbose       # Run with verbose output
bun run test -- src/server.test.ts       # Run single test file
bun run test -- --grep "AI response"     # Run tests matching pattern
```

## Potential Extensions

- [ ] effect-supermemory integration for persistent conversation history
- [ ] Session persistence (database backend)
- [ ] Stream responses instead of waiting for full generation
- [ ] User authentication layer
- [ ] Rate limiting and request validation
- [ ] Alternative AI providers (Claude, Anthropic, etc.)

## Common Commands

```bash
# Development
bun run dev                          # Start server at http://localhost:3000

# Testing & Quality
bun run test                         # Run tests with Vitest
bun run typecheck                    # Type check with TypeScript
bun run lint                         # Check code with Biome
bun run format:fix                   # Format and auto-fix with Biome

# Build
bun run build                        # Minified build to dist/

# Combined checks
bun run typecheck && bun run lint && bun run build
```

## Troubleshooting

### AI responses unavailable

If you see "AI responses are currently unavailable", ensure:
```bash
# For Anthropic/Claude (default):
export AI_API_KEY="sk-ant-..."                      # Set API key (required)
export AI_PROVIDER="anthropic"                      # Optional: provider name (default: "anthropic")
export AI_MODEL="claude-3-5-sonnet-20241022"       # Optional: model name (default: "claude-3-5-sonnet-20241022")
bun run dev                                         # Restart server
```

To use OpenAI instead:
```bash
export AI_API_KEY="sk-proj-..."  # OpenAI API key
export AI_PROVIDER="openai"
export AI_MODEL="gpt-4o"
bun run dev
```

To use Google Gemini:
```bash
export AI_API_KEY="<google-api-key>"
export AI_PROVIDER="google"
export AI_MODEL="gemini-2.0-flash"
bun run dev
```

### Cannot find Trinity package modules

If importing from effect-ai-sdk fails:

1. Verify Trinity monorepo is installed at `../Trinity/McLuhan`
2. Run dependencies in Trinity first:
   ```bash
   cd ../Trinity/McLuhan && bun install
   cd ../../andrej && bun install
   ```
3. Clear local cache:
   ```bash
   rm -rf node_modules bun.lock
   bun install
   ```

### Type errors in effect-ai-sdk integration

The code uses `@ts-ignore` comments (src/server.ts:38, 52, etc.) because:
- effect-ai-sdk has strict internal TypeIds that can cause false positives
- These are safe to ignore during AI operations
- Type safety is maintained at API boundaries

## Key Implementation Files

- `src/types.ts` - Domain models (ChatMessage, ChatSession, ChatResponse)
- `src/chat-service.ts` - ChatService with Effect patterns and error types
- `src/server.ts` - HTTP server, AI integration, static file serving
- `src/server.test.ts` - Tests for AI response generation
- `src/index.ts` - Public exports (ChatService, types)
- `public/index.html` - UI (if present)

## Architecture Philosophy

This experiment validates that Trinity packages can be:
1. **Published independently** - No monorepo coupling
2. **Consumed externally** - As npm dependencies in standalone apps
3. **Type-safe** - Full TypeScript support across boundaries
4. **Effect-native** - Effect.Service patterns work cleanly
5. **AI-integrated** - External packages can power core features

Success here proves Trinity's architecture is modular and production-ready.
