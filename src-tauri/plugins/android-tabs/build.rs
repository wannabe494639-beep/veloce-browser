const COMMANDS: &[&str] = &[
    // Tauri's mobile event bridge invokes these commands when the frontend
    // uses addPluginListener(). They must be declared in the plugin ACL.
    "register_listener",
    "remove_listener",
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
    "setLayout",
    "setOverlay",
    "openDownload",
    "sharePage",
    "requestDefaultBrowser",
    "consumeExternalUrl",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
