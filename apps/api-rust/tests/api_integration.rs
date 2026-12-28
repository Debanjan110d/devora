use std::sync::Arc;

use axum::{
    body::Body,
    http::{Method, Request, StatusCode},
};
use chrono::{Duration, Utc};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

use devora_api::config::AppConfig;
use devora_api::rate_limit::RateLimiter;
use devora_api::store::memory::MemoryStore;
use devora_api::{build_router, AppState};

fn test_app() -> axum::Router {
    let config = AppConfig {
        port: 8080,
        database_url: None,
        use_memory_store: true,
        auth_secret: "integration-test-secret-32-bytes-long".to_string(),
        github_client_id: None,
        github_client_secret: None,
        google_client_id: None,
        google_client_secret: None,
        cors_origin: "http://localhost:3000".to_string(),
        cookie_secure: false,
    };
    build_router(AppState {
        config,
        store: Arc::new(MemoryStore::new()),
        limiter: RateLimiter::new(),
    })
}

async fn send_json(
    app: &axum::Router,
    method: Method,
    uri: &str,
    bearer: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(tok) = bearer {
        builder = builder.header("Authorization", format!("Bearer {tok}"));
    }
    let req = if let Some(b) = body {
        builder
            .header("Content-Type", "application/json")
            .body(Body::from(b.to_string()))
            .unwrap()
    } else {
        builder.body(Body::empty()).unwrap()
    };

    let res = app.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let parsed = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or_else(|_| json!({ "raw": String::from_utf8_lossy(&bytes).to_string() }))
    };
    (status, parsed)
}

