const LOCAL_AGENT_URL = import.meta.env.VITE_LOCAL_AGENT_URL || "http://127.0.0.1:4789"
const LOCAL_AGENT_TOKEN = import.meta.env.VITE_LOCAL_AGENT_TOKEN || ""

export type LocalActionKind = "system" | "file"

export interface LocalAction {
  kind: LocalActionKind
  target: string
  label?: string
  confidence?: "high" | "medium"
}

export interface LocalFileMatch {
  relativePath: string
  name: string
  ext: string
  size: number
  modifiedAt: string
}

export interface LocalAgentHealth {
  ok: boolean
  platform: string
  agentVersion: string
}

export type LocalAgentStatus = "connected" | "offline" | "checking"

let retryTimer: number | undefined
let retryAttempt = 0
let currentStatus: LocalAgentStatus = "offline"
let monitoringStarted = false
let checkInFlight = false
const listeners = new Set<(status: LocalAgentStatus) => void>()

const notifyStatus = (status: LocalAgentStatus) => {
  currentStatus = status
  listeners.forEach(listener => listener(status))
}

export const getLocalAgentStatus = () => currentStatus

export const subscribeLocalAgentStatus = (listener: (status: LocalAgentStatus) => void) => {
  listeners.add(listener)
  listener(currentStatus)
  return () => listeners.delete(listener)
}

export const startLocalAgentHealthMonitoring = () => {
  if (monitoringStarted) return
  monitoringStarted = true

  const check = async () => {
    if (checkInFlight) return
    checkInFlight = true
    notifyStatus("checking")
    try {
      await checkAgentHealth()
      retryAttempt = 0
      notifyStatus("connected")
      retryTimer = window.setTimeout(check, 30000)
    } catch {
      retryAttempt += 1
      notifyStatus("offline")
      const delay = Math.min(30000, 1000 * (2 ** Math.min(retryAttempt - 1, 5)))
      retryTimer = window.setTimeout(check, delay)
    } finally {
      checkInFlight = false
    }
  }

  const handleVisibility = () => {
    if (document.visibilityState !== "visible") return
    if (retryTimer !== undefined) window.clearTimeout(retryTimer)
    retryTimer = undefined
    retryAttempt = 0
    if (checkInFlight) {
      window.setTimeout(() => void check(), 1500)
      return
    }
    void check()
  }

  document.addEventListener("visibilitychange", handleVisibility)
  void check()
}

export class LocalAgentError extends Error {
  status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = "LocalAgentError"
    this.status = status
  }
}

const requestWithTimeout = async (url: string, init: RequestInit, timeoutMs: number) => {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new LocalAgentError("Local agent timed out. Start the local agent and try again.")
    }
    throw new LocalAgentError("Local agent is offline. Start it from the local-agent folder and try again.")
  } finally {
    window.clearTimeout(timer)
  }
}

export const checkAgentHealth = async (): Promise<LocalAgentHealth> => {
  const response = await requestWithTimeout(
    `${LOCAL_AGENT_URL}/health`,
    {
      method: "GET",
      headers: LOCAL_AGENT_TOKEN ? { "x-agent-token": LOCAL_AGENT_TOKEN } : {}
    },
    1400
  )

  if (!response.ok) {
    throw new LocalAgentError("Local agent token mismatch. Update VITE_LOCAL_AGENT_TOKEN.")
  }

  return response.json()
}

export const openOnLocalAgent = async (action: LocalAction): Promise<void> => {
  let response: Response

  try {
    response = await requestWithTimeout(
      `${LOCAL_AGENT_URL}/open`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-agent-token": LOCAL_AGENT_TOKEN
        },
        body: JSON.stringify(action)
      },
      5000
    )
  } catch (error) {
    throw error
  }

  if (response.ok) return

  const messages: Record<number, string> = {
    401: "Local agent token mismatch. Update VITE_LOCAL_AGENT_TOKEN.",
    403: "This action is outside the local agent allowlist.",
    404: "The requested file was not found."
  }

  throw new LocalAgentError(messages[response.status] || "The local action failed. Please try again.", response.status)
}

export const searchLocalFiles = async (query: string): Promise<LocalFileMatch[]> => {
  const response = await requestWithTimeout(
    `${LOCAL_AGENT_URL}/files/search?q=${encodeURIComponent(query)}`,
    {
      method: "GET",
      headers: LOCAL_AGENT_TOKEN ? { "x-agent-token": LOCAL_AGENT_TOKEN } : {}
    },
    5000
  )

  if (!response.ok) {
    throw new LocalAgentError("Could not search local files. Check the local agent and try again.", response.status)
  }

  const data = await response.json()
  return Array.isArray(data.matches) ? data.matches : []
}

export interface LocalAuditEntry {
  timestamp: string
  kind: string
  target: string
  status: number
  error?: string
  origin?: string
}

export const fetchLocalAudit = async (limit = 25): Promise<LocalAuditEntry[]> => {
  const response = await requestWithTimeout(
    `${LOCAL_AGENT_URL}/audit?limit=${limit}`,
    {
      method:"GET",
      headers: LOCAL_AGENT_TOKEN ? { "x-agent-token": LOCAL_AGENT_TOKEN } : {}
    },
    3000
  )
  if(!response.ok) throw new LocalAgentError("Could not load local agent activity.")
  const data=await response.json()
  return Array.isArray(data.entries) ? data.entries : []
}

export interface ComputerTaskPlan {
 explanation: string
 destructive: boolean
 commands: {windows: string; macos: string; linux: string}
 cwd: string
}

export const executeOnLocalAgent = async (command: string, cwd = ""): Promise<{stdout: string; stderr: string; exitCode: number}> => {
 const response=await requestWithTimeout(
  `${LOCAL_AGENT_URL}/execute`,
  {
   method:"POST",
   headers:{
    "Content-Type":"application/json",
    "x-agent-token":LOCAL_AGENT_TOKEN
   },
   body:JSON.stringify({command,cwd,approved:true})
  },
  125000
 )
 const data=await response.json().catch(()=>({}))
 if(!response.ok) throw new LocalAgentError(data.error || "Computer task failed.",response.status)
 return {stdout:String(data.stdout||""),stderr:String(data.stderr||""),exitCode:Number(data.exitCode||0)}
}
