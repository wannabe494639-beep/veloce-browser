import { type CSSProperties, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useApplicationUpdates } from "./updates";
import {
  ArrowLeft, ArrowRight, AudioLines, Bookmark, Check,
  Compass, Download, ExternalLink, Globe2, Home, LockKeyhole,
  MoreHorizontal, Pause, Plus, RefreshCw, Search, Settings2, Share2, ShieldCheck,
  Sparkles, X, ZoomIn, ZoomOut,
} from "lucide-react";

type Tab = { id: string; url: string; title: string; pinned: boolean; sleeping: boolean; suspended?: boolean; zoom: number };
type Snapshot = { tabs: Tab[]; activeId: string | null };
type QuickShortcut = { id: string; label: string; url: string };
type BookmarkEntry = { id: string; title: string; url: string };
type Panel = "more" | "settings" | "bookmarks" | "downloads" | null;
type SettingsData = {
  searchEngine: string;
  addressBarPosition: "top" | "bottom";
  trackingProtection: boolean;
  sleepAfterMinutes: number;
  gamingMode: boolean;
  autoCheckUpdates: boolean;
  reduceMotion: boolean;
  performanceProfile: "balanced" | "memory_saver" | "smooth_video" | "gaming" | "custom";
  memorySaver: boolean;
  hardwareAcceleration: boolean;
  restoreSession: boolean;
  passwordAutosave: boolean;
  resumeVideoPlayback: boolean;
  theme: "graphite" | "oled";
  design: "new" | "classic" | "dark_side" | "liquid_glass";
  glassIntensity: number;
  glassTint: "neutral" | "warm" | "violet";
  language: "de" | "en";
  controlStyle: "checkbox" | "switch" | "button";
  accentColor: "violet" | "cyan" | "orange" | "green";
  youtubeVideoFill: boolean;
  youtubeHideInterruptions: boolean;
};
type DownloadEntry = { id: string; fileName: string; path: string; startedAtMs: number; status: "downloading" | "completed" | "failed" };
type ExtensionStatus = {
  key: string;
  id: string;
  name: string;
  bundledVersion: string;
  installed: boolean;
  enabled: boolean;
  removable: boolean;
  detail: string;
};
type ExtensionManifestPreview = {
  path: string; name: string; version: string; manifestVersion: number;
  permissions: string[]; hostPermissions: string[];
};
type MemoryProcessUsage = { pid: number; kind: string; workingSetBytes: number; privateCommitBytes: number };
type MemorySnapshot = {
  processCount: number; webviewProcessCount: number; inaccessibleProcessCount: number;
  workingSetBytes: number; privateCommitBytes: number; processes: MemoryProcessUsage[];
  backgroundMemoryTargetSupported: boolean; gpuMemoryIncluded: boolean;
  workingSetMayIncludeSharedPages: boolean;
};
type YoutubeMetric = {
  id: string; attemptId: string; source: "click" | "page"; phase: string; elapsedMs: number;
  resourceHost?: string; resourcePath?: string; resourceType?: string; resourceDurationMs?: number;
  responseStatus?: number | null; mediaError?: number; frameWidth?: number; frameHeight?: number;
};
type AndroidPageState = { id: string; url: string; title: string; loading: boolean; error?: string };
type AndroidDownloadEvent = { id: string; fileName: string; path: string; startedAtMs: number; status: DownloadEntry["status"] };

const IS_ANDROID_RUNTIME = /Android/i.test(navigator.userAgent);
const IS_WINDOWS_RUNTIME = /Windows/i.test(navigator.userAgent);
const IS_LINUX_RUNTIME = !IS_ANDROID_RUNTIME && !IS_WINDOWS_RUNTIME;
const ENGINE_LABEL = IS_WINDOWS_RUNTIME ? "WebView2" : IS_ANDROID_RUNTIME ? "Android System WebView" : "WebKitGTK 4.1";

const YOUTUBE_METRIC_LABELS: Record<string, string> = {
  "page-start": "YouTube-Dokument gestartet",
  "dom-content-loaded": "Dokument-Grundgerüst bereit",
  "window-load": "Dokumentressourcen geladen",
  "video-click": "Video angeklickt",
  "video-route": "Videoseite geöffnet",
  "media-load-start": "Medienelement beginnt zu laden",
  metadata: "Videometadaten bereit",
  canplay: "Player kann Wiedergabe starten",
  playing: "Wiedergabe gestartet",
  "first-frame": "Erstes Bild zur Darstellung übergeben",
  "buffer-wait": "Player wartet auf Videodaten",
  "media-error": "Fehler im Medienelement",
  "slow-resource": "Langsame oder fehlgeschlagene Anfrage",
};

const START = "veloce://start";
const DEFAULT_SHORTCUTS: QuickShortcut[] = [
  { id: "youtube", label: "YouTube", url: "https://www.youtube.com/" },
  { id: "brave-search", label: "Brave Search", url: "https://search.brave.com/" },
  { id: "wikipedia", label: "Wikipedia", url: "https://www.wikipedia.org/" },
  { id: "github", label: "GitHub", url: "https://github.com/" },
];
const DEFAULT_SETTINGS: SettingsData = {
  searchEngine: "duckduckgo", addressBarPosition: "top", trackingProtection: true,
  sleepAfterMinutes: 3, gamingMode: false, autoCheckUpdates: false, reduceMotion: true,
  performanceProfile: "balanced", memorySaver: true,
  hardwareAcceleration: true, restoreSession: true, passwordAutosave: true,
  resumeVideoPlayback: true,
  theme: "graphite", design: "new", glassIntensity: 45, glassTint: "neutral", language: "de", controlStyle: "checkbox", accentColor: "violet", youtubeVideoFill: true,
  youtubeHideInterruptions: true,
};

const SETTING_SECTIONS = [
  ["general", "Allgemein"], ["appearance", "Aussehen"], ["tabs", "Tabs"],
  ["privacy", "Datenschutz"], ["performance", "Leistung"],
  ["video", "Video & Medien"], ["extensions", "Erweiterungen"],
  ["updates", "Updates"],
] as const;

const PROFILE_SETTINGS: Record<Exclude<SettingsData["performanceProfile"], "custom">, Partial<SettingsData>> = {
  balanced: { memorySaver: true, sleepAfterMinutes: 5, gamingMode: false, reduceMotion: true },
  memory_saver: { memorySaver: true, sleepAfterMinutes: 2, gamingMode: false, reduceMotion: true },
  smooth_video: { memorySaver: false, sleepAfterMinutes: 10, gamingMode: false, reduceMotion: true },
  gaming: { memorySaver: true, sleepAfterMinutes: 1, gamingMode: true, reduceMotion: true },
};

function mib(bytes: number) { return `${(bytes / 1024 / 1024).toFixed(1)} MiB`; }
function elapsedDownload(startedAtMs: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - startedAtMs) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")} min`;
}

function hostOf(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, ""); } catch { return "Veloce"; }
}

function isYouTubeHost(value: string) {
  const host = hostOf(value);
  return host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be";
}

function Logo() {
  return <svg className="brand-symbol" viewBox="0 0 36 36" aria-hidden="true">
    <defs><linearGradient id="veloce-gradient" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a78bfa"/><stop offset="1" stopColor="#55d6be"/></linearGradient></defs>
    <path d="M5 8.5h8.1L18 22.2l4.9-13.7H31L21.2 29h-6.4L5 8.5Z" fill="url(#veloce-gradient)"/>
    <path d="M25.2 26.5 31 28l-5.8 1.8 1.8 4-5.4-2.2 3.6-5.1Z" fill="#d8d1ff" opacity=".9"/>
  </svg>;
}

