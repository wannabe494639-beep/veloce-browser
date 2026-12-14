import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

type Update = { version: string; size: number };
type Result = { kind: "available"; update: Update }
  | { kind: "idle" | "checking" | "current" | "installing" | "launched" }
  | { kind: "error"; message: string };

export function useWindowsUpdates(
  supported: boolean,
  automatic: boolean,
  paused: boolean,
  notify: (message: string) => void,
) {
  const [version, setVersion] = useState("");
  const [result, setResult] = useState<Result>({ kind: "idle" });
  const [notification, setNotification] = useState<Update | null>(null);
  const running = useRef(false);
  const checkedThisLaunch = useRef(false);

  useEffect(() => {
    if (supported) void getVersion().then(setVersion).catch(() => undefined);
  }, [supported]);

  const check = useCallback(async (background = false) => {
    if (!supported || running.current) return;
    checkedThisLaunch.current = true;
    running.current = true;
    setResult({ kind: "checking" });
    try {
      const update = await invoke<Update | null>("check_application_update", { automatic: background });
      setResult(update ? { kind: "available", update } : { kind: "current" });
      if (background && update) {
        setNotification(update);
        notify(`Veloce ${update.version} verfügbar · Einstellungen → Updates`);
      }
    } catch (error) {
      setResult({ kind: "error", message: String(error) });
    } finally {
      running.current = false;
    }
  }, [supported, notify]);

  useEffect(() => {
    if (!supported || !automatic || paused || checkedThisLaunch.current) return;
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
  }, [supported, automatic, paused, check]);

  const install = async () => {
    if (result.kind !== "available" || running.current) return;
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
