use std::net::TcpStream;
use std::process::Command;
use std::time::Duration;

#[tauri::command]
fn check_port(port: u16) -> bool {
    TcpStream::connect_timeout(
        &format!("127.0.0.1:{}", port).parse().unwrap(),
        Duration::from_secs(1),
    )
    .is_ok()
}

#[tauri::command]
fn run_command(command: String, args: Vec<String>, cwd: Option<String>) -> Result<(), String> {
    let mut cmd = Command::new(&command);
    cmd.args(&args);
    if let Some(dir) = cwd {
        cmd.current_dir(dir);
    }
    cmd.spawn().map_err(|e| format!("Failed to spawn process: {}", e))?;
    Ok(())
}

#[tauri::command]
fn open_browser(url: String) -> Result<(), String> {
    Command::new("google-chrome")
        .arg(&url)
        .spawn()
        .or_else(|_| Command::new("google-chrome-stable").arg(&url).spawn())
        .or_else(|_| Command::new("chromium-browser").arg(&url).spawn())
        .or_else(|_| Command::new("xdg-open").arg(&url).spawn())
        .map_err(|e| format!("Failed to open browser: {}", e))?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![check_port, run_command, open_browser])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
