use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use axum::{
    Json,
    body::{Body, Bytes},
    extract::Query,
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use futures_util::{Stream, stream};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::watch;

use crate::{mcp_server::SharedCapabilities, peer::Peer};

pub const SCREENCAST_HEADER: &str = "x-b4a-screencast";

const DEFAULT_MAX_WIDTH: u32 = 800;
const DEFAULT_QUALITY: u8 = 70;
const RPC_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Clone, Debug)]
enum ScreencastEvent {
    Frame(Bytes),
    Ended(Option<String>),
}

struct TabStream {
    generation: u64,
    viewers: usize,
    tx: watch::Sender<Option<ScreencastEvent>>,
}

#[cfg(target_os = "macos")]
const DISPLAY_WAKE_COOLDOWN: Duration = Duration::from_secs(5);

#[cfg(target_os = "macos")]
pub fn wake_display_briefly() {
    use std::{sync::OnceLock, time::Instant};

    static LAST_WAKE: OnceLock<Mutex<Option<Instant>>> = OnceLock::new();
    let mut last = LAST_WAKE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .expect("lock poisoned");
    let now = Instant::now();
    if last.is_some_and(|prev| now.duration_since(prev) < DISPLAY_WAKE_COOLDOWN) {
        return;
    }
    *last = Some(now);
    drop(last);

    // Declares user activity to wake a sleeping macOS display (restoring
    // CoreDisplay VSync for Chromium's compositor while staying locked); stdio
    // is redirected to null so the native messaging pipe is never touched, and
    // the process self-exits after 5 seconds and is reaped in the background.
    if let Ok(mut child) = tokio::process::Command::new("/usr/bin/caffeinate")
        .args(["-u", "-t", "5"])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
    {
        tokio::spawn(async move {
            let _ = child.wait().await;
        });
    }
}

#[cfg(not(target_os = "macos"))]
pub fn wake_display_briefly() {}

/// Holds a cross-platform display-awake assertion while at least one
/// screencast stream is active (and wakes an already-asleep macOS display).
struct DisplayAwakeGuard {
    _stop: Option<std::sync::mpsc::Sender<()>>,
}

impl DisplayAwakeGuard {
    fn acquire() -> Self {
        wake_display_briefly();
        let (tx, rx) = std::sync::mpsc::channel::<()>();
        let spawned = std::thread::Builder::new()
            .name("b4a-display-awake".into())
            .spawn(move || {
                let _inhibitor = keepawake::Builder::default()
                    .display(true)
                    .reason("browser4agent live screencast")
                    .app_name("browser4agent")
                    .app_reverse_domain("wang.xianqiao.browser4agent")
                    .create()
                    .ok();
                let _ = rx.recv();
            });
        Self {
            _stop: spawned.ok().map(|_| tx),
        }
    }
}

#[derive(Default)]
struct HubState {
    tabs: HashMap<i64, TabStream>,
    display_guard: Option<DisplayAwakeGuard>,
}

#[derive(Clone)]
pub struct ScreencastHub {
    peer: Peer,
    state: Arc<Mutex<HubState>>,
    next_generation: Arc<AtomicU64>,
}

impl ScreencastHub {
    pub fn new(peer: Peer) -> Self {
        Self {
            peer,
            state: Arc::default(),
            next_generation: Arc::default(),
        }
    }

    pub fn on_frame(&self, mut params: Value) {
        let Some(obj) = params.as_object_mut() else {
            return;
        };
        let Some(tab_id) = obj.remove("tabId").and_then(|v| v.as_i64()) else {
            return;
        };
        let tx = {
            let state = self.state.lock().expect("lock poisoned");
            state.tabs.get(&tab_id).map(|entry| entry.tx.clone())
        };
        let Some(tx) = tx else {
            return;
        };
        let Some(Value::String(data)) = obj.remove("data") else {
            return;
        };
        let Ok(jpeg) = STANDARD.decode(&data) else {
            tracing::warn!("Invalid base64 screencast frame for tab {tab_id}");
            return;
        };
        if jpeg.is_empty() {
            return;
        }
        let encoded = Bytes::from(encode_frame(&params, &jpeg));
        let _ = tx.send_replace(Some(ScreencastEvent::Frame(encoded)));
    }

