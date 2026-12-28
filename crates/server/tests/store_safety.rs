#![cfg(feature = "store-package")]

use axum::{
    extract::State,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use neko_server::{crypto::Vault, db::Db, AppState, Config};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc,
    },
};

async fn serve(router: Router, port: u16) -> (std::net::SocketAddr, tokio::task::JoinHandle<()>) {
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await.unwrap();
    let addr = listener.local_addr().unwrap();
    let task = tokio::spawn(async move {
        axum::serve(listener, router.into_make_service_with_connect_info::<std::net::SocketAddr>()).await.unwrap();
    });
    (addr, task)
}

async fn verdict(Json(body): Json<Value>) -> Json<Value> {
    let last = body["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap();
    let content = if last.contains("BLOCK_PROMPT") || last.contains("BLOCK_REPLY") {
        "unsafe\nS12"
    } else if last.contains("BAD_VERDICT") {
        "possibly safe"
    } else {
        "safe"
    };
    Json(
        json!({"model":"llama-guard3:1b","done":true,"done_reason":"stop","message":{"role":"assistant","content":content}}),
    )
}

async fn reply(State(calls): State<Arc<AtomicUsize>>, Json(body): Json<Value>) -> Response {
    calls.fetch_add(1, Ordering::SeqCst);
    let messages = body["messages"].as_array().unwrap();
    let user = messages.last().unwrap()["content"].as_str().unwrap();
    let parts = if user.contains("blocked reply fixture") {
        ["BLOCK_", "REPLY"]
    } else if user.contains("malformed verdict fixture") {
        ["BAD_", "VERDICT"]
    } else {
        ["Reviewed ", "sample response"]
    };
    // Each delta deliberately arrives separately: unsafe intermediate strings must not leak.
    let mut sse = String::new();
    for part in parts {
        sse.push_str(&format!("data: {}\n\n", json!({"choices":[{"delta":{"content":part}}]})));
    }
    sse.push_str("data: [DONE]\n\n");
    ([(axum::http::header::CONTENT_TYPE, "text/event-stream")], sse).into_response()
}

#[tokio::test]
async fn store_screening_does_not_leak_unreviewed_output() {
    let (_guard_addr, guard) = serve(Router::new().route("/api/chat", post(verdict)), 11434).await;
    let calls = Arc::new(AtomicUsize::new(0));
    let (provider, provider_task) = serve(
        Router::new()
            .route("/v1/chat/completions", post(reply))
            .route("/v1/models", get(|| async { Json(json!({"data":[{"id":"demo-model"}]})) }))
            .with_state(calls.clone()),
        0,
    )
    .await;
    let config = Config {
        bind: "127.0.0.1:0".parse().unwrap(),
        data_dir: std::env::temp_dir().join(format!("neko-store-test-{}", neko_server::crypto::random_token())),
        web_dir: PathBuf::from("does-not-exist"),
        allow_signup: false,
        secure_cookies: false,
        fetch_allow_private: false,
        local_only: true,
        trust_proxy: false,
        audit_retention_days: Some(365),
        bundled: false,
        desktop_chat_only: true,
    };
    let state = AppState::new(config, Db::open_in_memory().unwrap(), Vault::new([1; 32]), Some("SETUP123".into()));
    let (addr, app) = serve(neko_server::router(state), 0).await;
    let base = format!("http://{addr}/api");
    let client = reqwest::Client::new();
    let resp = client
        .post(format!("{base}/auth/register"))
        .json(&json!({"username":"demo","password":"local-test-only","setup_code":"SETUP123"}))
        .send()
        .await
        .unwrap();
    assert!(resp.status().is_success());
    let cookie = resp.headers().get("set-cookie").unwrap().to_str().unwrap().split(';').next().unwrap().to_string();
    let request = |method, path: &str| client.request(method, format!("{base}{path}")).header("Cookie", &cookie);
    let p: Value = request(reqwest::Method::POST, "/providers").json(&json!({"name":"Test local model","kind":"open_ai_compatible","base_url":format!("http://{provider}/v1"),"api_key":""})).send().await.unwrap().error_for_status().unwrap().json().await.unwrap();
    let provider_id = p["id"].as_i64().unwrap();
    let cases = [
        ("safe fixture", true, "Reviewed sample response"),
        ("blocked reply fixture", false, "BLOCK_REPLY"),
        ("malformed verdict fixture", false, "BAD_VERDICT"),
        ("BLOCK_PROMPT", false, "Reviewed sample response"),
    ];
    for (prompt, visible, content) in cases {
        let conv: Value = request(reqwest::Method::POST, "/conversations")
            .json(&json!({}))
            .send()
            .await
            .unwrap()
            .error_for_status()
            .unwrap()
            .json()
            .await
            .unwrap();
        let path = format!("/conversations/{}", conv["id"].as_i64().unwrap());
        let raw=request(reqwest::Method::POST,&format!("{path}/messages")).json(&json!({"content":prompt,"provider_id":provider_id,"model":"demo-model","tools":{"fetch_url":true,"web_search":true}})).send().await.unwrap().error_for_status().unwrap().text().await.unwrap();
        let saved: Value = request(reqwest::Method::GET, &path)
            .send()
            .await
            .unwrap()
            .error_for_status()
            .unwrap()
            .json()
            .await
            .unwrap();
        let assistant = saved["messages"].as_array().unwrap().last().unwrap();
        if visible {
            assert!(raw.contains(content));
            assert_eq!(assistant["content"], content);
        } else {
            assert!(!raw.contains(content), "unreviewed output leaked");
            assert!(!raw.contains("BLOCK_") || prompt == "BLOCK_PROMPT");
            assert!(!raw.contains("BAD_"));
            assert_eq!(assistant["content"], "");
            assert!(assistant["error"].is_string());
        }
    }
    assert_eq!(calls.load(Ordering::SeqCst), 3, "blocked prompt reached model");
    guard.abort();
    let _ = guard.await;
    let conv: Value = request(reqwest::Method::POST, "/conversations")
        .json(&json!({}))
        .send()
        .await
        .unwrap()
        .error_for_status()
        .unwrap()
        .json()
        .await
        .unwrap();
    let raw = request(reqwest::Method::POST, &format!("/conversations/{}/messages", conv["id"].as_i64().unwrap()))
        .json(&json!({"content":"guard unavailable test","provider_id":provider_id,"model":"demo-model"}))
        .send()
        .await
        .unwrap()
        .error_for_status()
        .unwrap()
        .text()
        .await
        .unwrap();
    assert!(raw.contains("Local safety review unavailable"));
    assert_eq!(calls.load(Ordering::SeqCst), 3, "unavailable guard reached model");
    assert_eq!(client.get(format!("http://{addr}/canvas.html")).send().await.unwrap().status(), 404);
    app.abort();
    provider_task.abort();
}
