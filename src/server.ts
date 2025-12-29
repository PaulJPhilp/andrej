import { Effect, Ref } from "effect"
import { randomUUID } from "crypto"
import { createProvider, getLanguageModel, generateText } from "effect-ai-sdk"
import type { ChatSession } from "./types.js"

const PORT = 3000

async function main() {
  // Create chat service instance
  const sessionsRef = await Effect.runPromise(Ref.make(new Map<string, ChatSession>()))

  // Initialize AI provider (lazy load on first use)
  let aiModel: any = null
  const initAIModel = async () => {
    if (aiModel) return aiModel

    try {
      const apiKey = process.env.OPENAI_API_KEY
      if (!apiKey) {
        console.warn("⚠️  OPENAI_API_KEY not set - AI responses disabled")
        return null
      }

      const provider = await Effect.runPromise(
        createProvider("openai", { apiKey }) as any
      )

      aiModel = await Effect.runPromise(
        getLanguageModel(provider, "gpt-4-turbo") as any
      )

      console.log("✓ AI model ready (gpt-4-turbo)")
      return aiModel
    } catch (error) {
      console.error("⚠️  Failed to initialize AI model:", error)
      return null
    }
  }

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

  // Generate AI response using effect-ai-sdk
  const generateAIResponse = async (
    messages: Array<{ role: string; content: string }>
  ): Promise<string> => {
    const model = await initAIModel()
    if (!model) {
      return "AI responses are currently unavailable. (Set OPENAI_API_KEY to enable.)"
    }

    try {
      const response = (await Effect.runPromise(
        generateText(model, {
          messages: messages.map((m) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          })) as any,
          system:
            "You are a helpful, concise assistant. Keep responses under 150 words.",
        } as any) as any
      )) as any

      return response?.data?.text || "Unable to generate response"
    } catch (error) {
      console.error("AI generation error:", error)
      return "Sorry, I encountered an error generating a response. Please try again."
    }
  }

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
        const body = (await req.json()) as { content: string; role?: string }

        if (!body.content?.trim()) {
          return Response.json({ error: "Content is required" }, { status: 400 })
        }

        if (!sessionId) {
          return Response.json({ error: "Invalid session ID" }, { status: 400 })
        }

        // Add user message
        const userMessage = await Effect.runPromise(
          addMessage(sessionId, body.content, "user")
        )

        if (!userMessage) {
          return Response.json({ error: "Session not found" }, { status: 404 })
        }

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

      // 404
      return Response.json({ error: "Not found" }, { status: 404 })
    },
  })

  console.log(`Chat server running at http://localhost:${PORT}`)
  console.log(`Open http://localhost:${PORT} in your browser`)
}

main().catch(console.error)
