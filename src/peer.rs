use std::{
    collections::HashMap,
    future::Future,
    pin::Pin,
    sync::{Arc, Mutex},
};

use anyhow::{Result, anyhow};
use serde_json::{Value, json};
use tokio::{
    sync::{Notify, oneshot},
    time::{Duration, Instant},
};

use crate::native_messaging::write_native_message;

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// Event emitter passed to request handlers for streaming intermediate frames
/// back to the caller before the final result.
#[allow(dead_code)]
#[derive(Clone)]
pub struct CallCtx {
    emit: Arc<dyn Fn(Value) + Send + Sync>,
}

#[allow(dead_code)]
impl CallCtx {
    pub fn emit(&self, event: Value) {
        (self.emit)(event);
    }
}

type Handler =
    Arc<dyn Fn(Value, CallCtx) -> BoxFuture<'static, Result<Value, String>> + Send + Sync>;
type Writer = Arc<dyn Fn(Value) + Send + Sync>;

struct Pending {
    reply: oneshot::Sender<Result<Value, String>>,
    on_event: Option<Arc<dyn Fn(Value) + Send + Sync>>,
}

struct PendingGuard {
    pending: Arc<Mutex<HashMap<String, Pending>>>,
    id: String,
}

impl Drop for PendingGuard {
    fn drop(&mut self) {
        if let Ok(mut map) = self.pending.lock() {
            map.remove(&self.id);
        }
    }
}

/// Symmetric duplex RPC peer over native messaging.
///
/// Every message is a JSON object, classified by shape:
/// - request:      `{ id, method, params? }`
/// - response:     `{ id, result }` or `{ id, error }`
/// - stream event: `{ id, event }` — intermediate frame tied to a request
/// - notification: `{ method, params? }` — no id, fire and forget
///
/// Both sides use the same API: `call` / `notify` to initiate,
/// `handle` / `on_notify` to serve.
#[derive(Clone)]
pub struct Peer {
    pending: Arc<Mutex<HashMap<String, Pending>>>,
    handlers: Arc<Mutex<HashMap<String, Handler>>>,
    notify_handlers: Arc<Mutex<HashMap<String, Arc<dyn Fn(Value) + Send + Sync>>>>,
    next_id: Arc<Mutex<u64>>,
    writer: Writer,
}

impl Default for Peer {
    fn default() -> Self {
        Self::new(|message| write_native_message(&message))
    }
}

impl Peer {
    /// Create an RPC peer whose outgoing frames use the supplied transport.
    /// Each transport must have its own `Peer`, keeping request ids and replies
    /// isolated even when several clients control the same native host.
    pub fn new<F>(writer: F) -> Self
    where
        F: Fn(Value) + Send + Sync + 'static,
    {
        Self {
            pending: Arc::default(),
            handlers: Arc::default(),
            notify_handlers: Arc::default(),
            next_id: Arc::default(),
            writer: Arc::new(writer),
        }
    }

    fn write(&self, message: Value) {
        (self.writer)(message);
    }

    /// Call the peer and await its final result.
    pub async fn call(&self, method: &str, params: Value) -> Result<Value> {
        self.call_stream(method, params, None).await
    }

    /// Like [`Peer::call`], but resets `idle_timeout` whenever a stream event
    /// arrives from the peer, up to `max_timeout` total.
    pub async fn call_with_idle_timeout(
        &self,
        method: &str,
        params: Value,
        idle_timeout: Duration,
        max_timeout: Duration,
    ) -> Result<Value> {
        let activity = Arc::new(Notify::new());
        let notify = activity.clone();
        let on_event: Arc<dyn Fn(Value) + Send + Sync> = Arc::new(move |_| {
            notify.notify_one();
        });

        let call_fut = self.call_stream(method, params, Some(on_event));
        tokio::pin!(call_fut);

        let max_deadline = Instant::now() + max_timeout;
        loop {
            let remaining_max = max_deadline.saturating_duration_since(Instant::now());
            if remaining_max.is_zero() {
                return Err(anyhow!("Timeout waiting for browser extension"));
            }
            let wait = idle_timeout.min(remaining_max);
            tokio::select! {
                biased;
                res = &mut call_fut => return res,
                _ = activity.notified() => continue,
                _ = tokio::time::sleep(wait) => {
                    return Err(anyhow!("Timeout waiting for browser extension"));
                }
            }
        }
    }

