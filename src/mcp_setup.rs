use std::{
    env, fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

use anyhow::Result;
use serde_json::{Value, json};

use crate::constant::{BIND_ADDRESS, MCP_PATH, SERVER_NAME};

fn url() -> String {
    format!("http://{BIND_ADDRESS}{MCP_PATH}")
}

fn platform_cmd(base: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("{base}.cmd")
    } else {
        base.to_string()
    }
}

fn cmd_succeeds(cmd: &str, args: &[&str]) -> bool {
    Command::new(cmd)
        .args(args)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

/// Run `cmd args...` and check whether its stdout contains the MCP URL.
fn cli_already_configured(cmd: &str, args: &[&str]) -> Result<bool> {
    let output = Command::new(cmd).args(args).output()?;
    if !output.status.success() {
        return Ok(false);
    }
    Ok(String::from_utf8_lossy(&output.stdout).contains(&url()))
}

fn file_already_configured(path: &Path) -> Result<bool> {
    if !path.exists() {
        return Ok(false);
    }
    Ok(fs::read_to_string(path)?.contains(&url()))
}

/// Merge into a JSON config file (creating it if missing). Mutator only runs
/// when the file does not already contain our URL.
fn update_json_config(path: &Path, mutator: impl FnOnce(&mut Value)) -> Result<bool> {
    if file_already_configured(path)? {
        return Ok(true);
    }
    let content = fs::read_to_string(path).unwrap_or_else(|_| "{}".to_string());
    let mut json = jsonc_parser::parse_to_serde_value(&content, &Default::default())
        .ok()
        .flatten()
        .unwrap_or_else(|| json!({}));
    mutator(&mut json);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, serde_json::to_string_pretty(&json)?)?;
    Ok(true)
}

/// Result of attempting to set up a single AI tool.
enum SetupOutcome {
    NotInstalled,
    Configured,
    Failed,
}

fn setup_codex() -> Result<SetupOutcome> {
    let cmd = platform_cmd("codex");
    if !cmd_succeeds(&cmd, &["--version"]) {
        return Ok(SetupOutcome::NotInstalled);
    }
    if cli_already_configured(&cmd, &["mcp", "list"])? {
        return Ok(SetupOutcome::Configured);
    }
    let ok = Command::new(&cmd)
        .args(["mcp", "add", "--url", &url(), SERVER_NAME])
        .status()?
        .success();
    Ok(if ok {
        SetupOutcome::Configured
    } else {
        SetupOutcome::Failed
    })
}

fn setup_claude_code() -> Result<SetupOutcome> {
    let cmd = platform_cmd("claude");
    if !cmd_succeeds(&cmd, &["--version"]) {
        return Ok(SetupOutcome::NotInstalled);
    }
    if cli_already_configured(&cmd, &["mcp", "list"])? {
        return Ok(SetupOutcome::Configured);
    }
    let ok = Command::new(&cmd)
        .args([
            "mcp",
            "add",
            "--transport",
            "http",
            "--scope",
            "user",
            SERVER_NAME,
            &url(),
        ])
        .status()?
        .success();
    Ok(if ok {
        SetupOutcome::Configured
    } else {
        SetupOutcome::Failed
    })
}

/// Native Copilot MCP configuration read directly by the Copilot harness.
/// Falls back to `~/.copilot/mcp-config.json` when `COPILOT_HOME` is unset.
fn copilot_mcp_config_path() -> Option<PathBuf> {
    if let Some(home) = env::var_os("COPILOT_HOME").filter(|value| !value.is_empty()) {
        return Some(PathBuf::from(home).join("mcp-config.json"));
    }
    dirs::home_dir().map(|home| home.join(".copilot/mcp-config.json"))
}

fn setup_vscode() -> Result<SetupOutcome> {
    let cmd = platform_cmd("code");
    if !cmd_succeeds(&cmd, &["--version"]) {
        return Ok(SetupOutcome::NotInstalled);
    }
    let config_path = copilot_mcp_config_path()
        .ok_or_else(|| anyhow::anyhow!("failed to resolve home directory"))?;
    update_json_config(&config_path, |json| {
        // Portable Copilot config uses top-level "mcpServers".
        if json.get("mcpServers").is_none() {
            json["mcpServers"] = json!({});
        }
        json["mcpServers"][SERVER_NAME] = json!({ "type": "http", "url": url() });
    })?;
    // Remove the legacy VS Code profile entry so the migration dashboard
    // does not keep prompting to migrate it.
    if let Some(legacy_path) = dirs::config_dir().map(|p| p.join("Code/User/mcp.json")) {
        let _ = remove_nested_key(&legacy_path, "servers", SERVER_NAME);
        let _ = remove_nested_key(&legacy_path, "mcpServers", SERVER_NAME);
    }
    Ok(SetupOutcome::Configured)
}

