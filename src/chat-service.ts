import { Data, Effect, Ref } from "effect"
import { randomUUID } from "crypto"
import type { ChatMessage, ChatSession } from "./types.js"

/**
 * Chat Service Errors
 */

export class SessionNotFoundError extends Data.TaggedError("SessionNotFoundError")<{
  readonly sessionId: string
}> {}

/**
 * Chat Service API
 */

export interface ChatServiceApi {
  readonly createSession: () => Effect.Effect<ChatSession>
  readonly getSession: (sessionId: string) => Effect.Effect<ChatSession | null>
  readonly addMessage: (
    sessionId: string,
    content: string,
    role: "user" | "assistant"
  ) => Effect.Effect<ChatMessage, SessionNotFoundError>
  readonly listSessions: () => Effect.Effect<ReadonlyArray<ChatSession>>
}

/**
 * Chat Service Implementation
 */

export class ChatService extends Effect.Service<ChatService>()(
  "ChatService",
  {
    effect: Effect.fn(function* () {
      const sessions = yield* Ref.make(
        new Map<string, ChatSession>()
      )

      const createSession = (): Effect.Effect<ChatSession> =>
        Effect.gen(function* () {
          const map = yield* Ref.get(sessions)
          const session: ChatSession = {
            id: randomUUID(),
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }
          const newMap = new Map(map)
          newMap.set(session.id, session)
          yield* Ref.set(sessions, newMap)
          return session
        })

      const getSession = (sessionId: string): Effect.Effect<ChatSession | null> =>
        Effect.gen(function* () {
          const map = yield* Ref.get(sessions)
          return map.get(sessionId) ?? null
        })

      const addMessage = (
        sessionId: string,
        content: string,
        role: "user" | "assistant"
      ): Effect.Effect<ChatMessage, SessionNotFoundError> =>
        Effect.gen(function* () {
          const map = yield* Ref.get(sessions)
          const session = map.get(sessionId)
          if (!session) {
            throw new SessionNotFoundError({ sessionId })
          }

          const message: ChatMessage = {
            id: randomUUID(),
            role,
            content,
            timestamp: Date.now(),
          }

          const updated: ChatSession = {
            ...session,
            messages: [...session.messages, message],
            updatedAt: Date.now(),
          }

          const newMap = new Map(map)
          newMap.set(sessionId, updated)
          yield* Ref.set(sessions, newMap)
          return message
        })

      const listSessions = (): Effect.Effect<ReadonlyArray<ChatSession>> =>
        Effect.gen(function* () {
          const map = yield* Ref.get(sessions)
          return Array.from(map.values())
        })

      return {
        createSession,
        getSession,
        addMessage,
        listSessions,
      } satisfies ChatServiceApi
    }),
  }
) {}
