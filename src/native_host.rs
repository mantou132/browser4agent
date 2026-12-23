use std::{
    sync::Arc,
    time::{Duration, Instant},
};

use anyhow::{Context, Result};
use axum::{
    Json,
    extract::Query,
    http::{HeaderMap, StatusCode, header},
    routing::{get, post},
};
use rmcp::transport::streamable_http_server::{
    StreamableHttpService, session::local::LocalSessionManager,
};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::{Mutex, mpsc, oneshot},
    task::JoinHandle,
};

use crate::{
    constant::{
        BIND_ADDRESS, INSTALL_TOOLSET_PATH, MCP_PATH, SCREENCAST_INPUT_PATH, SCREENCAST_PATH,
        SUBSCRIBE_TOOLSET_PATH, YIELD_PATH,
    },
    logger,
    market_index::MarketIndex,
    mcp_server::{BrowserMcpServer, Capabilities, SharedCapabilities},
    native_messaging::read_native_message,
    peer::Peer,
    screencast::{
        ScreencastHub, ScreencastInputRequest, ScreencastQuery, handle_screencast,
        handle_screencast_input,
    },
};

const YIELD_COOLDOWN: Duration = Duration::from_secs(5);
const STANDBY_RETRY_INTERVAL: Duration = Duration::from_secs(5);
const TAKEOVER_POLL_INTERVAL: Duration = Duration::from_millis(50);
const TAKEOVER_MAX_ATTEMPTS: usize = 40;

struct ActiveServer {
    id: u64,
    shutdown_tx: Option<oneshot::Sender<()>>,
    task: JoinHandle<()>,
}

struct HostState {
    next_id: u64,
    active: Option<ActiveServer>,
    cooldown_until: Option<Instant>,
    port_free_seen: bool,
}

#[derive(Clone)]
struct HostController {
    bind_addr: String,
    peer: Peer,
    caps: SharedCapabilities,
    screencast: ScreencastHub,
    market: MarketIndex,
    state: Arc<Mutex<HostState>>,
}

impl HostController {
    fn new(
        bind_addr: impl Into<String>,
        peer: Peer,
        caps: SharedCapabilities,
        screencast: ScreencastHub,
    ) -> Self {
        Self {
            bind_addr: bind_addr.into(),
            peer,
            caps,
            screencast,
            market: MarketIndex::load_default(),
            state: Arc::new(Mutex::new(HostState {
                next_id: 0,
                active: None,
                cooldown_until: None,
                port_free_seen: false,
            })),
        }
    }

    async fn is_active(&self) -> bool {
        self.state.lock().await.active.is_some()
    }

    /// Try to bind `bind_addr` and start serving MCP + `/yield`.
    /// Returns `true` if active (already or newly activated).
    async fn try_activate(&self, respect_cooldown: bool, notify_on_change: bool) -> bool {
        let mut state = self.state.lock().await;
        if state.active.is_some() {
            return true;
        }
        if respect_cooldown && state.cooldown_until.is_some_and(|until| Instant::now() < until) {
            return false;
        }

        let listener = match TcpListener::bind(&self.bind_addr).await {
            Ok(l) => l,
            Err(e) => {
                tracing::debug!("Port {} busy ({e}), staying in standby", self.bind_addr);
                return false;
            }
        };

        state.next_id += 1;
        let id = state.next_id;
        state.cooldown_until = None;
        state.port_free_seen = false;

        let (shutdown_tx, shutdown_rx) = oneshot::channel();
        let controller = self.clone();
        let router = self.build_router();
        let addr = self.bind_addr.clone();

        let task = tokio::spawn(async move {
            tracing::info!("MCP server listening on http://{addr}{MCP_PATH}");
            tokio::select! {
                res = axum::serve(listener, router) => {
                    if let Err(e) = res {
                        tracing::error!("MCP server error: {e}");
                    }
                }
                _ = shutdown_rx => {
                    tracing::info!("Yielded {addr}, entering standby");
                }
            }
            controller.on_server_stopped(id).await;
        });

        state.active = Some(ActiveServer {
            id,
            shutdown_tx: Some(shutdown_tx),
            task,
        });
        drop(state);

        if notify_on_change {
            self.peer.notify("status", json!({ "active": true }));
        }
        true
    }

