mod app_data;
mod cli;
mod constant;
mod logger;
mod mcp_server;
mod mcp_setup;
mod native_host;
mod native_message_setup;
mod native_messaging;
mod page_store;
mod peer;
mod screencast;
mod skill_setup;

use std::{
    env,
    ffi::OsString,
    net::{SocketAddr, TcpStream},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

use anyhow::Result;
use dialoguer::Select;

enum LaunchMode {
    Cli(cli::CliArgs),
    /// Launched by a browser as a native messaging host.
    /// Chrome passes `chrome-extension://<id>/`; Firefox passes manifest path +
    /// extension id.
    Browser,
    /// `None` prompts interactively; `Some` comes from `--setup`.
    Setup(Option<SetupChoice>),
}

fn looks_like_browser_launch(args: &[OsString]) -> bool {
    let rest = &args[1..];
    // CLI invocations always carry a flag (e.g. --tool, --install-toolset foo.json);
    // browsers only pass extension URLs or Firefox's manifest path + extension id.
    if rest
        .iter()
        .any(|arg| arg.to_str().is_some_and(|s| s.starts_with('-')))
    {
        return false;
    }
    rest.iter().any(|arg| {
        arg.to_str().is_some_and(|s| {
            s.starts_with("chrome-extension://")
                || s.starts_with("moz-extension://")
                || s.ends_with(".json") // Firefox passes manifest path
        })
    })
}

fn detect_launch_mode() -> Result<LaunchMode> {
    let args: Vec<OsString> = env::args_os().collect();

    if looks_like_browser_launch(&args) {
        return Ok(LaunchMode::Browser);
    }

    if args.len() > 1 {
        let parsed = cli::parse(args)?;
        return Ok(if !parsed.help
            && let Some(choice) = parsed.setup
        {
            LaunchMode::Setup(Some(choice))
        } else {
            LaunchMode::Cli(parsed)
        });
    }

    Ok(LaunchMode::Setup(None))
}

#[derive(Clone, Copy, Debug, clap::ValueEnum)]
pub(crate) enum SetupChoice {
    #[value(name = "mcp")]
    InstallMcp,
    #[value(name = "skills")]
    InstallSkills,
    #[value(name = "none")]
    Skip,
}

fn choose_setup_target() -> Result<SetupChoice> {
    let choices = [
        ("Install Skills (Recommend)", SetupChoice::InstallSkills),
        ("Install MCP settings", SetupChoice::InstallMcp),
        ("Skip", SetupChoice::Skip),
    ];
    let index = Select::new()
        .with_prompt("What do you want to install?")
        .items(choices.map(|(label, _)| label))
        .default(0)
        .interact()?;
    Ok(choices[index].1)
}

fn run_setup(choice: Option<SetupChoice>) -> Result<()> {
    native_message_setup::install_native_message_host(
        "browser4agent",
        "Browser for AI Agent",
        &[
            "kaanjpgabaklepokebpdojepkccmbpng",
            "cddjomjjojijahpjngcfebapepdecaff",
            "kgofhkkibnooojbchfppjblmajdcboib",
        ],
        &["browser4agent@xianqiao.wang"],
    )?;

    let choice = match choice {
        Some(choice) => choice,
        None => choose_setup_target()?,
    };
    match choice {
        SetupChoice::InstallMcp => {
            skill_setup::uninstall_skill()?;
            if mcp_setup::setup_mcp()? {
                println!("\nMCP settings installed.");
            } else {
                println!("\nNo supported AI tool was configured.");
            }
        }
        SetupChoice::InstallSkills => {
            mcp_setup::uninstall_mcp()?;
            if skill_setup::install_skill()? {
                println!("\nSkill installed.");
            } else {
                println!("\nNo supported agent was detected for skills.");
            }
        }
        SetupChoice::Skip => {
            println!("Skipped MCP settings and Skills.");
        }
    }
    if env::var_os("CI").is_none() {
        if wait_for_extension_connection(Duration::from_millis(3500)) {
            println!("\nBrowser extension is connected.");
        } else {
            println!(
                "\nInstall the browser extension to finish setup: {}",
                constant::EXTENSION_INSTALL_URL
            );
            open_in_browser(constant::EXTENSION_INSTALL_URL);
        }
    }
    Ok(())
}

fn wait_for_extension_connection(timeout: Duration) -> bool {
    let Ok(addr) = constant::BIND_ADDRESS.parse::<SocketAddr>() else {
        return false;
    };
    let deadline = Instant::now() + timeout;
    loop {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok() {
            return true;
        }
        let Some(remaining) = deadline.checked_duration_since(Instant::now()) else {
            return false;
        };
        if remaining.is_zero() {
            return false;
        }
        thread::sleep(remaining.min(Duration::from_millis(250)));
    }
}

fn open_in_browser(url: &str) {
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = Command::new("open");
        c.arg(url);
        c
    };

    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = Command::new("cmd");
        c.args(["/C", "start", "", url]);
        c
    };

    #[cfg(all(unix, not(target_os = "macos")))]
    let mut cmd = {
        let mut c = Command::new("xdg-open");
        c.arg(url);
        c
    };

    let _ = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

#[tokio::main]
async fn main() -> Result<()> {
    match detect_launch_mode()? {
        LaunchMode::Cli(args) => cli::run(args).await?,
        LaunchMode::Browser => native_host::run().await?,
        LaunchMode::Setup(choice) => run_setup(choice)?,
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn os_args(items: &[&str]) -> Vec<OsString> {
        items.iter().map(OsString::from).collect()
    }

    #[test]
    fn browser_launch_detection_ignores_cli_flags_with_json_paths() {
        assert!(!looks_like_browser_launch(&os_args(&[
            "browser4agent",
            "--install-toolset",
            "/tmp/hello-world.json",
        ])));
        assert!(looks_like_browser_launch(&os_args(&[
            "browser4agent",
            "chrome-extension://abc/",
        ])));
        assert!(looks_like_browser_launch(&os_args(&[
            "browser4agent",
            "/etc/mozilla/native-messaging-hosts/browser4agent.json",
            "browser4agent@xianqiao.wang",
        ])));
    }
}
