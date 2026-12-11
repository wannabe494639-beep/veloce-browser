use super::UpdateInfo;
use reqwest::{blocking::Client, redirect::Policy};
use semver::Version;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    fs::File,
    io::{Read, Write},
    sync::{Mutex, MutexGuard},
    time::Duration,
};
use tempfile::TempDir;
use url::Url;

const REPOSITORY: &str = "wannabe494639-beep/veloce-browser";
const INSTALLER: &str = "VeloceBrowser-Setup-x64.exe";
const MAX_METADATA: u64 = 1024 * 1024;
const MAX_INSTALLER: u64 = 128 * 1024 * 1024;
static UPDATE_JOB: Mutex<()> = Mutex::new(());

#[derive(Deserialize)]
struct GithubRelease {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<GithubAsset>,
}

#[derive(Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
    digest: Option<String>,
}

pub(crate) struct Update {
    pub(crate) info: UpdateInfo,
    url: Url,
    digest: [u8; 32],
}

pub(crate) fn lock_job() -> Result<MutexGuard<'static, ()>, String> {
    UPDATE_JOB
        .try_lock()
        .map_err(|_| "Eine Updatesuche oder Installation läuft bereits.".into())
}

fn client() -> Result<Client, String> {
    Client::builder()
        .user_agent(concat!("VeloceBrowser/", env!("CARGO_PKG_VERSION")))
        .https_only(true)
        .connect_timeout(Duration::from_secs(8))
        .redirect(Policy::custom(|attempt| {
            let url = attempt.url();
            if attempt.previous().len() >= 4
                || !matches!(
                    url.host_str(),
                    Some("release-assets.githubusercontent.com" | "objects.githubusercontent.com")
                )
                || url.scheme() != "https"
                || url.port_or_known_default() != Some(443)
                || !url.username().is_empty()
                || url.password().is_some()
            {
                return attempt.error("Unerwartete Weiterleitung beim GitHub-Download");
            }
            attempt.follow()
        }))
        .build()
        .map_err(|_| "Die HTTPS-Verbindung für Updates konnte nicht eingerichtet werden.".into())
}

fn parse_digest(value: &str) -> Option<[u8; 32]> {
    let hex = value.strip_prefix("sha256:")?.as_bytes();
    if hex.len() != 64 || !hex.iter().all(u8::is_ascii_hexdigit) {
        return None;
    }
    let mut digest = [0; 32];
    for (byte, pair) in digest.iter_mut().zip(hex.chunks_exact(2)) {
        *byte = u8::from_str_radix(std::str::from_utf8(pair).ok()?, 16).ok()?;
    }
    Some(digest)
}

fn choose_update(
    current: &Version,
    releases: Vec<GithubRelease>,
) -> Result<Option<Update>, String> {
    let candidate = releases
        .into_iter()
        .filter_map(|release| {
            if release.draft || release.prerelease {
                return None;
            }
            let version = Version::parse(release.tag_name.strip_prefix('v')?).ok()?;
            if !version.pre.is_empty() || !version.build.is_empty() || version <= *current {
                return None;
            }
            let asset = release
                .assets
                .into_iter()
                .find(|asset| asset.name == INSTALLER)?;
            Some((version, asset))
        })
        .max_by(|a, b| a.0.cmp(&b.0));

    let Some((version, asset)) = candidate else {
        return Ok(None);
    };
    let expected =
        format!("https://github.com/{REPOSITORY}/releases/download/v{version}/{INSTALLER}");
    if asset.browser_download_url != expected || !(1..=MAX_INSTALLER).contains(&asset.size) {
        return Err("GitHub meldet einen ungültigen Windows-Installer für dieses Release.".into());
    }
    let digest = asset
        .digest
        .as_deref()
        .and_then(parse_digest)
        .ok_or("GitHub liefert für dieses Setup keine gültige SHA-256-Prüfsumme.")?;
    let url = Url::parse(&expected).map_err(|_| "Die offizielle Download-Adresse ist ungültig.")?;
    Ok(Some(Update {
        info: UpdateInfo {
            version: version.to_string(),
            size: asset.size,
        },
        url,
        digest,
    }))
}

pub(crate) fn check() -> Result<Option<Update>, String> {
    let version = Version::parse(env!("CARGO_PKG_VERSION"))
        .map_err(|_| "Die installierte Veloce-Version konnte nicht bestimmt werden.")?;
    check_since(&version)
}

fn check_since(version: &Version) -> Result<Option<Update>, String> {
    // Platform-specific releases may be published after the newest Windows release.
    let endpoint = format!("https://api.github.com/repos/{REPOSITORY}/releases?per_page=20");
    let response = client()?
        .get(endpoint)
        .header("Accept", "application/vnd.github+json")
        .timeout(Duration::from_secs(15))
        .send()
        .map_err(|_| "GitHub war für die Updatesuche nicht erreichbar.")?;
    if !response.status().is_success() {
        return Err(format!(
            "GitHub hat die Updatesuche abgelehnt (HTTP {}).",
            response.status().as_u16()
        ));
    }
    let mut body = Vec::new();
    response
        .take(MAX_METADATA + 1)
        .read_to_end(&mut body)
        .map_err(|_| "Die Antwort von GitHub konnte nicht vollständig gelesen werden.")?;
    if body.len() as u64 > MAX_METADATA {
        return Err("Die Antwort von GitHub war zu groß.".into());
    }
    let releases = serde_json::from_slice(&body)
        .map_err(|_| "Die GitHub-Releaseinformationen haben ein ungültiges Format.")?;
    choose_update(version, releases)
}

