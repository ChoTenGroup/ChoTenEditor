#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::Engine;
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

fn path_names(path: &Path) -> Option<Vec<String>> {
    let mut names: Vec<String> = fs::read_dir(path)
        .ok()?
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    Some(names)
}

fn project_namespace(path: &Path, names: &[String]) -> Option<String> {
    let pack_file = path.join("pack.yml");
    if let Ok(content) = fs::read_to_string(pack_file) {
        for line in content.lines().take(64) {
            if let Some(value) = line.trim().strip_prefix("namespace:") {
                let value = value.trim().trim_matches(['"', '\'']);
                if !value.is_empty() {
                    return Some(value.to_string());
                }
            }
        }
    }
    for marker in [
        "configuration",
        "configurations",
        "resourcepack",
        "resourcepack_",
    ] {
        if names.iter().any(|n| n == marker) && path.join(marker).is_dir() {
            return path.file_name().map(|n| n.to_string_lossy().into_owned());
        }
    }
    if path
        .parent()
        .and_then(Path::file_name)
        .is_some_and(|n| n == "resources")
    {
        return path.file_name().map(|n| n.to_string_lossy().into_owned());
    }
    None
}

#[tauri::command]
fn resolve_project_root(file_path: String) -> serde_json::Value {
    if !valid_path(&file_path) {
        return serde_json::json!({ "found": false });
    }
    let mut dir = PathBuf::from(file_path)
        .parent()
        .unwrap_or(Path::new("."))
        .to_path_buf();
    let mut pack_root: Option<PathBuf> = None;
    let mut namespace: Option<String> = None;
    let mut plugin_root: Option<PathBuf> = None;
    for _ in 0..8 {
        let Some(names) = path_names(&dir) else { break };
        if pack_root.is_none() {
            if let Some(ns) = project_namespace(&dir, &names) {
                pack_root = Some(dir.clone());
                namespace = Some(ns);
            }
        }
        if plugin_root.is_none() && names.iter().any(|n| n == "config.yml") {
            if let Ok(head) = fs::read_to_string(dir.join("config.yml")) {
                let head = &head[..head.len().min(4096)];
                let has_version = head.lines().any(|line| {
                    let s = line.trim_start();
                    s.starts_with("config-version:") || s.starts_with("___version___:")
                });
                let ce_keys = [
                    "resource-pack:",
                    "light-system:",
                    "chunk-system:",
                    "client-optimization:",
                    "forced-locale:",
                    "metrics:",
                ]
                .iter()
                .filter(|key| head.lines().any(|line| line.trim_start().starts_with(*key)))
                .count();
                let has_sibling = ["mappings.yml", "commands.yml", "translations"]
                    .iter()
                    .any(|name| names.iter().any(|n| n == name));
                if (has_version || ce_keys >= 2) && has_sibling {
                    plugin_root = Some(dir.clone());
                }
            }
        }
        if pack_root.is_some() && plugin_root.is_some() {
            break;
        }
        let Some(parent) = dir.parent() else { break };
        if parent == dir {
            break;
        }
        dir = parent.to_path_buf();
    }
    if pack_root.is_none() && plugin_root.is_none() {
        return serde_json::json!({ "found": false });
    }
    let content_dir = match (&pack_root, &plugin_root) {
        (Some(pack), Some(plugin)) if pack.parent() != Some(plugin.as_path()) => pack
            .parent()
            .and_then(Path::file_name)
            .map(|n| n.to_string_lossy().into_owned()),
        _ => None,
    };
    serde_json::json!({
        "found": true,
        "pluginRoot": plugin_root.map(|p| p.to_string_lossy().into_owned()),
        "packRoot": pack_root.map(|p| p.to_string_lossy().into_owned()),
        "namespace": namespace,
        "contentDirName": content_dir
    })
}