    fn build_router(&self) -> axum::Router {
        let server =
            BrowserMcpServer::new(self.peer.clone(), self.caps.clone(), self.market.clone());
        let service = StreamableHttpService::new(
            move || Ok(server.clone()),
            LocalSessionManager::default().into(),
            Default::default(),
        );
        let controller = self.clone();
        let install_peer = self.peer.clone();
        let subscribe_peer = self.peer.clone();
        let screencast_hub = self.screencast.clone();
        let screencast_caps = self.caps.clone();
        let input_peer = self.peer.clone();
        let input_caps = self.caps.clone();
        axum::Router::new()
            .nest_service(MCP_PATH, service)
            .route(
                YIELD_PATH,
                post(move |headers: HeaderMap| {
                    let controller = controller.clone();
                    async move { handle_yield(headers, controller).await }
                }),
            )
            .route(
                INSTALL_TOOLSET_PATH,
                post(
                    move |headers: HeaderMap, Json(req): Json<InstallToolsetRequest>| {
                        let peer = install_peer.clone();
                        async move { handle_install_toolset(headers, peer, req).await }
                    },
                ),
            )
            .route(
                SUBSCRIBE_TOOLSET_PATH,
                post(
                    move |headers: HeaderMap, Json(req): Json<SubscribeToolsetRequest>| {
                        let peer = subscribe_peer.clone();
                        async move { handle_subscribe_toolset(headers, peer, req).await }
                    },
                ),
            )
            .route(
                SCREENCAST_PATH,
                get(
                    move |headers: HeaderMap, query: Query<ScreencastQuery>| {
                        let hub = screencast_hub.clone();
                        let caps = screencast_caps.clone();
                        async move { handle_screencast(headers, query, hub, caps).await }
                    },
                ),
            )
            .route(
                SCREENCAST_INPUT_PATH,
                post(
                    move |headers: HeaderMap, req: Json<ScreencastInputRequest>| {
                        let peer = input_peer.clone();
                        let caps = input_caps.clone();
                        async move { handle_screencast_input(headers, req, peer, caps).await }
                    },
                ),
            )
    }

    async fn trigger_yield(&self) {
        let shutdown_tx = {
            let mut state = self.state.lock().await;
            state
                .active
                .as_mut()
                .and_then(|active| active.shutdown_tx.take())
        };
        if let Some(tx) = shutdown_tx {
            // Brief delay lets the 200 OK response flush before cancelling axum::serve.
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(20)).await;
                let _ = tx.send(());
            });
        }
    }

    async fn on_server_stopped(&self, id: u64) {
        self.screencast.stop_all();
        let changed = {
            let mut state = self.state.lock().await;
            if state.active.as_ref().is_some_and(|s| s.id == id) {
                state.active = None;
                state.cooldown_until = Some(Instant::now() + YIELD_COOLDOWN);
                state.port_free_seen = false;
                true
            } else {
                false
            }
        };
        if changed {
            self.peer.notify("status", json!({ "active": false }));
        }
    }

    /// Periodic standby check: require two consecutive free-port observations
    /// before claiming the port, giving a restarting browser time to reclaim it.
    async fn standby_failover_tick(&self) -> bool {
        let seen_before = {
            let mut state = self.state.lock().await;
            if state.active.is_some() {
                state.port_free_seen = false;
                return true;
            }
            if state.cooldown_until.is_some_and(|until| Instant::now() < until) {
                state.port_free_seen = false;
                return false;
            }
            state.port_free_seen
        };

        let port_busy = matches!(
            tokio::time::timeout(
                Duration::from_millis(200),
                TcpStream::connect(&self.bind_addr)
            )
            .await,
            Ok(Ok(_))
        );

        if port_busy {
            self.state.lock().await.port_free_seen = false;
            return false;
        }

        if !seen_before {
            self.state.lock().await.port_free_seen = true;
            tracing::debug!(
                "Port {} appears free, waiting one standby interval before failover",
                self.bind_addr
            );
            return false;
        }

        self.try_activate(true, true).await
    }

    /// Ask the current holder of `bind_addr` to yield, then claim the port.
    async fn takeover(&self) -> Result<bool, String> {
        if self.is_active().await {
            return Ok(true);
        }

        request_yield(&self.bind_addr).await;

        for _ in 0..TAKEOVER_MAX_ATTEMPTS {
            if self.try_activate(false, true).await {
                return Ok(true);
            }
            tokio::time::sleep(TAKEOVER_POLL_INTERVAL).await;
        }

        Err(format!(
            "Failed to take over {}: port is still in use",
            self.bind_addr
        ))
    }

    /// Stop the HTTP server cleanly (used on shutdown and in tests).
    async fn shutdown(&self) {
        let active = self.state.lock().await.active.take();
        if let Some(mut active) = active {
            if let Some(tx) = active.shutdown_tx.take() {
                let _ = tx.send(());
            }
            let _ = active.task.await;
        }
    }
}

#[derive(Deserialize)]
struct InstallToolsetRequest {
    filename: String,
    content: String,
}

#[derive(Deserialize)]
struct SubscribeToolsetRequest {
    source: String,
}

