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
fn write_registry(name: &str, browser: Browser, manifest_path: &Path) -> Result<()> {
    use winreg::{RegKey, enums::*};

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key_path = if browser.is_firefox() {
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
fn write_registry(_name: &str, _browser: Browser, _manifest_path: &Path) -> Result<()> {
    Ok(())
}

/// Install native messaging host manifests for all supported browsers.
pub fn install_native_message_host(
    name: &str,
    description: &str,
    chrome_extension_ids: &[&str],
    firefox_extension_ids: &[&str],
    flatpak: bool,
) -> Result<()> {
    let exe_path = std::env::current_exe().context("Failed to resolve Native Host executable")?;
    if flatpak {
        #[cfg(target_os = "linux")]
        return install_flatpak_hosts(
            name,
            description,
            chrome_extension_ids,
            firefox_extension_ids,
            &exe_path,
        );
        #[cfg(not(target_os = "linux"))]
        anyhow::bail!("--flatpak is only supported on Linux");
    }

    for browser in Browser::iter() {
        let Some(dir) = get_native_message_dir(browser) else {
            println!("Skipping {browser} - cannot determine manifest directory");
            continue;
        };

        let manifest_path = write_manifest(
            &dir,
            &exe_path,
            name,
            description,
            browser.is_firefox(),
            chrome_extension_ids,
            firefox_extension_ids,
        )?;
        println!("Wrote manifest for {browser}: {}", manifest_path.display());

        write_registry(name, browser, &manifest_path)?;
    }

    println!("\nNative messaging host installed successfully!\n");

    Ok(())
}

fn write_manifest(
    dir: &Path,
    exe: &Path,
    name: &str,
    description: &str,
    firefox: bool,
    chrome_extension_ids: &[&str],
    firefox_extension_ids: &[&str],
) -> Result<PathBuf> {
    fs::create_dir_all(dir)
        .with_context(|| format!("Failed to create directory: {}", dir.display()))?;
    let mut manifest = json!({
        "name": name,
        "description": description,
        "path": exe.to_string_lossy(),
        "type": "stdio"
    });
    if firefox {
        if !firefox_extension_ids.is_empty() {
            manifest["allowed_extensions"] = json!(firefox_extension_ids);
        }
    } else if !chrome_extension_ids.is_empty() {
        let origins: Vec<String> = chrome_extension_ids
            .iter()
            .map(|id| format!("chrome-extension://{id}/"))
            .collect();
        manifest["allowed_origins"] = json!(origins);
    }
    let manifest_path = dir.join(format!("{name}.json"));
    fs::write(&manifest_path, serde_json::to_string_pretty(&manifest)?)
        .with_context(|| format!("Failed to write manifest: {}", manifest_path.display()))?;
    Ok(manifest_path)
}

#[cfg(target_os = "linux")]
fn install_flatpak_hosts(
    name: &str,
    description: &str,
    chrome_extension_ids: &[&str],
    firefox_extension_ids: &[&str],
    exe: &Path,
) -> Result<()> {
    // XDG_CONFIG_HOME and XDG_DATA_HOME in each sandbox point to these
    // per-app directories. Never grant additional Flatpak permissions.
    let root = dirs::home_dir()
        .context("Failed to resolve home directory")?
        .join(".var/app");
    let browsers: &[(&str, &[&str], bool)] = &[
        (
            "com.google.Chrome",
            &["config/google-chrome/NativeMessagingHosts"],
            false,
        ),
        (
            "org.chromium.Chromium",
            &["config/chromium/NativeMessagingHosts"],
            false,
        ),
        (
            "com.microsoft.Edge",
            &["config/microsoft-edge/NativeMessagingHosts"],
            false,
        ),
        (
            "com.brave.Browser",
            &["config/BraveSoftware/Brave-Browser/NativeMessagingHosts"],
            false,
        ),
        (
            "com.vivaldi.Vivaldi",
            &["config/vivaldi/NativeMessagingHosts"],
            false,
        ),
        (
            "org.mozilla.firefox",
            &[
                ".mozilla/native-messaging-hosts",
                "config/mozilla/native-messaging-hosts",
            ],
            true,
        ),
    ];
    let mut installed = 0;
    for &(app_id, manifests, firefox) in browsers {
        let app = root.join(app_id);
        if !app.is_dir() {
            continue;
        }
        let bin = app.join("data").join(name).join("bin").join(name);
        copy_executable(exe, &bin)?;
        for relative in manifests {
            let manifest_path = write_manifest(
                &app.join(relative),
                &bin,
                name,
                description,
                firefox,
                chrome_extension_ids,
                firefox_extension_ids,
            )?;
            println!("Wrote manifest for {app_id}: {}", manifest_path.display());
        }
        installed += 1;
    }
    anyhow::ensure!(
        installed > 0,
        "No supported Flatpak browser directory found. Open the browser once and run setup again."
    );
    println!(
        "
Flatpak Native Host installed for {installed} browser(s). Restart the browser to reconnect.
"
    );
    Ok(())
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