const MC_MARKERS: &[&str] = &[
    "items",
    "blockstates",
    "models",
    "textures",
    "lang",
    "font",
    "particles",
    "equipment",
    "atlases",
    "sounds",
];
fn marker_dir(path: &Path) -> bool {
    MC_MARKERS.iter().any(|name| path.join(name).is_dir())
}
fn direct_files(path: &Path, extension: &str) -> Vec<String> {
    let mut files: Vec<String> = fs::read_dir(path)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let p = entry.path();
            if !p.is_file()
                || !p
                    .extension()
                    .is_some_and(|e| e.eq_ignore_ascii_case(extension))
            {
                return None;
            }
            p.file_stem().map(|s| s.to_string_lossy().into_owned())
        })
        .collect();
    files.sort();
    files
}
fn walk_assets(base: &Path, rel: &str, depth: usize, ext: &str, out: &mut Vec<String>) {
    if depth > 8 || out.len() >= 60_000 {
        return;
    }
    let dir = if rel.is_empty() {
        base.to_path_buf()
    } else {
        base.join(rel)
    };
    let mut entries: Vec<_> = match fs::read_dir(dir) {
        Ok(v) => v.flatten().collect(),
        Err(_) => return,
    };
    entries.sort_by_key(|e| e.file_name());
    for entry in &entries {
        if entry.path().is_dir() {
            let next = if rel.is_empty() {
                entry.file_name().to_string_lossy().into_owned()
            } else {
                format!("{}/{}", rel, entry.file_name().to_string_lossy())
            };
            walk_assets(base, &next, depth + 1, ext, out);
        }
    }
    for entry in entries {
        let p = entry.path();
        if out.len() >= 60_000
            || !p.is_file()
            || !p.extension().is_some_and(|e| e.eq_ignore_ascii_case(ext))
        {
            continue;
        }
        let stem = p.file_stem().unwrap_or_default().to_string_lossy();
        out.push(if rel.is_empty() {
            stem.into_owned()
        } else {
            format!("{}/{}", rel, stem)
        });
    }
}

fn scan_namespace_inner(ns_dir: &Path, namespace: &str) -> serde_json::Value {
    let mut result = serde_json::json!({
        "namespace": namespace, "dir": ns_dir.to_string_lossy().replace('\\', "/"),
        "itemIds": direct_files(&ns_dir.join("items"), "json"),
        "blockIds": direct_files(&ns_dir.join("blockstates"), "json"),
        "particleIds": direct_files(&ns_dir.join("particles"), "json"),
        "fontIds": direct_files(&ns_dir.join("font"), "json"),
        "equipmentIds": direct_files(&ns_dir.join("equipment"), "json"),
        "atlasIds": direct_files(&ns_dir.join("atlases"), "json"),
        "langFiles": direct_files(&ns_dir.join("lang"), "json"),
        "modelIds": [], "textureIds": [], "blockTextureIds": [], "itemTextureIds": [],
        "guiTextureIds": [], "soundEventIds": [], "soundFiles": [], "truncated": false
    });
    let mut models = Vec::new();
    walk_assets(&ns_dir.join("models"), "", 0, "json", &mut models);
    let mut textures = Vec::new();
    walk_assets(&ns_dir.join("textures"), "", 0, "png", &mut textures);
    let mut sounds = Vec::new();
    walk_assets(&ns_dir.join("sounds"), "", 0, "ogg", &mut sounds);
    if let Some(obj) = result.as_object_mut() {
        obj.insert("modelIds".into(), serde_json::json!(models));
        obj.insert("textureIds".into(), serde_json::json!(textures));
        obj.insert("soundFiles".into(), serde_json::json!(sounds));
        obj.insert(
            "truncated".into(),
            serde_json::json!(
                models.len() >= 60_000 || textures.len() >= 60_000 || sounds.len() >= 60_000
            ),
        );
        let texture_ids = obj
            .get("textureIds")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        obj.insert(
            "blockTextureIds".into(),
            serde_json::json!(texture_ids
                .iter()
                .filter_map(|v| v.as_str())
                .filter(|s| s.starts_with("block/"))
                .collect::<Vec<_>>()),
        );
        obj.insert(
            "itemTextureIds".into(),
            serde_json::json!(texture_ids
                .iter()
                .filter_map(|v| v.as_str())
                .filter(|s| s.starts_with("item/"))
                .collect::<Vec<_>>()),
        );
        obj.insert(
            "guiTextureIds".into(),
            serde_json::json!(texture_ids
                .iter()
                .filter_map(|v| v.as_str())
                .filter(|s| s.starts_with("gui/"))
                .collect::<Vec<_>>()),
        );
        let langs = obj
            .get("langFiles")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let mut lang_contents = serde_json::Map::new();
        for lang in langs.iter().filter_map(|v| v.as_str()) {
            let file = ns_dir.join("lang").join(format!("{}.json", lang));
            if fs::metadata(&file).is_ok_and(|m| m.len() <= 4 * 1024 * 1024) {
                if let Ok(text) = fs::read_to_string(file) {
                    if let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) {
                        lang_contents.insert(lang.to_string(), value);
                    }
                }
            }
        }
        if !lang_contents.is_empty() {
            obj.insert("langs".into(), serde_json::Value::Object(lang_contents));
        }
    }
    result
}

