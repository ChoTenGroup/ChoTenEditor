#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, Window};

#[derive(Serialize)]
struct FileEntry {
    name: String,
    #[serde(rename = "isDirectory")]
    is_directory: bool,
    path: String,
}

#[derive(Serialize)]
struct FsResult<T> {
    success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    #[serde(flatten)]
    value: Option<T>,
}

fn ok<T>(value: T) -> FsResult<T> {
    FsResult {
        success: true,
        error: None,
        value: Some(value),
    }
}

fn done() -> FsResult<serde_json::Value> {
    FsResult {
        success: true,
        error: None,
        value: None,
    }
}

fn err<T>(message: impl Into<String>) -> FsResult<T> {
    FsResult {
        success: false,
        error: Some(message.into()),
        value: None,
    }
}

fn valid_path(path: &str) -> bool {
    !path.is_empty() && path.len() < 4096
}

#[tauri::command]
fn read_file(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    match fs::read_to_string(&path) {
        Ok(content) => ok(serde_json::json!({ "content": content })),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn write_file(path: String, content: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    match fs::write(&path, content) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn read_dir(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    let mut files = Vec::new();
    let entries = match fs::read_dir(&path) {
        Ok(v) => v,
        Err(e) => return err(e.to_string()),
    };
    for entry in entries.flatten() {
        let entry_path = entry.path();
        let metadata = fs::metadata(&entry_path).ok();
        files.push(FileEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            is_directory: metadata.as_ref().map(|m| m.is_dir()).unwrap_or(false),
            path: entry_path.to_string_lossy().into_owned(),
        });
    }
    files.sort_by(|a, b| {
        a.is_directory
            .cmp(&b.is_directory)
            .reverse()
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    ok(serde_json::json!({ "files": files }))
}

#[tauri::command]
fn make_dir(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    match fs::create_dir_all(&path) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn file_stat(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    match fs::metadata(&path) {
        Ok(m) => ok(
            serde_json::json!({ "stat": { "isFile": m.is_file(), "isDirectory": m.is_dir(), "size": m.len() } }),
        ),
        Err(e) => err(e.to_string()),
    }
}

fn copy_recursive(src: &Path, dest: &Path) -> std::io::Result<()> {
    let metadata = fs::metadata(src)?;
    if metadata.is_dir() {
        fs::create_dir_all(dest)?;
        for entry in fs::read_dir(src)? {
            let entry = entry?;
            copy_recursive(&entry.path(), &dest.join(entry.file_name()))?;
        }
    } else {
        fs::copy(src, dest)?;
    }
    Ok(())
}

#[tauri::command]
fn copy_path(src: String, dest: String) -> FsResult<serde_json::Value> {
    if !valid_path(&src) || !valid_path(&dest) {
        return err("无效路径");
    }
    let src_path = PathBuf::from(&src);
    let dest_path = PathBuf::from(&dest);
    if let (Ok(s), Ok(d)) = (src_path.canonicalize(), dest_path.canonicalize()) {
        if d == s || d.starts_with(&s) {
            return err("不能将目录复制到其自身内部");
        }
    }
    match copy_recursive(&src_path, &dest_path) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn copy_file(src: String, dest: String) -> FsResult<serde_json::Value> {
    if !valid_path(&src) || !valid_path(&dest) {
        return err("无效路径");
    }
    match fs::copy(&src, &dest) {
        Ok(_) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn delete_file(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    match trash::delete(&path) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn rename_path(old_path: String, new_path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&old_path) || !valid_path(&new_path) {
        return err("无效路径");
    }
    if Path::new(&new_path).exists() {
        return err("目标名称已存在");
    }
    match fs::rename(&old_path, &new_path) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
}

// File dialogs are provided by the Tauri dialog plugin from the renderer.
// These commands remain as compatibility fallbacks for callers that expect a
// promise-returning API while the renderer bridge is being migrated.
#[tauri::command]
fn open_directory() -> Option<String> {
    None
}

#[tauri::command]
fn open_file() -> Option<String> {
    None
}

#[tauri::command]
fn save_file() -> Option<String> {
    None
}

#[tauri::command]
fn app_path(app: AppHandle) -> String {
    app.path()
        .resource_dir()
        .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default())
        .to_string_lossy()
        .into_owned()
}

#[tauri::command]
fn window_minimize(window: Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn window_maximize(window: Window) {
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }
}

#[tauri::command]
fn window_close(window: Window) {
    let _ = window.close();
}

#[tauri::command]
fn window_is_maximized(window: Window) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
fn show_item_in_folder(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("explorer")
        .arg("/select,")
        .arg(&path)
        .spawn();
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open")
        .arg("-R")
        .arg(&path)
        .spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let result = std::process::Command::new("xdg-open")
        .arg(Path::new(&path).parent().unwrap_or(Path::new(".")))
        .spawn();
    match result {
        Ok(_) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn open_external(url: String) -> FsResult<serde_json::Value> {
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("cmd")
        .args(["/C", "start", "", &url])
        .spawn();
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open").arg(&url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let result = std::process::Command::new("xdg-open").arg(&url).spawn();
    match result {
        Ok(_) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn list_fonts() -> FsResult<serde_json::Value> {
    let mut fonts = Vec::new();
    #[cfg(target_os = "windows")]
    {
        let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        if let Ok(entries) = fs::read_dir(Path::new(&windir).join("Fonts")) {
            for entry in entries.flatten() {
                if let Some(ext) = entry.path().extension() {
                    if ["ttf", "otf", "ttc"]
                        .iter()
                        .any(|x| ext.eq_ignore_ascii_case(x))
                    {
                        if let Some(stem) = entry.path().file_stem() {
                            fonts.push(stem.to_string_lossy().into_owned());
                        }
                    }
                }
            }
        }
    }
    fonts.sort();
    fonts.dedup();
    ok(serde_json::json!({ "fonts": fonts }))
}

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_file,
            write_file,
            read_dir,
            make_dir,
            file_stat,
            copy_path,
            copy_file,
            delete_file,
            rename_path,
            open_directory,
            open_file,
            save_file,
            app_path,
            window_minimize,
            window_maximize,
            window_close,
            window_is_maximized,
            show_item_in_folder,
            open_external,
            list_fonts,
            app_version
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
