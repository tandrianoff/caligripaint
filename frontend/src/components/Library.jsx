import { useEffect, useRef, useState } from 'react'
import { DECKLE_CSS } from '../engine/paper.js'

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function Scroll({ scroll, current, onOpen, onDelete }) {
  const [asking, setAsking] = useState(false)
  return (
    <li className={current ? 'current' : ''}>
      <button className="open" onClick={onOpen} aria-label={`Open ${scroll.title}`}>
        <span className="thumb">
          {scroll.thumb && <img src={scroll.thumb} alt="" style={{ clipPath: DECKLE_CSS }} />}
        </span>
        <span className="name">{scroll.title}</span>
        <span className="when">{current ? 'On the desk now' : day.format(new Date(scroll.updated_at))}</span>
      </button>
      {asking ? (
        <div className="confirm">
          <span>Delete for good?</span>
          <button className="btn danger" onClick={onDelete}>Delete</button>
          <button className="btn" autoFocus onClick={() => setAsking(false)}>Keep</button>
        </div>
      ) : (
        <button className="btn quiet" onClick={() => setAsking(true)} aria-label={`Delete ${scroll.title}`}>Delete</button>
      )}
    </li>
  )
}

export default function Library({ open, scrolls, error, currentId, onClose, onOpen, onDelete, onRetry }) {
  const ref = useRef(null)
  useEffect(() => {
    if (open && !ref.current.open) ref.current.showModal()
    if (!open && ref.current.open) ref.current.close()
  }, [open])

  return (
    <dialog ref={ref} className="library" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label="Saved scrolls">
      <div className="inner">
        <header>
          <h2>Saved scrolls</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </header>
        {error ? (
          <p className="empty">{error} <button className="btn" onClick={onRetry}>Try again</button></p>
        ) : !scrolls ? (
          <p className="empty">Fetching your scrolls…</p>
        ) : !scrolls.length ? (
          <p className="empty">Nothing here yet. Write something on the parchment, then press Save.</p>
        ) : (
          <ul>
            {scrolls.map((s) => (
              <Scroll key={s.id} scroll={s} current={s.id === currentId} onOpen={() => onOpen(s.id)} onDelete={() => onDelete(s.id)} />
            ))}
          </ul>
        )}
      </div>
    </dialog>
  )
}
