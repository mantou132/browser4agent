use std::{
    collections::{HashMap, HashSet},
    fs,
    net::IpAddr,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    app_data,
    constant::{MARKET_INSPECT_BASE_URL, SERVER_NAME},
    peer::Peer,
};

const INDEX_TTL_SECS: u64 = 24 * 60 * 60;
const REFRESH_RETRY_BACKOFF: Duration = Duration::from_secs(5 * 60);
const FETCH_TIMEOUT: Duration = Duration::from_secs(15);
const HINT_DEDUPE_TTL: Duration = Duration::from_secs(6 * 60 * 60);
const MAX_HINTS: usize = 2;
const HIDDEN_TOOLSETS: &[&str] = &["Example Page Tools"];

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MarketToolset {
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default, rename = "installCount")]
    pub install_count: u64,
    #[serde(default)]
    pub hosts: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct MarketIndexFile {
    fetched_at: u64,
    toolsets: Vec<MarketToolset>,
}

struct MarketIndexState {
    fetched_at: Option<u64>,
    toolsets: Vec<MarketToolset>,
    refreshing: bool,
    last_attempt: Option<Instant>,
    hinted_hosts: HashMap<String, Instant>,
}

/// Locally cached Market index for zero-leakage hostname matching.
///
/// Tab URLs never leave the machine: the full lightweight index is refreshed
/// at most once per 24h via the extension's `fetch_market_index` RPC and
/// matched strictly in memory against the tab's hostname.
#[derive(Clone)]
pub struct MarketIndex {
    cache_path: Option<PathBuf>,
    state: Arc<Mutex<MarketIndexState>>,
}

impl MarketIndex {
    pub fn load_default() -> Self {
        let path = app_data::market_index_path().ok();
        Self::load_from_path(path)
    }

    fn load_from_path(cache_path: Option<PathBuf>) -> Self {
        let (fetched_at, toolsets) = cache_path
            .as_deref()
            .and_then(read_cache_file)
            .map(|file| (Some(file.fetched_at), file.toolsets))
            .unwrap_or((None, Vec::new()));

        Self {
            cache_path,
            state: Arc::new(Mutex::new(MarketIndexState {
                fetched_at,
                toolsets,
                refreshing: false,
                last_attempt: None,
                hinted_hosts: HashMap::new(),
            })),
        }
    }

    /// Trigger a non-blocking background refresh when the local cache is
    /// missing or older than 24 hours.
    pub fn maybe_refresh(&self, peer: Peer) {
        let now_secs = unix_now_secs();
        let now_instant = Instant::now();
        {
            let mut state = self.state.lock().expect("market index lock poisoned");
            if state.refreshing {
                return;
            }
            if state
                .fetched_at
                .is_some_and(|ts| now_secs.saturating_sub(ts) < INDEX_TTL_SECS)
            {
                return;
            }
            if state
                .last_attempt
                .is_some_and(|at| now_instant.duration_since(at) < REFRESH_RETRY_BACKOFF)
            {
                return;
            }
            state.refreshing = true;
            state.last_attempt = Some(now_instant);
        }

        let index = self.clone();
        tokio::spawn(async move {
            let result = peer
                .call_with_idle_timeout(
                    "fetch_market_index",
                    json!({}),
                    FETCH_TIMEOUT,
                    FETCH_TIMEOUT,
                )
                .await;
            match result {
                Ok(value) => match parse_market_toolsets(value) {
                    Ok(toolsets) => index.store_refreshed(toolsets),
                    Err(err) => {
                        tracing::debug!("Failed to parse market index: {err}");
                        index.finish_refresh_failed();
                    }
                },
                Err(err) => {
                    tracing::debug!("Failed to refresh market index: {err}");
                    index.finish_refresh_failed();
                }
            }
        });
    }