pub(crate) fn download(update: &Update) -> Result<TempDir, String> {
    let response = client()?
        .get(update.url.clone())
        .timeout(Duration::from_secs(180))
        .send()
        .map_err(|_| "Der Setup-Download von GitHub konnte nicht gestartet werden.")?;
    if !response.status().is_success() {
        return Err(format!(
            "GitHub hat den Setup-Download abgelehnt (HTTP {}).",
            response.status().as_u16()
        ));
    }
    let dir = tempfile::Builder::new()
        .prefix("veloce-update-")
        .tempdir()
        .map_err(|_| "Der temporäre Setup-Ordner konnte nicht erstellt werden.")?;
    let mut file = File::create_new(dir.path().join(INSTALLER))
        .map_err(|_| "Die temporäre Setup-Datei konnte nicht erstellt werden.")?;
    write_verified(response, &mut file, update.info.size, update.digest)?;
    file.sync_all()
        .map_err(|_| "Das Setup konnte nicht gespeichert werden.")?;
    Ok(dir)
}

fn write_verified(
    mut source: impl Read,
    mut file: impl Write,
    size: u64,
    digest: [u8; 32],
) -> Result<(), String> {
    let mut hash = Sha256::new();
    let mut received = 0;
    let mut buffer = [0; 64 * 1024];
    loop {
        let count = source
            .read(&mut buffer)
            .map_err(|_| "Der Setup-Download wurde unterbrochen.")?;
        if count == 0 {
            break;
        }
        received += count as u64;
        if received > size {
            return Err("Die Größe des heruntergeladenen Setups stimmt nicht.".into());
        }
        hash.update(&buffer[..count]);
        file.write_all(&buffer[..count])
            .map_err(|_| "Das Setup konnte nicht auf die Festplatte geschrieben werden.")?;
    }
    if received != size || hash.finalize().as_slice() != digest {
        return Err("Das Setup ist unvollständig oder die SHA-256-Prüfsumme stimmt nicht.".into());
    }
    Ok(())
}

pub(crate) fn launch(dir: TempDir) -> Result<(), String> {
    std::process::Command::new(dir.path().join(INSTALLER))
        .arg("/UPDATE")
        .current_dir(dir.path())
        .spawn()
        .map_err(|_| "Das geprüfte Veloce-Setup konnte nicht gestartet werden.")?;
    // NSIS still needs the file after the browser exits.
    let _ = dir.keep();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(version: &str, installer: bool) -> GithubRelease {
        GithubRelease {
            tag_name: format!("v{version}"),
            draft: false,
            prerelease: false,
            assets: if installer {
                vec![GithubAsset {
                    name: INSTALLER.into(),
                    browser_download_url: format!(
                        "https://github.com/{REPOSITORY}/releases/download/v{version}/{INSTALLER}"
                    ),
                    size: 12,
                    digest: Some(format!("sha256:{}", "ab".repeat(32))),
                }]
            } else {
                Vec::new()
            },
        }
    }

    #[test]
    fn finds_newest_stable_windows_setup_past_android_only_releases() {
        let current = Version::parse("0.1.9").unwrap();
        let found = choose_update(
            &current,
            vec![
                release("0.1.13", false),
                release("0.1.12-beta.1", true),
                release("0.1.10", true),
                release("0.1.9", true),
            ],
        )
        .unwrap()
        .unwrap();
        assert_eq!(found.info.version, "0.1.10");
        assert!(choose_update(&current, vec![release("0.1.8", true)])
            .unwrap()
            .is_none());
    }

    #[test]
    fn rejects_different_repository_and_missing_digest() {
        let current = Version::parse("0.1.12").unwrap();
        let mut candidate = release("0.1.13", true);
        candidate.assets[0].browser_download_url = "https://github.com/other/repo/setup.exe".into();
        assert!(choose_update(&current, vec![candidate]).is_err());
        let mut candidate = release("0.1.13", true);
        candidate.assets[0].digest = None;
        assert!(choose_update(&current, vec![candidate]).is_err());
    }

    #[test]
    fn validates_exact_length_and_sha256_before_installation() {
        let good = b"example setup";
        let digest: [u8; 32] = Sha256::digest(good).into();
        let mut received = Vec::new();
        write_verified(&good[..], &mut received, good.len() as u64, digest).unwrap();
        assert_eq!(received, good);
        assert!(write_verified(&good[..5], Vec::new(), good.len() as u64, digest).is_err());
        assert!(write_verified(&good[..], Vec::new(), 5, digest).is_err());
        assert!(write_verified(&good[..], Vec::new(), good.len() as u64, [0; 32]).is_err());
    }

    #[test]
    #[ignore = "Downloads a real installer from the public GitHub release"]
    fn downloads_and_verifies_a_live_github_setup() {
        let update = check_since(&Version::new(0, 1, 11)).unwrap().unwrap();
        let downloaded = download(&update).unwrap();
        assert_eq!(
            downloaded.path().join(INSTALLER).metadata().unwrap().len(),
            update.info.size
        );
    }
}
