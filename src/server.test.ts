process.env.NODE_ENV = "test"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as server from "./server"

beforeEach(() => {
    process.env.NODE_ENV = "test"
    // Clear the cached aiModel between tests
    delete (globalThis as any).aiModel
})

afterEach(() => {
    vi.restoreAllMocks()
    // Clear the cached aiModel after tests
    delete (globalThis as any).aiModel
})

describe("generateAIResponse", () => {
    it("returns unavailable message when AI_API_KEY is not set", async () => {
        const orig = process.env.AI_API_KEY
        delete process.env.AI_API_KEY

        const res = await server.generateAIResponse([{ role: "user", content: "hi" }])

        expect(res).toContain("AI responses are currently unavailable")

        if (orig !== undefined) process.env.AI_API_KEY = orig
    })

    it("returns AI text when generation succeeds", async () => {
        const orig = process.env.AI_API_KEY
        process.env.AI_API_KEY = "dummy"

        vi.spyOn(server.effects, "runEffect").mockResolvedValue({ _tag: "Right", right: { data: { text: "Hello from AI" } } } as any)

        const res = await server.generateAIResponse([{ role: "user", content: "hello" }])

        expect(res).toBe("Hello from AI")

        if (orig !== undefined) process.env.AI_API_KEY = orig
        else delete process.env.AI_API_KEY
    })

    it("returns friendly error message when generation fails", async () => {
        const orig = process.env.AI_API_KEY
        process.env.AI_API_KEY = "dummy"

        vi.spyOn(server.effects, "runEffect").mockResolvedValue({ _tag: "Left", left: new Error("boom") } as any)

        const res = await server.generateAIResponse([{ role: "user", content: "hello" }])

        expect(res).toBe("Sorry, I encountered an error generating a response. Please try again.")

        if (orig !== undefined) process.env.AI_API_KEY = orig
        else delete process.env.AI_API_KEY
    })
})