    /// Like [`Peer::call`], but also receives intermediate stream events.
    pub async fn call_stream(
        &self,
        method: &str,
        params: Value,
        on_event: Option<Arc<dyn Fn(Value) + Send + Sync>>,
    ) -> Result<Value> {
        let id = {
            let mut next = self.next_id.lock().expect("lock poisoned");
            *next += 1;
            format!("r{next}")
        };
        let (tx, rx) = oneshot::channel();
        self.pending.lock().expect("lock poisoned").insert(
            id.clone(),
            Pending {
                reply: tx,
                on_event,
            },
        );
        let _guard = PendingGuard {
            pending: self.pending.clone(),
            id: id.clone(),
        };

        self.write(json!({ "id": id, "method": method, "params": params }));

        match rx.await {
            Ok(result) => result.map_err(anyhow::Error::msg),
            Err(_) => Err(anyhow!("Peer disconnected before responding")),
        }
    }

    /// Send a fire-and-forget notification to the peer.
    pub fn notify(&self, method: &str, params: Value) {
        self.write(json!({ "method": method, "params": params }));
    }

    /// Register an async handler for requests from the peer. The handler's
    /// result becomes the response; use `CallCtx::emit` to stream events.
    #[allow(dead_code)]
    pub fn handle<F, Fut>(&self, method: &str, f: F)
    where
        F: Fn(Value, CallCtx) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result<Value, String>> + Send + 'static,
    {
        let handler: Handler = Arc::new(move |params, ctx| Box::pin(f(params, ctx)));
        self.handlers
            .lock()
            .expect("lock poisoned")
            .insert(method.to_string(), handler);
    }

    /// Register a handler for notifications from the peer.
    pub fn on_notify<F>(&self, method: &str, f: F)
    where
        F: Fn(Value) + Send + Sync + 'static,
    {
        self.notify_handlers
            .lock()
            .expect("lock poisoned")
            .insert(method.to_string(), Arc::new(f));
    }

    /// Route one incoming message from the peer.
    pub async fn dispatch(&self, msg: Value) {
        let id = msg.get("id").and_then(|v| v.as_str()).map(str::to_string);
        let method = msg
            .get("method")
            .and_then(|v| v.as_str())
            .map(str::to_string);

        match (id, method) {
            (Some(id), Some(method)) => {
                let params = msg.get("params").cloned().unwrap_or(Value::Null);
                self.dispatch_request(id, method, params);
            }
            (Some(id), None) => self.dispatch_reply(id, &msg),
            (None, Some(method)) => {
                let params = msg.get("params").cloned().unwrap_or(Value::Null);
                let handler = self
                    .notify_handlers
                    .lock()
                    .expect("lock poisoned")
                    .get(&method)
                    .cloned();
                if let Some(handler) = handler {
                    handler(params);
                } else {
                    tracing::debug!("Unhandled notification: {method}");
                }
            }
            (None, None) => tracing::debug!("Message without id or method: {msg:?}"),
        }
    }

    fn dispatch_request(&self, id: String, method: String, params: Value) {
        let handler = self
            .handlers
            .lock()
            .expect("lock poisoned")
            .get(&method)
            .cloned();
        let Some(handler) = handler else {
            self.write(json!({ "id": id, "error": format!("Unknown method: {method}") }));
            return;
        };

        let emit_id = id.clone();
        let event_peer = self.clone();
        let ctx = CallCtx {
            emit: Arc::new(move |event| {
                event_peer.write(json!({ "id": emit_id, "event": event }));
            }),
        };
        let reply_peer = self.clone();
        tokio::spawn(async move {
            let reply = match handler(params, ctx).await {
                Ok(result) => json!({ "id": id, "result": result }),
                Err(err) => json!({ "id": id, "error": err }),
            };
            reply_peer.write(reply);
        });
    }

