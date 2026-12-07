use std::{
    ffi::OsString,
    fs,
    io::{self, Read},
    path::PathBuf,
};

use anyhow::{Context, Result, anyhow, bail};
use base64::prelude::*;
use clap::{CommandFactory, Parser};
use rmcp::{
    ServiceExt,
    model::{CallToolRequestParams, ClientInfo, RawContent, Tool},
    transport::StreamableHttpClientTransport,
};

use crate::{
    SetupChoice,
    constant::{BIND_ADDRESS, MCP_PATH},
    mcp_server::BrowserMcpServer,
};

#[derive(Debug, Parser)]
#[command(
    name = "browser4agent",
    version,
    about = "Forward a single browser4agent tool call to the running MCP HTTP service.",
    after_help = "This CLI connects to a user-local loopback service. In sandboxed agent \
                  shells, request outside-sandbox execution on the first attempt; an \
                  in-sandbox connection failure does not mean the browser extension is \
                  stopped.\n\nPass --help with --tool to print that tool's input schema.\n\nExamples:\n  \
                  browser4agent --tool list_tabs\n  browser4agent --tool read_tab --input \
                  '{\"tab_id\": 123}'\n  echo '{\"tab_id\":123}' | browser4agent --tool read_tab \
                  --stdin\n  browser4agent --tool read_tab --help\n  browser4agent --setup skills",
    disable_help_flag = true
)]
pub(crate) struct CliArgs {
    /// Print help. Combine with --tool to print that tool's input schema.
    #[arg(long, short = 'h')]
    pub(crate) help: bool,

    #[arg(long)]
    tool: Option<String>,

    #[arg(long, value_name = "JSON", conflicts_with = "stdin")]
    input: Option<String>,

    #[arg(long)]
    stdin: bool,

    /// Run setup non-interactively: install the Native Messaging Host, then
    /// Skills, MCP settings, or nothing else.
    #[arg(long, value_enum, value_name = "TARGET", conflicts_with_all = ["tool", "input", "stdin"])]
    pub(crate) setup: Option<SetupChoice>,
}

pub(crate) fn parse(args: Vec<OsString>) -> Result<CliArgs> {
    match CliArgs::try_parse_from(args) {
        Ok(args) => Ok(args),
        Err(e) if e.kind() == clap::error::ErrorKind::DisplayVersion => e.exit(),
        Err(e) => Err(e.into()),
    }
}

pub(crate) async fn run(args: CliArgs) -> Result<()> {
    match (args.help, args.tool.as_deref()) {
        (true, None) => {
            CliArgs::command().print_help()?;
            println!();
            Ok(())
        }
        (true, Some(tool)) => print_tool_help(tool),
        (false, Some(tool)) => call_tool(tool, args.input.as_deref(), args.stdin).await,
        (false, None) => {
            CliArgs::command().print_help()?;
            println!();
            bail!("--tool is required");
        }
    }
}

async fn call_tool(name: &str, inline: Option<&str>, from_stdin: bool) -> Result<()> {
    let input = read_input(inline, from_stdin)?;
    let url = format!("http://{BIND_ADDRESS}{MCP_PATH}");
    let transport = StreamableHttpClientTransport::from_uri(url);
    let mut client = ClientInfo::default()
        .serve(transport)
        .await
        .with_context(|| {
            format!(
                "failed to connect to running MCP HTTP service at \
                 http://{BIND_ADDRESS}{MCP_PATH}. If this command ran in a sandboxed agent \
                 shell, retry it outside the sandbox before concluding that the browser \
                 extension is not running"
            )
        })?;
    let result = client
        .call_tool(CallToolRequestParams::new(name.to_owned()).with_arguments(input))
        .await
        .context("tool call failed")?;
    print_result(&result)?;
    client
        .close()
        .await
        .context("failed to close MCP client session")?;
    if result.is_error == Some(true) {
        bail!("tool '{name}' returned an error");
    }
    Ok(())
}

fn print_tool_help(name: &str) -> Result<()> {
    let tools = BrowserMcpServer::tool_specs();
    let tool = tools.iter().find(|t| t.name == name).ok_or_else(|| {
        let names: Vec<&str> = tools.iter().map(|t| t.name.as_ref()).collect();
        anyhow!(
            "tool '{name}' not found. Available tools:\n  {}",
            names.join("\n  ")
        )
    })?;
    print_tool(tool)
}

fn print_tool(tool: &Tool) -> Result<()> {
    println!("{}\n", tool.name);
    if let Some(desc) = &tool.description {
        println!("{}\n", desc.trim());
    }
    println!("Input schema:");
    println!("{}", serde_json::to_string_pretty(&*tool.input_schema)?);
    println!("\nUsage:");
    println!("  browser4agent --tool {} --input '<json>'", tool.name);
    println!(
        "  echo '<json>' | browser4agent --tool {} --stdin",
        tool.name
    );
    Ok(())
}

fn read_input(
    inline: Option<&str>,
    from_stdin: bool,
) -> Result<serde_json::Map<String, serde_json::Value>> {
    let raw = if from_stdin {
        let mut buf = String::new();
        io::stdin()
            .read_to_string(&mut buf)
            .context("failed to read JSON input from stdin")?;
        buf
    } else if let Some(s) = inline {
        s.to_string()
    } else {
        return Ok(Default::default());
    };
    if raw.trim().is_empty() {
        return Ok(Default::default());
    }
    match serde_json::from_str(&raw).context("failed to parse tool input as JSON")? {
        serde_json::Value::Object(map) => Ok(map),
        _ => bail!("tool input must be a JSON object"),
    }
}

fn print_result(result: &rmcp::model::CallToolResult) -> Result<()> {
    if let Some(value) = &result.structured_content {
        println!("{}", serde_json::to_string_pretty(value)?);
        return Ok(());
    }
    if let [content] = result.content.as_slice() {
        match &content.raw {
            RawContent::Text(text) => {
                println!("{}", text.text);
                return Ok(());
            }
            // Printing base64 would flood the agent's context with text it can't view as an image
            RawContent::Image(image) => {
                println!("{}", save_image(&image.data, &image.mime_type)?.display());
                return Ok(());
            }
            _ => {}
        }
    }
    println!("{}", serde_json::to_string_pretty(result)?);
    Ok(())
}

fn save_image(data: &str, mime_type: &str) -> Result<PathBuf> {
    let bytes = BASE64_STANDARD
        .decode(data)
        .context("failed to decode image data")?;
    let ext = mime_type.strip_prefix("image/").unwrap_or("png");
    let path = std::env::temp_dir().join(format!(
        "browser4agent-{}.{ext}",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%3f")
    ));
    fs::write(&path, bytes).with_context(|| format!("failed to write {}", path.display()))?;
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_image_writes_decoded_bytes() {
        let path = save_image(&BASE64_STANDARD.encode(b"\x89PNG"), "image/png").unwrap();
        assert_eq!(path.extension().unwrap(), "png");
        assert_eq!(fs::read(&path).unwrap(), b"\x89PNG");
        fs::remove_file(path).unwrap();
    }
}
