/// <reference types="vite/client" />

interface Window {
  nextjson?: {
    openFile: () => Promise<{ name: string; content: string } | null>
    saveFile: (content: string, name?: string, format?: 'json' | 'yaml' | 'xml') => Promise<boolean>
    saveImage: (bytes: Uint8Array, name: string, format: 'jpeg' | 'png' | 'webp') => Promise<boolean>
    copy: (text: string) => void
    startScrollshot: () => Promise<boolean>
    scrollshotSources: () => Promise<{ permission: string; sources: RecordingSource[] }>
    stopScrollshot: () => Promise<boolean>
    showScrollshotOutline: (sourceId: string, area: RecordingArea) => Promise<boolean>
    hideScrollshotOutline: () => Promise<boolean>
    captureScrollshot: (sourceId: string, area: RecordingArea) => Promise<Uint8Array>
    copyScrollshot: (bytes: Uint8Array) => Promise<{ width: number; height: number }>
    markScrollshotAccepted: (count: number) => void
    onScrollshotShortcut: (callback: () => void) => () => void
    updateScrollshotControls: (capturing: boolean, count: number, busy: boolean) => void
    onScrollshotControlAction: (callback: (action: 'start' | 'capture' | 'finish' | 'close') => void) => () => void
    recordingSources: () => Promise<{ permission: string; sources: RecordingSource[] }>
    recordingShortcutStatus: () => Promise<boolean>
    onRecordingShortcut: (callback: () => void) => () => void
    selectRecordingArea: (sourceId: string, initialArea?: RecordingArea) => Promise<{ sourceId: string; rect: RecordingArea } | null>
    showRecordingOutline: (sourceId: string, area: RecordingArea) => Promise<boolean>
    hideRecordingOutline: () => Promise<boolean>
    updateRecordingControls: (mode: 'idle' | 'starting' | 'recording' | 'paused' | 'saving', seconds: number) => void
    onRecordingControlAction: (callback: (action: 'start' | 'pause' | 'resume' | 'stop' | 'hide') => void) => () => void
    openScreenPermission: () => Promise<void>
    requestMicrophoneAccess: () => Promise<boolean>
    beginRecording: (sourceId: string) => Promise<{ name: string; maxDurationMs: number; maxBytes: number }>
    appendRecording: (bytes: Uint8Array) => Promise<number>
    finishRecording: () => Promise<RecordingSaved>
    abortRecording: () => Promise<void>
    revealRecording: () => Promise<void>
    recordingPreview: () => Promise<string>
    exportRecordingMp4: (selection: { start: number; end: number; duration: number }) => Promise<RecordingSaved | null>
    cancelRecordingExport: () => Promise<boolean>
    revealRecordingExport: () => Promise<void>
    onRecordingExportProgress: (callback: (progress: number) => void) => () => void
    localIpAddresses: () => Promise<import('./ipInfo').LocalAddress[]>
    lookupIp: (ip?: string) => Promise<import('./ipInfo').IpLookupResult>
    replayRequest: (request: import('./httpTools').ReplayRequest) => Promise<import('./httpTools').ReplayResponse>
    repeatRequests: (options: import('./repeatRequest').RepeatOptions) => Promise<import('./repeatRequest').RepeatReport>
    cancelRepeatRequests: () => Promise<boolean>
    onRepeatProgress: (callback: (progress: import('./repeatRequest').RepeatProgress) => void) => () => void
    loadHttpVariables: () => Promise<{ name: string; value: string }[]>
    saveHttpVariables: (variables: { name: string; value: string }[]) => Promise<boolean>
    transferState: () => Promise<TransferState>
    startTransfer: () => Promise<TransferState>
    stopTransfer: () => Promise<TransferState>
    addTransferImage: (bytes: Uint8Array, name: string) => Promise<string>
    readTransferImage: (id: string) => Promise<{ bytes: Uint8Array; type: string } | null>
    revealTransferImage: (id: string) => Promise<void>
    copyTransferImage: (id: string) => Promise<{ width: number; height: number }>
    readTransferEditSource: (id: string) => Promise<Uint8Array>
    copyAnnotatedImage: (bytes: Uint8Array) => Promise<{ width: number; height: number }>
    onTransferUpdate: (callback: (state: TransferState) => void) => () => void
    onOpenShortcut: (callback: () => void) => () => void
    consumePendingTool: () => Promise<'screenrecord' | 'scrollshot' | 'transfer' | null>
    onOpenTool: (callback: (tool: 'screenrecord' | 'scrollshot' | 'transfer') => void) => () => void
    trayInitialTool: () => Promise<'screenrecord' | 'scrollshot' | 'transfer' | null>
    onTraySelectTool: (callback: (tool: 'screenrecord' | 'scrollshot' | 'transfer') => void) => () => void
    hideTrayPanel: () => void
    openMainTool: (tool: 'screenrecord' | 'scrollshot' | 'transfer') => void
  }
}

interface TransferFile { id: string; name: string; type: string; size: number; direction: 'incoming' | 'outgoing'; createdAt: number }
interface TransferState { active: boolean; port: number; token: string; addresses: string[]; files: TransferFile[] }
interface RecordingSource { id: string; name: string; kind: 'screen' | 'window'; displayId: string; thumbnail: string }
interface RecordingSaved { name: string; path: string; bytes: number }
interface RecordingArea { x: number; y: number; width: number; height: number }
