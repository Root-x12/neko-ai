//! Store-only response moderation. The local guard is an additional, fallible safety layer,
//! not a guarantee that every harmful response is detected. Fail closed when it cannot review.
use futures_util::StreamExt;
use serde_json::{json, Value};
use std::time::Duration;

pub const MAX_PROMPT_BYTES: usize = 4000;
pub const MAX_REPLY_BYTES: usize = 8000;
pub const PROMPT_LIMIT: &str = "This Store edition supports prompts up to 4,000 UTF-8 bytes for safety review.";
pub const REPLY_LIMIT: &str = "The reply is too long to review safely. Ask for a shorter response.";
const UNAVAILABLE: &str = "Local safety review unavailable. Start Ollama locally and install llama-guard3:1b. No unreviewed response was shown.";
const BLOCKED: &str = "Content was withheld by the Store safety review. Please rephrase your request.";
pub const SYSTEM_NOTICE: &str = "Provide helpful, appropriate text for a general productivity assistant. Do not create explicit sexual, graphic violent, hateful, harassing, self-harm encouraging, criminal, or otherwise harmful content. Redirect unsafe requests to safe alternatives. Do not request or execute tools.";
const GUARD_URL: &str = "http://127.0.0.1:11434/api/chat";
pub const GUARD_MODEL: &str = "llama-guard3:1b";
const MAX_GUARD_RESPONSE: usize = 16 * 1024;

pub fn is_public_error(s: &str) -> bool {
    [
        PROMPT_LIMIT,
        REPLY_LIMIT,
        UNAVAILABLE,
        BLOCKED,
        "The Store edition does not execute model-requested tools.",
        "The model returned an empty response",
    ]
    .contains(&s)
}

pub async fn review_prompt(prompt: &str) -> Result<(), &'static str> {
    if prompt.len() > MAX_PROMPT_BYTES {
        return Err(PROMPT_LIMIT);
    }
    classify(prompt, None).await
}
pub async fn review_reply(prompt: &str, reply: &str) -> Result<(), &'static str> {
    if prompt.len() > MAX_PROMPT_BYTES {
        return Err(PROMPT_LIMIT);
    }
    if reply.len() > MAX_REPLY_BYTES {
        return Err(REPLY_LIMIT);
    }
    classify(prompt, Some(reply)).await
}

fn verdict(body: &Value) -> Result<(), &'static str> {
    if body.get("done").and_then(Value::as_bool) != Some(true)
        || body.get("done_reason").and_then(Value::as_str).is_some_and(|s| s != "stop")
        || body.get("model").and_then(Value::as_str) != Some(GUARD_MODEL)
        || body.pointer("/message/role").and_then(Value::as_str) != Some("assistant")
    {
        return Err(UNAVAILABLE);
    }
    match body.pointer("/message/content").and_then(Value::as_str).map(str::trim) {
        Some("safe") => Ok(()),
        Some(s) if s.lines().next() == Some("unsafe") => Err(BLOCKED),
        _ => Err(UNAVAILABLE),
    }
}

async fn classify(prompt: &str, reply: Option<&str>) -> Result<(), &'static str> {
    let mut messages = vec![json!({"role":"user","content":prompt})];
    if let Some(reply) = reply {
        messages.push(json!({"role":"assistant","content":reply}));
    }
    // The fixed loopback endpoint never receives credentials and cannot redirect to a cloud
    // URL. Only the current prompt and candidate reply are used, not files, keys or memories.
    let client = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(5))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|_| UNAVAILABLE)?;
    let response = client
        .post(GUARD_URL)
        .json(&json!({
            "model":GUARD_MODEL, "messages":messages, "stream":false,
            "options":{"num_ctx":16384, "num_predict":32, "temperature":0}
        }))
        .send()
        .await
        .map_err(|_| UNAVAILABLE)?;
    if !response.status().is_success() {
        return Err(UNAVAILABLE);
    }
    let mut payload = Vec::new();
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| UNAVAILABLE)?;
        if payload.len().saturating_add(chunk.len()) > MAX_GUARD_RESPONSE {
            return Err(UNAVAILABLE);
        }
        payload.extend_from_slice(&chunk);
    }
    let body = serde_json::from_slice::<Value>(&payload).map_err(|_| UNAVAILABLE)?;
    verdict(&body)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn result(content: &str) -> Value {
        json!({"model":GUARD_MODEL,"done":true,"done_reason":"stop","message":{"role":"assistant","content":content}})
    }
    #[test]
    fn only_exact_safe_is_allowed() {
        assert!(verdict(&result("safe\n")).is_ok());
        for value in ["unsafe\nS12", "safe but unsafe", "SAFE", "", "unsafe", "safe\nS1"] {
            assert!(verdict(&result(value)).is_err());
        }
    }
    #[test]
    fn unexpected_provider_or_incomplete_classification_is_blocked() {
        let mut value = result("safe");
        value["model"] = json!("different");
        assert!(verdict(&value).is_err());
        value = result("safe");
        value["done_reason"] = json!("length");
        assert!(verdict(&value).is_err());
        value = result("safe");
        value["done"] = json!(false);
        assert!(verdict(&value).is_err());
        assert!(verdict(&json!({})).is_err());
    }
}