async fn dev_login(app: &axum::Router, handle: &str) -> (String, Value) {
    let (status, res) = send_json(
        app,
        Method::POST,
        "/v1/auth/register",
        None,
        Some(json!({
            "email": format!("{handle}@example.com"),
            "handle": handle,
            "displayName": handle,
            "password": "DevoraIntegration#2026!"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "register test user failed: {res}");
    (
        res["sessionToken"].as_str().unwrap().to_string(),
        res["user"].clone(),
    )
}

#[tokio::test]
async fn strict_validation_rejects_source_code_paths_and_bad_timestamps() {
    let app = test_app();
    let (sess, _) = dev_login(&app, "alice").await;
    let (_, tok_res) = send_json(
        &app,
        Method::POST,
        "/v1/auth/tokens",
        Some(&sess),
        Some(json!({ "name": "VS Code", "editor": "vscode" })),
    )
    .await;
    let ide_tok = tok_res["token"].as_str().unwrap();

    // IDE token cannot call account management endpoints
    let (forbidden_status, _) = send_json(&app, Method::DELETE, "/v1/me", Some(ide_tok), None).await;
    assert_eq!(forbidden_status, StatusCode::FORBIDDEN);

    let now = Utc::now();
    let today = now.date_naive().to_string();
    let valid_hash = "a".repeat(64);

    // 1. Unknown field ("code") rejected by #[serde(deny_unknown_fields)]
    let (status, _) = send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(ide_tok),
        Some(json!({
            "clientSchemaVersion": 1,
            "events": [{
                "eventId": Uuid::new_v4(),
                "occurredAt": now.to_rfc3339(),
                "localDate": today,
                "editor": "vscode",
                "languageId": "rust",
                "projectHash": valid_hash,
                "activityType": "editing",
                "charactersAdded": 10,
                "charactersDeleted": 0,
                "filesModified": 1,
                "editEventCount": 5,
                "saveEventCount": 0,
                "code": "fn secret() {}"
            }]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    // 2. Filesystem path in projectHash rejected
    let (status, _) = send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(ide_tok),
        Some(json!({
            "clientSchemaVersion": 1,
            "events": [{
                "eventId": Uuid::new_v4(),
                "occurredAt": now.to_rfc3339(),
                "localDate": today,
                "editor": "vscode",
                "languageId": "rust",
                "projectHash": "C:\\Users\\alice\\secret",
                "activityType": "editing",
                "charactersAdded": 10,
                "charactersDeleted": 0,
                "filesModified": 1,
                "editEventCount": 5,
                "saveEventCount": 0
            }]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // 3. Stale timestamp (>7 days ago) rejected
    let stale = now - Duration::days(9);
    let (status, _) = send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(ide_tok),
        Some(json!({
            "clientSchemaVersion": 1,
            "events": [{
                "eventId": Uuid::new_v4(),
                "occurredAt": stale.to_rfc3339(),
                "localDate": stale.date_naive().to_string(),
                "editor": "vscode",
                "languageId": "rust",
                "projectHash": valid_hash,
                "activityType": "editing",
                "charactersAdded": 10,
                "charactersDeleted": 0,
                "filesModified": 1,
                "editEventCount": 5,
                "saveEventCount": 0
            }]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn idempotent_sync_streaks_social_leaderboard_and_privacy_flow() {
    let app = test_app();
    let (alice_sess, alice_user) = dev_login(&app, "alice").await;
    let (bob_sess, bob_user) = dev_login(&app, "bob").await;

    // Issue IDE tokens
    let (_, alice_tok_res) = send_json(
        &app,
        Method::POST,
        "/v1/auth/tokens",
        Some(&alice_sess),
        Some(json!({ "name": "Alice VSCode" })),
    )
    .await;
    let alice_ide = alice_tok_res["token"].as_str().unwrap();

    let (_, bob_tok_res) = send_json(
        &app,
        Method::POST,
        "/v1/auth/tokens",
        Some(&bob_sess),
        Some(json!({ "name": "Bob VSCode" })),
    )
    .await;
    let bob_ide = bob_tok_res["token"].as_str().unwrap();

    // Friend request Alice -> Bob, Bob accepts
    let (req_status, req_res) = send_json(
        &app,
        Method::POST,
        "/v1/friends/requests",
        Some(&alice_sess),
        Some(json!({ "handle": "bob" })),
    )
    .await;
    assert_eq!(req_status, StatusCode::CREATED);
    let friendship_id = req_res["friendshipId"].as_str().unwrap();

    let (acc_status, _) = send_json(
        &app,
        Method::PATCH,
        &format!("/v1/friends/requests/{friendship_id}"),
        Some(&bob_sess),
        Some(json!({ "action": "accept" })),
    )
    .await;
    assert_eq!(acc_status, StatusCode::NO_CONTENT);

    let now = Utc::now();
    let today = now.date_naive().to_string();
    let proj = "b".repeat(64);

    // Navigation alone never meets goal
    let (_, nav_res) = send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(alice_ide),
        Some(json!({
            "clientSchemaVersion": 1,
            "events": [{
                "eventId": Uuid::new_v4(),
                "occurredAt": now.to_rfc3339(),
                "localDate": today,
                "editor": "vscode",
                "languageId": "rust",
                "projectHash": proj,
                "activityType": "navigation",
                "charactersAdded": 0,
                "charactersDeleted": 0,
                "filesModified": 0,
                "editEventCount": 0,
                "saveEventCount": 0
            }]
        })),
    )
    .await;
    assert_eq!(nav_res["snapshot"]["goalMetToday"], false);
    assert_eq!(nav_res["snapshot"]["currentStreak"], 0);

    // Qualifying edit batch from Alice (replayed twice for idempotency check)
    let alice_evt_id = Uuid::new_v4();
    let batch = json!({
        "clientSchemaVersion": 1,
        "events": [{
            "eventId": alice_evt_id,
            "occurredAt": now.to_rfc3339(),
            "localDate": today,
            "editor": "vscode",
            "languageId": "rust",
            "projectHash": proj,
            "activityType": "editing",
            "charactersAdded": 320,
            "charactersDeleted": 40,
            "qualifyingCharacters": 360,
            "filesModified": 2,
            "editEventCount": 35,
            "saveEventCount": 2
        }]
    });

    let (s1, r1) = send_json(&app, Method::POST, "/v1/activity/sync", Some(alice_ide), Some(batch.clone())).await;
    assert_eq!(s1, StatusCode::OK);
    assert_eq!(r1["accepted"], 1);
    assert_eq!(r1["snapshot"]["goalMetToday"], true);
    assert_eq!(r1["snapshot"]["currentStreak"], 1);

    let (s2, r2) = send_json(&app, Method::POST, "/v1/activity/sync", Some(alice_ide), Some(batch)).await;
    assert_eq!(s2, StatusCode::OK);
    assert_eq!(r2["accepted"], 0);
    assert_eq!(r2["duplicates"], 1);
    assert_eq!(r2["snapshot"]["editEventCount"], 35);

    // Bob also completes goal today (with huge edit count 900 to test leaderboard daily cap at 200)
    let (_, bob_res) = send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(bob_ide),
        Some(json!({
            "clientSchemaVersion": 1,
            "events": [{
                "eventId": Uuid::new_v4(),
                "occurredAt": now.to_rfc3339(),
                "localDate": today,
                "editor": "vscode",
                "languageId": "javascript",
                "projectHash": "c".repeat(64),
                "activityType": "editing",
                "charactersAdded": 900,
                "charactersDeleted": 50,
                "qualifyingCharacters": 500,
                "filesModified": 3,
                "editEventCount": 900,
                "saveEventCount": 4
            }]
        })),
    )
    .await;
    assert_eq!(bob_res["snapshot"]["goalMetToday"], true);

    // Friend streak between Alice and Bob should now be 1
    let (_, alice_friends) = send_json(&app, Method::GET, "/v1/friends", Some(&alice_sess), None).await;
    assert_eq!(alice_friends[0]["handle"], "bob");
    assert_eq!(alice_friends[0]["friendStreak"], 1);

    // Feed shows milestones with zero projectHash/fileHash leaked
    let (_, feed) = send_json(&app, Method::GET, "/v1/friends/feed", Some(&alice_sess), None).await;
    assert!(feed.as_array().unwrap().len() >= 2);
    assert!(!feed.to_string().contains(&proj));

    // Alice sends kudos to Bob's milestone
    let bob_milestone_id = feed
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["handle"] == "bob")
        .unwrap()["id"]
        .as_str()
        .unwrap();
    let (react_status, _) = send_json(
        &app,
        Method::POST,
        &format!("/v1/milestones/{bob_milestone_id}/reactions"),
        Some(&alice_sess),
        Some(json!({ "reactionType": "kudos" })),
    )
    .await;
    assert_eq!(react_status, StatusCode::NO_CONTENT);

    // Leaderboard caps daily edit contribution at 200
    let (_, board) = send_json(&app, Method::GET, "/v1/leaderboards/weekly", Some(&alice_sess), None).await;
    let bob_row = board.as_array().unwrap().iter().find(|r| r["handle"] == "bob").unwrap();
    assert_eq!(bob_row["qualifyingDays"], 1);
    assert_eq!(bob_row["cappedActivityScore"], 200);

    // Timezone 7-day cooldown check
    let (tz1, _) = send_json(
        &app,
        Method::PATCH,
        "/v1/me",
        Some(&alice_sess),
        Some(json!({ "timezone": "Asia/Kolkata" })),
    )
    .await;
    assert_eq!(tz1, StatusCode::OK);
    let (tz2, _) = send_json(
        &app,
        Method::PATCH,
        "/v1/me",
        Some(&alice_sess),
        Some(json!({ "timezone": "America/New_York" })),
    )
    .await;
    assert_eq!(tz2, StatusCode::CONFLICT);

    // Export and delete Bob's account -> cascades cleanly
    let (exp_status, exp_body) = send_json(&app, Method::GET, "/v1/me/export", Some(&bob_sess), None).await;
    assert_eq!(exp_status, StatusCode::OK);
    assert_eq!(exp_body["user"]["id"], bob_user["id"]);

    let (del_status, _) = send_json(&app, Method::DELETE, "/v1/me", Some(&bob_sess), None).await;
    assert_eq!(del_status, StatusCode::NO_CONTENT);

    let (bob_prof_status, _) = send_json(&app, Method::GET, "/v1/users/bob", Some(&alice_sess), None).await;
    assert_eq!(bob_prof_status, StatusCode::NOT_FOUND);
    assert_eq!(alice_user["handle"], "alice");
}


#[tokio::test]
async fn profile_privacy_visibility_and_blocking_rules_enforced() {
    let app = test_app();
    let (alice_sess, _) = dev_login(&app, "alice").await;
    let (bob_sess, _) = dev_login(&app, "bob").await;

    // Default visibility is 'friends' -> non-friend Bob gets 403
    let (s_before, _) = send_json(&app, Method::GET, "/v1/users/alice", Some(&bob_sess), None).await;
    assert_eq!(s_before, StatusCode::FORBIDDEN);

    // Alice sets profile to 'private' and disables language sharing
    let (patch_s, _) = send_json(
        &app,
        Method::PATCH,
        "/v1/me",
        Some(&alice_sess),
        Some(json!({ "privacyVisibility": "private", "shareLanguages": false })),
    )
    .await;
    assert_eq!(patch_s, StatusCode::OK);

    // Alice can still view her own profile, with languages hidden (null)
    let (self_s, self_prof) = send_json(&app, Method::GET, "/v1/users/alice", Some(&alice_sess), None).await;
    assert_eq!(self_s, StatusCode::OK);
    assert!(self_prof["languages"].is_null());

    // Bob requests Alice -> Alice blocks Bob -> Bob cannot re-request or view public profile
    let (_, req_res) = send_json(
        &app,
        Method::POST,
        "/v1/friends/requests",
        Some(&bob_sess),
        Some(json!({ "handle": "alice" })),
    )
    .await;
    let fid = req_res["friendshipId"].as_str().unwrap();

    let (blk_s, _) = send_json(
        &app,
        Method::PATCH,
        &format!("/v1/friends/requests/{fid}"),
        Some(&alice_sess),
        Some(json!({ "action": "block" })),
    )
    .await;
    assert_eq!(blk_s, StatusCode::NO_CONTENT);

    let (retry_s, _) = send_json(
        &app,
        Method::POST,
        "/v1/friends/requests",
        Some(&bob_sess),
        Some(json!({ "handle": "alice" })),
    )
    .await;
    assert_eq!(retry_s, StatusCode::FORBIDDEN);
}


#[tokio::test]
async fn stage5_quests_push_notifications_and_practice_attempts_work_end_to_end() {
    let app = test_app();
    let (alice_sess, _) = dev_login(&app, "alice").await;
    let (bob_sess, _) = dev_login(&app, "bob").await;

    // Make Alice and Bob friends
    let (_, fr_res) = send_json(
        &app,
        Method::POST,
        "/v1/friends/requests",
        Some(&alice_sess),
        Some(json!({ "handle": "bob" })),
    )
    .await;
    let fid = fr_res["friendshipId"].as_str().unwrap();
    send_json(
        &app,
        Method::PATCH,
        &format!("/v1/friends/requests/{fid}"),
        Some(&bob_sess),
        Some(json!({ "action": "accept" })),
    )
    .await;

    // 1. Alice creates a 7-day co-op Rust edit quest (target: 50 edits)
    let (qs, quest) = send_json(
        &app,
        Method::POST,
        "/v1/quests",
        Some(&alice_sess),
        Some(json!({
            "title": "Rust Week Sprint",
            "goalType": "edits",
            "targetValue": 50,
            "languageFilter": "rust",
            "durationDays": 7
        })),
    )
    .await;
    assert_eq!(qs, StatusCode::CREATED);
    let qid = quest["id"].as_str().unwrap();

    // Bob joins the quest
    let (js, joined_q) = send_json(
        &app,
        Method::POST,
        &format!("/v1/quests/{qid}/join"),
        Some(&bob_sess),
        None,
    )
    .await;
    assert_eq!(js, StatusCode::OK);
    assert_eq!(joined_q["joined"], true);

    // Sync Rust edits from Alice (30) + Bob (25) -> completes quest (55 >= 50)
    let (_, alice_tok) = send_json(
        &app,
        Method::POST,
        "/v1/auth/tokens",
        Some(&alice_sess),
        Some(json!({ "name": "Alice" })),
    )
    .await;
    let (_, bob_tok) = send_json(
        &app,
        Method::POST,
        "/v1/auth/tokens",
        Some(&bob_sess),
        Some(json!({ "name": "Bob" })),
    )
    .await;

    let now = Utc::now();
    let today = now.date_naive().to_string();
    let sync_rust = |edits: i32| {
        json!({
            "clientSchemaVersion": 1,
            "events": [{
                "eventId": Uuid::new_v4(),
                "occurredAt": now.to_rfc3339(),
                "localDate": today,
                "editor": "vscode",
                "languageId": "rust",
                "projectHash": "d".repeat(64),
                "activityType": "editing",
                "charactersAdded": edits * 10,
                "charactersDeleted": 0,
                "qualifyingCharacters": edits * 10,
                "filesModified": 1,
                "editEventCount": edits,
                "saveEventCount": 1
            }]
        })
    };
    send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(alice_tok["token"].as_str().unwrap()),
        Some(sync_rust(30)),
    )
    .await;
    send_json(
        &app,
        Method::POST,
        "/v1/activity/sync",
        Some(bob_tok["token"].as_str().unwrap()),
        Some(sync_rust(25)),
    )
    .await;

    let (_, quests) = send_json(&app, Method::GET, "/v1/quests", Some(&alice_sess), None).await;
    assert_eq!(quests[0]["totalProgress"], 55);
    assert_eq!(quests[0]["completed"], true);

    // 2. Push token registration & notification preferences
    let (ps, _) = send_json(
        &app,
        Method::POST,
        "/v1/devices/push-token",
        Some(&alice_sess),
        Some(json!({ "expoPushToken": "ExponentPushToken[test123]", "platform": "android" })),
    )
    .await;
    assert_eq!(ps, StatusCode::NO_CONTENT);

    let (ns, prefs) = send_json(
        &app,
        Method::PATCH,
        "/v1/me/notifications",
        Some(&alice_sess),
        Some(json!({ "reminderHourLocal": 21, "quietHoursStartLocal": "22:30" })),
    )
    .await;
    assert_eq!(ns, StatusCode::OK);
    assert_eq!(prefs["reminderHourLocal"], 21);
    assert_eq!(prefs["quietHoursStartLocal"], "22:30");

    // 3. Practice attempt recording & accuracy summary
    let (prs, _) = send_json(
        &app,
        Method::POST,
        "/v1/practice/attempts",
        Some(&alice_sess),
        Some(json!({
            "topicId": "rust-ownership",
            "languageId": "rust",
            "score": 4,
            "totalQuestions": 5
        })),
    )
    .await;
    assert_eq!(prs, StatusCode::CREATED);

    let (_, psummary) = send_json(&app, Method::GET, "/v1/practice/summary", Some(&alice_sess), None).await;
    assert_eq!(psummary["totalSessions"], 1);
    assert_eq!(psummary["accuracyPercent"], 80.0);
}

#[tokio::test]
async fn email_argon2id_cookies_csrf_mfa_rbac_and_audit_logs() {
    let app = test_app();

    // 1. Register first user (admin role assigned to bootstrap account) with Argon2id
    let reg_req = Request::builder()
        .method(Method::POST)
        .uri("/v1/auth/register")
        .header("Content-Type", "application/json")
        .body(Body::from(
            json!({
                "email": "founder@devora.dev",
                "password": "StrongPassword99!",
                "handle": "founder",
                "displayName": "Founder"
            })
            .to_string(),
        ))
        .unwrap();
    let reg_res = app.clone().oneshot(reg_req).await.unwrap();
    assert_eq!(reg_res.status(), StatusCode::OK);

    let set_cookies: Vec<String> = reg_res
        .headers()
        .get_all("set-cookie")
        .iter()
        .map(|v| v.to_str().unwrap().to_string())
        .collect();
    assert!(set_cookies.iter().any(|c| c.starts_with("devora_session=") && c.contains("HttpOnly")));
    assert!(set_cookies.iter().any(|c| c.starts_with("devora_csrf=")));

    let body_bytes = reg_res.into_body().collect().await.unwrap().to_bytes();
    let reg_json: Value = serde_json::from_slice(&body_bytes).unwrap();
    assert_eq!(reg_json["user"]["role"], "admin");
    assert_eq!(reg_json["user"]["hasPassword"], true);
    let session_tok = reg_json["sessionToken"].as_str().unwrap().to_string();
    let csrf_tok = reg_json["csrfToken"].as_str().unwrap().to_string();

    // 2. Cookie-authenticated state change WITHOUT X-CSRF-Token must be rejected (403)
    let cookie_header = format!("devora_session={session_tok}; devora_csrf={csrf_tok}");
    let no_csrf_req = Request::builder()
        .method(Method::PATCH)
        .uri("/v1/me")
        .header("Cookie", &cookie_header)
        .header("Content-Type", "application/json")
        .body(Body::from(json!({ "bio": "blocked" }).to_string()))
        .unwrap();
    let no_csrf_res = app.clone().oneshot(no_csrf_req).await.unwrap();
    assert_eq!(no_csrf_res.status(), StatusCode::FORBIDDEN);

    // 3. Cookie-authenticated state change WITH valid X-CSRF-Token succeeds
    let with_csrf_req = Request::builder()
        .method(Method::PATCH)
        .uri("/v1/me")
        .header("Cookie", &cookie_header)
        .header("X-CSRF-Token", &csrf_tok)
        .header("Content-Type", "application/json")
        .body(Body::from(json!({ "bio": "verified" }).to_string()))
        .unwrap();
    let with_csrf_res = app.clone().oneshot(with_csrf_req).await.unwrap();
    assert_eq!(with_csrf_res.status(), StatusCode::OK);

    // 4. Enable TOTP MFA & test login challenge + single-use recovery code
    let (mfa_setup_st, mfa_setup_json) =
        send_json(&app, Method::POST, "/v1/auth/mfa/setup", Some(&session_tok), None).await;
    assert_eq!(mfa_setup_st, StatusCode::OK);
    let secret_b32 = mfa_setup_json["secretBase32"].as_str().unwrap();
    let now_secs = Utc::now().timestamp().max(0) as u64;
    let code = devora_api::security::compute_totp_at(secret_b32, now_secs).unwrap();

    let (ver_st, ver_json) = send_json(
        &app,
        Method::POST,
        "/v1/auth/mfa/verify-setup",
        Some(&session_tok),
        Some(json!({ "code": code })),
    )
    .await;
    assert_eq!(ver_st, StatusCode::OK);
    let recovery_code = ver_json["recoveryCodes"][0].as_str().unwrap().to_string();

    // Bad password rejected
    let (bad_login, _) = send_json(
        &app,
        Method::POST,
        "/v1/auth/login",
        None,
        Some(json!({ "identifier": "founder@devora.dev", "password": "WrongPassword1!" })),
    )
    .await;
    assert_eq!(bad_login, StatusCode::UNAUTHORIZED);

    // Correct password triggers MFA challenge (no session yet)
    let (mfa_login_st, mfa_login_json) = send_json(
        &app,
        Method::POST,
        "/v1/auth/login",
        None,
        Some(json!({ "identifier": "founder@devora.dev", "password": "StrongPassword99!" })),
    )
    .await;
    assert_eq!(mfa_login_st, StatusCode::OK);
    assert_eq!(mfa_login_json["mfaRequired"], true);
    let challenge = mfa_login_json["mfaChallengeToken"].as_str().unwrap();

    // Complete MFA using recovery code (single-use)
    let (chal_ok, chal_json) = send_json(
        &app,
        Method::POST,
        "/v1/auth/mfa/challenge",
        None,
        Some(json!({ "challengeToken": challenge, "code": recovery_code })),
    )
    .await;
    assert_eq!(chal_ok, StatusCode::OK);
    assert!(chal_json["sessionToken"].as_str().unwrap().starts_with("dv_sess_"));

    // 5. Register second user (member role) -> RBAC blocks admin audit endpoint
    let (reg2_st, reg2_json) = send_json(
        &app,
        Method::POST,
        "/v1/auth/register",
        None,
        Some(json!({
            "email": "member@devora.dev",
            "password": "MemberPassword9!",
            "handle": "member1"
        })),
    )
    .await;
    assert_eq!(reg2_st, StatusCode::OK);
    assert_eq!(reg2_json["user"]["role"], "member");
    let member_sess = reg2_json["sessionToken"].as_str().unwrap();

    let (rbac_denied, _) = send_json(
        &app,
        Method::GET,
        "/v1/admin/audit-logs",
        Some(member_sess),
        None,
    )
    .await;
    assert_eq!(rbac_denied, StatusCode::FORBIDDEN);

    let (admin_ok, admin_logs) = send_json(
        &app,
        Method::GET,
        "/v1/admin/audit-logs",
        Some(&session_tok),
        None,
    )
    .await;
    assert_eq!(admin_ok, StatusCode::OK);
    assert!(admin_logs.as_array().unwrap().len() >= 3);
}
