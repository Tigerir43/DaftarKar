fn main() {
    // Android 15+ phones may use 16 KB memory pages; a library linked for 4 KB pages only runs there in a
    // compatibility mode with a warning. NDK r27 still links for 4 KB unless told otherwise.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo:rustc-link-arg=-Wl,-z,max-page-size=16384");
    }
    tauri_build::build()
}