    pub fn on_end(&self, params: Value) {
        let Some(tab_id) = params.get("tabId").and_then(Value::as_i64) else {
            return;
        };
        let error = params
            .get("error")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        let (removed, _released_guard) = {
            let mut state = self.state.lock().expect("lock poisoned");
            let removed = state.tabs.remove(&tab_id);
            let guard = state
                .tabs
                .is_empty()
                .then(|| state.display_guard.take())
                .flatten();
            (removed, guard)
        };
        if let Some(entry) = removed {
            let _ = entry.tx.send_replace(Some(ScreencastEvent::Ended(error)));
        }
    }

    pub fn stop_all(&self) {
        let (drained, _released_guard): (Vec<(i64, TabStream)>, Option<DisplayAwakeGuard>) = {
            let mut state = self.state.lock().expect("lock poisoned");
            let drained = state.tabs.drain().collect();
            let guard = state.display_guard.take();
            (drained, guard)
        };
        for (tab_id, entry) in drained {
            let _ = entry.tx.send_replace(Some(ScreencastEvent::Ended(Some(
                "Browser screencast stopped".to_string(),
            ))));
            self.peer
                .notify("screencast_stop", json!({ "tabId": tab_id }));
        }
    }

    fn subscribe(&self, tab_id: i64) -> (bool, u64, watch::Receiver<Option<ScreencastEvent>>) {
        let mut state = self.state.lock().expect("lock poisoned");
        if let Some(entry) = state.tabs.get_mut(&tab_id) {
            entry.viewers += 1;
            return (false, entry.generation, entry.tx.subscribe());
        }
        let generation = self.next_generation.fetch_add(1, Ordering::Relaxed) + 1;
        let (tx, rx) = watch::channel(None);
        state.tabs.insert(
            tab_id,
            TabStream {
                generation,
                viewers: 1,
                tx,
            },
        );
        if state.display_guard.is_none() {
            state.display_guard = Some(DisplayAwakeGuard::acquire());
        }
        (true, generation, rx)
    }

    fn release(&self, tab_id: i64, generation: u64, start_error: Option<String>) {
        let (stop_tab, _released_guard) = {
            let mut state = self.state.lock().expect("lock poisoned");
            let Some(entry) = state.tabs.get_mut(&tab_id) else {
                return;
            };
            if entry.generation != generation {
                return;
            }
            let stop_tab = if let Some(err) = start_error {
                let removed = state.tabs.remove(&tab_id);
                if let Some(entry) = removed {
                    let _ = entry
                        .tx
                        .send_replace(Some(ScreencastEvent::Ended(Some(err))));
                }
                true
            } else {
                entry.viewers = entry.viewers.saturating_sub(1);
                if entry.viewers == 0 {
                    state.tabs.remove(&tab_id);
                    true
                } else {
                    false
                }
            };
            let guard = state
                .tabs
                .is_empty()
                .then(|| state.display_guard.take())
                .flatten();
            (stop_tab, guard)
        };
        if stop_tab {
            self.peer
                .notify("screencast_stop", json!({ "tabId": tab_id }));
        }
    }
}

pub fn encode_frame(meta: &Value, jpeg: &[u8]) -> Vec<u8> {
    let meta_bytes = serde_json::to_vec(meta).unwrap_or_else(|_| b"{}".to_vec());
    let mut out = Vec::with_capacity(8 + meta_bytes.len() + jpeg.len());
    out.extend_from_slice(&(meta_bytes.len() as u32).to_be_bytes());
    out.extend_from_slice(&meta_bytes);
    out.extend_from_slice(&(jpeg.len() as u32).to_be_bytes());
    out.extend_from_slice(jpeg);
    out
}