#[tauri::command]
fn scan_namespace(ns_dir: String, namespace: Option<String>) -> serde_json::Value {
    let path = PathBuf::from(&ns_dir);
    if !valid_path(&ns_dir) || !path.is_dir() {
        return serde_json::json!({ "ok": false, "error": "not a directory" });
    }
    let name = namespace.unwrap_or_else(|| {
        path.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned()
    });
    serde_json::json!({ "ok": true, "registry": scan_namespace_inner(&path, &name) })
}

#[tauri::command]
fn scan_assets(root: String) -> serde_json::Value {
    let path = PathBuf::from(&root);
    if !valid_path(&root) {
        return serde_json::json!({ "ok": false, "error": "empty root" });
    }
    if !path.is_dir() {
        return serde_json::json!({ "ok": false, "error": "not a directory" });
    }
    let mut namespaces = serde_json::Map::new();
    let mut order = Vec::new();
    if marker_dir(&path) {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        namespaces.insert(name.clone(), scan_namespace_inner(&path, &name));
        order.push(name);
    } else if let Ok(entries) = fs::read_dir(&path) {
        let mut dirs: Vec<_> = entries.flatten().collect();
        dirs.sort_by_key(|e| e.file_name());
        for entry in dirs {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') || !entry.path().is_dir() || !marker_dir(&entry.path()) {
                continue;
            }
            namespaces.insert(name.clone(), scan_namespace_inner(&entry.path(), &name));
            order.push(name);
        }
    }
    if order.is_empty() {
        return serde_json::json!({ "ok": false, "error": "no asset namespace found" });
    }
    serde_json::json!({ "ok": true, "root": root.replace('\\', "/"), "namespaces": namespaces, "order": order })
}

#[tauri::command]
fn read_sound_events(ns_dir: String, lang_name: Option<String>) -> serde_json::Value {
    let lang = lang_name.unwrap_or_else(|| "en_us".to_string());
    let file = PathBuf::from(ns_dir)
        .join("lang")
        .join(format!("{}.json", lang));
    let events = fs::read_to_string(file)
        .ok()
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| v.as_object().cloned())
        .map(|obj| {
            let mut keys: Vec<String> = obj
                .keys()
                .filter_map(|key| key.strip_prefix("subtitles.").map(str::to_string))
                .collect();
            keys.sort();
            keys
        });
    serde_json::json!({ "ok": true, "events": events })
}

