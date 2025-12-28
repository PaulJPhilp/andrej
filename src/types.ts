/**
 * Core chat domain types
 */

export interface ChatMessage {
  readonly id: string
  readonly role: "user" | "assistant"
  readonly content: string
  readonly timestamp: number
}

export interface ChatSession {
  readonly id: string
  readonly messages: ReadonlyArray<ChatMessage>
  readonly createdAt: number
  readonly updatedAt: number
}

export interface ChatResponse {
  readonly message: ChatMessage
  readonly session: ChatSession
}
