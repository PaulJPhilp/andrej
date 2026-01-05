/**
 * Andrej Chat - Client Application
 */

const API_BASE = ""

let currentSessionId = null
let allSessions = []

// DOM Elements
const messageInput = document.getElementById("messageInput")
const sendBtn = document.getElementById("sendBtn")
const chatMessages = document.getElementById("chatMessages")
const sessionsList = document.getElementById("sessionsList")
const newSessionBtn = document.getElementById("newSessionBtn")

// Event Listeners
sendBtn.addEventListener("click", sendMessage)
messageInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.ctrlKey) {
    sendMessage()
  }
})
newSessionBtn.addEventListener("click", createNewSession)

/**
 * Initialize the application
 */
async function init() {
  await loadSessions()
  if (allSessions.length === 0) {
    await createNewSession()
  } else {
    selectSession(allSessions[0].id)
  }
}

/**
 * Load all sessions
 */
async function loadSessions() {
  try {
    const response = await fetch(`${API_BASE}/sessions`)
    const data = await response.json()
    allSessions = data.sessions
    renderSessionsList()
  } catch (error) {
    console.error("Failed to load sessions:", error)
  }
}

/**
 * Create a new session
 */
async function createNewSession() {
  try {
    const response = await fetch(`${API_BASE}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    })
    const data = await response.json()
    const newSession = data.session

    // Add welcome message - server will respect role: "assistant" and won't generate AI response
    const welcomeResponse = await fetch(`${API_BASE}/sessions/${newSession.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: "Hello! How can I help you today?",
        role: "assistant",
      }),
    })

    // The welcome response will only have { message } without aiResponse
    if (!welcomeResponse.ok) {
      console.error("Failed to add welcome message")
    }

    await loadSessions()
    selectSession(newSession.id)
  } catch (error) {
    console.error("Failed to create session:", error)
  }
}

/**
 * Select a session and load its messages
 */
async function selectSession(sessionId) {
  currentSessionId = sessionId
  renderSessionsList()
  await loadMessages()
}

/**
 * Load messages for current session
 */
async function loadMessages() {
  if (!currentSessionId) return

  try {
    const response = await fetch(`${API_BASE}/sessions/${currentSessionId}`)
    const data = await response.json()
    const session = data.session

    chatMessages.innerHTML = ""

    if (session.messages.length === 0) {
      chatMessages.innerHTML =
        '<div class="empty-state"><p>No messages yet. Start the conversation!</p></div>'
      return
    }

    session.messages.forEach((msg) => {
      addMessageToUI(msg)
    })

    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight
  } catch (error) {
    console.error("Failed to load messages:", error)
  }
}

/**
 * Send a new message
 */
async function sendMessage() {
  const content = messageInput.value.trim()
  if (!content || !currentSessionId) return

  messageInput.value = ""
  messageInput.disabled = true
  sendBtn.disabled = true

  try {
    // Send user message
    const response = await fetch(
      `${API_BASE}/sessions/${currentSessionId}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, role: "user" }),
      }
    )

    if (!response.ok) {
      throw new Error("Failed to send message")
    }

    // Get the response data - server returns user message and AI response
    const data = await response.json()

    // Add user message to UI
    addMessageToUI(data.message)

    // Add AI response if present (only for user messages, not assistant)
    if (data.aiResponse) {
      addMessageToUI(data.aiResponse)
    }

    // Scroll to bottom to show new messages
    chatMessages.scrollTop = chatMessages.scrollHeight
  } catch (error) {
    console.error("Failed to send message:", error)
    alert("Failed to send message")
  } finally {
    messageInput.disabled = false
    sendBtn.disabled = false
    messageInput.focus()
  }
}

/**
 * Add a message to the UI
 */
function addMessageToUI(message) {
  const messageEl = document.createElement("div")
  messageEl.className = `message ${message.role}`

  const time = new Date(message.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })

  messageEl.innerHTML = `
    <div>
      <div class="message-content">${escapeHtml(message.content)}</div>
      <div class="message-time">${time}</div>
    </div>
  `

  chatMessages.appendChild(messageEl)
}

/**
 * Render sessions list
 */
function renderSessionsList() {
  sessionsList.innerHTML = ""

  allSessions.forEach((session) => {
    const sessionEl = document.createElement("div")
    sessionEl.className = `session-item ${session.id === currentSessionId ? "active" : ""}`

    const msgCount = session.messages?.length ?? 0
    const lastMsg = (session.messages?.length ?? 0) > 0
      ? session.messages[session.messages.length - 1]?.content
      : "New session"
    const preview = lastMsg.substring(0, 30) + (lastMsg.length > 30 ? "..." : "")

    sessionEl.innerHTML = `
      <div style="font-weight: 500; margin-bottom: 0.25rem">${msgCount} messages</div>
      <div style="font-size: 0.8rem; opacity: 0.8">${preview}</div>
    `

    sessionEl.addEventListener("click", () => selectSession(session.id))
    sessionsList.appendChild(sessionEl)
  })
}

/**
 * Utility: Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }
  return text.replace(/[&<>"']/g, (m) => map[m])
}

// Initialize on load
document.addEventListener("DOMContentLoaded", init)
