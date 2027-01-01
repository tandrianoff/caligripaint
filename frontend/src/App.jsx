import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import Library from './components/Library.jsx'
import { BrushSample, Logo } from './components/Painted.jsx'
import Parchment from './components/Parchment.jsx'
import { brushOf, BRUSHES, GUIDES, inkOf, INKS, PAPERS } from './engine/materials.js'
import { clamp } from './engine/noise.js'

const Icon = ({ d }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
const UNDO = 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'
const REDO = 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'
const PLAY = 'M7 4.5v15l12-7.5z'
const STOP = 'M6 6h12v12H6z'

const initialSettings = Object.fromEntries(BRUSHES.map((b) => [b.id, { size: b.size, angle: b.angle ?? 0 }]))
const hasAngle = (b) => b.angle !== undefined

function Slider({ label, value, unit = '', ...rest }) {
  const { min, max } = rest
  return (
    <label className="slider">
      <span>{label}<output>{value}{unit}</output></span>
      <input type="range" value={value} style={{ '--fill': `${((value - min) / (max - min)) * 100}%` }} {...rest} />
    </label>
  )
}

function Choice({ label, value, options, onChange }) {
  return (
    <label className="choice">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  )
}

export default function App() {
  const studio = useRef(null)
  const [brush, setBrush] = useState('broad')
  const [settings, setSettings] = useState(initialSettings)
  const [ink, setInk] = useState('gall')
  const [steady, setSteady] = useState(40)
  const [paper, setPaper] = useState('vellum')
  const [guide, setGuide] = useState('none')
  const [title, setTitle] = useState('')
  const [id, setId] = useState(null)
  const [hist, setHist] = useState({ count: 0, canUndo: false, canRedo: false })
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [replaying, setReplaying] = useState(false)
  const [library, setLibrary] = useState(false)
  const [scrolls, setScrolls] = useState(null)
  const [listError, setListError] = useState('')
  const [note, setNote] = useState(null)
  const [pending, setPending] = useState(null) // what to do once unsaved work is dealt with
  const asking = useRef(null)
  const revision = useRef(0)
  const quiet = useRef(false) // true while the app itself, not the writer, changes the sheet

  const { size, angle } = settings[brush]
  const tool = useMemo(() => ({ brush, ink, size, angle, steady: steady / 100 }), [brush, ink, size, angle, steady])

  const touch = useCallback(() => {
    if (quiet.current) return
    revision.current++
    setDirty(true)
  }, [])
  const onChange = useCallback((h) => { setHist(h); touch() }, [touch])

  const tell = useCallback((text, bad) => setNote({ text, bad, key: Date.now() }), [])
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), note.bad ? 7000 : 2600)
    return () => clearTimeout(t)
  }, [note])

  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [dirty])

  const adjust = (patch) => setSettings((all) => ({ ...all, [brush]: { ...all[brush], ...patch } }))

  const save = async () => {
    if (saving) return false
    setSaving(true)
    const at = revision.current
    try {
      const body = { title, paper, guide, strokes: studio.current.strokes, thumb: studio.current.thumb(paper) }
      let saved
      try {
        saved = await api.save(id, body)
      } catch (e) {
        if (!id || e.status !== 404) throw e
        saved = await api.save(null, body) // deleted elsewhere: keep the work as a new scroll
      }
      setId(saved.id)
      if (revision.current === at) {
        setTitle(saved.title)
        setDirty(false)
      }
      tell('Saved')
      return true
    } catch (e) {
      tell(`Not saved. ${e.message}`, true)
      return false
    } finally {
      setSaving(false)
    }
  }

  const putOnDesk = (scroll) => {
    quiet.current = true
    studio.current.load(scroll.strokes)
    quiet.current = false
    revision.current++
    setId(scroll.id)
    setTitle(scroll.title)
    setPaper(scroll.paper)
    setGuide(scroll.guide)
    setDirty(false)
  }
  const blank = () => putOnDesk({ id: null, title: '', paper, guide, strokes: [] })

  const openScroll = async (sid) => {
    try {
      putOnDesk(await api.get(sid))
      setLibrary(false)
    } catch (e) {
      tell(e.message, true)
      refresh()
    }
  }

  const guarded = (action) => {
    if (dirty) setPending(() => action)
    else action()
  }
  useEffect(() => {
    if (pending) asking.current.showModal()
    else if (asking.current.open) asking.current.close()
  }, [pending])
  const settle = async (keep) => {
    const action = pending
    if (keep && !(await save())) return setPending(null)
    setPending(null)
    action()
  }

  const refresh = async () => {
    setListError('')
    try {
      setScrolls(await api.list())
    } catch (e) {
      setListError(e.message)
    }
  }
  const showLibrary = () => { setLibrary(true); refresh() }

  const removeScroll = async (sid) => {
    try {
      await api.remove(sid)
      if (sid === id) { // still on the desk, but no longer saved anywhere
        setId(null)
        if (hist.count) touch()
      }
      tell('Deleted')
    } catch (e) {
      tell(e.message, true)
    }
    refresh()
  }

  const exportPicture = async () => {
    const url = URL.createObjectURL(await studio.current.picture(paper))
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.trim().replace(/[^\p{L}\p{N} _-]/gu, '') || 'Untitled'}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const keys = useRef()
  keys.current = (e) => {
    if (document.querySelector('dialog[open]')) return
    const k = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) {
      if (k === 's') { e.preventDefault(); save(); return }
      if (e.target.matches('input[type=text]')) return
      if (k === 'z') { e.preventDefault(); e.shiftKey ? studio.current.redo() : studio.current.undo() }
      if (k === 'y') { e.preventDefault(); studio.current.redo() }
      return
    }
    if (e.altKey || e.target.matches('input[type=text], select')) return
    const b = brushOf(brush), by = Math.max(1, Math.round(size * 0.1))
    if (k === '[') adjust({ size: clamp(size - by, b.min, b.max) })
    else if (k === ']') adjust({ size: clamp(size + by, b.min, b.max) })
    else if (k === ',' && hasAngle(b)) adjust({ angle: clamp(angle - 5, 0, 90) })
    else if (k === '.' && hasAngle(b)) adjust({ angle: clamp(angle + 5, 0, 90) })
    else if (BRUSHES[+k - 1]) setBrush(BRUSHES[+k - 1].id)
  }
  useEffect(() => {
    const f = (e) => keys.current(e)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])

  const b = brushOf(brush)
  const empty = hist.count === 0

  return (
    <div className="desk">
      <header className="top">
        <h1 aria-label="Caligripaint"><Logo /></h1>
        <input
          type="text" className="title" value={title} maxLength={120} placeholder="Name this scroll" aria-label="Scroll name"
          onChange={(e) => { setTitle(e.target.value); touch() }}
        />
        <div className="group">
          <button className="btn icon-only" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!hist.canUndo} onClick={() => studio.current.undo()}><Icon d={UNDO} /></button>
          <button className="btn icon-only" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!hist.canRedo} onClick={() => studio.current.redo()}><Icon d={REDO} /></button>
          <button className="btn" title="Watch it being written again" disabled={empty} onClick={() => (replaying ? studio.current.stopReplay() : studio.current.replay())}>
            <Icon d={replaying ? STOP : PLAY} />{replaying ? 'Stop' : 'Replay'}
          </button>
        </div>
        <div className="group">
          <button className="btn" onClick={() => guarded(blank)}>New</button>
          <button className="btn" onClick={showLibrary}>Open</button>
          <button className="btn" disabled={empty} onClick={exportPicture}>Export</button>
          <button className="btn primary" disabled={saving || (!dirty && id !== null) || (empty && !id)} onClick={save} title="Save (Ctrl+S)">
            {saving ? 'Saving…' : !dirty && id ? 'Saved' : 'Save'}
          </button>
        </div>
      </header>

      <nav className="brushes" aria-label="Brushes">
        {BRUSHES.map((x, i) => (
          <button key={x.id} aria-pressed={x.id === brush} onClick={() => setBrush(x.id)} title={`${x.hint} (${i + 1})`} className={ink === 'shell' ? 'pale' : ''}>
            <BrushSample brush={x.id} ink={ink} angle={settings[x.id].angle} />
            <span>{x.name}</span>
          </button>
        ))}
      </nav>

      <main>
        <Parchment studioRef={studio} tool={tool} paper={paper} guide={guide} onChange={onChange} onReplay={setReplaying} />
      </main>

      <footer className="shelf">
        <div className="inks" role="group" aria-label="Ink">
          {INKS.map((x) => (
            <button
              key={x.id} aria-pressed={x.id === ink} aria-label={x.name} title={x.name} onClick={() => setInk(x.id)}
              className={x.metal ? 'metal' : ''} style={{ '--thin': `rgb(${x.thin})`, '--deep': `rgb(${x.deep})` }}
            />
          ))}
          <span className="ink-name">{inkOf(ink).name}</span>
        </div>
        <Slider label="Size" min={b.min} max={b.max} value={size} onChange={(e) => adjust({ size: +e.target.value })} />
        <Slider label="Nib angle" unit="°" min={0} max={90} value={angle} disabled={!hasAngle(b)} onChange={(e) => adjust({ angle: +e.target.value })} />
        <Slider label="Steady hand" unit="%" min={0} max={100} value={steady} onChange={(e) => setSteady(+e.target.value)} />
        <Choice label="Parchment" value={paper} options={PAPERS} onChange={(v) => { setPaper(v); touch() }} />
        <Choice label="Guide lines" value={guide} options={GUIDES} onChange={(v) => { setGuide(v); touch() }} />
      </footer>

      <Library
        open={library} scrolls={scrolls} error={listError} currentId={id}
        onClose={() => setLibrary(false)} onRetry={refresh} onDelete={removeScroll}
        onOpen={(sid) => (sid === id && !dirty ? setLibrary(false) : guarded(() => openScroll(sid)))}
      />

      <dialog ref={asking} className="ask" onClose={() => setPending(null)} aria-labelledby="ask-title">
        <h2 id="ask-title">Save this scroll first?</h2>
        <p>It has changes that have not been saved.</p>
        <div>
          <button className="btn primary" onClick={() => settle(true)}>Save</button>
          <button className="btn danger" onClick={() => settle(false)}>Discard changes</button>
          <button className="btn" onClick={() => setPending(null)}>Keep writing</button>
        </div>
      </dialog>

      <div className="notes" role="status">{note && <p key={note.key} className={note.bad ? 'bad' : ''}>{note.text}</p>}</div>
    </div>
  )
}