#[derive(Deserialize)]
pub struct ScreencastQuery {
    pub tab_id: i64,
    pub max_width: Option<u32>,
    pub max_height: Option<u32>,
    pub quality: Option<u8>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreencastInputRequest {
    pub tab_id: i64,
    pub action: String,
    pub x: f64,
    pub y: f64,
}

fn with_marker(mut response: Response) -> Response {
    response.headers_mut().insert(
        HeaderName::from_static(SCREENCAST_HEADER),
        HeaderValue::from_static("1"),
    );
    response
}

fn error_response(status: StatusCode, message: impl Into<String>) -> Response {
    with_marker((status, Json(json!({ "error": message.into() }))).into_response())
}

fn check_local_cdp(headers: &HeaderMap, caps: &SharedCapabilities) -> Option<Response> {
    if headers.contains_key(header::ORIGIN) {
        return Some(error_response(
            StatusCode::FORBIDDEN,
            "Cross-origin requests are not allowed",
        ));
    }
    if !caps.lock().expect("lock poisoned").debugger_available() {
        return Some(error_response(
            StatusCode::NOT_IMPLEMENTED,
            "Browser screencast requires Chromium CDP debugger support",
        ));
    }
    None
}

fn classify_extension_error(message: &str) -> (StatusCode, &str) {
    if let Some(rest) = message.strip_prefix("UNSUPPORTED:") {
        (StatusCode::NOT_IMPLEMENTED, rest.trim())
    } else if let Some(rest) = message.strip_prefix("NOT_FOUND:") {
        (StatusCode::NOT_FOUND, rest.trim())
    } else if let Some(rest) = message.strip_prefix("CONFLICT:") {
        (StatusCode::CONFLICT, rest.trim())
    } else {
        (StatusCode::BAD_GATEWAY, message)
    }
}

struct StreamGuard {
    hub: ScreencastHub,
    tab_id: i64,
    generation: u64,
    active: bool,
}

impl StreamGuard {
    fn new(hub: ScreencastHub, tab_id: i64, generation: u64) -> Self {
        Self {
            hub,
            tab_id,
            generation,
            active: true,
        }
    }

    fn disarm(&mut self) {
        self.active = false;
    }
}

impl Drop for StreamGuard {
    fn drop(&mut self) {
        if self.active {
            self.hub.release(self.tab_id, self.generation, None);
        }
    }
}

fn screencast_body_stream(
    rx: watch::Receiver<Option<ScreencastEvent>>,
    guard: StreamGuard,
) -> impl Stream<Item = Result<Bytes, std::io::Error>> + Send + 'static {
    stream::unfold(
        (rx, guard, true, false),
        |(mut rx, guard, initial, done)| async move {
            if done {
                return None;
            }
            let mut check_now = initial;
            loop {
                if !check_now && rx.changed().await.is_err() {
                    return None;
                }
                check_now = false;
                let event = rx.borrow_and_update().clone();
                if let Some(event) = event {
                    return match event {
                        ScreencastEvent::Frame(bytes) => {
                            Some((Ok(bytes), (rx, guard, false, false)))
                        }
                        ScreencastEvent::Ended(err) => {
                            let meta = match err {
                                Some(message) => json!({ "error": message }),
                                None => json!({ "ended": true }),
                            };
                            let bytes = Bytes::from(encode_frame(&meta, &[]));
                            Some((Ok(bytes), (rx, guard, false, true)))
                        }
                    };
                }
            }
        },
    )
}

