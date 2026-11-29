export interface HistoryStackOptions<S> {
  capture: () => S
  apply: (snapshot: S) => void
  /** Injectable clock, mainly for deterministic tests. */
  now?: () => number
  /** Consecutive edits with the same label inside this window merge into one step. */
  mergeMs?: number
  /** Maximum number of snapshots kept on either side of the cursor. */
  limit?: number
}

export interface HistoryStack {
  /** Returns true when a new snapshot was actually pushed. */
  record: (label: string) => boolean
  undo: () => boolean
  redo: () => boolean
  canUndo: () => boolean
  canRedo: () => boolean
}

/**
 * Framework-agnostic undo / redo stack. Consecutive edits to the same field
 * (typing, slider dragging) collapse into one history point so undo lands on
 * the state before the whole gesture.
 */
export function createHistoryStack<S>(options: HistoryStackOptions<S>): HistoryStack {
  const now = options.now ?? Date.now
  const mergeMs = options.mergeMs ?? 700
  const limit = options.limit ?? 80

  let past: S[] = []
  let future: S[] = []
  let last: { label: string; at: number } | null = null

  const push = (stack: S[], snapshot: S) => {
    stack.push(snapshot)
    if (stack.length > limit) stack.shift()
  }

  return {
    record(label) {
      const at = now()
      if (last && last.label === label && at - last.at < mergeMs) {
        last.at = at
        return false
      }
      last = { label, at }
      push(past, options.capture())
      future = []
      return true
    },
    undo() {
      const previous = past.pop()
      if (previous === undefined) return false
      push(future, options.capture())
      last = null
      options.apply(previous)
      return true
    },
    redo() {
      const next = future.pop()
      if (next === undefined) return false
      push(past, options.capture())
      last = null
      options.apply(next)
      return true
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  }
}
