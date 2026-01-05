import type { LanguageModel } from "ai"
import { randomUUID } from "crypto"
import { Chunk, Effect, Either, Ref } from "effect"
import type {
  EffectiveInput,
  EffectiveResponse,
  GenerateTextOptions,
  GenerateTextResult,
} from "effect-ai-sdk"
import {
  createProvider,
  generateText,
  getLanguageModel,
  Message,
  TextPart,
} from "effect-ai-sdk"
import type { ChatSession } from "./types.js"

const PORT = 3000

let aiModel: LanguageModel | null = null

export const effects = {
  runEffect: async (eff: unknown) => Effect.runPromise(eff as any),
}

export const initAIModel = async (): Promise<LanguageModel | null> => {
  if (aiModel) return aiModel

  try {
    // Read configuration from environment - demonstrates provider abstraction
    const provider = process.env.AI_PROVIDER || "anthropic"
    const model = process.env.AI_MODEL || "claude-3-5-sonnet-20241022"
    const apiKey = process.env.AI_API_KEY

    if (!apiKey) {
      console.warn(
        `⚠️  AI_API_KEY not set - AI responses disabled (provider: ${provider})`
      )
      return null
    }

    // Use Effect.either to handle provider creation safely
    // This demonstrates effect-ai-sdk as a provider abstraction layer
    // @ts-ignore - Effect's strict internal TypeIds in wrapper library cause false positives
    const providerResult: Either.Either<unknown, unknown> = await effects.runEffect(
      // @ts-ignore
      Effect.either(createProvider(provider, { apiKey }))
    )

    if (Either.isLeft(providerResult)) {
      console.error(
        `⚠️  Failed to create provider (${provider}):`,
        providerResult.left
      )
      return null
    }

    const providerInstance = providerResult.right as LanguageModel

    // Use Effect.either to handle model retrieval safely
    // @ts-ignore - Effect's strict internal TypeIds in wrapper library cause false positives
    const modelResult: Either.Either<unknown, unknown> = await effects.runEffect(
      // @ts-ignore
      Effect.either(getLanguageModel(providerInstance, model))
    )

    if (Either.isLeft(modelResult)) {
      console.error(`⚠️  Failed to get model (${model}):`, modelResult.left)
      return null
    }

    aiModel = modelResult.right as LanguageModel

    console.log(`✓ AI model ready (provider: ${provider}, model: ${model})`)
    return aiModel
  } catch (error) {
    console.error("⚠️  Failed to initialize AI model:", error)
    return null
  }
}

export const generateAIResponse = async (
  messages: Array<{ role: string; content: string }>
): Promise<string> => {
  const model = await initAIModel()
  if (!model) {
    return "AI responses are currently unavailable. (Set AI_API_KEY to enable.)"
  }

  try {
    // Convert to EffectiveMessage format that effect-ai-sdk expects
    const effectiveMessages: Message[] = messages.map((m) => {
      const role = m.role === "user" ? ("user" as const) : ("assistant" as const)
      const textPart = new TextPart({
        _tag: "Text" as const,
        content: m.content,
      })
      return new Message({
        role,
        parts: Chunk.of(textPart) as any,
      })
    })

    // Create proper input using Chunk from our message array
    const input: EffectiveInput = {
      messages: Chunk.fromIterable(effectiveMessages) as any,
    }

    // Create options for text generation
    const options: Partial<GenerateTextOptions> = {
      system: "You are a helpful, concise assistant. Keep responses under 150 words.",
    }

    // Generate text and handle Effect type system with Either
    // @ts-ignore - Effect's strict internal TypeIds in wrapper library cause false positives
    const result: Either.Either<unknown, unknown> = await effects.runEffect(
      // @ts-ignore
      Effect.either(generateText(model, input, options))
    )

    if (Either.isLeft(result)) {
      console.error("AI generation error:", result.left)
      return "Sorry, I encountered an error generating a response. Please try again."
    }

    const response = result.right as EffectiveResponse<GenerateTextResult>
    return response.data.text || "Unable to generate response"
  } catch (error) {
    console.error("AI generation error:", error)
    return "Sorry, I encountered an error generating a response. Please try again."
  }
}