pub async fn handle_screencast(
    headers: HeaderMap,
    Query(query): Query<ScreencastQuery>,
    hub: ScreencastHub,
    caps: SharedCapabilities,
) -> Response {
    if let Some(resp) = check_local_cdp(&headers, &caps) {
        return resp;
    }

    let max_width = query.max_width.unwrap_or(DEFAULT_MAX_WIDTH).clamp(160, 2000);
    let max_height = query.max_height.unwrap_or(max_width).clamp(160, 2000);
    let quality = query.quality.unwrap_or(DEFAULT_QUALITY).clamp(10, 100);

    let (is_first, generation, rx) = hub.subscribe(query.tab_id);
    let mut guard = StreamGuard::new(hub.clone(), query.tab_id, generation);

    if is_first {
        let start = tokio::time::timeout(
            RPC_TIMEOUT,
            hub.peer.call(
                "screencast_start",
                json!({
                    "tabId": query.tab_id,
                    "maxWidth": max_width,
                    "maxHeight": max_height,
                    "quality": quality,
                }),
            ),
        )
        .await;

        match start {
            Ok(Ok(_)) => {}
            Ok(Err(err)) => {
                let raw = err.to_string();
                let (status, msg) = classify_extension_error(&raw);
                guard.disarm();
                hub.release(query.tab_id, generation, Some(msg.to_string()));
                return error_response(status, msg);
            }
            Err(_) => {
                guard.disarm();
                hub.release(
                    query.tab_id,
                    generation,
                    Some("Timed out starting browser screencast".to_string()),
                );
                return error_response(
                    StatusCode::GATEWAY_TIMEOUT,
                    "Timed out starting browser screencast",
                );
            }
        }
    }

    let body = Body::from_stream(screencast_body_stream(rx, guard));
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .header(header::CACHE_CONTROL, "no-store")
        .header(SCREENCAST_HEADER, "1")
        .body(body)
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

pub async fn handle_screencast_input(
    headers: HeaderMap,
    Json(req): Json<ScreencastInputRequest>,
    peer: Peer,
    caps: SharedCapabilities,
) -> Response {
    if let Some(resp) = check_local_cdp(&headers, &caps) {
        return resp;
    }
    if req.action != "tap" {
        return error_response(
            StatusCode::BAD_REQUEST,
            format!("Unsupported screencast input action: {}", req.action),
        );
    }
    if !req.x.is_finite() || !req.y.is_finite() || req.x < 0.0 || req.y < 0.0 {
        return error_response(StatusCode::BAD_REQUEST, "Invalid input coordinates");
    }

    match tokio::time::timeout(
        RPC_TIMEOUT,
        peer.call(
            "screencast_input",
            json!({
                "tabId": req.tab_id,
                "action": req.action,
                "x": req.x,
                "y": req.y,
            }),
        ),
    )
    .await
    {
        Ok(Ok(result)) => with_marker((StatusCode::OK, Json(result)).into_response()),
        Ok(Err(err)) => {
            let raw = err.to_string();
            let (status, msg) = classify_extension_error(&raw);
            error_response(status, msg)
        }
        Err(_) => error_response(
            StatusCode::GATEWAY_TIMEOUT,
            "Timed out dispatching browser input",
        ),
    }
}

#[cfg(test)]
mod tests {
    use futures_util::StreamExt;

    use super::*;
    use crate::mcp_server::Capabilities;

    fn mock_peer() -> (Peer, Arc<Mutex<Vec<Value>>>) {
        let sent = Arc::new(Mutex::new(Vec::new()));
        let sink = sent.clone();
        let peer = Peer::new(move |msg| {
            sink.lock().unwrap().push(msg);
        });
        (peer, sent)
    }

    #[test]
    fn encodes_length_prefixed_binary_frame() {
        let meta = json!({ "cssWidth": 1280.0, "cssHeight": 720.0, "title": "Auth" });
        let jpeg = [0xff, 0xd8, 0xff, 0xd9];
        let encoded = encode_frame(&meta, &jpeg);

        let meta_len = u32::from_be_bytes(encoded[0..4].try_into().unwrap()) as usize;
        let parsed: Value = serde_json::from_slice(&encoded[4..4 + meta_len]).unwrap();
        assert_eq!(parsed, meta);
        let jpeg_len =
            u32::from_be_bytes(encoded[4 + meta_len..8 + meta_len].try_into().unwrap()) as usize;
        assert_eq!(jpeg_len, jpeg.len());
        assert_eq!(&encoded[8 + meta_len..], &jpeg);
    }

    #[tokio::test]
    async fn screencast_rejects_cross_origin_and_non_chromium() {
        let (peer, _) = mock_peer();
        let hub = ScreencastHub::new(peer);
        let caps: SharedCapabilities = Arc::default();

        let mut headers = HeaderMap::new();
        headers.insert(header::ORIGIN, HeaderValue::from_static("https://evil.test"));
        let resp = handle_screencast(
            headers,
            Query(ScreencastQuery {
                tab_id: 1,
                max_width: None,
                max_height: None,
                quality: None,
            }),
            hub.clone(),
            caps.clone(),
        )
        .await;
        assert_eq!(resp.status(), StatusCode::FORBIDDEN);
        assert_eq!(resp.headers().get(SCREENCAST_HEADER).unwrap(), "1");

        let resp = handle_screencast(
            HeaderMap::new(),
            Query(ScreencastQuery {
                tab_id: 1,
                max_width: None,
                max_height: None,
                quality: None,
            }),
            hub,
            caps,
        )
        .await;
        assert_eq!(resp.status(), StatusCode::NOT_IMPLEMENTED);
        assert_eq!(resp.headers().get(SCREENCAST_HEADER).unwrap(), "1");
    }

    #[tokio::test]
    async fn hub_coalesces_latest_frame_and_stops_on_drop() {
        let (peer, sent) = mock_peer();
        let hub = ScreencastHub::new(peer);
        let (first, gen1, rx) = hub.subscribe(42);
        assert!(first);

        // Two frames pushed before the consumer polls: watch keeps only the latest.
        hub.on_frame(json!({
            "tabId": 42,
            "data": STANDARD.encode(b"old-frame"),
            "cssWidth": 800.0,
            "cssHeight": 600.0,
            "title": "First",
        }));
        hub.on_frame(json!({
            "tabId": 42,
            "data": STANDARD.encode(b"new-frame"),
            "cssWidth": 1024.0,
            "cssHeight": 768.0,
            "title": "Latest",
        }));

        let guard = StreamGuard::new(hub.clone(), 42, gen1);
        let mut stream = Box::pin(screencast_body_stream(rx, guard));
        let chunk = stream.next().await.unwrap().unwrap();
        let meta_len = u32::from_be_bytes(chunk[0..4].try_into().unwrap()) as usize;
        let meta: Value = serde_json::from_slice(&chunk[4..4 + meta_len]).unwrap();
        assert_eq!(meta["title"], "Latest");
        assert_eq!(meta["cssWidth"], 1024.0);
        let jpeg_len =
            u32::from_be_bytes(chunk[4 + meta_len..8 + meta_len].try_into().unwrap()) as usize;
        assert_eq!(&chunk[8 + meta_len..8 + meta_len + jpeg_len], b"new-frame");

        drop(stream);

        let msgs = sent.lock().unwrap();
        assert!(msgs.iter().any(|m| {
            m.get("method").and_then(Value::as_str) == Some("screencast_stop")
                && m.pointer("/params/tabId") == Some(&json!(42))
        }));
    }

    #[tokio::test]
    async fn stale_stream_guard_does_not_release_newer_generation() {
        let (peer, sent) = mock_peer();
        let hub = ScreencastHub::new(peer);
        let (_, gen1, _rx1) = hub.subscribe(42);
        let guard1 = StreamGuard::new(hub.clone(), 42, gen1);

        // Old stream ends externally, then a new stream starts on the same tab.
        hub.on_end(json!({ "tabId": 42, "error": "detached" }));
        let (first2, gen2, _rx2) = hub.subscribe(42);
        assert!(first2);
        assert_ne!(gen1, gen2);
        let guard2 = StreamGuard::new(hub.clone(), 42, gen2);

        // Dropping the stale guard must not tear down generation 2 or its display guard.
        drop(guard1);
        {
            let state = hub.state.lock().unwrap();
            assert!(state.tabs.contains_key(&42));
            assert!(state.display_guard.is_some());
        }
        assert!(sent.lock().unwrap().is_empty());

        drop(guard2);
        {
            let state = hub.state.lock().unwrap();
            assert!(!state.tabs.contains_key(&42));
            assert!(state.display_guard.is_none());
        }
        assert_eq!(sent.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn input_endpoint_validates_and_forwards_tap() {
        let (peer, sent) = mock_peer();
        let caps: SharedCapabilities = Arc::new(Mutex::new(Capabilities::from_params(&json!({
            "debuggerAvailable": true
        }))));

        let reply_peer = peer.clone();
        let sent_for_reply = sent.clone();
        let responder = tokio::spawn(async move {
            loop {
                let req_id = {
                    let msgs = sent_for_reply.lock().unwrap();
                    msgs.iter().find_map(|m| {
                        (m.get("method").and_then(Value::as_str) == Some("screencast_input"))
                            .then(|| m.get("id").and_then(Value::as_str).map(str::to_string))
                            .flatten()
                    })
                };
                if let Some(id) = req_id {
                    reply_peer
                        .dispatch(json!({ "id": id, "result": { "ok": true } }))
                        .await;
                    break;
                }
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
        });

        let resp = handle_screencast_input(
            HeaderMap::new(),
            Json(ScreencastInputRequest {
                tab_id: 7,
                action: "tap".to_string(),
                x: 120.0,
                y: 240.0,
            }),
            peer,
            caps,
        )
        .await;
        responder.await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        assert_eq!(resp.headers().get(SCREENCAST_HEADER).unwrap(), "1");
    }
}
