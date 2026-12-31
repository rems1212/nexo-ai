import { useState } from "react"
import { openOnLocalAgent, type LocalAction } from "../services/localAgent"
import LocalFilePickerModal from "./LocalFilePickerModal"

type ActionStatus = "pending" | "opening" | "opened" | "cancelled" | "failed"

interface Props {
  action: LocalAction
  status?: ActionStatus
  onStatusChange?: (status: ActionStatus) => void
}

type StoredActionStates = Record<string, ActionStatus>

export default function LocalActionCard({ action, status = "pending", onStatusChange }: Props) {
  const actionId = `${action.kind}:${action.target}`
  const [currentStatus, setCurrentStatus] = useState<ActionStatus>(() => {
    try {
      return (JSON.parse(localStorage.getItem("nexo-local-action-states") || "{}") as StoredActionStates)[actionId] || status
    } catch {
      return status
    }
  })
  const [error, setError] = useState("")
  const [pickerOpen, setPickerOpen] = useState(false)
  const [alwaysAllow, setAlwaysAllow] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("nexo-local-allowlist") || "[]").includes(`${action.kind}:${action.target}`)
    } catch {
      return false
    }
  })

  const updateStatus = (nextStatus: ActionStatus) => {
    setCurrentStatus(nextStatus)
    try {
      const states = JSON.parse(localStorage.getItem("nexo-local-action-states") || "{}")
      localStorage.setItem("nexo-local-action-states", JSON.stringify({ ...states, [actionId]: nextStatus }))
    } catch {
      // Ignore storage failures; the card remains usable for this session.
    }
    onStatusChange?.(nextStatus)
  }

  const approve = async () => {
    updateStatus("opening")
    setError("")

    try {
      await openOnLocalAgent(action)
      updateStatus("opened")
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Local action failed.")
      updateStatus("failed")
    }
  }

  const toggleAlwaysAllow = () => {
    const key = `${action.kind}:${action.target}`
    const allowed: string[] = JSON.parse(localStorage.getItem("nexo-local-allowlist") || "[]")
    const next = alwaysAllow ? allowed.filter(item => item !== key) : [...new Set([...allowed, key])]
    localStorage.setItem("nexo-local-allowlist", JSON.stringify(next))
    setAlwaysAllow(!alwaysAllow)
  }

  if (currentStatus === "cancelled") {
    return <div className="local-action-card compact"><strong>Cancelled</strong></div>
  }

  if (currentStatus === "opened") {
    return <div className="local-action-card compact opened"><strong>Opened</strong><span>{action.label || action.target}</span></div>
  }

  return (
    <>
    <div className="local-action-card" role="alert">
      <div>
        <span>LOCAL ACTION REQUEST</span>
        <strong>{action.label || action.target}</strong>
        <p><b>Kind:</b> {action.kind} · This target is checked by the local agent allowlist. No command is run automatically.</p>
        {action.kind==="file" && <button type="button" className="local-candidate-picker" onClick={()=>setPickerOpen(true)}>Choose exact file</button>}
        {error && <p className="local-action-error">{error}</p>}
      </div>
      {currentStatus === "failed" ? (
        <div className="local-action-actions">
          <button type="button" onClick={() => updateStatus("cancelled")}>Cancel</button>
          <button type="button" onClick={approve}>Retry</button>
        </div>
      ) : (
        <>
          <label className="local-action-session">
            <input type="checkbox" checked={alwaysAllow} onChange={toggleAlwaysAllow} />
            Always allow this action
          </label>
          <div className="local-action-actions">
            <button type="button" onClick={() => updateStatus("cancelled")}>Cancel</button>
            <button type="button" disabled={currentStatus === "opening"} onClick={approve}>
              {currentStatus === "opening" ? "Opening..." : "Allow once"}
            </button>
          </div>
        </>
      )}
    </div>
    {pickerOpen && action.kind==="file" && (
     <LocalFilePickerModal initialQuery={action.target} onClose={()=>setPickerOpen(false)} onPick={match=>{
      setPickerOpen(false)
      openOnLocalAgent({kind:"file",target:match.relativePath,label:`Open ${match.name}`,confidence:"high"}).then(()=>updateStatus("opened")).catch(openError=>{
       setError(openError instanceof Error ? openError.message : "Local action failed.")
       updateStatus("failed")
      })
     }}/>
    )}
    </>
  )
}
