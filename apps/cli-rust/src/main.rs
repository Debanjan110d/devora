use std::env;
use std::path::PathBuf;

use duopulse_cli::{sanitize_and_build_event, OfflineQueue};

fn arg_val(args: &[String], flag: &str) -> Option<String> {
    args.windows(2).find(|w| w[0] == flag).map(|w| w[1].clone())
}

fn default_data_dir() -> PathBuf {
    env::var("DUOPULSE_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| env::temp_dir().join("duopulse-cli"))
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let cmd = args.get(1).map(String::as_str).unwrap_or("help");
    let data_dir = arg_val(&args, "--queue-dir")
        .map(PathBuf::from)
        .unwrap_or_else(default_data_dir);
    let queue = OfflineQueue::new(&data_dir);

    match cmd {
        "record" => {
            let salt = env::var("DUOPULSE_LOCAL_SALT").unwrap_or_else(|_| "duopulse-cli-salt".to_string());
            let editor = arg_val(&args, "--editor").unwrap_or_else(|| "neovim".to_string());
            let lang = arg_val(&args, "--language").unwrap_or_else(|| "plaintext".to_string());
            let ws = arg_val(&args, "--workspace").unwrap_or_default();
            let file = arg_val(&args, "--file");
            let activity_type = arg_val(&args, "--type").unwrap_or_else(|| "editing".to_string());
            let added = arg_val(&args, "--chars-added").and_then(|v| v.parse().ok()).unwrap_or(0);
            let deleted = arg_val(&args, "--chars-deleted").and_then(|v| v.parse().ok()).unwrap_or(0);
            let edits = arg_val(&args, "--edits").and_then(|v| v.parse().ok()).unwrap_or(1);
            let saves = arg_val(&args, "--saves").and_then(|v| v.parse().ok()).unwrap_or(0);
            let strict = !args.iter().any(|a| a == "--standard");

            if let Some(evt) = sanitize_and_build_event(
                &salt,
                &editor,
                &lang,
                &ws,
                file.as_deref(),
                strict,
                &activity_type,
                added,
                deleted,
                edits,
                saves,
            ) {
                if let Err(e) = queue.push(evt) {
                    eprintln!("Queue error: {e}");
                    std::process::exit(1);
                }
            }
        }
        "flush" => {
            let api_url = arg_val(&args, "--api-url")
                .or_else(|| env::var("DUOPULSE_API_URL").ok())
                .unwrap_or_else(|| "http://localhost:8080".to_string());
            let token = arg_val(&args, "--token")
                .or_else(|| env::var("DUOPULSE_API_TOKEN").ok())
                .expect("Provide --token or DUOPULSE_API_TOKEN");

            match queue.flush(&api_url, &token) {
                Ok(n) => println!("Synced {n} activity event(s)."),
                Err(e) => {
                    eprintln!("Flush failed: {e}");
                    std::process::exit(1);
                }
            }
        }
        _ => {
            println!("Usage: duopulse-cli <record|flush> [options]");
        }
    }
}
