#![cfg(target_os = "linux")]

use std::{fs, os::unix::fs::PermissionsExt, path::PathBuf, process::Command};

#[test]
fn flatpak_setup_installs_sandbox_visible_binary_and_manifest() {
    let home = std::env::temp_dir().join(format!("b4a-flatpak-test-{}", std::process::id()));
    let root = home.join(".var/app");
    let chrome = root.join("org.chromium.Chromium");
    let firefox = root.join("org.mozilla.firefox");
    let absent = Command::new(env!("CARGO_BIN_EXE_browser4agent"))
        .env("HOME", &home)
        .args(["--setup", "none", "--flatpak"])
        .output()
        .unwrap();
    assert!(!absent.status.success());
    fs::create_dir_all(&chrome).unwrap();
    fs::create_dir_all(&firefox).unwrap();

    let setup = || {
        Command::new(env!("CARGO_BIN_EXE_browser4agent"))
            .env("HOME", &home)
            .args(["--setup", "none", "--flatpak"])
            .output()
            .unwrap()
    };
    for _ in 0..2 {
        let output = setup();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
    }

    for (app, relative, allow_key) in [
        (
            &chrome,
            "config/chromium/NativeMessagingHosts",
            "allowed_origins",
        ),
        (
            &firefox,
            ".mozilla/native-messaging-hosts",
            "allowed_extensions",
        ),
        (
            &firefox,
            "config/mozilla/native-messaging-hosts",
            "allowed_extensions",
        ),
    ] {
        let manifest: serde_json::Value = serde_json::from_slice(
            &fs::read(app.join(relative).join("browser4agent.json")).unwrap(),
        )
        .unwrap();
        let binary = PathBuf::from(manifest["path"].as_str().unwrap());
        assert_eq!(binary, app.join("data/browser4agent/bin/browser4agent"));
        assert!(binary.is_file());
        assert!(
            Command::new(&binary)
                .arg("--version")
                .output()
                .unwrap()
                .status
                .success()
        );
        assert_eq!(
            fs::metadata(&binary).unwrap().permissions().mode() & 0o111,
            0o111
        );
        assert!(
            manifest[allow_key]
                .as_array()
                .is_some_and(|ids| !ids.is_empty())
        );
        assert_eq!(
            fs::metadata(&binary).unwrap().len(),
            fs::metadata(env!("CARGO_BIN_EXE_browser4agent"))
                .unwrap()
                .len()
        );
    }
    assert!(!root.join("com.google.Chrome").exists());
    assert!(
        !home
            .join(".config/google-chrome/NativeMessagingHosts")
            .exists()
    );
    let output = Command::new(env!("CARGO_BIN_EXE_browser4agent"))
        .env("HOME", &home)
        .arg("--flatpak")
        .output()
        .unwrap();
    assert!(!output.status.success());
    // Normal setup still uses the original executable and user config.
    let normal = Command::new(env!("CARGO_BIN_EXE_browser4agent"))
        .env("HOME", &home)
        .args(["--setup", "none"])
        .output()
        .unwrap();
    assert!(normal.status.success());
    let normal_manifest: serde_json::Value = serde_json::from_slice(
        &fs::read(home.join(".config/google-chrome/NativeMessagingHosts/browser4agent.json"))
            .unwrap(),
    )
    .unwrap();
    assert_eq!(
        normal_manifest["path"].as_str().unwrap(),
        env!("CARGO_BIN_EXE_browser4agent")
    );
    fs::remove_dir_all(home).unwrap();
}