#[tauri::command]
fn detect_asset_roots() -> serde_json::Value {
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .unwrap_or_default();
    let mut candidates = vec![PathBuf::from("E:/MC/Windose/.minecraft/versions")];
    if !home.is_empty() {
        candidates.push(PathBuf::from(&home).join("AppData/Roaming/.minecraft/versions"));
        candidates.push(PathBuf::from(&home).join(".minecraft/versions"));
        candidates.push(PathBuf::from(&home).join("AppData/Roaming/.minecraft/assets"));
        candidates.push(PathBuf::from(&home).join(".minecraft/assets"));
    }
    candidates.push(PathBuf::from("C:/MC/.minecraft/assets"));
    let mut found = Vec::new();
    for candidate in candidates {
        if !candidate.is_dir() {
            continue;
        }
        if candidate.file_name().is_some_and(|n| n == "assets") {
            found.push(candidate.clone());
            continue;
        }
        let versions = match fs::read_dir(&candidate) {
            Ok(v) => v,
            Err(_) => continue,
        };
        for version in versions.flatten() {
            if !version.path().is_dir() {
                continue;
            }
            if version.path().join("assets").is_dir() {
                found.push(version.path().join("assets"));
                continue;
            }
            if let Ok(subversions) = fs::read_dir(version.path()) {
                for sub in subversions.flatten() {
                    if sub.path().join("assets").is_dir() {
                        found.push(sub.path().join("assets"));
                    }
                }
            }
        }
    }
    found.sort_by_key(|root| {
        let ns = root.join("minecraft");
        let score = i32::from(ns.join("lang/en_us.json").is_file()) * 10
            + i32::from(ns.join("items").is_dir()) * 6
            + i32::from(ns.join("blockstates").is_dir()) * 4
            + i32::from(ns.join("textures").is_dir()) * 2;
        -score
    });
    serde_json::json!({ "ok": true, "roots": found.into_iter().filter(|p| p.join("minecraft/lang/en_us.json").is_file()).map(|p| p.to_string_lossy().into_owned()).collect::<Vec<_>>() })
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
fn read_binary(path: String) -> FsResult<serde_json::Value> {
    if !valid_path(&path) {
        return err("无效路径");
    }
    let p = Path::new(&path);
    let metadata = match fs::metadata(p) {
        Ok(m) => m,
        Err(e) => return err(e.to_string()),
    };
    if !metadata.is_file() {
        return err("不是文件");
    }
    if metadata.len() > 32 * 1024 * 1024 {
        return err("文件过大");
    }
    let data = match fs::read(p) {
        Ok(v) => v,
        Err(e) => return err(e.to_string()),
    };
    let mime = match p
        .extension()
        .and_then(|x| x.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        _ => "application/octet-stream",
    };
    let data_url = format!(
        "data:{};base64,{}",
        mime,
        base64::engine::general_purpose::STANDARD.encode(data)
    );
    ok(serde_json::json!({ "dataUrl": data_url, "mime": mime, "size": metadata.len() }))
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
fn user_data_path(app: AppHandle) -> String {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .to_string_lossy()
        .into_owned()
}

fn valid_prompt_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 100
        && name != "."
        && name != ".."
        && !name
            .chars()
            .any(|c| matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
}

#[tauri::command]
fn load_prompts(app: AppHandle) -> FsResult<serde_json::Value> {
    let mut prompts = serde_json::Map::new();
    let built_in = app
        .path()
        .resource_dir()
        .unwrap_or_default()
        .join("prompts");
    let user_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("prompts");
    for (dir, built_in_flag) in [(built_in, true), (user_dir.clone(), false)] {
        let _ = fs::create_dir_all(&dir);
        let entries = match fs::read_dir(&dir) {
            Ok(v) => v,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|x| x.to_str()) != Some("md") {
                continue;
            }
            let name = match path.file_stem().and_then(|x| x.to_str()) {
                Some(v) => v.to_string(),
                None => continue,
            };
            let content = match fs::read_to_string(&path) {
                Ok(v) => v,
                Err(_) => continue,
            };
            if built_in_flag {
                prompts.insert(
                    name.clone(),
                    serde_json::json!({ "name": name, "content": content, "builtIn": true }),
                );
            } else if let Some(existing) = prompts.get_mut(&name) {
                if let Some(obj) = existing.as_object_mut() {
                    obj.insert("content".into(), serde_json::json!(content));
                    obj.insert("overridden".into(), serde_json::json!(true));
                }
            } else {
                prompts.insert(
                    name.clone(),
                    serde_json::json!({ "name": name, "content": content, "builtIn": false }),
                );
            }
        }
    }
    ok(serde_json::json!({ "prompts": prompts }))
}

#[tauri::command]
fn save_user_prompt(app: AppHandle, name: String, content: String) -> FsResult<serde_json::Value> {
    if !valid_prompt_name(&name) {
        return err("无效的提示词名称");
    }
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("prompts");
    if let Err(e) = fs::create_dir_all(&dir) {
        return err(e.to_string());
    }
    match fs::write(dir.join(format!("{}.md", name)), content) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
fn delete_user_prompt(app: AppHandle, name: String) -> FsResult<serde_json::Value> {
    if !valid_prompt_name(&name) {
        return err("无效的提示词名称");
    }
    let path = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("prompts")
        .join(format!("{}.md", name));
    match fs::remove_file(path) {
        Ok(()) => done(),
        Err(e) => err(e.to_string()),
    }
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
            read_binary,
            resolve_project_root,
            scan_assets,
            scan_namespace,
            read_sound_events,
            detect_asset_roots,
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
            app_version,
            user_data_path,
            load_prompts,
            save_user_prompt,
            delete_user_prompt
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
