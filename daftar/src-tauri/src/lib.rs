use std::path::{Path, PathBuf};

use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// Keeps only the final path component so a file name coming from the page can never point elsewhere.
fn safe_file_name(name: &str) -> String {
    let base = Path::new(name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if base.is_empty() {
        "daftar-export.txt".into()
    } else {
        base
    }
}

/// Saves text produced by the app (JSON backups, CSV exports) through the native "Save as" dialog.
/// Returns false when the user cancels.
#[tauri::command]
async fn save_file(app: tauri::AppHandle, file_name: String, contents: String) -> Result<bool, String> {
    let name = safe_file_name(&file_name);

    // Automated end-to-end checks of the packaged app cannot click a native dialog:
    // when this variable is set the file is written straight into that folder.
    if let Ok(dir) = std::env::var("DAFTAR_E2E_SAVE_DIR") {
        let path = PathBuf::from(dir).join(&name);
        std::fs::write(&path, contents).map_err(|e| e.to_string())?;
        return Ok(true);
    }

    let ext = Path::new(&name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("txt")
        .to_string();
    let label = match ext.as_str() {
        "json" => "پشتیبان JSON",
        "csv" => "CSV",
        _ => "فایل",
    };
    let picked = app
        .dialog()
        .file()
        .set_file_name(&name)
        .add_filter(label, &[ext.as_str()])
        .blocking_save_file();
    let Some(target) = picked else {
        return Ok(false);
    };
    let path = target.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, contents).map_err(|e| e.to_string())?;
    Ok(true)
}

/// wry's own WebView2 arguments (used whenever none are configured).
const WRY_DEFAULT_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

/// The Rust WebView2 loader used by Tauri does not read `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`
/// (the official loader does). Honour it the same way — appended to the defaults — so the packaged-app
/// end-to-end checks can attach to the window. Unset (every normal launch), the window is unchanged.
fn browser_args(extra: Option<String>) -> Option<String> {
    extra
        .map(|e| e.trim().to_string())
        .filter(|e| !e.is_empty())
        .map(|e| format!("{WRY_DEFAULT_ARGS} {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // one window only: a second launch focuses the running app (both would share one database)
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![save_file])
        // the main window is declared in tauri.conf.json with "create": false and built here
        .setup(|app| {
            let mut config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .expect("main window missing from tauri.conf.json");
            if let Some(args) = browser_args(std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").ok()) {
                config.additional_browser_args = Some(args);
            }
            tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running دفتر کار");
}

#[cfg(test)]
mod tests {
    use super::{browser_args, safe_file_name, WRY_DEFAULT_ARGS};

    #[test]
    fn strips_directories() {
        assert_eq!(safe_file_name("../../evil.json"), "evil.json");
        assert_eq!(safe_file_name("backup-1405.json"), "backup-1405.json");
        assert_eq!(safe_file_name(""), "daftar-export.txt");
    }

    #[test]
    fn browser_args_only_change_when_requested() {
        assert_eq!(browser_args(None), None);
        assert_eq!(browser_args(Some("  ".into())), None);
        assert_eq!(
            browser_args(Some("--remote-debugging-port=9333".into())),
            Some(format!("{WRY_DEFAULT_ARGS} --remote-debugging-port=9333"))
        );
    }
}
