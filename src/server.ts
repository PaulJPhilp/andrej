import { Effect, Ref } from "effect"
import { randomUUID } from "crypto"
import type { ChatSession } from "./types.js"

const PORT = 3000

async function main() {
  // Create chat service instance
  const sessionsRef = await Effect.runPromise(Ref.make(new Map<string, ChatSession>()))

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
        const body = (await req.json()) as { content: string; role?: string }

        if (!body.content?.trim()) {
          return Response.json({ error: "Content is required" }, { status: 400 })
        }

        if (!sessionId) {
          return Response.json({ error: "Invalid session ID" }, { status: 400 })
        }

        const message = await Effect.runPromise(
          addMessage(sessionId, body.content, (body.role as "user" | "assistant") || "user")
        )

        if (!message) {
          return Response.json({ error: "Session not found" }, { status: 404 })
        }

        return Response.json({ message }, { status: 201 })
      }

      // 404
      return Response.json({ error: "Not found" }, { status: 404 })
    },
  })

  console.log(`Chat server running at http://localhost:${PORT}`)
  console.log(`Open http://localhost:${PORT} in your browser`)
}

main().catch(console.error)