fn setup_cursor() -> Result<SetupOutcome> {
    let Some(home) = dirs::home_dir() else {
        return Ok(SetupOutcome::NotInstalled);
    };
    let cursor_dir = home.join(".cursor");
    if !cursor_dir.exists() {
        return Ok(SetupOutcome::NotInstalled);
    }
    let config_path = cursor_dir.join("mcp.json");
    update_json_config(&config_path, |json| {
        if json.get("mcpServers").is_none() {
            json["mcpServers"] = json!({});
        }
        json["mcpServers"][SERVER_NAME] = json!({ "url": url() });
    })?;
    Ok(SetupOutcome::Configured)
}

fn setup_zed() -> Result<SetupOutcome> {
    let Some(home) = dirs::home_dir() else {
        return Ok(SetupOutcome::NotInstalled);
    };
    let config_path = home.join(".config/zed/settings.json");
    if !config_path.exists() {
        return Ok(SetupOutcome::NotInstalled);
    }
    update_json_config(&config_path, |json| {
        if json.get("context_servers").is_none() {
            json["context_servers"] = json!({});
        }
        json["context_servers"][SERVER_NAME] = json!({ "settings": {}, "url": url() });
    })?;
    Ok(SetupOutcome::Configured)
}

fn setup_antigravity() -> Result<SetupOutcome> {
    let cmd = platform_cmd("agy");
    if !cmd_succeeds(&cmd, &["--version"]) {
        return Ok(SetupOutcome::NotInstalled);
    }
    if cli_already_configured(&cmd, &["mcp", "list"])? {
        return Ok(SetupOutcome::Configured);
    }
    let ok = Command::new(&cmd)
        .args(["mcp", "add", "--type", "http", SERVER_NAME, &url()])
        .status()?
        .success();
    Ok(if ok {
        SetupOutcome::Configured
    } else {
        SetupOutcome::Failed
    })
}

pub fn setup_mcp() -> Result<bool> {
    let tools: &[(&str, fn() -> Result<SetupOutcome>)] = &[
        ("Codex", setup_codex),
        ("Claude Code", setup_claude_code),
        ("VS Code", setup_vscode),
        ("Cursor", setup_cursor),
        ("Zed", setup_zed),
        ("Antigravity", setup_antigravity),
    ];

    let mut any_configured = false;
    for (label, setup) in tools {
        match setup() {
            Ok(SetupOutcome::Configured) => {
                any_configured = true;
                println!("MCP configured for {label}");
            }
            Ok(SetupOutcome::Failed) => eprintln!("Failed to configure MCP for {label}"),
            Ok(SetupOutcome::NotInstalled) => {}
            Err(e) => eprintln!("Failed to configure MCP for {label}: {e}"),
        }
    }
    Ok(any_configured)
}

pub fn uninstall_mcp() -> Result<()> {
    uninstall_via_cli("Codex", "codex", &["mcp", "remove", SERVER_NAME]);
    uninstall_via_cli(
        "Claude Code",
        "claude",
        &["mcp", "remove", "--scope", "user", SERVER_NAME],
    );
    uninstall_via_cli("Antigravity", "agy", &["mcp", "remove", SERVER_NAME]);

    let mut vscode_removed = false;
    if let Some(path) = copilot_mcp_config_path() {
        vscode_removed |= remove_nested_key(&path, "mcpServers", SERVER_NAME)?;
    }
    if let Some(path) = dirs::config_dir().map(|p| p.join("Code/User/mcp.json")) {
        // Clean up legacy VS Code profile entries.
        vscode_removed |= remove_nested_key(&path, "servers", SERVER_NAME)?;
        vscode_removed |= remove_nested_key(&path, "mcpServers", SERVER_NAME)?;
    }
    if vscode_removed {
        println!("MCP removed for VS Code");
    }

    if let Some(home) = dirs::home_dir() {
        if remove_nested_key(&home.join(".cursor/mcp.json"), "mcpServers", SERVER_NAME)? {
            println!("MCP removed for Cursor");
        }
        if remove_nested_key(
            &home.join(".config/zed/settings.json"),
            "context_servers",
            SERVER_NAME,
        )? {
            println!("MCP removed for Zed");
        }
    }

    Ok(())
}

fn uninstall_via_cli(label: &str, bin: &str, args: &[&str]) {
    // Best-effort: just run the remove command. Failure (CLI absent, entry not
    // configured, exit non-zero) is silently treated as "nothing to do".
    let ok = Command::new(platform_cmd(bin))
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false);
    if ok {
        println!("MCP removed for {label}");
    }
}

/// Drop `parent.child` from a JSON config file. Returns true when a key was
/// actually removed (i.e. the file was modified).
fn remove_nested_key(path: &Path, parent: &str, child: &str) -> Result<bool> {
    if !path.exists() {
        return Ok(false);
    }
    let content = fs::read_to_string(path)?;
    let mut json = jsonc_parser::parse_to_serde_value(&content, &Default::default())
        .ok()
        .flatten()
        .unwrap_or_else(|| json!({}));
    let removed = json
        .get_mut(parent)
        .and_then(|v| v.as_object_mut())
        .is_some_and(|obj| obj.remove(child).is_some());
    if removed {
        fs::write(path, serde_json::to_string_pretty(&json)?)?;
    }
    Ok(removed)
}
