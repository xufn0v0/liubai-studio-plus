import { describe, expect, it } from "vitest"
import { createHistoryStack } from "@/lib/history"

function setup<T>(limit = 80, mergeMs = 700) {
  let clock = 0
  let state = "" as T
  const applied: T[] = []
  const stack = createHistoryStack<T>({
    capture: () => state,
    apply: (snapshot) => {
      state = snapshot
      applied.push(snapshot)
    },
    now: () => clock,
    mergeMs,
    limit,
  })
  return {
    stack,
    // Real callers record BEFORE mutating state, so the snapshot is the
    // pre-change value.
    change: (next: T, label: string) => {
      stack.record(label)
      state = next
    },
    get: () => state,
    applied,
    advance: (ms: number) => {
      clock += ms
    },
  }
}

describe("history stack", () => {
  it("merges consecutive edits with the same label inside the merge window", () => {
    const h = setup<string>()
    h.change("a", "name")
    h.change("ab", "name")
    h.advance(699)
    h.change("abc", "name")
    h.advance(700)
    h.change("abcd", "name")

    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("abc")
    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("")
  })

  it("separates different labels even when they happen at the same time", () => {
    const h = setup<string>()
    h.change("a", "name")
    h.change("b", "color")
    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("a")
  })

  it("clears the redo stack after a new edit", () => {
    const h = setup<string>()
    h.change("a", "one")
    h.change("b", "two")
    h.advance(1000)

    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("a")
    expect(h.stack.canRedo()).toBe(true)
    expect(h.stack.redo()).toBe(true)
    expect(h.get()).toBe("b")
    expect(h.stack.undo()).toBe(true)
    h.advance(1000)
    h.change("c", "three")
    expect(h.stack.canRedo()).toBe(false)
    expect(h.stack.redo()).toBe(false)
  })

  it("undoes and redoes in order and reports empty stacks", () => {
    const h = setup<string>()
    expect(h.stack.undo()).toBe(false)
    expect(h.stack.canUndo()).toBe(false)
    h.change("a", "one")
    h.advance(1000)
    h.change("b", "two")

    expect(h.stack.undo()).toBe(true)
    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("")
    expect(h.stack.undo()).toBe(false)
    expect(h.stack.redo()).toBe(true)
    expect(h.stack.redo()).toBe(true)
    expect(h.stack.redo()).toBe(false)
    expect(h.get()).toBe("b")
  })

  it("drops the oldest snapshot when the limit is exceeded", () => {
    const h = setup<string>(3)
    h.change("0", "0")
    for (let i = 1; i < 5; i++) {
      h.advance(1000)
      h.change(String(i), String(i))
    }
    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("3")
    expect(h.stack.undo()).toBe(true)
    expect(h.stack.undo()).toBe(true)
    expect(h.get()).toBe("1")
    expect(h.stack.undo()).toBe(false)
  })
})