async function main() {
  // Create chat service instance
  const sessionsRef = await Effect.runPromise(Ref.make(new Map<string, ChatSession>()))

  // AI helpers (initAIModel and generateAIResponse) are defined at module scope and exported for testing

  console.log("✓ Chat service initialized")
  console.log("✓ Trinity effect-ai-sdk available for consumption")

  const createSession = () =>
    Effect.gen(function* () {
      const session: ChatSession = {
        id: randomUUID(),
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      const map = yield* Ref.get(sessionsRef)
      const newMap = new Map(map)
      newMap.set(session.id, session)
      yield* Ref.set(sessionsRef, newMap)
      return session
    })

  const getSession = (sessionId: string) =>
    Effect.gen(function* () {
      const map = yield* Ref.get(sessionsRef)
      return map.get(sessionId) ?? null
    })

  const addMessage = (sessionId: string, content: string, role: "user" | "assistant") =>
    Effect.gen(function* () {
      const map = yield* Ref.get(sessionsRef)
      const session = map.get(sessionId)
      if (!session) {
        return null
      }
      const message = {
        id: randomUUID(),
        role,
        content,
        timestamp: Date.now(),
      }
      const updated = {
        ...session,
        messages: [...session.messages, message],
        updatedAt: Date.now(),
      }
      const newMap = new Map(map)
      newMap.set(sessionId, updated)
      yield* Ref.set(sessionsRef, newMap)
      return message
    })

  const listSessions = () =>
    Effect.gen(function* () {
      const map = yield* Ref.get(sessionsRef)
      return Array.from(map.values())
    })

  // HTTP Server
  const server = Bun.serve({
    port: PORT,
    async fetch(req: Request) {
      const url = new URL(req.url)

      // Serve static files
      if (req.method === "GET" && !url.pathname.startsWith("/sessions")) {
        const filePath = url.pathname === "/" ? "/index.html" : url.pathname
        const file = Bun.file(`./public${filePath}`)

        if (await file.exists()) {
          return new Response(file)
        }

        return Response.json({ error: "Not found" }, { status: 404 })
      }

      // GET /sessions - List all sessions
      if (req.method === "GET" && url.pathname === "/sessions") {
        const sessions = await Effect.runPromise(listSessions())
        return Response.json({ sessions })
      }

      // POST /sessions - Create new session
      if (req.method === "POST" && url.pathname === "/sessions") {
        const newSession = await Effect.runPromise(createSession())
        return Response.json({ session: newSession }, { status: 201 })
      }

      // GET /sessions/:id - Get session
      if (req.method === "GET" && url.pathname.startsWith("/sessions/")) {
        const sessionId = url.pathname.split("/")[2]
        if (!sessionId || !sessionId.match(/^[a-f0-9-]+$/)) {
          return Response.json({ error: "Invalid session ID" }, { status: 400 })
        }

        const sess = await Effect.runPromise(getSession(sessionId))
        if (!sess) {
          return Response.json({ error: "Session not found" }, { status: 404 })
        }
        return Response.json({ session: sess })
      }

      // POST /sessions/:id/messages - Add message to session
      if (req.method === "POST" && url.pathname.includes("/messages")) {
        const sessionId = url.pathname.split("/")[2]

        // Validate session ID format (consistent with GET endpoint)
        if (!sessionId || !sessionId.match(/^[a-f0-9-]+$/)) {
          return Response.json({ error: "Invalid session ID" }, { status: 400 })
        }

        const body = (await req.json()) as { content: string; role?: string }

        if (!body.content?.trim()) {
          return Response.json({ error: "Content is required" }, { status: 400 })
        }

        // Respect the provided role, default to "user"
        const messageRole = body.role === "assistant" ? "assistant" : "user"

        // Add message with the specified role
        const userMessage = await Effect.runPromise(
          addMessage(sessionId, body.content, messageRole)
        )

        if (!userMessage) {
          return Response.json({ error: "Session not found" }, { status: 404 })
        }

        // Only generate AI response if the message was from a user
        if (messageRole === "user") {
          // Get session for context
          const session = await Effect.runPromise(getSession(sessionId))
          if (!session) {
            return Response.json({ error: "Session not found" }, { status: 404 })
          }

          // Generate AI response
          const aiResponseText = await generateAIResponse(
            session.messages.map((m) => ({
              role: m.role,
              content: m.content,
            }))
          )

          // Add AI response to session
          const aiMessage = await Effect.runPromise(
            addMessage(sessionId, aiResponseText, "assistant")
          )

          if (!aiMessage) {
            return Response.json({ error: "Failed to save AI response" }, { status: 500 })
          }

          return Response.json({ message: userMessage, aiResponse: aiMessage }, { status: 201 })
        }

        // For assistant messages, just return the message (no AI response)
        return Response.json({ message: userMessage }, { status: 201 })
      }

      // 404
      return Response.json({ error: "Not found" }, { status: 404 })
    },
  })

  console.log(`Chat server running at http://localhost:${PORT}`)
  console.log(`Open http://localhost:${PORT} in your browser`)
}

if (process.env.NODE_ENV !== "test") {
  main().catch(console.error)
} else {
  // Test environment: do not auto-start the server
}