export default function App() {
  const chromeRef = useRef<HTMLDivElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const activeIdRef = useRef<string | null>(null);
  const tabsRef = useRef<Tab[]>([]);
  const sleepTimers = useRef(new Map<string, number>());
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [shortcuts, setShortcuts] = useState<QuickShortcut[]>(DEFAULT_SHORTCUTS);
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>([]);
  const [downloads, setDownloads] = useState<DownloadEntry[]>([]);
  const [downloadClock, setDownloadClock] = useState(Date.now());
  const [activeId, setActiveId] = useState<string | null>(null);
  activeIdRef.current = activeId;
  tabsRef.current = tabs;
  const activeTab = useMemo(() => tabs.find((tab) => tab.id === activeId), [tabs, activeId]);
  const [address, setAddress] = useState("");
  const [homeSearch, setHomeSearch] = useState("");
  const [shortcutFormOpen, setShortcutFormOpen] = useState(false);
  const [shortcutLabel, setShortcutLabel] = useState("");
  const [shortcutUrl, setShortcutUrl] = useState("");
  const draggedShortcutId = useRef<string | null>(null);
  const [settings, setSettings] = useState<SettingsData>(DEFAULT_SETTINGS);
  const [glassPreview, setGlassPreview] = useState(DEFAULT_SETTINGS.glassIntensity);
  useEffect(() => { setGlassPreview(settings.glassIntensity); }, [settings.glassIntensity]);
  useEffect(() => { document.documentElement.lang = settings.language; }, [settings.language]);
  const [extensionStatuses, setExtensionStatuses] = useState<ExtensionStatus[]>([]);
  const [checkingExtensions, setCheckingExtensions] = useState(false);
  const [settingsSection, setSettingsSection] = useState<(typeof SETTING_SECTIONS)[number][0]>("general");
  const [memorySnapshot, setMemorySnapshot] = useState<MemorySnapshot | null>(null);
  const [measuringMemory, setMeasuringMemory] = useState(false);
  const [clearingProfileData, setClearingProfileData] = useState<"site" | "cache" | null>(null);
  const [youtubeMetrics, setYoutubeMetrics] = useState<YoutubeMetric[]>([]);
  const activeYoutubeMetrics = useMemo(
    () => youtubeMetrics.filter((metric) => metric.id === activeId),
    [youtubeMetrics, activeId],
  );
  const youtubeAttemptSummary = useMemo(() => {
    const newest = activeYoutubeMetrics.reduce<YoutubeMetric | undefined>((latest, metric) => {
      if (!latest) return metric;
      const [document, sequence] = metric.attemptId.split("-").map(Number);
      const [lastDocument, lastSequence] = latest.attemptId.split("-").map(Number);
      return document > lastDocument || (document === lastDocument && sequence > lastSequence) ? metric : latest;
    }, undefined);
    if (!newest) return null;
    const attempt = activeYoutubeMetrics.filter((metric) => metric.attemptId === newest.attemptId);
    const frame = attempt.find((metric) => metric.phase === "first-frame");
    return {
      from: newest.source === "click" ? "Ab Videoklick" : "Ab Dokumentstart oder Seitenwechsel",
      frame,
      stages: ["dom-content-loaded", "video-route", "media-load-start", "metadata", "canplay", "playing"]
        .flatMap((phase) => attempt.find((metric) => metric.phase === phase) ?? []),
    };
  }, [activeYoutubeMetrics]);
  const [extensionFolder, setExtensionFolder] = useState("");
  const [extensionPreview, setExtensionPreview] = useState<ExtensionManifestPreview | null>(null);
  const [installingExtension, setInstallingExtension] = useState(false);
  const [videoFullscreen, setVideoFullscreen] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  useEffect(() => {
    if (panel !== "downloads" || !downloads.some((item) => item.status === "downloading")) return;
    const timer = window.setInterval(() => setDownloadClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [panel, downloads]);
  const [tabContextMenu, setTabContextMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const extensionsReadyRef = useRef<Promise<void> | null>(null);

  const report = useCallback((message: string) => {
    setError(message);
    console.error("[Veloce]", message);
  }, []);

  const showToast = useCallback((message: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => {
      setToast("");
      toastTimer.current = null;
    }, 1800);
  }, []);

  const updates = useApplicationUpdates(
    IS_WINDOWS_RUNTIME ? "windows" : IS_ANDROID_RUNTIME ? "android" : "linux",
    settings.autoCheckUpdates, settings.gamingMode || videoFullscreen, settings.language, showToast,
  );
  const updateBusy = updates.result.kind === "checking" || updates.result.kind === "installing"
    || updates.result.kind === "launched";

  const geometry = useCallback(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    chromeHeight: videoFullscreen ? 0 : (chromeRef.current?.getBoundingClientRect().height ?? 98),
    chromePosition: settings.addressBarPosition,
  }), [settings.addressBarPosition, videoFullscreen]);

  const ensureExtensionsReady = useCallback(() => {
    if (!IS_WINDOWS_RUNTIME) return Promise.resolve();
    if (!extensionsReadyRef.current) {
      extensionsReadyRef.current = invoke<ExtensionStatus[]>("initialize_extensions")
        .then((statuses) => { setExtensionStatuses(statuses); })
        .catch((reason) => {
          report(`Erweiterungen konnten beim Start nicht vorbereitet werden: ${String(reason)}`);
        });
    }
    return extensionsReadyRef.current;
  }, [report]);

  useEffect(() => {
    void ensureExtensionsReady();
  }, [ensureExtensionsReady]);

  const syncLayout = useCallback(() => {
    const layout = geometry();
    document.documentElement.style.setProperty("--chrome-height", `${layout.chromeHeight}px`);
    document.documentElement.style.setProperty("--chrome-bottom", layout.chromePosition === "bottom" ? `${layout.chromeHeight}px` : "0px");
    void invoke("sync_layout", layout).catch((reason) => report(String(reason)));
  }, [geometry, report]);

  const openTab = useCallback(async (input = START) => {
    try {
      // Prepare WebView2 extensions during the lightweight start screen. This
      // keeps the first YouTube navigation from waiting for installation.
      if (input !== START) await ensureExtensionsReady();
      const tab = await invoke<Tab>("open_tab", { input, ...geometry() });
      setTabs((current) => current.some((item) => item.id === tab.id) ? current : [...current, tab]);
      setActiveId(tab.id);
      setAddress(tab.url === START ? "" : tab.url);
      setHomeSearch("");
      setPanel(null);
      setError("");
      return tab;
    } catch (reason) { report(String(reason)); return null; }
  }, [ensureExtensionsReady, geometry, report]);

  const activateTab = useCallback(async (id: string) => {
    try {
      await invoke("activate_tab", { id, ...geometry() });
      setActiveId(id);
      const tab = tabs.find((item) => item.id === id);
      setAddress(tab?.url === START ? "" : tab?.url ?? "");
      setPanel(null);
      setTabContextMenu(null);
      setError("");
    } catch (reason) { report(String(reason)); }
  }, [geometry, report, tabs]);

  const closeTab = useCallback(async (id: string) => {
    try {
      const snapshot = await invoke<Snapshot>("close_tab", { id });
      setPanel(null);
      setTabContextMenu(null);
      setTabs(snapshot.tabs);
      setActiveId(snapshot.activeId);
      const next = snapshot.tabs.find((tab) => tab.id === snapshot.activeId);
      setAddress(next?.url === START ? "" : next?.url ?? "");
    } catch (reason) { report(String(reason)); }
  }, [report]);

  const toggleImportantTab = useCallback(async (id: string) => {
    try {
      const important = await invoke<boolean>("toggle_pin", { id });
      setTabs((current) => current.map((tab) => tab.id === id ? { ...tab, pinned: important } : tab));
      showToast(important ? "Tab als wichtig markiert" : "Wichtigkeit des Tabs aufgehoben");
    } catch (reason) { report(`Wichtiger Tab konnte nicht geändert werden: ${String(reason)}`); }
  }, [report, showToast]);

  const copyTabText = useCallback(async (value: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.setAttribute("readonly", "true");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("Die Zwischenablage ist in dieser Umgebung nicht verfügbar.");
      }
      setTabContextMenu(null);
      showToast(`${label} kopiert`);
    } catch (reason) { report(`Kopieren fehlgeschlagen: ${String(reason)}`); }
  }, [report, showToast]);

  const navigate = useCallback(async (raw = address) => {
    if (!activeId) { await openTab(raw); return; }
    setLoading(true);
    try {
      const url = await invoke<string>("navigate_tab", { id: activeId, input: raw });
      setAddress(url === START ? "" : url);
      setHomeSearch("");
      setPanel(null);
      setError("");
      addressRef.current?.blur();
    } catch (reason) {
      setLoading(false);
      report(`Navigation fehlgeschlagen: ${String(reason)}`);
    }
  }, [activeId, address, openTab, report]);

  const setZoom = useCallback(async (next: number) => {
    if (!activeId) return;
    const zoom = Math.min(3, Math.max(0.5, Math.round(next * 100) / 100));
    setTabs((current) => current.map((tab) => tab.id === activeId ? { ...tab, zoom } : tab));
    try {
      const actual = await invoke<number>("set_tab_zoom", { id: activeId, zoom });
      setTabs((current) => current.map((tab) => tab.id === activeId ? { ...tab, zoom: actual } : tab));
    } catch (reason) { report(String(reason)); }
  }, [activeId, report]);

  const updateSettings = useCallback(async (next: SettingsData) => {
    try {
      const saved = await invoke<SettingsData>("save_settings", { settings: next });
      setSettings(saved);
      showToast("Einstellungen gespeichert");
    } catch (reason) { report(String(reason)); }
  }, [report, showToast]);

  const changeSettings = useCallback((patch: Partial<SettingsData>) => {
    const changesPerformanceProfile = "memorySaver" in patch || "sleepAfterMinutes" in patch
      || "gamingMode" in patch || "reduceMotion" in patch;
    void updateSettings({ ...settings, ...patch,
      ...(changesPerformanceProfile ? { performanceProfile: "custom" as const } : {}),
    });
  }, [settings, updateSettings]);

  const chooseProfile = useCallback((profile: Exclude<SettingsData["performanceProfile"], "custom">) => {
    void updateSettings({ ...settings, ...PROFILE_SETTINGS[profile], performanceProfile: profile });
  }, [settings, updateSettings]);

  const refreshExtensions = useCallback(async () => {
    setCheckingExtensions(true);
    try { setExtensionStatuses(await invoke<ExtensionStatus[]>("get_extension_status")); }
    catch (reason) { report(`Erweiterungsstatus konnte nicht gelesen werden: ${String(reason)}`); }
    finally { setCheckingExtensions(false); }
  }, [report]);

  const measureMemory = useCallback(async () => {
    setMeasuringMemory(true);
    try { setMemorySnapshot(await invoke<MemorySnapshot>("get_memory_snapshot")); }
    catch (reason) { report(`WebView2-Verbrauch konnte nicht gemessen werden: ${String(reason)}`); }
    finally { setMeasuringMemory(false); }
  }, [report]);

  const clearProfileData = useCallback(async (kind: "site" | "cache") => {
    const message = kind === "site"
      ? "Cookies und Websitedaten aller Websites im Veloce-Profil löschen? Du wirst auf vielen Seiten abgemeldet. Lesezeichen, Passwörter und Veloce-Einstellungen bleiben erhalten."
      : "Den WebView2-Datenträgercache des Veloce-Profils löschen? Websites können beim nächsten Besuch langsamer laden.";
    if (!window.confirm(message)) return;
    setClearingProfileData(kind);
    try {
      await invoke("clear_profile_data", { kind });
      showToast(kind === "site" ? "Cookies und Websitedaten gelöscht" : "WebView2-Cache gelöscht");
    } catch (reason) { report(`Browserdaten konnten nicht gelöscht werden: ${String(reason)}`); }
    finally { setClearingProfileData(null); }
  }, [report, showToast]);

  const toggleExtension = useCallback(async (extension: ExtensionStatus) => {
    if (!extension.installed || !extension.id) return;
    try {
      await invoke("set_extension_enabled", { id: extension.id, enabled: !extension.enabled });
      await refreshExtensions();
      showToast(`${extension.name}: ${extension.enabled ? "deaktiviert" : "aktiviert"}`);
    } catch (reason) { report(`Erweiterung konnte nicht geändert werden: ${String(reason)}`); }
  }, [refreshExtensions, report, showToast]);

  const inspectExtension = useCallback(async () => {
    setExtensionPreview(null);
    try {
      const preview = await invoke<ExtensionManifestPreview>("inspect_extension_manifest", { path: extensionFolder });
      setExtensionPreview(preview);
      setError("");
    } catch (reason) { report(`Erweiterung konnte nicht geprüft werden: ${String(reason)}`); }
  }, [extensionFolder, report]);

  const installCustomExtension = useCallback(async () => {
    if (!extensionPreview) return;
    const accepted = window.confirm(`Erweiterung „${extensionPreview.name}“ ${extensionPreview.version} hinzufügen?\n\nBerechtigungen: ${extensionPreview.permissions.join(", ") || "keine deklariert"}\nWebseitenzugriff: ${extensionPreview.hostPermissions.join(", ") || "keine Host-Muster deklariert"}\n\nNur vertrauenswürdige Erweiterungen installieren.`);
    if (!accepted) return;
    setInstallingExtension(true);
    try {
      const installed = await invoke<ExtensionStatus>("add_custom_extension", {
        path: extensionPreview.path, expectedName: extensionPreview.name, expectedVersion: extensionPreview.version,
      });
      setExtensionStatuses((current) => [...current.filter((item) => item.id !== installed.id), installed]);
      setExtensionPreview(null);
      setExtensionFolder("");
      showToast(`WebView2 bestätigt: ${installed.name} hinzugefügt`);
    } catch (reason) { report(`Erweiterung wurde nicht installiert: ${String(reason)}`); }
    finally { setInstallingExtension(false); }
  }, [extensionPreview, report, showToast]);

  const removeCustomExtension = useCallback(async (extension: ExtensionStatus) => {
    if (!extension.id || !window.confirm(`„${extension.name}“ aus dem Veloce-WebView2-Profil entfernen?`)) return;
    try {
      await invoke("remove_extension", { id: extension.id });
      await refreshExtensions();
    } catch (reason) { report(`Erweiterung konnte nicht entfernt werden: ${String(reason)}`); }
  }, [refreshExtensions, report]);

  const toggleBookmark = useCallback(async () => {
    if (!activeTab || activeTab.url === START) return;
    const alreadySaved = bookmarks.some((bookmark) => bookmark.url === activeTab.url);
    try {
      const updated = await invoke<BookmarkEntry[]>("set_bookmark", {
        url: activeTab.url,
        title: activeTab.title || hostOf(activeTab.url),
        saved: !alreadySaved,
      });
      setBookmarks(updated);
      showToast(alreadySaved ? "Lesezeichen entfernt" : "Lesezeichen gespeichert");
    } catch (reason) { report(`Lesezeichen konnte nicht gespeichert werden: ${String(reason)}`); }
  }, [activeTab, bookmarks, report, showToast]);

  const saveShortcuts = useCallback(async (next: QuickShortcut[]) => {
    try {
      const saved = await invoke<QuickShortcut[]>("save_quick_shortcuts", { shortcuts: next });
      setShortcuts(saved);
      setError("");
      return true;
    } catch (reason) {
      report(`Schnellzugriffe konnten nicht gespeichert werden: ${String(reason)}`);
      return false;
    }
  }, [report]);

  const addShortcut = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const label = shortcutLabel.trim();
    const rawUrl = shortcutUrl.trim();
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    if (!label || !rawUrl) return;
    const next = [...shortcuts, { id: `custom-${crypto.randomUUID()}`, label, url }];
    if (await saveShortcuts(next)) {
      setShortcutLabel("");
      setShortcutUrl("");
      setShortcutFormOpen(false);
      showToast("Schnellzugriff hinzugefügt");
    }
  }, [saveShortcuts, showToast, shortcutLabel, shortcutUrl, shortcuts]);

  const removeShortcut = useCallback(async (id: string) => {
    if (!id.startsWith("custom-")) return;
    const next = shortcuts.filter((shortcut) => shortcut.id !== id);
    if (await saveShortcuts(next)) showToast("Schnellzugriff entfernt");
  }, [saveShortcuts, showToast, shortcuts]);

  const moveShortcut = useCallback(async (targetId: string) => {
    const sourceId = draggedShortcutId.current;
    draggedShortcutId.current = null;
    if (!sourceId || sourceId === targetId) return;
    const next = [...shortcuts];
    const from = next.findIndex((shortcut) => shortcut.id === sourceId);
    const to = next.findIndex((shortcut) => shortcut.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    await saveShortcuts(next);
  }, [saveShortcuts, shortcuts]);

  const openGooglePasswordManager = useCallback(() => {
    void openTab("https://passwords.google.com");
  }, [openTab]);

  const configureDefaultBrowser = useCallback(async () => {
    try {
      await invoke("register_default_browser");
      showToast(IS_WINDOWS_RUNTIME ? "Windows-Einstellungen geöffnet — Veloce dort als Browser auswählen" : IS_ANDROID_RUNTIME ? "Android-Standardbrowserauswahl geöffnet" : "Veloce ist für HTTP- und HTTPS-Links als Standard gesetzt");
    } catch (reason) {
      report(`Standardbrowser konnte nicht eingerichtet werden: ${String(reason)}`);
    }
  }, [report, showToast]);

  const showPanel = useCallback(async (next: Panel, section: (typeof SETTING_SECTIONS)[number][0] = "general") => {
    if (!next) {
      setPanel(null);
      return;
    }
    setPanel(next);
    void (async () => {
      try {
        if (next === "settings") {
          setSettingsSection(section);
          setSettings(await invoke<SettingsData>("get_settings"));
        }
      } catch (reason) {
        report(`Menü konnte nicht vollständig geöffnet werden: ${String(reason)}`);
      }
    })();
  }, [report]);

  useEffect(() => {
    document.documentElement.classList.toggle("native-overlay", Boolean(panel));
    document.body.classList.toggle("native-overlay", Boolean(panel));
    void invoke("set_panel_overlay", { enabled: Boolean(panel) }).catch((reason) => {
      report(`Browserüberlagerung konnte nicht angepasst werden: ${String(reason)}`);
    });
  }, [panel, report]);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    document.documentElement.classList.remove("native-overlay");
    document.body.classList.remove("native-overlay");
  }, []);

  useEffect(() => {
    let alive = true;
    const stops: Array<() => void> = [];
    void (async () => {
      const registrations = await Promise.allSettled([
        listen<Snapshot>("veloce-tabs-changed", (event) => {
          setTabs(event.payload.tabs);
          setActiveId(event.payload.activeId);
          const active = event.payload.tabs.find((tab) => tab.id === event.payload.activeId);
          if (active) setAddress(active.url === START ? "" : active.url);
        }),
        listen<{ id: string; url: string }>("veloce-navigation-started", (event) => {
          setTabs((current) => current.map((tab) => tab.id === event.payload.id ? { ...tab, url: event.payload.url, title: hostOf(event.payload.url), sleeping: false } : tab));
          if (event.payload.id === activeIdRef.current) setAddress(event.payload.url);
        }),
        listen<{ id: string; url: string }>("veloce-page-loaded", (event) => {
          setLoading(false);
          setTabs((current) => current.map((tab) => tab.id === event.payload.id ? { ...tab, url: event.payload.url, sleeping: false } : tab));
        }),
        listen<{ id: string; url: string }>("veloce-page-loading", (event) => {
          if (event.payload.id === activeIdRef.current) setLoading(true);
        }),
        listen<{ url: string }>("veloce-new-tab-requested", (event) => { void openTab(event.payload.url); }),
        listen<{ id: string; host: string }>("veloce-navigation-blocked", (event) => {
          if (event.payload.id === activeIdRef.current) showToast("Tracker-Domainnavigation blockiert: " + event.payload.host);
        }),
        listen<ExtensionStatus[]>("veloce-extension-status", (event) => setExtensionStatuses(event.payload)),
        listen<YoutubeMetric>("veloce-youtube-metric", (event) => {
          setYoutubeMetrics((current) => [event.payload, ...current].slice(0, 32));
        }),
        listen<string>("veloce-native-error", (event) => report(event.payload)),
        listen<{ id?: string; message: string }>("veloce-native-warning", (event) => report(event.payload.message)),
        listen<{ id: string; fullscreen: boolean }>("veloce-fullscreen-changed", (event) => {
          if (event.payload.id !== activeIdRef.current) return;
          const full = event.payload.fullscreen;
          setVideoFullscreen(full);
          void invoke("set_content_fullscreen", {
            fullscreen: full,
            width: window.innerWidth,
            height: window.innerHeight,
            // The chrome is display:none while fullscreen, so on exit use its
            // normal two-row height instead of measuring the hidden element.
            chromeHeight: full ? 0 : 96,
          }).catch((reason) => report(`Videovollbild konnte nicht angepasst werden: ${String(reason)}`));
        }),
        ...(IS_ANDROID_RUNTIME ? [
          addPluginListener<AndroidPageState>("android-tabs", "page-state", (payload) => {
            void invoke("report_android_page_state", payload).catch((reason) => report(`Android-Seitenstatus konnte nicht gespeichert werden: ${String(reason)}`));
          }),
          addPluginListener<{ url: string }>("android-tabs", "new-tab", (payload) => { void openTab(payload.url); }),
          addPluginListener<{ id: string; host: string }>("android-tabs", "navigation-blocked", (payload) => {
            if (payload.id === activeIdRef.current) showToast("Tracker-Domainnavigation blockiert: " + payload.host);
          }),
          addPluginListener<{ fullscreen: boolean }>("android-tabs", "fullscreen", (payload) => {
            setVideoFullscreen(payload.fullscreen);
            void invoke("set_content_fullscreen", {
              fullscreen: payload.fullscreen,
              width: window.innerWidth,
              height: window.innerHeight,
              chromeHeight: payload.fullscreen ? 0 : (chromeRef.current?.getBoundingClientRect().height ?? 90),
            }).catch((reason) => report(`Android-Vollbild konnte nicht aktualisiert werden: ${String(reason)}`));
          }),
          addPluginListener<AndroidDownloadEvent>("android-tabs", "download", (payload) => {
            void invoke("record_android_download", payload).catch((reason) => report(`Android-Downloadstatus konnte nicht gespeichert werden: ${String(reason)}`));
          }),
          addPluginListener<{ message: string }>("android-tabs", "download-error", (payload) => report(payload.message)),
          addPluginListener<{ url: string }>("android-tabs", "external-link", (payload) => { void openTab(payload.url); }),
        ] : []),
      ]);
      for (const item of registrations) {
        if (item.status === "fulfilled") {
          const listener = item.value;
          if (typeof listener === "function") stops.push(listener);
          else stops.push(() => { void listener.unregister(); });
        }
        else report("Ein Browser-Ereignis konnte nicht registriert werden: " + String(item.reason));
      }
      if (!alive) { stops.forEach((stop) => stop()); return; }
      try {
        const [session, storedSettings] = await Promise.all([
          invoke<Snapshot>("restore_session"), invoke<SettingsData>("get_settings"),
        ]);
        if (!alive) return;
        setSettings(storedSettings);
        void invoke<QuickShortcut[]>("get_quick_shortcuts").then(setShortcuts).catch((reason) => report(`Schnellzugriffe konnten nicht geladen werden: ${String(reason)}`));
        void invoke<BookmarkEntry[]>("get_bookmarks").then(setBookmarks).catch((reason) => report(`Lesezeichen konnten nicht geladen werden: ${String(reason)}`));
        void invoke<ExtensionStatus[]>("get_extension_status").then(setExtensionStatuses).catch((reason) => report(String(reason)));
        setTabs(session.tabs);
        if (session.tabs.length) {
          const id = session.activeId ?? session.tabs.at(-1)!.id;
          setActiveId(id);
          const tab = session.tabs.find((item) => item.id === id);
          setAddress(tab?.url === START ? "" : tab?.url ?? "");
          await invoke("activate_tab", { id, ...geometry() });
        } else {
          const tab = await invoke<Tab>("open_tab", { input: START, ...geometry() });
          setTabs([tab]); setActiveId(tab.id);
        }
        if (IS_ANDROID_RUNTIME) {
          const externalUrl = await invoke<string | null>("consume_android_external_url");
          if (externalUrl) await openTab(externalUrl);
        }
      } catch (reason) { report("Veloce konnte nicht gestartet werden: " + String(reason)); }
    })();
    return () => { alive = false; stops.forEach((stop) => stop()); for (const timer of sleepTimers.current.values()) window.clearTimeout(timer); sleepTimers.current.clear(); };
    // Initialize once; native events own subsequent tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    void invoke<DownloadEntry[]>("get_downloads").then((items) => {
      if (alive) setDownloads(items);
    }).catch((reason) => report(`Downloadliste konnte nicht geladen werden: ${String(reason)}`));
    void listen<DownloadEntry[]>("veloce-downloads-changed", (event) => {
      if (alive) setDownloads(event.payload);
    }).then((unlisten) => {
      if (alive) stop = unlisten;
      else unlisten();
    }).catch((reason) => report(`Download-Ereignisse konnten nicht registriert werden: ${String(reason)}`));
    return () => { alive = false; stop?.(); };
  }, [report]);

  useEffect(() => {
    const observer = new ResizeObserver(syncLayout);
    if (chromeRef.current) observer.observe(chromeRef.current);
    window.addEventListener("resize", syncLayout);
    const timer = window.setTimeout(syncLayout, 120);
    return () => { observer.disconnect(); window.removeEventListener("resize", syncLayout); window.clearTimeout(timer); };
  }, [syncLayout]);

  useEffect(() => {
    if (!tabContextMenu) return;
    const close = () => setTabContextMenu(null);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", escape); };
  }, [tabContextMenu]);

  useEffect(() => {
    // Keep an existing timer when another tab changes state. The old code
    // restarted every timer whenever one tab was discarded, which could keep
    // several hidden WebViews alive indefinitely while the user switched tabs.
    const eligible = new Set(
      settings.sleepAfterMinutes === 0
        ? []
        : tabs
            .filter((tab) => tab.id !== activeId && !tab.pinned && !tab.sleeping && tab.url !== START)
            .map((tab) => tab.id),
    );
    for (const [id, timer] of sleepTimers.current) {
      if (!eligible.has(id)) {
        window.clearTimeout(timer);
        sleepTimers.current.delete(id);
      }
    }
    if (settings.sleepAfterMinutes === 0) return;
    const delayMinutes = settings.gamingMode ? Math.min(settings.sleepAfterMinutes, 1) : settings.sleepAfterMinutes;
    for (const tab of tabs) {
      if (!eligible.has(tab.id) || sleepTimers.current.has(tab.id)) continue;
      const timer = window.setTimeout(() => {
        const current = tabsRef.current.find((item) => item.id === tab.id);
        if (!current || current.pinned || current.sleeping || activeIdRef.current === tab.id) {
          sleepTimers.current.delete(tab.id);
          return;
        }
        void invoke<boolean>("discard_tab_if_inactive", { id: tab.id })
          .catch((reason) => report(`Hintergrundtab konnte nicht schlafen gelegt werden: ${String(reason)}`));
        sleepTimers.current.delete(tab.id);
      }, delayMinutes * 60_000);
      sleepTimers.current.set(tab.id, timer);
    }
  }, [activeId, tabs.map((tab) => `${tab.id}:${tab.pinned}:${tab.sleeping}:${tab.url === START}`).join("|"), settings.gamingMode, settings.sleepAfterMinutes, report]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && !event.altKey && !event.metaKey) {
        if (event.key.toLowerCase() === "l") { event.preventDefault(); addressRef.current?.focus(); addressRef.current?.select(); }
        else if (event.key.toLowerCase() === "t") { event.preventDefault(); void openTab(); }
        else if (event.key.toLowerCase() === "w" && activeId) { event.preventDefault(); void closeTab(activeId); }
        else if (event.key.toLowerCase() === "r" && activeId) { event.preventDefault(); void invoke("reload_tab", { id: activeId }).catch((reason) => report(String(reason))); }
        else if (event.key === "-" || event.key === "Subtract") { event.preventDefault(); void setZoom((activeTab?.zoom ?? 1) - 0.1); }
        else if (["+", "=", "Add"].includes(event.key)) { event.preventDefault(); void setZoom((activeTab?.zoom ?? 1) + 0.1); }
        else if (event.key === "0") { event.preventDefault(); void setZoom(1); }
      }
      if (event.altKey && event.key === "ArrowLeft" && activeId) { event.preventDefault(); void invoke("history_move", { id: activeId, direction: "back" }).catch((reason) => report(String(reason))); }
      if (event.altKey && event.key === "ArrowRight" && activeId) { event.preventDefault(); void invoke("history_move", { id: activeId, direction: "forward" }).catch((reason) => report(String(reason))); }
      if (event.key === "Escape" && panel) { event.preventDefault(); void showPanel(null); }
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      void setZoom((activeTab?.zoom ?? 1) + (event.deltaY < 0 ? 0.05 : -0.05));
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("wheel", onWheel); };
  }, [activeId, activeTab?.zoom, closeTab, openTab, panel, report, setZoom, showPanel]);

  const isStart = !activeTab || activeTab.url === START;
  const pageTitle = activeTab?.title || "Neuer Tab";
  const zoomPercent = Math.round((activeTab?.zoom ?? 1) * 100);

  const verifyExtensions = async () => {
    setCheckingExtensions(true);
    try {
      await invoke<ExtensionStatus[]>("initialize_extensions");
      await refreshExtensions();
    } catch (reason) {
      report(`Erweiterungen konnten nicht geprüft werden: ${String(reason)}`);
    } finally {
      setCheckingExtensions(false);
    }
  };

  const currentSectionLabel = SETTING_SECTIONS.find(([key]) => key === settingsSection)?.[1] ?? "Allgemein";
  const isBookmarked = Boolean(activeTab && bookmarks.some((bookmark) => bookmark.url === activeTab.url));
  const t = (de: string, en: string) => settings.language === "en" ? en : de;
  const englishSectionNames: Record<(typeof SETTING_SECTIONS)[number][0], string> = {
    general: "General", appearance: "Appearance", tabs: "Tabs", privacy: "Privacy", performance: "Performance",
    video: "Video & media", extensions: "Extensions", updates: "Updates",
  };
  const sectionName = (key: (typeof SETTING_SECTIONS)[number][0], label: string) => settings.language === "en" ? englishSectionNames[key] : label;

  return <main data-theme={settings.theme} data-design={settings.design} data-glass-tint={settings.glassTint} data-language={settings.language} data-control-style={settings.controlStyle} data-accent={settings.accentColor} data-address-position={IS_ANDROID_RUNTIME ? settings.addressBarPosition : "top"} style={{"--glass-alpha": (1 - glassPreview * 0.0042).toFixed(3), "--glass-blur": `${Math.round(glassPreview * 0.16)}px`} as CSSProperties} className={"app-shell" + (settings.reduceMotion ? " reduce-motion" : "") + (videoFullscreen ? " video-fullscreen" : "") + (!isStart ? " page-active" : "") + (panel ? " panel-overlay-open" : "")}>
    <div ref={chromeRef} className="chrome">
      <div className="tabs-row">
        <button className="brand" type="button" onClick={() => void navigate(START)} aria-label="Veloce Startseite"><Logo/><span>Veloce</span></button>
        <div className="tabs-strip" role="tablist" aria-label="Browser-Tabs">
          {tabs.map((tab) => <div key={tab.id} className={"tab-card" + (tab.id === activeId ? " active" : "")} role="presentation" onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); setTabContextMenu({ id: tab.id, x: Math.min(event.clientX, Math.max(8, window.innerWidth - 260)), y: Math.min(event.clientY, Math.max(8, window.innerHeight - 250)) }); }}>
            <button type="button" className="tab-select" role="tab" aria-selected={tab.id === activeId} title={tab.suspended ? `${tab.url} · Hintergrundtab pausiert` : tab.url} onClick={() => void activateTab(tab.id)}>
              <span className="tab-mark">{tab.sleeping ? <span className="sleep-dot"/> : tab.suspended ? <Pause size={11}/> : tab.url === START ? <Sparkles size={13}/> : hostOf(tab.url).slice(0, 1).toUpperCase()}</span>
              <span className="tab-label">{tab.title || t("Neuer Tab", "New tab")}</span>
            </button>
            <button type="button" className="tab-close" aria-label={t("Tab schließen", "Close tab")} onClick={() => void closeTab(tab.id)}><X size={13}/></button>
          </div>)}
        </div>
        <button type="button" className="new-tab" onClick={() => void openTab()} title={t("Neuer Tab · Ctrl+T", "New tab · Ctrl+T")} aria-label={t("Neuer Tab", "New tab")}><Plus size={16}/></button>
      </div>
      <div className="toolbar-row">
        <div className="nav-group">
          <button type="button" aria-label={t("Zurück", "Back")} title={t("Zurück · Alt+←", "Back · Alt+←")} disabled={!activeTab || isStart} onClick={() => activeId && void invoke("history_move", { id: activeId, direction: "back" }).catch((reason) => report(String(reason)))}><ArrowLeft size={16}/></button>
          <button type="button" aria-label={t("Vorwärts", "Forward")} title={t("Vorwärts · Alt+→", "Forward · Alt+→")} disabled={!activeTab || isStart} onClick={() => activeId && void invoke("history_move", { id: activeId, direction: "forward" }).catch((reason) => report(String(reason)))}><ArrowRight size={16}/></button>
          <button type="button" aria-label={t("Neu laden", "Reload")} title={t("Neu laden · Ctrl+R", "Reload · Ctrl+R")} disabled={!activeTab || isStart} onClick={() => activeId && void invoke("reload_tab", { id: activeId }).catch((reason) => report(String(reason)))}><RefreshCw size={15}/></button>
          <button type="button" aria-label={t("Startseite", "Home")} title={t("Startseite", "Home")} onClick={() => void navigate(START)}><Home size={15}/></button>
        </div>
        <form className="omnibox" onSubmit={(event) => { event.preventDefault(); void navigate(); }}>
          <span className={"connection-light" + (activeTab?.url.startsWith("https:") ? " secure" : "")}/>
          <input ref={addressRef} value={address} onChange={(event) => setAddress(event.target.value)} onFocus={(event) => event.currentTarget.select()} placeholder={t("Adresse oder Suche eingeben", "Enter address or search")} aria-label={t("Adresse oder Suche", "Address or search")} />
          <span className="omnibox-shortcut">Ctrl + L</span>
          <button type="submit" className="submit-navigation" aria-label={t("Öffnen", "Open")} title={t("Öffnen", "Open")}><ArrowRight size={16}/></button>
        </form>
        <div className="toolbar-actions">
          <button type="button" className={"tool-button download-toggle" + (panel === "downloads" ? " selected" : "")} aria-label="Downloads anzeigen" title="Downloads" onClick={() => void showPanel(panel === "downloads" ? null : "downloads")}>
            <Download size={15}/>{downloads.some((item) => item.status === "downloading") && <i className="download-active-dot" aria-label="Download läuft"/>}
          </button>
          <button type="button" className="tool-button protection" aria-label="Tracker-Navigationsschutz" title="Tracker-Domainnavigation-Schutz" onClick={() => void showPanel("settings")}><ShieldCheck size={16}/></button>
          <button type="button" className={"tool-button bookmark-toggle" + (isBookmarked ? " selected" : "")} aria-label={isBookmarked ? "Lesezeichen entfernen" : "Lesezeichen speichern"} aria-pressed={isBookmarked} title={isBookmarked ? "Lesezeichen entfernen" : "Lesezeichen speichern"} disabled={!activeTab || isStart} onClick={() => void toggleBookmark()}><Bookmark size={15} fill={isBookmarked ? "currentColor" : "none"}/></button>
          <button type="button" className="tool-button" aria-label="Zoom verkleinern" title="Zoom verkleinern" onClick={() => void setZoom((activeTab?.zoom ?? 1) - 0.1)}><ZoomOut size={15}/></button>
          <button type="button" className="zoom-value" aria-label="Zoom zurücksetzen" title="Auf 100 % setzen" onClick={() => void setZoom(1)}>{zoomPercent}%</button>
          <button type="button" className="tool-button" aria-label="Zoom vergrößern" title="Zoom vergrößern" onClick={() => void setZoom((activeTab?.zoom ?? 1) + 0.1)}><ZoomIn size={15}/></button>
          <button type="button" className={"tool-button" + (panel === "more" ? " selected" : "")} aria-label={t("Weitere Optionen", "More options")} title={t("Weitere Optionen", "More options")} onClick={() => void showPanel(panel === "more" ? null : "more")}><MoreHorizontal size={17}/></button>
        </div>
      </div>
      {loading && <div className="loading-indicator" aria-label="Seite wird geöffnet"/>}
    </div>

    {tabContextMenu && (() => {
      const contextTab = tabs.find((tab) => tab.id === tabContextMenu.id);
      if (!contextTab) return null;
      return <section className="tab-context-menu" style={{ left: tabContextMenu.x, top: tabContextMenu.y }} aria-label="Tab-Kontextmenü" onPointerDown={(event) => event.stopPropagation()}>
        <strong className="tab-context-title">{contextTab.title || "Neuer Tab"}</strong>
        <button type="button" onClick={() => void activateTab(contextTab.id)}><Compass size={14}/>Zu diesem Tab wechseln</button>
        <button type="button" onClick={() => void copyTabText(contextTab.url, "Adresse")}><Bookmark size={14}/>Adresse kopieren</button>
        <button type="button" onClick={() => void copyTabText(contextTab.title || contextTab.url, "Titel")}><Bookmark size={14}/>Titel kopieren</button>
        <button type="button" onClick={() => { void toggleImportantTab(contextTab.id); setTabContextMenu(null); }}><LockKeyhole size={14}/>{contextTab.pinned ? "Wichtigkeit aufheben" : isYouTubeHost(contextTab.url) ? "YouTube-Upload schützen" : "Tab als wichtig markieren"}</button>
        <div className="menu-divider"/>
        <button type="button" className="tab-context-danger" onClick={() => { setTabContextMenu(null); void closeTab(contextTab.id); }}><X size={14}/>Tab schließen</button>
      </section>;
    })()}

    <section className={"page-surface" + (panel ? " panel-open" : "")}>
      {panel && <button type="button" className="panel-scrim" aria-label="Menü schließen" onClick={() => void showPanel(null)}/>}
      {isStart && <section className="start-page">
        <div className="hero-mark"><Logo/></div>
        <p className="overline">{t("SCHNELL · FOKUSSIERT · DEINS", "FAST · FOCUSED · YOURS")}</p>
        <h1>{t("Dein Web. Ohne Umwege.", "Your web. Straight ahead.")}</h1>
        <p className="hero-subtitle">{t("Ein klarer Browser für Arbeit, Spiel und alles dazwischen.", "A focused browser for work, play and everything between.")}</p>
        <form className="start-search" onSubmit={(event) => { event.preventDefault(); void navigate(homeSearch); }}>
          <Search size={18}/><input value={homeSearch} onChange={(event) => setHomeSearch(event.target.value)} placeholder={`${t("Mit", "Search with")} ${settings.searchEngine === "duckduckgo" ? "DuckDuckGo" : settings.searchEngine[0].toUpperCase() + settings.searchEngine.slice(1)} ${settings.language === "de" ? "suchen" : ""}`} aria-label={t("Im Web suchen", "Search the web")}/><button type="submit" aria-label={t("Suchen", "Search")}><ArrowRight size={17}/></button>
        </form>
        <div className="quick-links">
          {shortcuts.map((item) => <div key={item.id} className="quick-link" draggable title="Zum Verschieben ziehen" onDragStart={(event) => { draggedShortcutId.current = item.id; event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "move"; }} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }} onDrop={(event) => { event.preventDefault(); void moveShortcut(event.dataTransfer.getData("text/plain") || item.id); }}>
            <button className="quick-link-open" type="button" onClick={() => void navigate(item.url)}>
              {item.id === "youtube" ? <AudioLines size={16}/> : item.id === "brave-search" ? <Search size={16}/> : item.id === "wikipedia" ? <Globe2 size={16}/> : item.id === "github" ? <ExternalLink size={16}/> : <Globe2 size={16}/>}
              <span>{item.label}</span><ArrowRight size={13}/>
            </button>
            {item.id.startsWith("custom-") && <button className="quick-link-remove" type="button" aria-label={`${item.label} entfernen`} title="Schnellzugriff entfernen" onClick={() => void removeShortcut(item.id)}><X size={12}/></button>}
          </div>)}
          <button className="quick-link-add" type="button" onClick={() => setShortcutFormOpen((open) => !open)}><Plus size={15}/><span>{t("Hinzufügen", "Add")}</span></button>
        </div>
        {shortcutFormOpen && <form className="shortcut-form" onSubmit={(event) => void addShortcut(event)}>
          <input value={shortcutLabel} onChange={(event) => setShortcutLabel(event.target.value)} maxLength={30} placeholder="Name" aria-label="Name des Schnellzugriffs" required/>
          <input value={shortcutUrl} onChange={(event) => setShortcutUrl(event.target.value)} placeholder="https://beispiel.de" aria-label="Adresse des Schnellzugriffs" required/>
          <button type="submit">{t("Speichern", "Save")}</button><button type="button" onClick={() => setShortcutFormOpen(false)} aria-label={t("Abbrechen", "Cancel")}><X size={14}/></button>
        </form>}
        <div className="start-footer"><span><i/> Native WebView · Tauri + Rust</span><span>{t("Fokus statt Ballast", "Focus without clutter")}</span></div>
      </section>}
      {!isStart && activeTab?.sleeping && <div className="sleeping-card"><div className="sleep-glyph"><Compass size={20}/></div><strong>{pageTitle} ruht gerade</strong><span>Beim Wechsel wird die Seite erneut geladen. Nicht gespeicherte Seitenzustände können verloren sein.</span><button type="button" onClick={() => void activateTab(activeTab.id)}>Seite laden <ArrowRight size={15}/></button></div>}
      {panel === "more" && <section className="floating-panel more-panel"><div className="panel-title"><span>VELOCE</span><button type="button" className="close-panel" onClick={() => void showPanel(null)} aria-label="Schließen"><X size={15}/></button></div>
        <button type="button" disabled={!activeTab} onClick={() => activeTab && void toggleImportantTab(activeTab.id)}><LockKeyhole size={16}/>{activeTab?.pinned ? "Wichtigen Tab lösen" : isYouTubeHost(activeTab?.url ?? "") ? "YouTube-Upload schützen" : "Tab als wichtig markieren"}</button>
        {activeTab && isYouTubeHost(activeTab.url) && <p className="menu-footnote">Schützt den YouTube- oder Studio-Tab vor automatischem Schlafen und Verwerfen während eines Uploads. Die Website selbst kann Uploads weiterhin abbrechen.</p>}
        <button type="button" onClick={() => void showPanel("settings")}><Settings2 size={16}/>{t("Einstellungen", "Settings")}</button>
        <button type="button" onClick={() => void showPanel("settings", "updates")}><RefreshCw size={16}/>Updates{updates.result.kind === "available" && <span className="shortcut-hint">Verfügbar</span>}</button>
        <button type="button" onClick={() => void showPanel("downloads")}><Download size={16}/>Downloads</button>
        {IS_ANDROID_RUNTIME && activeTab && <button type="button" onClick={() => void invoke("share_page", { url: activeTab.url, title: activeTab.title || "Veloce" }).then(() => showPanel(null)).catch((reason) => report(`Teilen-Menü konnte nicht geöffnet werden: ${String(reason)}`))}><Share2 size={16}/>Seite teilen</button>}
        <button type="button" onClick={() => void showPanel("bookmarks")}><Bookmark size={16}/>{t("Lesezeichen", "Bookmarks")}</button>
        <button type="button" onClick={openGooglePasswordManager}><LockKeyhole size={16}/>Google Passwortmanager</button>
        <div className="menu-divider"/>
        <button type="button" onClick={() => void openTab()}><Plus size={16}/>{t("Neuer Tab", "New tab")} <span className="shortcut-hint">Ctrl+T</span></button>
        <p className="menu-footnote">Browserdaten bleiben lokal in deinem Veloce-Profil.</p>
      </section>}
      {panel === "bookmarks" && <section className="floating-panel more-panel bookmarks-panel"><div className="panel-title"><span>LESEZEICHEN</span><button type="button" className="close-panel" onClick={() => void showPanel(null)} aria-label="Schließen"><X size={15}/></button></div>
        {bookmarks.length ? bookmarks.map((bookmark) => <div className="bookmark-entry" key={bookmark.id}><button type="button" className="bookmark-open" title={bookmark.url} onClick={() => void navigate(bookmark.url)}><Bookmark size={14}/><span><strong>{bookmark.title}</strong><small>{hostOf(bookmark.url)}</small></span></button><button type="button" className="bookmark-remove" aria-label={`${bookmark.title} entfernen`} title="Lesezeichen entfernen" onClick={() => { void invoke<BookmarkEntry[]>("set_bookmark", { url: bookmark.url, title: bookmark.title, saved: false }).then(setBookmarks).catch((reason) => report(`Lesezeichen konnte nicht entfernt werden: ${String(reason)}`)); }}><X size={13}/></button></div>) : <p className="menu-footnote">Noch keine Lesezeichen. Speichere eine Seite über das Lesezeichen-Symbol in der Browserleiste.</p>}
      </section>}
      {panel === "downloads" && <section className="floating-panel more-panel downloads-panel"><div className="panel-title"><span>DOWNLOADS</span><div className="download-panel-actions"><button type="button" className="clear-downloads" disabled={!downloads.length} onClick={() => { void invoke("clear_download_history").catch((reason) => report(`Downloadliste konnte nicht geleert werden: ${String(reason)}`)); }} title="Einträge entfernen, heruntergeladene Dateien bleiben erhalten">Liste leeren</button><button type="button" className="close-panel" onClick={() => void showPanel(null)} aria-label="Schließen"><X size={15}/></button></div></div>
        {downloads.length ? <div className="download-list">{[...downloads].reverse().map((item) => <button type="button" className="download-entry" key={item.id} title={item.status === "completed" ? "Doppelklicken, um die Datei mit der Standard-App zu öffnen" : item.path} disabled={item.status !== "completed"} onDoubleClick={() => { void invoke("open_downloaded_file", { id: item.id }).then(() => showToast("Öffnen an System-App übergeben")).catch((reason) => report(`Download konnte nicht geöffnet werden: ${String(reason)}`)); }} aria-label={`${item.fileName}. ${item.status === "completed" ? "Doppelklicken zum Öffnen." : "Download nicht abgeschlossen."}`}>
          <span className={"download-state-icon " + item.status}>{item.status === "downloading" ? <RefreshCw size={14} className="spin"/> : item.status === "completed" ? <Check size={14}/> : <X size={14}/>}</span>
          <span className="download-entry-copy"><strong>{item.fileName}</strong><small>{item.status === "downloading" ? `Läuft seit ${elapsedDownload(item.startedAtMs, downloadClock)} · Größe und Restzeit nicht verfügbar` : item.status === "completed" ? "Abgeschlossen · Doppelklick zum Öffnen" : "Abgebrochen oder fehlgeschlagen"}</small><small className="download-entry-path">{item.path}</small><small>Beginn: {new Date(item.startedAtMs).toLocaleString()}</small></span>
        </button>)}</div> : <p className="menu-footnote">Noch keine Downloads. Heruntergeladene Dateien werden im Downloadordner gespeichert.</p>}
        <p className="menu-footnote">Download-Einträge liegen lokal im Veloce-Profil. „Liste leeren“ löscht nur die Einträge, nicht die Dateien.</p>
      </section>}
      {panel === "settings" && <section className="floating-panel settings-panel">
        <div className="panel-title"><span>{t("EINSTELLUNGEN", "SETTINGS")} · {sectionName(settingsSection, currentSectionLabel).toUpperCase()}</span><button type="button" className="close-panel" onClick={() => void showPanel(null)} aria-label={t("Schließen", "Close")}><X size={15}/></button></div>
        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Einstellungskategorien">
            {SETTING_SECTIONS.map(([key, label]) => <button type="button" key={key} className={settingsSection === key ? "active" : ""} onClick={() => setSettingsSection(key)}>{sectionName(key, label)}</button>)}
          </nav>
          <div className="settings-content">
            {settingsSection === "updates" && <>
              <h2>Updates</h2>
              {!IS_WINDOWS_RUNTIME && <div className="update-card"><strong>{IS_ANDROID_RUNTIME ? "Android APK" : t("Linux-Paket", "Linux package")}</strong><small>{t("Die Suche prüft offizielle GitHub-Releases. Download und Installation erfolgen erst nach deiner Auswahl. Android-Updates benötigen dieselbe Paket-ID und denselben Signaturschlüssel. Die derzeitige Test-APK kann wegen wechselnder Debug-Signaturen ein vorhandenes Paket möglicherweise nicht ersetzen. Linux-Pakete werden mit dem Paketmanager oder als AppImage aktualisiert.", "The check uses official GitHub releases. Download and installation only begin after your choice. Android updates require the same package ID and signing key. The current test APK may not replace an existing build because debug signing keys change. Update Linux packages through the package manager or use the AppImage.")}</small></div>}
              <label className="setting-row">
                <span><strong>{t("Automatisch nach Updates suchen", "Check for updates automatically")}</strong><small>{t("Prüft einmal pro Start, sobald Veloce eine Minute sichtbar ist. Im Gaming-Modus und im Video-Vollbild pausiert die automatische Suche.", "Checks once per launch after Veloce has been visible for one minute. Checks pause in gaming mode and video fullscreen.")}</small></span>
                <input type="checkbox" checked={settings.autoCheckUpdates} onChange={(event) => {
                  void updateSettings({ ...settings, autoCheckUpdates: event.target.checked });
                }}/>
              </label>
              <div className="update-card">
                {updates.version && <strong>{t("Installierte Version", "Installed version")} {updates.version}</strong>}
                <div role="status" aria-live="polite">
                  {updates.result.kind === "checking" && t("Veloce prüft die GitHub-Releases …", "Checking GitHub releases …")}
                  {updates.result.kind === "current" && t("Für diese Plattform ist keine neuere Version verfügbar.", "No newer version is available for this platform.")}
                  {updates.result.kind === "available" && `${updates.result.update.platform ?? "Windows x64"} · ${t("Version", "version")} ${updates.result.update.version} · ${mib(updates.result.update.size)} · ${t("Quelle", "Source")}: GitHub Releases`}
                  {updates.result.kind === "installing" && t("Setup wird heruntergeladen und geprüft …", "Downloading and verifying installer …")}
                  {updates.result.kind === "launched" && t("Das geprüfte Setup wurde geöffnet.", "Verified installer opened.")}
                  {updates.result.kind === "error" && updates.result.message}
                  {updates.result.kind === "idle" && t("Die Suche lädt nur Releaseinformationen von GitHub.", "The check only loads release metadata from GitHub.")}
                </div>
                <div className="update-actions">
                  <button type="button" className="extension-check" disabled={updateBusy} onClick={() => void updates.check()}>
                    <RefreshCw size={14}/>{t("Nach Updates suchen", "Check for updates")}
                  </button>
                  {updates.result.kind === "available" && <button type="button" className="extension-check" onClick={() => {
                    if (IS_WINDOWS_RUNTIME) void updates.install();
                    else if (updates.result.kind === "available" && updates.result.update.url) void openTab(updates.result.update.url);
                  }}>
                    <Download size={14}/>{IS_WINDOWS_RUNTIME ? t("Herunterladen und installieren", "Download and install") : t("Release und Pakete öffnen", "Open release and packages")}
                  </button>}
                </div>
                <small>{IS_WINDOWS_RUNTIME ? t("Der Download startet mit deinem Klick. Veloce speichert die Sitzung und schließt sich, sobald das geprüfte Setup startet. Öffne das Setup am besten nach dem Spielen.", "The download starts when you click. Veloce saves your session and closes when the verified installer starts. Install after gaming.") : t("Die Updatesuche lädt nur Metadaten. Öffne das Release, wähle das passende Paket und installiere es über Android beziehungsweise deinen Linux-Paketmanager. Veloce installiert es nicht selbst.", "The check only loads metadata. Open the release, choose your package and install it through Android or your Linux package manager. Veloce does not install it for you.")}</small>
              </div>
            </>}
            {settingsSection === "general" && <>
              <h2>{t("Allgemein", "General")}</h2>
              <label className="setting-row"><span><strong>{t("Sprache / Language", "Language / Sprache")}</strong><small>{t("Sprache der Browseroberfläche. Webseiten behalten ihre eigene Sprache.", "Language of the browser interface. Websites retain their own language.")}</small></span><select value={settings.language} onChange={(event) => changeSettings({language:event.target.value as SettingsData["language"]})}><option value="de">Deutsch</option><option value="en">English</option></select></label>
              <label className="setting-row"><span><strong>{t("Suchmaschine", "Search engine")}</strong><small>{t("Für Adresszeile und Startseite.", "For the address bar and home page.")}</small></span><select value={settings.searchEngine} onChange={(event) => changeSettings({searchEngine:event.target.value})}><option value="duckduckgo">DuckDuckGo</option><option value="brave">Brave Search</option><option value="google">Google</option><option value="bing">Bing</option></select></label>
              <label className="setting-row"><span><strong>{t("Passwörter speichern und ausfüllen", "Save and fill passwords")}</strong><small>{IS_WINDOWS_RUNTIME ? t("WebView2 zeigt beim Anmelden Speichern/Aktualisieren an und füllt gespeicherte Logins auf passenden Seiten aus. Gilt für das Veloce-Profil.", "WebView2 offers to save or update logins and fills saved credentials on matching sites. Applies to this Veloce profile.") : `${ENGINE_LABEL} bietet auf dieser Plattform keine integrierte Passwortspeicherung durch Veloce; Websites können ihre eigene Anmeldeverwaltung anbieten.`}</small></span><input type="checkbox" checked={settings.passwordAutosave} onChange={(event) => changeSettings({passwordAutosave:event.target.checked})}/></label>
              <button type="button" className="extension-check" onClick={openGooglePasswordManager}><LockKeyhole size={14}/>{t("Google Passwortmanager im Web öffnen", "Open Google Password Manager on the web")}</button>
              <div className="restart-note">{t(`Google-Konto-Synchronisierung ist nicht in Veloce integriert. Google-Passwörter lassen sich auf passwords.google.com verwalten; ${ENGINE_LABEL} synchronisiert sie nicht automatisch mit diesem Konto.`, `Google account sync is not integrated into Veloce. You can manage Google passwords at passwords.google.com; ${ENGINE_LABEL} does not automatically sync them with this account.`)}</div>
              <label className="setting-row"><span><strong>{t("Letzte Tabs beim Start wiederherstellen", "Restore previous tabs on startup")}</strong><small>{t("Speichert Tab-Adressen und stellt sie beim nächsten Start wieder her. YouTube-Videoseiten werden dabei durch die YouTube-Startseite ersetzt.", "Saves tab addresses and restores them on the next launch. YouTube video pages are replaced by the YouTube home page.")}</small></span><input type="checkbox" checked={settings.restoreSession} onChange={(event) => changeSettings({restoreSession:event.target.checked})}/></label>
              <button type="button" className="extension-check" onClick={() => void configureDefaultBrowser()}><Globe2 size={14}/>{t("Als Standardbrowser festlegen", "Set as default browser")}</button>
              <div className="restart-note">{IS_WINDOWS_RUNTIME ? "Veloce wird bei der Installation für HTTP- und HTTPS-Links registriert. Diese Schaltfläche öffnet die Windows-Seite für Standard-Apps; die Auswahl bestätigt Windows." : IS_ANDROID_RUNTIME ? "Android öffnet die Systemauswahl für den Standardbrowser. Bestätige Veloce dort selbst." : "Unter Linux benötigt diese Aktion das installierte DEB- oder RPM-Paket. Sie setzt HTTP und HTTPS über xdg-mime und prüft die Zuordnung; manche Desktop-Umgebungen verlangen zusätzlich eine Auswahl in ihren Systemeinstellungen. Ein nicht integriertes AppImage wird nicht automatisch registriert."}</div>
              <div className="capability-note"><Compass size={16}/><span><strong>Lokales Profil</strong><small>Veloce speichert Einstellungen und Sitzung im lokalen App-Datenordner. Das Profil verwendet die native {ENGINE_LABEL}-Laufzeit der jeweiligen Plattform.</small></span></div>
            </>}
            {settingsSection === "appearance" && <>
              <h2>{t("Aussehen", "Appearance")}</h2>
              <label className="setting-row"><span><strong>Design</strong><small>{t("Liquid Glass nutzt ruhige transparente Flächen mit dezentem Licht; die anderen Designs bleiben erhalten.", "Liquid Glass uses calm translucent surfaces and subtle light; the other designs remain available.")}</small></span><select value={settings.design} onChange={(event) => changeSettings({design:event.target.value as SettingsData["design"]})}><option value="liquid_glass">Liquid Glass</option><option value="dark_side">Dark Side</option><option value="new">{t("Neu", "New")}</option><option value="classic">{t("Klassisch", "Classic")}</option></select></label>
              {settings.design === "liquid_glass" && <>
                <label className="setting-row"><span><strong>{t("Glasintensität", "Glass intensity")}</strong><small>{t("0 % ist deckend und ruhig; 100 % zeigt den stärksten Glaseffekt. Die Schrift bleibt lesbar.", "0% is opaque and calm; 100% shows the strongest glass effect. Text remains legible.")}</small></span><span className="glass-range"><input type="range" min={0} max={100} step={1} value={glassPreview} onChange={(event) => setGlassPreview(Number(event.target.value))} onPointerUp={(event) => changeSettings({glassIntensity:Number(event.currentTarget.value)})} onKeyUp={(event) => changeSettings({glassIntensity:Number(event.currentTarget.value)})} onBlur={(event) => { if (Number(event.currentTarget.value) !== settings.glassIntensity) changeSettings({glassIntensity:Number(event.currentTarget.value)}); }} aria-label={t("Glasintensität", "Glass intensity")}/><output>{glassPreview} %</output></span></label>
                <label className="setting-row"><span><strong>{t("Glasfarbton", "Glass tint")}</strong><small>{t("Neutral bleibt nahezu schwarz; Warm und Violett setzen nur einen dezenten Farbstich.", "Neutral stays nearly black; Warm and Violet add only a subtle tint.")}</small></span><select value={settings.glassTint} onChange={(event) => changeSettings({glassTint:event.target.value as SettingsData["glassTint"]})}><option value="neutral">{t("Neutral / Schwarz", "Neutral / black")}</option><option value="warm">{t("Warm", "Warm")}</option><option value="violet">{t("Violett", "Violet")}</option></select></label>
              </>}
              <label className="setting-row"><span><strong>{t("Darstellung von Ein/Aus-Optionen", "On/off control style")}</strong><small>{t("Ändert nur die Darstellung der Schalter in Veloce; ihre Wirkung bleibt gleich.", "Only changes the appearance of controls in Veloce; their behavior stays the same.")}</small></span><select value={settings.controlStyle} onChange={(event) => changeSettings({controlStyle:event.target.value as SettingsData["controlStyle"]})}><option value="checkbox">{t("Kästchen mit Haken", "Checkbox")}</option><option value="switch">{t("Schiebeschalter", "Switch")}</option><option value="button">{t("Ein/Aus-Schaltfläche", "On/off button")}</option></select></label>
              {IS_ANDROID_RUNTIME && <label className="setting-row"><span><strong>{t("Browserleiste", "Browser bar")}</strong><small>{t("Leiste für die Bedienung mit einer Hand oben oder unten platzieren.", "Place the bar at the top or bottom for one-handed use.")}</small></span><select value={settings.addressBarPosition} onChange={(event) => changeSettings({addressBarPosition:event.target.value as SettingsData["addressBarPosition"]})}><option value="top">{t("Oben", "Top")}</option><option value="bottom">{t("Unten", "Bottom")}</option></select></label>}
              <label className="setting-row"><span><strong>{t("Oberflächenstil", "Surface style")}</strong><small>{t("Graphit nutzt dunkle Grautöne; OLED setzt auf nahezu reines Schwarz.", "Graphite uses dark gray; OLED uses nearly pure black.")}</small></span><select value={settings.theme} onChange={(event) => changeSettings({theme:event.target.value as SettingsData["theme"]})}><option value="graphite">{t("Graphit", "Graphite")}</option><option value="oled">{t("OLED-Schwarz", "OLED black")}</option></select></label>
              <label className="setting-row"><span><strong>{t("Akzentfarbe", "Accent color")}</strong><small>{t("Ändert Hervorhebungen und Fokusfarben in Veloce.", "Changes highlights and focus colors in Veloce.")}</small></span><select value={settings.accentColor} onChange={(event) => changeSettings({accentColor:event.target.value as SettingsData["accentColor"]})}><option value="violet">{t("Violett", "Violet")}</option><option value="cyan">Cyan</option><option value="orange">Orange</option><option value="green">{t("Grün", "Green")}</option></select></label>
            </>}
            {settingsSection === "tabs" && <>
              <h2>Tabs</h2>
              <label className="setting-row"><span><strong>{t("Hintergrundtabs nach Ruhezeit verwerfen", "Discard idle background tabs")}</strong><small>{t("Schließt eine inaktive WebView. Beim Wechsel wird die Adresse neu geladen; temporärer Seitenzustand kann verloren gehen. Angeheftete und aktive Tabs bleiben erhalten.", "Closes an inactive WebView. Switching back reloads the address and temporary page state may be lost. Pinned and active tabs stay open.")}</small></span><select value={settings.sleepAfterMinutes} onChange={(event) => changeSettings({sleepAfterMinutes:Number(event.target.value)})}><option value={0}>{t("Aus", "Off")}</option>{[1,2,3,5,10,15,30,60].map((n) => <option key={n} value={n}>{n} {t(n === 1 ? "Minute" : "Minuten", n === 1 ? "minute" : "minutes")}</option>)}</select></label>
               <p className="settings-explainer">{IS_WINDOWS_RUNTIME ? "WebView2 bietet keine universelle, sichere Pause für beliebige Seitenskripte. Veloce verwirft daher nur die native Ansicht nach Ablauf der Ruhezeit." : `${ENGINE_LABEL} bietet keine universelle, sichere Pause für beliebige Seitenskripte. Veloce verwirft daher nur die native Ansicht nach Ablauf der Ruhezeit.`}</p>
            </>}
            {settingsSection === "privacy" && <>
              <h2>{t("Datenschutz", "Privacy")}</h2>
               <label className="setting-row"><span><strong>{t("Tracker- und bekannte Werbedomainen blockieren", "Block tracker and known advertising domains")}</strong><small>{IS_LINUX_RUNTIME ? "Unter Linux blockiert die Einstellung bekannte Tracker-Hauptnavigationen und aktiviert den begrenzten WebKitGTK-Seitenfilter. Sie ersetzt keine vollständige Browser-Erweiterung." : t("Blockiert bekannte Tracker nur, wenn sie als Hauptadresse geöffnet werden. Unterressourcen einer Webseite werden damit nicht vollständig gefiltert.", "Blocks known trackers when opened as the main address. Page subresources are not fully filtered.")}</small></span><input type="checkbox" checked={settings.trackingProtection} onChange={(event) => changeSettings({trackingProtection:event.target.checked})}/></label>
               <p className="settings-explainer">{IS_LINUX_RUNTIME ? "Linux-Nativschutz ist lokal und wird beim Umschalten auf vorhandene Seiten angewendet. Eine Website kann weiterhin eigene Verbindungen herstellen, die nicht von der begrenzten Liste erfasst werden." : "Webseiten und Erweiterungen können eigene Netzwerkverbindungen verwenden. Diese Option ist kein vollständiger Inhaltsblocker."}</p>
              {IS_WINDOWS_RUNTIME && <>
                <button type="button" className="extension-check" disabled={clearingProfileData !== null} onClick={() => void clearProfileData("site")}>{clearingProfileData === "site" ? "WebView2 löscht Websitedaten …" : "Cookies und Websitedaten löschen"}</button>
                <p className="settings-explainer">Gilt für alle Websites im Veloce-WebView2-Profil. Du wirst möglicherweise abgemeldet. Offene Seiten können Daten erneut anlegen. Lesezeichen, gespeicherte Passwörter und Veloce-Einstellungen werden dabei nicht gelöscht.</p>
                <button type="button" className="extension-check" disabled={clearingProfileData !== null} onClick={() => void clearProfileData("cache")}>{clearingProfileData === "cache" ? "WebView2 löscht Cache …" : "Datenträgercache löschen"}</button>
                <p className="settings-explainer">Entfernt zwischengespeicherte Webinhalte. Der Cache bleibt danach aktiv; Websites können beim nächsten Besuch zunächst langsamer laden.</p>
              </>}
            </>}
            {settingsSection === "performance" && <>
              <h2>{t("Leistung", "Performance")}</h2>
              <label className="setting-row"><span><strong>{t("Leistungsprofil", "Performance profile")}</strong><small>{t("Passt Hintergrundtab-Ruhe und WebView-Speicherziel an. Kein Profil begrenzt Webseiten auf feste RAM-Werte.", "Adjusts background tab sleep and WebView memory targets. No profile enforces a fixed RAM limit.")}</small></span><select value={settings.performanceProfile} onChange={(event) => event.target.value !== "custom" && chooseProfile(event.target.value as Exclude<SettingsData["performanceProfile"], "custom">)}><option value="balanced">{t("Ausgewogen", "Balanced")}</option><option value="memory_saver">{t("Ressourcenschonend", "Memory saver")}</option><option value="smooth_video">{t("Flüssige Wiedergabe", "Smooth playback")}</option><option value="gaming">Gaming</option><option value="custom">{t("Benutzerdefiniert", "Custom")}</option></select></label>
               <label className="setting-row"><span><strong>{t("Stille Hintergrundtabs pausieren", "Suspend silent background tabs")}</strong><small>{IS_WINDOWS_RUNTIME ? t("Verbirgt inaktive Tabs sofort und nutzt WebView2 TrySuspend plus das niedrige Speicherziel, wenn weder Video noch Audio wiedergegeben wird. Beim Wechsel wird die Seite vor dem Anzeigen fortgesetzt. WebView2 kann eine Pause ablehnen.", "Hides inactive tabs and uses WebView2 TrySuspend with a low memory target when no audio or video is playing. Tabs resume before being shown. WebView2 may refuse suspension.") : `Verbirgt inaktive Tabs nach der eingestellten Ruhezeit. ${ENGINE_LABEL} bietet auf dieser Plattform keine WebView2-TrySuspend-API; der Tab wird beim Wechsel sicher neu geladen, sofern er verworfen wurde.`}</small></span><input type="checkbox" checked={settings.memorySaver} onChange={(event) => changeSettings({memorySaver:event.target.checked})}/></label>
               <p className="settings-explainer">{IS_WINDOWS_RUNTIME ? "TrySuspend pausiert Seitenskripte, Timer und Animationen bestmöglich. Bereits laufende Netzwerkanfragen können trotzdem fertiglaufen. WebView2 ordnet Renderer nicht zuverlässig einzelnen Tabs zu; Veloce senkt deshalb keine Windows-Prozesspriorität, die auch aktive Seiten ausbremsen könnte." : `${ENGINE_LABEL} bietet keine universelle sichere Pause für beliebige Seitenskripte. Veloce verwirft inaktive native Ansichten nur nach der konfigurierten Ruhezeit.`}</p>
              <label className="setting-row"><span><strong>{t("Browseroberflächen-Animationen reduzieren", "Reduce browser interface motion")}</strong><small>{t("Schaltet Animationen und Übergänge der Veloce-Oberfläche weitgehend ab. Animationen auf Webseiten bleiben unverändert.", "Disables most Veloce interface animations and transitions. Website animations are unchanged.")}</small></span><input type="checkbox" checked={settings.reduceMotion} onChange={(event) => changeSettings({reduceMotion:event.target.checked})}/></label>
              <label className="setting-row"><span><strong>{t("Hardwarebeschleunigung", "Hardware acceleration")}</strong><small>{t("Aktiv und fest eingeschaltet für Video, WebGL und flüssige Darstellung. Veloce setzt kein GPU-Deaktivierungsflag; WebView2 wählt den passenden GPU-Pfad.", "Enabled for video, WebGL and smooth rendering. Veloce does not disable the GPU; WebView2 chooses the appropriate GPU path.")}</small></span><input type="checkbox" checked={settings.hardwareAcceleration} disabled aria-label={t("Hardwarebeschleunigung ist aktiv", "Hardware acceleration is enabled")}/></label>
              <div className="restart-note">Der WebView2-Datenträgercache bleibt im gemeinsamen Browserprofil aktiv. Veloce ändert keine Windows-Energie- oder Grafikeinstellungen und nutzt keine experimentellen Browserflags.</div>
              <button type="button" className="extension-check" disabled={measuringMemory} onClick={() => void measureMemory()}><RefreshCw size={14} className={measuringMemory ? "spin" : ""}/>{measuringMemory ? "WebView2-Prozesse werden gemessen …" : "Verbrauch jetzt messen"}</button>
              {memorySnapshot && <div className="memory-card">
                <div><strong>Veloce + zugehörige WebView2-Prozesse</strong><span>Working Set {mib(memorySnapshot.workingSetBytes)} · privates Commit {mib(memorySnapshot.privateCommitBytes)}</span></div>
                <div><strong>{memorySnapshot.processCount} Prozesse erfasst</strong><span>{memorySnapshot.webviewProcessCount} WebView2-Prozesse gemeldet · {memorySnapshot.inaccessibleProcessCount} nicht messbar</span></div>
                <small>Momentaufnahme. Working-Set-Summen können gemeinsam genutzte Seiten enthalten; GPU-Speicher ist nicht enthalten. Einzelne Tabs/Erweiterungen werden von WebView2 nicht zuverlässig einem eigenen Prozess zugeordnet.</small>
                <details><summary>Prozessdetails</summary>{memorySnapshot.processes.map((process) => <div className="memory-process" key={process.pid}><span>{process.kind} · PID {process.pid}</span><span>{mib(process.workingSetBytes)} / {mib(process.privateCommitBytes)}</span></div>)}</details>
              </div>}
            </>}
            {settingsSection === "video" && <>
              <h2>{t("Video & Medien", "Video & media")}</h2>
              <label className="setting-row"><span><strong>{t("Unterstützte Videos an der letzten Stelle fortsetzen", "Resume supported videos")}</strong><small>{t("Speichert Positionen anderer unterstützter Videoseiten lokal. YouTube-Positionen werden grundsätzlich nicht gespeichert; wiederhergestellte YouTube-Videotabs öffnen die Startseite.", "Stores playback positions for other supported sites locally. YouTube positions are never stored; restored YouTube video tabs open the home page.")}</small></span><input type="checkbox" checked={settings.resumeVideoPlayback} onChange={(event) => changeSettings({resumeVideoPlayback:event.target.checked})}/></label>
              <label className="setting-row"><span><strong>{t("YouTube-Hinweis „Kommt es zu Unterbrechungen?“ ausblenden", "Hide YouTube interruption notice")}</strong><small>{t("Verbirgt nur diese Hinweisblase. Werbe- und SponsorBlocker, Videoanfragen und Wiedergabe bleiben unverändert. Das Ausblenden beschleunigt den Start nicht.", "Only hides this notice. Ad blocking, SponsorBlock, video requests and playback are unchanged. Hiding it does not speed up loading.")}</small></span><input type="checkbox" checked={settings.youtubeHideInterruptions} onChange={(event) => changeSettings({youtubeHideInterruptions:event.target.checked})}/></label>
              <label className="setting-row"><span><strong>{t("YouTube-Bild auf Playerfläche zuschneiden", "Crop YouTube video to fill player")}</strong><small>{t("Füllt den Videobereich durch Beschnitt. Bildränder können fehlen; originale Balken bleiben möglich. Betrifft weder Qualität noch Netzwerkrequests.", "Crops video edges to fill the player. Original bars may remain. Does not change quality or network requests.")}</small></span><input type="checkbox" checked={settings.youtubeVideoFill} onChange={(event) => changeSettings({youtubeVideoFill:event.target.checked})}/></label>
              {IS_WINDOWS_RUNTIME && <div className="youtube-diagnostics">
                <div className="youtube-diagnostics-heading"><strong>YouTube-Ladezeiten</strong><button type="button" onClick={() => setYoutubeMetrics([])} disabled={!youtubeMetrics.length}>Leeren</button></div>
                <p>Die Messung gilt für den aktiven Tab und bleibt lokal im Arbeitsspeicher. Anfragen erscheinen mit gekürzter Adresse. Manche HTTP-Status und blockierte Anfragen sind nur in den Netzwerkwerkzeugen sichtbar.</p>
                {youtubeAttemptSummary && <div className="youtube-stage-summary">
                  <div><span>{youtubeAttemptSummary.from}</span><strong>{youtubeAttemptSummary.frame ? `${(youtubeAttemptSummary.frame.elapsedMs / 1000).toFixed(2)} s bis zum ersten Bild` : "Kein erstes Bild gemessen"}</strong></div>
                  {youtubeAttemptSummary.stages.map((metric) => <div key={metric.phase}><span>{YOUTUBE_METRIC_LABELS[metric.phase]}</span><strong>{metric.elapsedMs} ms</strong></div>)}
                  {youtubeAttemptSummary.frame?.frameWidth && youtubeAttemptSummary.frame.frameHeight && <div><span>Bildgröße beim Start</span><strong>{youtubeAttemptSummary.frame.frameWidth} × {youtubeAttemptSummary.frame.frameHeight}</strong></div>}
                </div>}
                {activeYoutubeMetrics.length ? <div className="youtube-metric-list">{activeYoutubeMetrics.slice(0, 12).map((metric, index) => <div className="youtube-metric-row" key={`${metric.attemptId}-${metric.phase}-${index}`}>
                  <span>{YOUTUBE_METRIC_LABELS[metric.phase] ?? metric.phase}<small>{metric.phase === "slow-resource" ? `${metric.resourceHost} · ${metric.resourcePath} · ${metric.resourceType}` : metric.source === "click" ? "ab Videoklick" : "ab Dokumentstart oder Seitenwechsel"}</small></span>
                  <strong>{metric.phase === "slow-resource" ? `${metric.resourceDurationMs} ms · ${metric.responseStatus ? `HTTP ${metric.responseStatus}` : "HTTP-Status unbekannt"}` : metric.phase === "media-error" ? `Medienfehler ${metric.mediaError ?? "unbekannt"}` : `${metric.elapsedMs} ms`}</strong>
                </div>)}</div> : <div className="youtube-metrics-empty">Noch keine YouTube-Messwerte. YouTube öffnen und ein Video anklicken; die Messung erscheint hier.</div>}
              </div>}
              <div className="capability-note"><AudioLines size={16}/><span><strong>Website-Player steuert Qualität und Ton</strong><small>Veloce setzt keine universelle Videoauflösung, Bildrate oder Lautstärkenormalisierung durch: {ENGINE_LABEL} und die jeweilige Website stellen dafür keine verlässliche allgemeine Steuerung bereit. YouTube-Qualität bitte im Player wählen; Änderungen hier verändern keine Videoanfragen.</small></span></div>
            </>}
            {settingsSection === "extensions" && <>
              <h2>{t("Erweiterungen", "Extensions")}</h2>
              {IS_ANDROID_RUNTIME ? <>
                <p className="settings-explainer">Android System WebView unterstützt keine Chrome-Erweiterungen. uBlock Origin Lite, SponsorBlock und Chrome-Web-Store-Installationen werden auf Android nicht als installiert oder aktiv angezeigt.</p>
                <div className="extension-list">
                  {(extensionStatuses.length ? extensionStatuses : [
                    {key:"ublock-origin-lite",id:"",name:"uBlock Origin Lite",bundledVersion:"2026.1116.1650",installed:false,enabled:false,removable:false,detail:"Nicht für Android System WebView verfügbar."},
                    {key:"sponsorblock",id:"",name:"SponsorBlock",bundledVersion:"6.1.7",installed:false,enabled:false,removable:false,detail:"Nicht für Android System WebView verfügbar."},
                  ]).map((extension) => <div className="extension-card" key={extension.key}>
                    <div className="extension-card-heading"><strong>{extension.name}</strong><span className="extension-badge">Nicht unterstützt</span></div>
                    <small>{extension.detail}</small>
                  </div>)}
                </div>
                <div className="capability-note"><ShieldCheck size={16}/><span><strong>Native Filter sind begrenzt</strong><small>Die Android-Version nutzt die System-WebView ohne Extension-API. Der vorhandene Schutz blockiert nur bekannte Tracking-Domain-Navigationen und ersetzt keinen vollständigen uBlock-Filter oder SponsorBlock.</small></span></div>
              </> : <>
              <p className="settings-explainer">{IS_WINDOWS_RUNTIME ? "Installations-, Aktivierungs- und Fehlerstatus werden direkt von WebView2 gelesen. Chrome-Web-Store-Installationen über dessen Webseite werden nicht vorgetäuscht." : "Linux verwendet WebKitGTK 4.1 statt WebView2. Der Status unten unterscheidet echte Linux-Funktionen von nicht unterstützten Chrome-Erweiterungen; Veloce behauptet keine uBlock- oder SponsorBlock-Installation."}</p>
              {IS_WINDOWS_RUNTIME && <>
                <button type="button" className="extension-check" onClick={() => void openTab("https://chromewebstore.google.com/")}><ExternalLink size={14}/>Chrome Web Store durchsuchen</button>
                <p className="settings-explainer">Der Store kann zum Stöbern geöffnet werden. WebView2 akzeptiert Erweiterungen aus entpackten lokalen Ordnern; der Store-Button „Zu Chrome hinzufügen“ installiert nicht in Veloce. Prüfe die Runtime und Manifest-Berechtigungen vor dem Hinzufügen.</p>
              </>}
              <div className="extension-list">
                {(extensionStatuses.length ? extensionStatuses : [
                  {key:"ublock-origin-lite",id:"",name:"uBlock Origin Lite",bundledVersion:"2026.1116.1650",installed:false,enabled:false,removable:false,detail:"Status noch nicht geprüft"},
                  {key:"sponsorblock",id:"",name:"SponsorBlock",bundledVersion:"6.1.7",installed:false,enabled:false,removable:false,detail:"Status noch nicht geprüft"},
                ]).map((extension) => <div className="extension-card" key={extension.key}>
                  <div className="extension-card-heading"><strong>{extension.name}</strong><span className={"extension-badge" + (extension.enabled ? " active" : "") + (!extension.installed && !extension.detail.toLowerCase().includes("noch nicht") && !extension.detail.toLowerCase().includes("ausstehend") ? " failed" : "")}>{extension.enabled ? "Aktiv" : extension.installed ? "Deaktiviert" : "Nicht installiert"}</span></div>
                  {extension.bundledVersion && <small>{extension.key.startsWith("custom:") ? `Version ${extension.bundledVersion}` : `Mitgelieferte Version ${extension.bundledVersion}`}</small>}<small>{extension.detail}</small>
                  <div className="extension-actions"><button type="button" disabled={!extension.installed || !extension.id} onClick={() => void toggleExtension(extension)}>{extension.enabled ? "Deaktivieren" : "Aktivieren"}</button>{extension.removable && <button type="button" className="danger-action" onClick={() => void removeCustomExtension(extension)}>Entfernen</button>}</div>
                </div>)}
              </div>
              {IS_WINDOWS_RUNTIME ? <>
                <button type="button" className="extension-check" disabled={checkingExtensions} onClick={() => void verifyExtensions()}><RefreshCw size={14} className={checkingExtensions ? "spin" : ""}/>{checkingExtensions ? "WebView2 prüft …" : "Gebündelte Erweiterungen prüfen / installieren"}</button>
                <h3>Eigene Erweiterung hinzufügen</h3>
                <p className="settings-explainer">Wähle einen entpackten lokalen Erweiterungsordner mit manifest.json. WebView2 unterstützt die Installation über sein Profil; nicht alle Chrome-APIs sind verfügbar.</p>
                <div className="extension-import"><input aria-label="Pfad des Erweiterungsordners" value={extensionFolder} onChange={(event) => { setExtensionFolder(event.target.value); setExtensionPreview(null); }} placeholder="C:\\Pfad\\zum\\Erweiterungsordner"/><button type="button" disabled={!extensionFolder.trim()} onClick={() => void inspectExtension()}>Prüfen</button></div>
                {extensionPreview && <div className="manifest-preview"><strong>{extensionPreview.name} · {extensionPreview.version} · Manifest {extensionPreview.manifestVersion}</strong><small>Berechtigungen: {extensionPreview.permissions.join(", ") || "keine deklariert"}</small><small>Webseitenzugriff: {extensionPreview.hostPermissions.join(", ") || "keine Host-Muster deklariert"}</small><button type="button" disabled={installingExtension} onClick={() => void installCustomExtension()}>{installingExtension ? "WebView2 installiert …" : "Nach Prüfung hinzufügen"}</button></div>}
                <div className="capability-note"><ShieldCheck size={16}/><span><strong>WebView2-Unterstützung</strong><small>Eigene Erweiterungen benötigen eine unterstützte WebView2-Runtime (Erweiterungs-API ab Runtime 120). Veloce kann Chrome-Web-Store-„Hinzufügen“-Buttons nicht als Chrome installieren. Erweiterungen erhalten nur die Berechtigungen ihres Manifests; installiere nur vertrauenswürdige Dateien.</small></span></div>
              </> : <div className="capability-note"><ShieldCheck size={16}/><span><strong>Linux-Nativschutz über WebKitGTK</strong><small>Der aktive Veloce-Nativschutz filtert bekannte Werbe- und Tracking-Hosts im Seitenkontext und blockiert bekannte Tracker-Hauptnavigationen. Er ist eine begrenzte Alternative, kein vollständiger uBlock-Filter. Chrome-Erweiterungen und Chrome-Web-Store-Installation bleiben unter WebKitGTK nicht verfügbar.</small></span></div>}
              </>}
            </>}
          </div>
        </div>
      </section>}
    </section>
    {error && <div className="error-banner" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Fehlermeldung schließen"><X size={14}/></button></div>}
    {updates.notification && <div className="update-notification" role="status" aria-live="polite">
      <div className="update-notification-copy"><RefreshCw size={15}/><span><strong>Veloce {updates.notification.version} {t("ist verfügbar", "is available")}</strong><small>{IS_WINDOWS_RUNTIME ? t("GitHub hat ein geprüftes Windows-Setup veröffentlicht. Der Download startet erst nach deiner Auswahl.", "A verified Windows installer is available on GitHub. Download starts only after your choice.") : t("Ein neues Paket ist auf GitHub verfügbar. Download und Installation starten nicht automatisch.", "A new package is available on GitHub. Download and installation do not start automatically.")}</small></span></div>
      <div className="update-notification-actions"><button type="button" onClick={() => { updates.dismissNotification(); void showPanel("settings", "updates"); }}>{t("Details", "Details")}</button><button type="button" className="update-notification-close" aria-label={t("Update-Hinweis schließen", "Dismiss update notice")} onClick={updates.dismissNotification}><X size={14}/></button></div>
    </div>}
    {toast && <div className="toast" role="status"><Check size={14}/>{toast}</div>}
  </main>;
}