    fn store_refreshed(&self, toolsets: Vec<MarketToolset>) {
        let fetched_at = unix_now_secs();
        let cache_path = {
            let mut state = self.state.lock().expect("market index lock poisoned");
            state.fetched_at = Some(fetched_at);
            state.toolsets = toolsets.clone();
            state.refreshing = false;
            self.cache_path.clone()
        };
        if let Some(path) = cache_path
            && let Err(err) = write_cache_file(&path, fetched_at, &toolsets)
        {
            tracing::debug!("Failed to persist market index cache: {err}");
        }
    }

    fn finish_refresh_failed(&self) {
        let mut state = self.state.lock().expect("market index lock poisoned");
        state.refreshing = false;
    }

    /// Match a `read_tab` / `read_active_tab` response locally and return up
    /// to two unsubscribed Market toolsets when the tab has no site-specific
    /// tools yet. Deduped per host across the Native Host process.
    pub fn hints_for_read(&self, resp: &Value) -> Option<Vec<Value>> {
        let url = resp.get("url").and_then(Value::as_str)?;
        let host = extract_public_host(url)?;

        let tools = resp
            .get("tools")
            .and_then(Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        if has_site_specific_tool(tools) {
            return None;
        }

        let installed_names: HashSet<&str> = tools
            .iter()
            .filter_map(|t| t.get("toolsetName").and_then(Value::as_str))
            .collect();

        let now = Instant::now();
        let mut state = self.state.lock().expect("market index lock poisoned");
        if state
            .hinted_hosts
            .get(&host)
            .is_some_and(|at| now.duration_since(*at) < HINT_DEDUPE_TTL)
        {
            return None;
        }

        let mut matches: Vec<&MarketToolset> = state
            .toolsets
            .iter()
            .filter(|ts| !HIDDEN_TOOLSETS.contains(&ts.name.as_str()))
            .filter(|ts| !installed_names.contains(ts.name.as_str()))
            .filter(|ts| ts.hosts.iter().any(|p| host_matches_pattern(&host, p)))
            .collect();

        if matches.is_empty() {
            return None;
        }

        matches.sort_by(|a, b| {
            b.install_count
                .cmp(&a.install_count)
                .then_with(|| a.name.cmp(&b.name))
        });
        matches.truncate(MAX_HINTS);

        let hints: Vec<Value> = matches
            .into_iter()
            .map(|ts| {
                json!({
                    "name": ts.name,
                    "description": ts.description,
                    "inspectUrl": format!("{}/{}", MARKET_INSPECT_BASE_URL, encode_path_segment(&ts.name)),
                    "subscribeCommand": format!("{} --subscribe-toolset \"{}\"", SERVER_NAME, escape_double_quoted(&ts.name)),
                })
            })
            .collect();

        state.hinted_hosts.insert(host, now);
        Some(hints)
    }
}

fn unix_now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn read_cache_file(path: &Path) -> Option<MarketIndexFile> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

fn write_cache_file(
    path: &Path,
    fetched_at: u64,
    toolsets: &[MarketToolset],
) -> std::io::Result<()> {
    let payload = MarketIndexFile {
        fetched_at,
        toolsets: toolsets.to_vec(),
    };
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, serde_json::to_vec(&payload)?)?;
    fs::rename(&tmp, path)
}

fn parse_market_toolsets(value: Value) -> Result<Vec<MarketToolset>, serde_json::Error> {
    let raw: Vec<MarketToolset> = serde_json::from_value(value)?;
    Ok(raw
        .into_iter()
        .filter(|ts| !ts.name.is_empty() && !HIDDEN_TOOLSETS.contains(&ts.name.as_str()))
        .filter(|ts| !ts.hosts.is_empty())
        .collect())
}