    fn dispatch_reply(&self, id: String, msg: &Value) {
        let mut pending = self.pending.lock().expect("lock poisoned");

        // Stream event frame: keep the pending request alive.
        if let Some(event) = msg.get("event") {
            if let Some(entry) = pending.get(&id) {
                if let Some(on_event) = &entry.on_event {
                    on_event(event.clone());
                }
            } else {
                tracing::debug!("Event for unknown request: {msg:?}");
            }
            return;
        }

        let Some(entry) = pending.remove(&id) else {
            tracing::debug!("No pending request for response: {msg:?}");
            return;
        };
        let result = if let Some(error) = msg.get("error").and_then(|v| v.as_str()) {
            Err(error.to_string())
        } else {
            Ok(msg.get("result").cloned().unwrap_or(Value::Null))
        };
        let _ = entry.reply.send(result);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn idle_timeout_renews_on_stream_events() {
        let sent_id = Arc::new(Mutex::new(None::<String>));
        let sent_id_writer = sent_id.clone();
        let peer = Peer::new(move |msg| {
            if let Some(id) = msg.get("id").and_then(Value::as_str) {
                *sent_id_writer.lock().unwrap() = Some(id.to_string());
            }
        });

        let responder = peer.clone();
        let id_reader = sent_id.clone();
        tokio::spawn(async move {
            let id = loop {
                if let Some(id) = id_reader.lock().unwrap().clone() {
                    break id;
                }
                tokio::time::sleep(Duration::from_millis(5)).await;
            };
            // Emit 3 keep-alive events spaced 40ms apart (exceeding 70ms idle timeout in total).
            for _ in 0..3 {
                tokio::time::sleep(Duration::from_millis(40)).await;
                responder
                    .dispatch(json!({ "id": id, "event": { "type": "keep_alive" } }))
                    .await;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
            responder
                .dispatch(json!({ "id": id, "result": { "ok": true } }))
                .await;
        });

        let res = peer
            .call_with_idle_timeout(
                "execute_tab_tool",
                json!({}),
                Duration::from_millis(70),
                Duration::from_secs(2),
            )
            .await
            .unwrap();
        assert_eq!(res, json!({ "ok": true }));
    }

    #[tokio::test]
    async fn idle_timeout_expires_without_events() {
        let peer = Peer::new(|_| {});
        let err = peer
            .call_with_idle_timeout(
                "execute_tab_tool",
                json!({}),
                Duration::from_millis(40),
                Duration::from_secs(2),
            )
            .await
            .unwrap_err();
        assert!(err.to_string().contains("Timeout"));
        assert!(peer.pending.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn idle_timeout_respects_max_timeout() {
        let sent_id = Arc::new(Mutex::new(None::<String>));
        let sent_id_writer = sent_id.clone();
        let peer = Peer::new(move |msg| {
            if let Some(id) = msg.get("id").and_then(Value::as_str) {
                *sent_id_writer.lock().unwrap() = Some(id.to_string());
            }
        });

        let responder = peer.clone();
        let id_reader = sent_id.clone();
        let task = tokio::spawn(async move {
            let id = loop {
                if let Some(id) = id_reader.lock().unwrap().clone() {
                    break id;
                }
                tokio::time::sleep(Duration::from_millis(5)).await;
            };
            loop {
                tokio::time::sleep(Duration::from_millis(20)).await;
                responder
                    .dispatch(json!({ "id": id, "event": { "type": "keep_alive" } }))
                    .await;
            }
        });

        let err = peer
            .call_with_idle_timeout(
                "execute_tab_tool",
                json!({}),
                Duration::from_millis(60),
                Duration::from_millis(120),
            )
            .await
            .unwrap_err();
        task.abort();
        assert!(err.to_string().contains("Timeout"));
    }
}