async fn forward_local_rpc(
    headers: HeaderMap,
    peer: Peer,
    method: &str,
    params: Value,
) -> (StatusCode, Json<Value>) {
    if headers.contains_key(header::ORIGIN) {
        return (
            StatusCode::FORBIDDEN,
            Json(json!({ "error": "Cross-origin requests are not allowed" })),
        );
    }
    match tokio::time::timeout(Duration::from_secs(30), peer.call(method, params)).await {
        Ok(Ok(result)) => (StatusCode::OK, Json(result)),
        Ok(Err(err)) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": err.to_string() })),
        ),
        Err(_) => (
            StatusCode::GATEWAY_TIMEOUT,
            Json(json!({ "error": "Timeout waiting for browser extension" })),
        ),
    }
}

async fn handle_install_toolset(
    headers: HeaderMap,
    peer: Peer,
    req: InstallToolsetRequest,
) -> (StatusCode, Json<Value>) {
    forward_local_rpc(
        headers,
        peer,
        "install_local_toolset",
        json!({ "filename": req.filename, "content": req.content }),
    )
    .await
}

async fn handle_subscribe_toolset(
    headers: HeaderMap,
    peer: Peer,
    req: SubscribeToolsetRequest,
) -> (StatusCode, Json<Value>) {
    forward_local_rpc(
        headers,
        peer,
        "subscribe_toolset",
        json!({ "source": req.source }),
    )
    .await
}

async fn handle_yield(headers: HeaderMap, controller: HostController) -> StatusCode {
    // Reject browser cross-origin requests; only local native hosts call this.
    if headers.contains_key(header::ORIGIN) {
        return StatusCode::FORBIDDEN;
    }
    controller.trigger_yield().await;
    StatusCode::OK
}