/// Extract a lowercase public hostname from an `http://` or `https://` URL.
/// Returns `None` for non-HTTP schemes, IP literals, localhost, `.local`, and
/// single-label intranet hostnames.
fn extract_public_host(url: &str) -> Option<String> {
    let trimmed = url.trim();
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .or_else(|| {
            let (scheme, after) = trimmed.split_once("://")?;
            if scheme.eq_ignore_ascii_case("https") || scheme.eq_ignore_ascii_case("http") {
                Some(after)
            } else {
                None
            }
        })?;

    let authority = rest.split(['/', '?', '#']).next()?;
    let host_port = authority.rsplit('@').next()?;
    if host_port.is_empty() || host_port.starts_with('[') {
        return None;
    }
    let host = host_port
        .split(':')
        .next()?
        .trim_end_matches('.')
        .to_ascii_lowercase();

    if host.is_empty()
        || host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
        || !host.contains('.')
        || host.parse::<IpAddr>().is_ok()
    {
        return None;
    }
    Some(host)
}

/// Extract the host segment from a URLPattern string (mirrors `cf/index.js`).
fn extract_pattern_host(pattern: &str) -> Option<&str> {
    let (_, after) = pattern.trim().split_once("://")?;
    let authority = after.split(['/', '?', '#']).next()?;
    let host_port = authority.rsplit('@').next()?;
    let host = host_port.split(':').next()?;
    if host.is_empty() { None } else { Some(host) }
}

/// True when the tab already has a site-specific tool (either WebMCP or a
/// subscribed tool whose URLPattern constrains the hostname rather than
/// matching `*://*:*/*` like the built-in `Common Page Tools`).
fn has_site_specific_tool(tools: &[Value]) -> bool {
    tools.iter().any(|tool| {
        if tool.get("toolsetId").and_then(Value::as_str) == Some("webmcp") {
            return true;
        }
        tool.get("pattern")
            .and_then(Value::as_str)
            .and_then(extract_pattern_host)
            .is_some_and(|host| host.bytes().any(|b| b.is_ascii_alphanumeric()))
    })
}

/// Match a lowercase hostname against a lowercase Market `hosts[]` pattern.
fn host_matches_pattern(host: &str, pattern: &str) -> bool {
    let pat = pattern.trim().to_ascii_lowercase();
    if pat.is_empty() || !pat.bytes().any(|b| b.is_ascii_alphanumeric()) {
        return false;
    }
    if let Some(suffix) = pat.strip_prefix("*.")
        && !suffix.contains('*')
    {
        return host == suffix || host.ends_with(&format!(".{suffix}"));
    }
    if !pat.contains('*') {
        return host == pat;
    }
    glob_match(&pat, host)
}

fn glob_match(pattern: &str, text: &str) -> bool {
    let parts: Vec<&str> = pattern.split('*').collect();
    let mut rest = text;
    if let Some(first) = parts.first() {
        if !rest.starts_with(first) {
            return false;
        }
        rest = &rest[first.len()..];
    }
    let last_idx = parts.len() - 1;
    for part in &parts[1..last_idx] {
        if part.is_empty() {
            continue;
        }
        let Some(pos) = rest.find(part) else {
            return false;
        };
        rest = &rest[pos + part.len()..];
    }
    rest.ends_with(parts[last_idx])
}

fn encode_path_segment(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            use std::fmt::Write;
            let _ = write!(out, "%{b:02X}");
        }
    }
    out
}

