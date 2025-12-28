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

      const createSession = () =>
        Effect.sync(() => {
          const session: ChatSession = {
            id: randomUUID(),
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }
          sessions.unsafeRead().set(session.id, session)
          return session
        })

      const getSession = (sessionId: string) =>
        Effect.sync(() => sessions.unsafeRead().get(sessionId) ?? null)

      const addMessage = (
        sessionId: string,
        content: string,
        role: "user" | "assistant"
      ): Effect.Effect<ChatMessage, SessionNotFoundError> =>
        Effect.sync(() => {
          const session = sessions.unsafeRead().get(sessionId)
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

          sessions.unsafeRead().set(sessionId, updated)
          return message
        })

      const listSessions = () =>
        Effect.sync(() => Array.from(sessions.unsafeRead().values()))

      return {
        createSession,
        getSession,
        addMessage,
        listSessions,
      } satisfies ChatServiceApi
    }),
  }
) {}