async fn request_yield(addr: &str) {
    let Ok(Ok(mut stream)) =
        tokio::time::timeout(Duration::from_secs(1), TcpStream::connect(addr)).await
    else {
        return;
    };
    let req = format!(
        "POST {YIELD_PATH} HTTP/1.1\r\nHost: {addr}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    );
    let _ = tokio::time::timeout(Duration::from_secs(1), stream.write_all(req.as_bytes())).await;
    let mut buf = [0u8; 64];
    let _ = tokio::time::timeout(Duration::from_secs(1), stream.read(&mut buf)).await;
}

fn max_tabs_from_env() -> Option<usize> {
    std::env::var("B4A_MAX_TABS")
        .ok()
        .and_then(|v| v.trim().parse::<usize>().ok())
        .filter(|&n| n > 0)
}

pub async fn run() -> Result<()> {
    logger::init().context("cannot initialize logging")?;

    let peer = Peer::default();
    let caps: SharedCapabilities = Arc::default();
    let screencast = ScreencastHub::new(peer.clone());
    {
        let caps = caps.clone();
        // The extension reports this right after receiving `connected`.
        peer.on_notify("capabilities", move |params| {
            *caps.lock().expect("lock poisoned") = Capabilities::from_params(&params);
        });
    }
    {
        let screencast = screencast.clone();
        peer.on_notify("screencast_frame", move |params| {
            screencast.on_frame(params);
        });
    }
    {
        let screencast = screencast.clone();
        peer.on_notify("screencast_end", move |params| {
            screencast.on_end(params);
        });
    }

    let controller = HostController::new(BIND_ADDRESS, peer.clone(), caps, screencast.clone());

    {
        let controller = controller.clone();
        peer.handle("takeover", move |_params, _ctx| {
            let controller = controller.clone();
            async move {
                let active = controller.takeover().await?;
                Ok(json!({ "active": active }))
            }
        });
    }

    let active = controller.try_activate(false, false).await;
    let max_tabs = max_tabs_from_env();
    peer.notify(
        "connected",
        json!({
            "version": env!("CARGO_PKG_VERSION"),
            "active": active,
            "maxTabs": max_tabs,
        }),
    );
    tracing::info!(
        "Connected to browser extension (mode: {}, max_tabs: {:?})",
        if active { "active" } else { "standby" },
        max_tabs
    );
    if active {
        controller.market.maybe_refresh(peer.clone());
    }

    // Auto-failover: if the active browser exits, a standby host claims the port
    // only after observing it free on two consecutive ticks so a restarting
    // browser has a grace window to reclaim it.
    let failover_controller = controller.clone();
    let failover_task = tokio::spawn(async move {
        let mut interval = tokio::time::interval(STANDBY_RETRY_INTERVAL);
        interval.tick().await;
        loop {
            interval.tick().await;
            failover_controller.standby_failover_tick().await;
        }
    });

    // Read blocking stdin frames off the async runtime and dispatch them here.
    let (tx, mut rx) = mpsc::unbounded_channel();
    tokio::task::spawn_blocking(move || {
        while let Some(msg) = read_native_message() {
            if tx.send(msg).is_err() {
                break;
            }
        }
    });

    while let Some(msg) = rx.recv().await {
        if msg.get("method").and_then(Value::as_str) == Some("screencast_frame") {
            tracing::debug!(
                "Received screencast_frame for tab {:?}",
                msg.pointer("/params/tabId")
            );
        } else {
            tracing::debug!("Received from extension: {msg:?}");
        }
        peer.dispatch(msg).await;
    }

    tracing::info!("Stdin closed, browser disconnected");
    failover_task.abort();
    controller.shutdown().await;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn capture_peer() -> (Peer, Arc<std::sync::Mutex<Vec<Value>>>) {
        let messages = Arc::new(std::sync::Mutex::new(Vec::new()));
        let sink = messages.clone();
        let peer = Peer::new(move |msg| {
            sink.lock().unwrap().push(msg);
        });
        (peer, messages)
    }

    async fn free_addr() -> String {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        listener.local_addr().unwrap().to_string()
    }

    #[tokio::test]
    async fn takeover_hands_off_port_between_hosts() {
        let addr = free_addr().await;
        let (peer_a, msgs_a) = capture_peer();
        let (peer_b, msgs_b) = capture_peer();

        let host_a = HostController::new(
            &addr,
            peer_a.clone(),
            Arc::default(),
            ScreencastHub::new(peer_a),
        );
        let host_b = HostController::new(
            &addr,
            peer_b.clone(),
            Arc::default(),
            ScreencastHub::new(peer_b),
        );

        assert!(host_a.try_activate(false, false).await);
        assert!(host_a.is_active().await);

        assert!(!host_b.try_activate(false, false).await);
        assert!(!host_b.is_active().await);

        // Host B takes over from Host A.
        assert_eq!(host_b.takeover().await, Ok(true));
        assert!(host_b.is_active().await);

        // Wait briefly for Host A's stop callback to settle.
        for _ in 0..20 {
            if !host_a.is_active().await {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        assert!(!host_a.is_active().await);

        assert!(msgs_a.lock().unwrap().iter().any(|m| {
            m.get("method").and_then(Value::as_str) == Some("status")
                && m.pointer("/params/active") == Some(&json!(false))
        }));
        assert!(msgs_b.lock().unwrap().iter().any(|m| {
            m.get("method").and_then(Value::as_str) == Some("status")
                && m.pointer("/params/active") == Some(&json!(true))
        }));

        // Host A can explicitly take back control even during cooldown.
        assert_eq!(host_a.takeover().await, Ok(true));
        assert!(host_a.is_active().await);

        host_a.shutdown().await;
        host_b.shutdown().await;
    }

    #[tokio::test]
    async fn yield_rejects_cross_origin_requests() {
        let addr = free_addr().await;
        let (peer, _) = capture_peer();
        let host = HostController::new(
            &addr,
            peer.clone(),
            Arc::default(),
            ScreencastHub::new(peer),
        );
        assert!(host.try_activate(false, false).await);

        let mut stream = TcpStream::connect(&addr).await.unwrap();
        let req = format!(
            "POST {YIELD_PATH} HTTP/1.1\r\nHost: {addr}\r\nOrigin: https://evil.example\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        );
        stream.write_all(req.as_bytes()).await.unwrap();
        let mut resp = String::new();
        stream.read_to_string(&mut resp).await.unwrap();

        assert!(resp.starts_with("HTTP/1.1 403"));
        assert!(host.is_active().await);

        host.shutdown().await;
    }

    #[tokio::test]
    async fn standby_failover_requires_two_consecutive_free_ticks() {
        let addr = free_addr().await;
        let (peer_a, _) = capture_peer();
        let (peer_b, _) = capture_peer();

        let host_a = HostController::new(
            &addr,
            peer_a.clone(),
            Arc::default(),
            ScreencastHub::new(peer_a),
        );
        let host_b = HostController::new(
            &addr,
            peer_b.clone(),
            Arc::default(),
            ScreencastHub::new(peer_b),
        );

        // First free tick only arms failover; does not claim yet.
        assert!(!host_b.standby_failover_tick().await);
        assert!(!host_b.is_active().await);

        // Restarting browser reclaims the port before the second tick.
        assert!(host_a.try_activate(false, false).await);
        assert!(!host_b.standby_failover_tick().await);
        assert!(!host_b.is_active().await);

        // When host_a exits for real, host_b waits one tick and claims on the second.
        host_a.shutdown().await;
        assert!(!host_b.standby_failover_tick().await);
        assert!(!host_b.is_active().await);

        assert!(host_b.standby_failover_tick().await);
        assert!(host_b.is_active().await);

        host_b.shutdown().await;
    }
}
