import { tr } from "@/i18n"
import { COLOR_LABELS } from "./constants"
import type { ColorKey, Colors } from "./constants"
import type {
  ExportSettings,
  ImportedTemplateRecord,
  ParamValues,
  ProjectFile,
  Shot,
  Template,
  ThemeMeta,
  Tone,
} from "./types"

export function projectJson(data: {
  templateKey: string | null
  templateHtml?: string
  templateData?: Record<string, unknown>
  importedTemplates?: Template[]
  params: ParamValues
  colors: Colors
  meta: ThemeMeta
  tone: Tone
  shots: Shot[]
  exportSettings?: ExportSettings
}): ProjectFile {
  return {
    app: "liubai-screenshot-studio",
    version: 1,
    savedAt: new Date().toISOString(),
    template: data.templateKey,
    templateHtml: data.templateHtml,
    templateData: data.templateData,
    importedTemplates: data.importedTemplates?.length
      ? data.importedTemplates
          .filter((item) => item.imported)
          .map((item) => ({
            key: item.key,
            html: item.html,
            group: item.group,
            sourceFile: item.sourceFile,
            sourceFolder: item.sourceFolder,
            mock: item.mock,
          }))
      : undefined,
    params: data.params,
    colors: data.colors,
    themeName: data.meta.name,
    themeDesc: data.meta.description,
    themeAuthor: data.meta.author,
    urlText: data.meta.urlText,
    sharer: data.meta.sharer,
    tone: data.tone,
    exportSettings: data.exportSettings,
    shots: data.shots.map((shot) => ({
      data: shot.data,
      width: shot.width,
      height: shot.height,
      label: shot.label,
      caption: shot.caption || "",
      page: shot.page,
      pageSet: shot.pageSet,
    })),
  }
}

export interface LoadedProject {
  templateKey: string | null
  templateHtml?: string
  templateData?: Record<string, unknown>
  importedTemplates?: ImportedTemplateRecord[]
  params: ParamValues
  colors: Colors
  meta: ThemeMeta
  tone: Tone
  shots: Shot[]
  exportSettings?: ExportSettings
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function paramValue(value: unknown): string | number | boolean | undefined {
  if (typeof value === "string" || typeof value === "boolean") return value
  if (typeof value === "number" && Number.isFinite(value)) return value
  return undefined
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

export function loadProject(value: unknown, nextId: () => string): LoadedProject {
  let raw = value as Partial<ProjectFile> & {
    payload?: {
      theme?: { name?: string; colors?: { background?: string; foreground?: string; primary?: string } }
      screens?: Array<{ image: string; width: number; height: number; label: string }>
    }
    template?: string
  }

  if (!plainObject(raw)) {
    throw new Error(tr("不是本工具的项目文件"))
  }

  if (!raw || raw.app !== "liubai-screenshot-studio") {
    if (raw?.payload) {
      const legacyColors = plainObject(raw.payload.theme?.colors) ? raw.payload.theme?.colors : {}
      raw = {
        app: "liubai-screenshot-studio",
        template: typeof raw.template === "string" ? raw.template : undefined,
        params: {},
        colors: {
          backgroundColor: stringValue(legacyColors?.background),
          foregroundColor: stringValue(legacyColors?.foreground),
          primaryColor: stringValue(legacyColors?.primary),
        } as Colors,
        themeName: stringValue(raw.payload.theme?.name),
        themeDesc: "",
        themeAuthor: "",
        urlText: "",
        sharer: "",
        tone: "light",
        shots: (Array.isArray(raw.payload.screens) ? raw.payload.screens : [])
          .filter((screen) => plainObject(screen) && typeof screen.image === "string")
          .map((screen) => ({
            data: screen.image,
            width: typeof screen.width === "number" && Number.isFinite(screen.width) ? screen.width : 0,
            height: typeof screen.height === "number" && Number.isFinite(screen.height) ? screen.height : 0,
            label: stringValue(screen.label),
          })),
      }
    } else {
      throw new Error(tr("不是本工具的项目文件"))
    }
  }

  const colors = { ...(plainObject(raw.colors) ? raw.colors : {}) } as Colors
  ;(Object.keys(COLOR_LABELS) as ColorKey[]).forEach((key) => {
    const value = colors[key]
    if (typeof value !== "string") delete colors[key]
  })

  const params: ParamValues = plainObject(raw.params)
    ? Object.fromEntries(
        Object.entries(raw.params).flatMap(([key, value]) => {
          const checked = paramValue(value)
          return checked === undefined ? [] : [[key, checked] as const]
        }),
      )
    : {}

  const importedTemplates = Array.isArray(raw.importedTemplates)
    ? raw.importedTemplates.flatMap((item): ImportedTemplateRecord[] => {
        if (!plainObject(item) || typeof item.html !== "string") return []
        return [{
          key: typeof item.key === "string" ? item.key : "",
          html: item.html,
          group: typeof item.group === "string" && item.group.trim() ? item.group.trim() : undefined,
          sourceFile: typeof item.sourceFile === "string" && item.sourceFile.trim() ? item.sourceFile.trim() : undefined,
          sourceFolder: typeof item.sourceFolder === "string" && item.sourceFolder.trim() ? item.sourceFolder.trim() : undefined,
          mock:
            item.mock && typeof item.mock === "object" && !Array.isArray(item.mock)
              ? (item.mock as Record<string, unknown>)
              : undefined,
        }]
      })
    : undefined

  const exportSettings: ExportSettings | undefined = (() => {
    const value = raw.exportSettings
    if (!plainObject(value)) return undefined
    const num = (input: unknown, fallback: number, min: number, max: number) =>
      typeof input === "number" && Number.isFinite(input) ? Math.min(max, Math.max(min, input)) : fallback
    const format = value.batchFormat
    return {
      // Keep the accepted range identical to the export panel sliders so a
      // saved project never comes back with a value the UI cannot display.
      pngWidth: num(value.pngWidth, 1280, 640, 3840),
      videoDuration: num(value.videoDuration, 4, 1, 10),
      videoFps: num(value.videoFps, 24, 12, 30),
      videoQuality: num(value.videoQuality, 1.5, 1, 1.7),
      batchFormat: format === "images" || format === "videos" || format === "both" ? format : "images",
    }
  })()

  return {
    templateKey: stringValue(raw.template) || null,
    templateHtml: stringValue(raw.templateHtml) || undefined,
    templateData: plainObject(raw.templateData) ? raw.templateData : undefined,
    importedTemplates,
    params,
    colors,
    tone: raw.tone === "dark" ? "dark" : "light",
    exportSettings,
    meta: {
      name: stringValue(raw.themeName),
      description: stringValue(raw.themeDesc),
      author: stringValue(raw.themeAuthor),
      urlText: stringValue(raw.urlText),
      sharer: stringValue(raw.sharer),
    },
    shots: (Array.isArray(raw.shots) ? (raw.shots as unknown[]) : [])
      .filter((shot): shot is Record<string, unknown> => plainObject(shot) && typeof shot.data === "string")
      .map((shot) => ({
        id: nextId(),
        data: shot.data as string,
        width: typeof shot.width === "number" && Number.isFinite(shot.width) ? shot.width : 0,
        height: typeof shot.height === "number" && Number.isFinite(shot.height) ? shot.height : 0,
        label: stringValue(shot.label, tr("截图")),
        caption: stringValue(shot.caption),
        page: stringValue(shot.page, "photo"),
        pageSet: typeof shot.pageSet === "boolean" ? shot.pageSet : false,
        darkMode: typeof shot.darkMode === "boolean" ? shot.darkMode : undefined,
      })) as Shot[],
  }
}
