import { describe, expect, it } from "vitest"

import { LIGHT_COLORS } from "@/lib/constants"
import { loadProject, projectJson } from "@/lib/project"
import type { ExportSettings, Template } from "@/lib/types"

const settings: ExportSettings = {
  pngWidth: 1088,
  videoDuration: 6,
  videoFps: 30,
  videoQuality: 1.7,
  batchFormat: "both",
}

const importedTemplate: Template = {
  key: "tpl-1",
  name: "template",
  html: "<html></html>",
  count: 1,
  motion: false,
  params: [],
  slots: [],
  imported: true,
  group: "Literature",
  declaredGroup: "note",
  sourceFile: "day-01",
  sourceFolder: "2026-11",
  mock: { theme: { name: "demo" } },
}

function source() {
  return {
    templateKey: "tpl-1",
    params: { titleSize: 42, enable3d: true },
    colors: LIGHT_COLORS,
    meta: {
      name: "主题",
      description: "描述",
      author: "作者",
      sharer: "分享者",
      urlText: "example.com",
    },
    tone: "dark" as const,
    shots: [
      {
        id: "shot-1",
        data: "data:image/png;base64,AAAA",
        width: 640,
        height: 960,
        label: "首页",
        caption: "图注",
        page: "photo",
        pageSet: true,
      },
    ],
    exportSettings: settings,
    importedTemplates: [importedTemplate],
  }
}

describe("project JSON", () => {
  it("round-trips templates, source metadata and export settings", () => {
    const json = projectJson(source())
    const loaded = loadProject(JSON.parse(JSON.stringify(json)), () => "new-id")

    expect(loaded.templateKey).toBe("tpl-1")
    expect(loaded.params).toEqual({ titleSize: 42, enable3d: true })
    expect(loaded.colors).toEqual(LIGHT_COLORS)
    expect(loaded.tone).toBe("dark")
    expect(loaded.meta.name).toBe("主题")
    expect(loaded.exportSettings).toEqual(settings)
    expect(loaded.importedTemplates?.[0]).toEqual({
      key: "tpl-1",
      html: "<html></html>",
      group: "Literature",
      sourceFile: "day-01",
      sourceFolder: "2026-11",
      mock: { theme: { name: "demo" } },
    })
    expect(loaded.shots[0]).toMatchObject({
      id: "new-id",
      data: "data:image/png;base64,AAAA",
      label: "首页",
      caption: "图注",
      pageSet: true,
    })
  })

  it("clamps or falls back invalid export settings", () => {
    const loaded = loadProject(
      {
        app: "liubai-screenshot-studio",
        params: {},
        colors: {},
        shots: [],
        exportSettings: {
          pngWidth: 9999,
          videoDuration: 0,
          videoFps: 1000,
          videoQuality: Number.NaN,
          batchFormat: "unknown",
        },
      },
      () => "id",
    )
    expect(loaded.exportSettings).toEqual({
      pngWidth: 3840,
      videoDuration: 1,
      videoFps: 30,
      videoQuality: 1.5,
      batchFormat: "images",
    })
  })

  it("migrates legacy payload projects", () => {
    const loaded = loadProject(
      {
        app: "other-tool",
        template: "legacy",
        payload: {
          theme: {
            name: "旧主题",
            colors: { background: "#fff", foreground: "#000", primary: "#123456" },
          },
          screens: [
            { image: "data:image/png;base64,BBBB", width: 320, height: 480, label: "封面" },
          ],
        },
      },
      () => "legacy-shot",
    )
    expect(loaded.templateKey).toBe("legacy")
    expect(loaded.meta.name).toBe("旧主题")
    expect(loaded.colors).toMatchObject({
      backgroundColor: "#fff",
      foregroundColor: "#000",
      primaryColor: "#123456",
    })
    expect(loaded.shots[0]).toMatchObject({ id: "legacy-shot", label: "封面" })
  })

  it("rejects files that are not from this tool", () => {
    expect(() => loadProject({ app: "unknown", params: {}, shots: [] }, () => "id")).toThrow()
  })

  it("round-trips export settings at the panel slider boundaries", () => {
    const maxSettings: ExportSettings = {
      pngWidth: 3840,
      videoDuration: 10,
      videoFps: 30,
      videoQuality: 1.7,
      batchFormat: "both",
    }
    const json = projectJson({ ...source(), exportSettings: maxSettings })
    expect(loadProject(json, () => "id").exportSettings).toEqual(maxSettings)
  })

  it("sanitizes malformed params, colors, shots and meta", () => {
    const loaded = loadProject(
      {
        app: "liubai-screenshot-studio",
        template: { unexpected: true },
        templateHtml: 123,
        templateData: ["not", "an", "object"],
        params: { ok: "kept", count: 7, enabled: false, bad: { nested: 1 }, alsoBad: null },
        colors: { primaryColor: "#123456", backgroundColor: 42, foregroundColor: "#abcdef" },
        themeName: { unexpected: true },
        shots: [
          null,
          "not-a-shot",
          { data: "data:image/png;base64,CCCC", width: "640", height: 960, page: 42 },
        ],
        exportSettings: [],
      },
      () => "id",
    )
    expect(loaded.templateKey).toBeNull()
    expect(loaded.templateHtml).toBeUndefined()
    expect(loaded.templateData).toBeUndefined()
    expect(loaded.params).toEqual({ ok: "kept", count: 7, enabled: false })
    expect(loaded.colors).toEqual({ primaryColor: "#123456", foregroundColor: "#abcdef" })
    expect(loaded.meta.name).toBe("")
    expect(loaded.shots).toHaveLength(1)
    expect(loaded.shots[0]).toMatchObject({ id: "id", data: "data:image/png;base64,CCCC", width: 0, height: 960, page: "photo" })
    expect(loaded.exportSettings).toBeUndefined()
  })
})
