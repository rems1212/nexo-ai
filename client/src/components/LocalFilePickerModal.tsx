import { useEffect, useMemo, useState } from "react"
import { searchLocalFiles, type LocalFileMatch } from "../services/localAgent"

interface Props {
  initialQuery: string
  onPick: (match: LocalFileMatch) => void
  onClose: () => void
}

export default function LocalFilePickerModal({ initialQuery, onPick, onClose }: Props) {
  const [query, setQuery] = useState(initialQuery)
  const [extension, setExtension] = useState("all")
  const [matches, setMatches] = useState<LocalFileMatch[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError("")
      try {
        const results = await searchLocalFiles(query)
        if (active) setMatches(results)
      } catch (searchError) {
        if (active) setError(searchError instanceof Error ? searchError.message : "File search failed.")
      } finally {
        if (active) setLoading(false)
      }
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query])

  const filtered = useMemo(() => extension === "all"
    ? matches
    : matches.filter(match => match.ext.toLowerCase() === extension), [matches, extension])

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="local-file-picker" onMouseDown={event => event.stopPropagation()}>
        <div className="modal-head">
          <div><span>LOCAL FILES</span><h2>Choose the exact file</h2><p>Searches stay inside your configured local files root.</p></div>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        <div className="file-picker-controls">
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search file name or path" autoFocus />
          <select value={extension} onChange={event => setExtension(event.target.value)}>
            <option value="all">All types</option>
            {[...new Set(matches.map(match => match.ext).filter(Boolean))].sort().map(ext => (
              <option key={ext} value={ext}>{ext.toUpperCase()}</option>
            ))}
          </select>
        </div>
        {loading && <p className="file-picker-state">Searching...</p>}
        {error && <p className="file-picker-state error">{error}</p>}
        {!loading && !error && filtered.length === 0 && <p className="file-picker-state">No matching files found.</p>}
        <div className="file-picker-results">
          {filtered.map(match => (
            <button type="button" key={match.relativePath} onClick={() => onPick(match)}>
              <span><strong>{match.name}</strong><small>{match.relativePath}</small></span>
              <span>{match.ext.toUpperCase()} · {Math.max(1, Math.round(match.size / 1024))} KB</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
