use std::{
    fs,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result};
use serde_json::json;
use strum::IntoEnumIterator;

#[derive(Debug, Clone, Copy, strum::EnumIter, strum::Display)]
#[strum(serialize_all = "PascalCase")]
enum Browser {
    Chrome,
    #[strum(to_string = "Chrome Canary")]
    ChromeCanary,
    Chromium,
    Edge,
    Firefox,
    Vivaldi,
}

impl Browser {
    fn is_firefox(&self) -> bool {
        matches!(self, Browser::Firefox)
    }
}

fn get_native_message_dir(browser: Browser) -> Option<PathBuf> {
    let home = dirs::home_dir()?;

    if cfg!(target_os = "macos") {
        let relative = match browser {
            Browser::Firefox => "Library/Application Support/Mozilla/NativeMessagingHosts",
            Browser::Chrome | Browser::ChromeCanary => &format!(
                "Library/Application Support/Google/{}/NativeMessagingHosts",
                browser
            ),
            _ => &format!(
                "Library/Application Support/{}/NativeMessagingHosts",
                browser
            ),
        };
        Some(home.join(relative))
    } else if cfg!(target_os = "linux") {
        let relative = match browser {
            Browser::Firefox => ".mozilla/native-messaging-hosts",
            Browser::Chrome | Browser::ChromeCanary => &format!(
                ".config/google-{}/NativeMessagingHosts",
                browser.to_string().to_lowercase().replace(' ', "-")
            ),
            _ => &format!(
                ".config/{}/NativeMessagingHosts",
                browser.to_string().to_lowercase().replace(' ', "-")
            ),
        };
        Some(home.join(relative))
    } else if cfg!(target_os = "windows") {
        let app_data = dirs::data_local_dir()?;
        Some(
            app_data
                .join("NativeMessagingHosts")
                .join(if browser.is_firefox() {
                    "Firefox"
                } else {
                    "Chrome"
                }),
        )
    } else {
        None
    }
}

#[cfg(windows)]
fn write_registry(name: &str, firefox: bool, manifest_path: &Path) -> Result<()> {
    use winreg::{RegKey, enums::*};

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key_path = if firefox {
        format!("SOFTWARE\\Mozilla\\NativeMessagingHosts\\{}", name)
    } else {
        format!("SOFTWARE\\Google\\Chrome\\NativeMessagingHosts\\{}", name)
    };

    let (key, _) = hkcu
        .create_subkey(&key_path)
        .with_context(|| format!("Failed to create registry key: {}", key_path))?;

    key.set_value("", &manifest_path.to_str().unwrap_or(""))
        .with_context(|| "Failed to set registry default value")?;

    println!(
        "Wrote registry key: HKCU\\{} = {}",
        key_path,
        manifest_path.display()
    );
    Ok(())
}

#[cfg(not(windows))]
fn write_registry(_name: &str, _firefox: bool, _manifest_path: &Path) -> Result<()> {
    Ok(())
}

struct Target {
    dir: PathBuf,
    exe: PathBuf,
    firefox: bool,
}

/// Install native messaging host manifests for all supported browsers.
pub fn install_native_message_host(
    name: &str,
    description: &str,
    chrome_extension_ids: &[&str],
    firefox_extension_ids: &[&str],
    flatpak: bool,
) -> Result<()> {
    let exe = std::env::current_exe().context("Failed to resolve Native Host executable")?;
    let targets: Vec<Target> = if flatpak {
        #[cfg(target_os = "linux")]
        {
            flatpak_targets(name, &exe)?
        }
        #[cfg(not(target_os = "linux"))]
        anyhow::bail!("--flatpak is only supported on Linux");
    } else {
        Browser::iter()
            .filter_map(|browser| {
                Some(Target {
                    dir: get_native_message_dir(browser)?,
                    exe: exe.clone(),
                    firefox: browser.is_firefox(),
                })
            })
            .collect()
    };

    let origins: Vec<_> = chrome_extension_ids
        .iter()
        .map(|id| format!("chrome-extension://{id}/"))
        .collect();

    for Target { dir, exe, firefox } in targets {
        fs::create_dir_all(&dir)
            .with_context(|| format!("Failed to create directory: {}", dir.display()))?;

        let mut manifest = json!({
            "name": name,
            "description": description,
            "path": exe.to_string_lossy(),
            "type": "stdio"
        });
        if firefox && !firefox_extension_ids.is_empty() {
            manifest["allowed_extensions"] = json!(firefox_extension_ids);
        } else if !firefox && !origins.is_empty() {
            manifest["allowed_origins"] = json!(origins);
        }

        let path = dir.join(format!("{name}.json"));
        fs::write(&path, serde_json::to_string_pretty(&manifest)?)
            .with_context(|| format!("Failed to write manifest: {}", path.display()))?;
        println!("Wrote manifest: {}", path.display());
        write_registry(name, firefox, &path)?;
    }

    println!("\nNative messaging host installed successfully!\n");
    Ok(())
}

#[cfg(target_os = "linux")]
fn flatpak_targets(name: &str, exe: &Path) -> Result<Vec<Target>> {
    // Flatpak maps XDG_CONFIG_HOME and XDG_DATA_HOME to per-app directories.
    let root = dirs::home_dir()
        .context("Failed to resolve home directory")?
        .join(".var/app");
    let browsers = [
        ("com.google.Chrome", Some("google-chrome")),
        ("org.chromium.Chromium", Some("chromium")),
        ("com.microsoft.Edge", Some("microsoft-edge")),
        ("com.brave.Browser", Some("BraveSoftware/Brave-Browser")),
        ("com.vivaldi.Vivaldi", Some("vivaldi")),
        ("org.mozilla.firefox", None),
    ];
    let mut targets = Vec::new();
    for (app_id, profile) in browsers {
        let app = root.join(app_id);
        if !app.is_dir() {
            continue;
        }
        let bin = app.join("data").join(name).join("bin").join(name);
        copy_executable(exe, &bin)?;
        let dirs = match profile {
            Some(profile) => vec![app.join("config").join(profile).join("NativeMessagingHosts")],
            None => vec![
                app.join(".mozilla/native-messaging-hosts"),
                app.join("config/mozilla/native-messaging-hosts"),
            ],
        };
        targets.extend(dirs.into_iter().map(|dir| Target {
            dir,
            exe: bin.clone(),
            firefox: profile.is_none(),
        }));
    }
    anyhow::ensure!(
        !targets.is_empty(),
        "No supported Flatpak browser directory found. Open the browser once and run setup again."
    );
    Ok(targets)
}

#[cfg(target_os = "linux")]
fn copy_executable(source: &Path, target: &Path) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;
    let dir = target.parent().context("Missing executable directory")?;
    fs::create_dir_all(dir)?;
    // Replace atomically: the previous executable may still be running.
    let temp = dir.join(format!(".browser4agent-{}.tmp", std::process::id()));
    let mut file = fs::File::create_new(&temp)?;
    let result = (|| -> Result<()> {
        std::io::copy(&mut fs::File::open(source)?, &mut file)?;
        file.set_permissions(fs::Permissions::from_mode(0o755))?;
        drop(file);
        fs::rename(&temp, target)?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result.with_context(|| format!("Failed to install executable: {}", target.display()))
}