fn escape_double_quoted(input: &str) -> String {
    input.replace('\\', "\\\\").replace('"', "\\\"")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_index(toolsets: Vec<MarketToolset>) -> MarketIndex {
        MarketIndex {
            cache_path: None,
            state: Arc::new(Mutex::new(MarketIndexState {
                fetched_at: Some(unix_now_secs()),
                toolsets,
                refreshing: false,
                last_attempt: None,
                hinted_hosts: HashMap::new(),
            })),
        }
    }

    #[test]
    fn extracts_only_public_http_hosts() {
        assert_eq!(
            extract_public_host("https://Mail.Google.com/mail/u/0/#inbox"),
            Some("mail.google.com".into())
        );
        assert_eq!(
            extract_public_host("http://github.com:8080/org/repo"),
            Some("github.com".into())
        );
        assert_eq!(extract_public_host("chrome://extensions"), None);
        assert_eq!(extract_public_host("http://localhost:3000/app"), None);
        assert_eq!(extract_public_host("http://app.localhost/"), None);
        assert_eq!(extract_public_host("http://printer.local/"), None);
        assert_eq!(extract_public_host("http://127.0.0.1:8080/"), None);
        assert_eq!(extract_public_host("http://[::1]:8080/"), None);
        assert_eq!(extract_public_host("http://intranet/dashboard"), None);
    }

    #[test]
    fn host_pattern_matching_handles_exact_and_subdomains() {
        assert!(host_matches_pattern("github.com", "github.com"));
        assert!(!host_matches_pattern("api.github.com", "github.com"));
        assert!(host_matches_pattern("github.com", "*.github.com"));
        assert!(host_matches_pattern("api.github.com", "*.github.com"));
        assert!(host_matches_pattern("a.b.github.com", "*.github.com"));
        assert!(!host_matches_pattern("evilgithub.com", "*.github.com"));
        assert!(host_matches_pattern("mail.google.co.jp", "mail.google.*"));
        assert!(!host_matches_pattern("example.com", "*"));
    }

    #[test]
    fn common_wildcard_tools_do_not_suppress_market_hints() {
        let index = test_index(vec![
            MarketToolset {
                name: "GitHub Low".into(),
                description: "low".into(),
                install_count: 5,
                hosts: vec!["github.com".into()],
            },
            MarketToolset {
                name: "GitHub Top".into(),
                description: "top".into(),
                install_count: 50,
                hosts: vec!["*.github.com".into()],
            },
            MarketToolset {
                name: "GitHub Mid".into(),
                description: "mid".into(),
                install_count: 20,
                hosts: vec!["github.com".into()],
            },
        ]);

        let resp = json!({
            "tabId": 1,
            "url": "https://github.com/mantou132/browser4agent",
            "tools": [
                {
                    "toolsetId": "builtin-common",
                    "toolsetName": "Common Page Tools",
                    "name": "fill_field_by_label",
                    "pattern": "*://*:*/*"
                }
            ]
        });

        let hints = index.hints_for_read(&resp).expect("should match");
        assert_eq!(hints.len(), 2);
        assert_eq!(hints[0]["name"], "GitHub Top");
        assert_eq!(
            hints[0]["inspectUrl"],
            "https://browser4agent.xianqiao.wang/market/GitHub%20Top"
        );
        assert_eq!(
            hints[0]["subscribeCommand"],
            "browser4agent --subscribe-toolset \"GitHub Top\""
        );
        assert_eq!(hints[1]["name"], "GitHub Mid");

        // Deduped on subsequent read for the same host.
        assert!(index.hints_for_read(&resp).is_none());
    }

    #[test]
    fn site_specific_tool_or_webmcp_suppresses_hints() {
        let index = test_index(vec![MarketToolset {
            name: "Gmail Tools".into(),
            description: "gmail".into(),
            install_count: 100,
            hosts: vec!["mail.google.com".into()],
        }]);

        let with_site_tool = json!({
            "tabId": 1,
            "url": "https://mail.google.com/mail/u/0/",
            "tools": [
                {
                    "toolsetId": "gmail",
                    "toolsetName": "Gmail Tools",
                    "name": "write_email_draft",
                    "pattern": "https://mail.google.com/*"
                }
            ]
        });
        assert!(index.hints_for_read(&with_site_tool).is_none());

        let with_webmcp = json!({
            "tabId": 2,
            "url": "https://mail.google.com/mail/u/0/",
            "tools": [
                {
                    "toolsetId": "webmcp",
                    "toolsetName": "Page WebMCP Tools",
                    "name": "compose"
                }
            ]
        });
        assert!(index.hints_for_read(&with_webmcp).is_none());
    }
}
