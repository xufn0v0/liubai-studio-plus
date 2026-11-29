import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  exportName,
  mediaRecorderSupported,
  supportedVideoType,
  videoEngine,
  videoSupported,
  webCodecsSupported,
} from "@/lib/exporter"

function stubCanvas(hasCaptureStream: boolean) {
  vi.stubGlobal("document", {
    createElement: () =>
      hasCaptureStream ? { captureStream: () => ({ getTracks: () => [] }) } : {},
  })
}

describe("export helpers", () => {
  beforeEach(() => stubCanvas(false))
  afterEach(() => vi.unstubAllGlobals())

  it("sanitizes file names for every platform", () => {
    expect(exportName('  A/B:C*?"<>|  \n ', ".png")).toBe("A B C.png")
    expect(exportName("CON", ".zip")).toBe("_CON.zip")
    expect(exportName("   ", ".png")).toBe("留白.png")
    expect(exportName(`${"a".repeat(80)}...`, ".mp4")).toBe(`${"a".repeat(60)}.mp4`)
  })

  it("detects MediaRecorder only when canvas capture is available", () => {
    expect(mediaRecorderSupported()).toBe(false)
    stubCanvas(true)
    vi.stubGlobal("MediaRecorder", class {})
    expect(mediaRecorderSupported()).toBe(true)
    expect(videoEngine()).toBe("mediarecorder")
    expect(videoSupported()).toBe(true)
  })

  it("prefers WebCodecs over MediaRecorder", () => {
    stubCanvas(true)
    vi.stubGlobal("MediaRecorder", class {})
    vi.stubGlobal("VideoEncoder", class {})
    vi.stubGlobal("VideoFrame", class {})
    vi.stubGlobal("EncodedVideoChunk", class {})

    expect(webCodecsSupported()).toBe(true)
    expect(videoEngine()).toBe("webcodecs")
  })

  it("returns no engine when neither encoder exists", () => {
    expect(webCodecsSupported()).toBe(false)
    expect(mediaRecorderSupported()).toBe(false)
    expect(videoEngine()).toBeNull()
    expect(videoSupported()).toBe(false)
  })

  it("picks the first supported video MIME type", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: (type: string) => type === "video/webm",
    })
    expect(supportedVideoType()).toBe("video/webm")
  })
})
