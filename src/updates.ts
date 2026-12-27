import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

type Update = { version: string; size: number; url?: string; platform?: string };
type Result = { kind: "available"; update: Update }
  | { kind: "idle" | "checking" | "current" | "installing" | "launched" }
  | { kind: "error"; message: string };

type Platform = "windows" | "android" | "linux";
type GithubRelease = { tag_name: string; draft: boolean; prerelease: boolean; html_url: string; assets: { name: string; size: number; browser_download_url: string }[] };

function portableAsset(platform: Platform, assets: GithubRelease["assets"]) {
  const name = platform === "android" ? "VeloceBrowser-Android-arm64-debug.apk" : "VeloceBrowser-Linux-x64.AppImage";
  return assets.find((asset) => asset.name === name);
}

async function checkPortableUpdate(platform: Platform, current: string): Promise<Update | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("https://api.github.com/repos/wannabe494639-beep/veloce-browser/releases?per_page=20", {
      headers: { Accept: "application/vnd.github+json" }, signal: controller.signal, cache: "no-store",
    });
    if (!response.ok) throw new Error(`GitHub antwortete mit HTTP ${response.status}`);
    const releases = await response.json() as GithubRelease[];
    const parse = (version: string) => version.replace(/^v/, "").split(".").map(Number);
    const newer = (version: string) => {
      if (!/^v?\d+\.\d+\.\d+$/.test(version)) return false;
      const a = parse(version), b = parse(current);
      return a.some((part, index) => part > (b[index] ?? 0) && a.slice(0, index).every((prior, i) => prior === (b[i] ?? 0)));
    };
    for (const release of releases) {
      if (release.draft || release.prerelease || !newer(release.tag_name)) continue;
      const asset = portableAsset(platform, release.assets);
      const version = release.tag_name.replace(/^v/, "");
      const prefix = `https://github.com/wannabe494639-beep/veloce-browser/releases/download/v${version}/`;
      if (!asset || !asset.browser_download_url.startsWith(prefix) || !Number.isSafeInteger(asset.size) || asset.size <= 0) continue;
      if (release.html_url !== `https://github.com/wannabe494639-beep/veloce-browser/releases/tag/v${version}`) continue;
      return { version, size: asset.size, url: release.html_url, platform: platform === "android" ? "Android ARM64" : "Linux x64" };
    }
    return null;
  } finally { window.clearTimeout(timeout); }
}

export function useApplicationUpdates(
  platform: Platform,
  automatic: boolean,
  paused: boolean,
  language: "de" | "en",
  notify: (message: string) => void,
) {
  const [version, setVersion] = useState("");
  const [result, setResult] = useState<Result>({ kind: "idle" });
  const [notification, setNotification] = useState<Update | null>(null);
  const running = useRef(false);
  const checkedThisLaunch = useRef(false);

  useEffect(() => { void getVersion().then(setVersion).catch(() => undefined); }, []);

  const check = useCallback(async (background = false) => {
    if (running.current || (platform !== "windows" && !version)) return;
    checkedThisLaunch.current = true;
    running.current = true;
    setResult({ kind: "checking" });
    try {
      const update = platform === "windows"
        ? await invoke<Update | null>("check_application_update", { automatic: background })
        : await checkPortableUpdate(platform, version);
      setResult(update ? { kind: "available", update } : { kind: "current" });
      if (background && update) {
        setNotification(update);
        notify(language === "en" ? `Veloce ${update.version} available · Settings → Updates` : `Veloce ${update.version} verfügbar · Einstellungen → Updates`);
      }
    } catch (error) {
      setResult({ kind: "error", message: String(error) });
    } finally {
      running.current = false;
    }
  }, [platform, version, language, notify]);

  useEffect(() => {
    if (!automatic || paused || checkedThisLaunch.current || !version) return;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!checkedThisLaunch.current && document.visibilityState === "visible") {
        timer = window.setTimeout(() => { void check(true); }, 60_000);
      }
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [automatic, paused, version, check]);

  const install = async () => {
    if (platform !== "windows" || result.kind !== "available" || running.current) return;
    running.current = true;
    const selected = result.update;
    setResult({ kind: "installing" });
    try {
      await invoke("install_application_update", { version: selected.version });
      setResult({ kind: "launched" });
    } catch (error) {
      setResult({ kind: "error", message: String(error) });
    } finally {
      running.current = false;
    }
  };

  return { version, result, notification, dismissNotification: () => setNotification(null), check, install };
}
