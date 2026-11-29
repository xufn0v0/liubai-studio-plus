import { useRef, useState } from "react"
import { createHistoryStack, type HistoryStack } from "@/lib/history"

export interface HistoryController {
  record: (label: string) => void
  undo: () => boolean
  redo: () => boolean
  canUndo: boolean
  canRedo: boolean
}

const MERGE_MS = 700
const LIMIT = 80

/** React bridge over the framework-agnostic history stack. */
export function useHistory<S>(capture: () => S, apply: (snapshot: S) => void): HistoryController {
  const captureRef = useRef(capture)
  const applyRef = useRef(apply)
  captureRef.current = capture
  applyRef.current = apply

  const stackRef = useRef<HistoryStack | null>(null)
  if (!stackRef.current) {
    stackRef.current = createHistoryStack<S>({
      capture: () => captureRef.current(),
      apply: (snapshot) => applyRef.current(snapshot),
      mergeMs: MERGE_MS,
      limit: LIMIT,
    })
  }
  const stack = stackRef.current

  const [version, setVersion] = useState(0)
  const bump = () => setVersion((value) => value + 1)

  function record(label: string) {
    if (stack.record(label)) bump()
  }

  function undo() {
    const changed = stack.undo()
    if (changed) bump()
    return changed
  }

  function redo() {
    const changed = stack.redo()
    if (changed) bump()
    return changed
  }

  // Reading version keeps canUndo / canRedo reactive after stack mutations.
  void version

  return {
    record,
    undo,
    redo,
    canUndo: stack.canUndo(),
    canRedo: stack.canRedo(),
  }
}
