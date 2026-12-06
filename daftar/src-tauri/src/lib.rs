use std::path::{Path, PathBuf};

#[cfg(desktop)]
use tauri::Manager;
use tauri_plugin_dialog::{DialogExt, FilePath};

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

/// Writes to the place the user picked in the "Save as" dialog.
#[cfg(desktop)]
fn write_picked<R: tauri::Runtime>(_app: &tauri::AppHandle<R>, target: FilePath, contents: &str) -> Result<(), String> {
    let path = target.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, contents).map_err(|e| e.to_string())
}

/// Android's document picker hands back a `content://` URI, not a path: it is opened through the system
/// (Storage Access Framework), so the app needs no storage permission at all.
#[cfg(target_os = "android")]
fn write_picked<R: tauri::Runtime>(app: &tauri::AppHandle<R>, target: FilePath, contents: &str) -> Result<(), String> {
    use std::io::Write;
    use tauri_plugin_fs::{FsExt, OpenOptions};
    let mut opts = OpenOptions::new();
    opts.read(false).write(true).truncate(true);
    let mut file = app.fs().open(target, opts).map_err(|e| e.to_string())?;
    file.write_all(contents.as_bytes()).map_err(|e| e.to_string())?;
    file.flush().map_err(|e| e.to_string())
}

/// Saves text produced by the app (JSON backups, CSV exports) through the native "Save as" dialog
/// (the system document picker on Android). Returns false when the user cancels.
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
    write_picked(&app, target, &contents)?;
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

/// True for the app's own pages (and the blank / in-memory documents a WebView creates on its own).
#[cfg(any(mobile, test))]
fn stays_in_app(url: &tauri::Url) -> bool {
    matches!(url.scheme(), "tauri" | "about" | "blob" | "data") || url.host_str() == Some("tauri.localhost")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // one window only: a second launch focuses the running app (both would share one database)
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.show();
            let _ = w.set_focus();
        }
    }));
    // reminders delivered by the system while the app is closed; content:// access for the document picker
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_fs::init());
    builder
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
            let window = tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?;
            // On a phone the page is the whole app: it must never be replaced by another site or by an
            // error page for a `tel:` link. External links are handed to the system by the page itself
            // (MainActivity.openExternal); this refuses whatever slips through. Debug builds are left
            // alone so the development server keeps working.
            #[cfg(mobile)]
            let window = window.on_navigation(|url| cfg!(debug_assertions) || stays_in_app(url));
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running دفتر کار");
}

#[cfg(test)]
mod tests {
    use super::{browser_args, safe_file_name, stays_in_app, WRY_DEFAULT_ARGS};

    #[test]
    fn strips_directories() {
        assert_eq!(safe_file_name("../../evil.json"), "evil.json");
        assert_eq!(safe_file_name("backup-1405.json"), "backup-1405.json");
        assert_eq!(safe_file_name(""), "daftar-export.txt");
    }

    #[test]
    fn only_the_apps_own_pages_may_load_in_the_mobile_window() {
        let ok = |u: &str| stays_in_app(&tauri::Url::parse(u).unwrap());
        assert!(ok("http://tauri.localhost/dashboard"));
        assert!(ok("https://tauri.localhost/"));
        assert!(ok("tauri://localhost/"));
        assert!(ok("about:blank"));
        assert!(!ok("tel:09121234567"));
        assert!(!ok("mailto:a@b.ir"));
        assert!(!ok("https://wa.me/989121234567"));
        assert!(!ok("http://tauri.localhost.evil.example/"));
        assert!(!ok("https://example.com/?next=tauri.localhost"));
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
