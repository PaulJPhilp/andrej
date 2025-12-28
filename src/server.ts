import { Effect } from "effect"
import { ChatService } from "./chat-service.js"

const PORT = 3000

const program = Effect.gen(function* () {
  const chatService = yield* ChatService

  // Create initial session
  const session = yield* chatService.createSession()
  yield* Effect.log(`Created session: ${session.id}`)

  // Add welcome message
  yield* chatService.addMessage(session.id, "Hello! How can I help you?", "assistant")

  // HTTP Server
  const server = Bun.serve({
    port: PORT,
    async fetch(req: Request) {
      const url = new URL(req.url)

      // GET /sessions - List all sessions
      if (req.method === "GET" && url.pathname === "/sessions") {
        const sessions = await Effect.runPromise(chatService.listSessions())
        return Response.json({ sessions })
      }

      // POST /sessions - Create new session
      if (req.method === "POST" && url.pathname === "/sessions") {
        const newSession = await Effect.runPromise(chatService.createSession())
        return Response.json({ session: newSession }, { status: 201 })
      }

      // GET /sessions/:id - Get session
      if (req.method === "GET" && url.pathname.startsWith("/sessions/")) {
        const sessionId = url.pathname.split("/")[2]
        const sess = await Effect.runPromise(chatService.getSession(sessionId))
        if (!sess) {
          return Response.json({ error: "Session not found" }, { status: 404 })
        }
        return Response.json({ session: sess })
      }

      // POST /sessions/:id/messages - Add message to session
      if (req.method === "POST" && url.pathname.includes("/messages")) {
        const sessionId = url.pathname.split("/")[2]
        const body = await req.json() as { content: string; role?: string }

        const message = await Effect.runPromise(
          chatService.addMessage(sessionId, body.content, (body.role as any) || "user")
        ).catch(() => null)

        if (!message) {
          return Response.json({ error: "Session not found" }, { status: 404 })
        }

        return Response.json({ message }, { status: 201 })
      }

      // 404
      return Response.json({ error: "Not found" }, { status: 404 })
    },
  })

  yield* Effect.log(`Chat server running at http://localhost:${PORT}`)
  yield* Effect.log("Endpoints:")
  yield* Effect.log("  GET /sessions - List all sessions")
  yield* Effect.log("  POST /sessions - Create new session")
  yield* Effect.log("  GET /sessions/:id - Get session details")
  yield* Effect.log("  POST /sessions/:id/messages - Add message")
})

Effect.runSync(program.pipe(Effect.provide(ChatService.Default)))
