const COMMANDS: &[&str] = &[
    "createTab",
    "activateTab",
    "closeTab",
    "navigate",
    "historyMove",
    "reload",
    "setZoom",
    "evalScript",
    "hasTab",
    "setTrackingProtection",
    "setDesktopSiteRules",
    "setLayout",
    "setOverlay",
    "openDownload",
    "sharePage",
    "requestDefaultBrowser",
    "consumeExternalUrl",
    // Tauri's addPluginListener helper dispatches these plugin events through
    // the native Plugin base class. They must be part of the generated ACL or
    // Android rejects listener registration with "Command not found".
    "registerListener",
    "removeListener",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
