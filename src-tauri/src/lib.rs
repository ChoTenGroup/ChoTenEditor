use base64::Engine;
use futures_util::StreamExt;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::net::{TcpListener, TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use tauri::{AppHandle, Emitter, Manager, State, Window};
use tungstenite::{accept, client, Message, WebSocket};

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

#[derive(Default)]
struct AppState {
    preview_payload: std::sync::Mutex<Option<serde_json::Value>>,
    checks_payload: std::sync::Mutex<Option<serde_json::Value>>,
    lore_saves: std::sync::Mutex<std::collections::HashMap<u64, Vec<PathBuf>>>,
    lore_save_contents: std::sync::Mutex<std::collections::HashMap<u64, HashMap<PathBuf, String>>>,
    next_lore_save: std::sync::atomic::AtomicU64,
    remote: Arc<RemoteRuntime>,
    devtools_open: Mutex<bool>,
    allow_main_close: Mutex<bool>,
}

type Socket = Arc<Mutex<WebSocket<TcpStream>>>;

#[derive(Default)]
struct RemoteRuntime {
    server: Mutex<Option<RemoteServer>>,
    client: Mutex<Option<RemoteClient>>,
}

struct RemoteServer {
    allow_different_versions: bool,
    root: PathBuf,
    running: Arc<std::sync::atomic::AtomicBool>,
    listener: Option<thread::JoinHandle<()>>,
    clients: Arc<Mutex<HashMap<String, ServerClient>>>,
    pending: Arc<Mutex<HashMap<String, PendingClient>>>,
}

#[derive(Clone)]
struct ServerClient {
    socket: Socket,
    ip: String,
    security_code: String,
    permission: String,
    file_perms: HashMap<String, String>,
    editing_files: HashSet<String>,
}
struct PendingClient {
    socket: Socket,
    ip: String,
    security_code: String,
}
struct RemoteClient {
    socket: Socket,
    host: String,
    port: u16,
}

fn remote_emit(app: &AppHandle, event: &str, data: serde_json::Value) {
    let _ = app.emit(
        "remote:event",
        serde_json::json!({ "type": event, "data": data }),
    );
}

fn remote_send(socket: &Socket, value: serde_json::Value) {
    if let Ok(mut ws) = socket.lock() {
        let _ = ws.send(Message::Text(value.to_string().into()));
    }
}

fn remote_recv(socket: &Socket) -> Option<serde_json::Value> {
    let mut ws = socket.lock().ok()?;
    match ws.read() {
        Ok(Message::Text(text)) => serde_json::from_str(text.as_ref()).ok(),
        Ok(Message::Close(_)) => None,
        Ok(_) => Some(serde_json::json!({ "type": "__noop" })),
        Err(tungstenite::Error::Io(error))
            if matches!(
                error.kind(),
                std::io::ErrorKind::WouldBlock
                    | std::io::ErrorKind::TimedOut
                    | std::io::ErrorKind::Interrupted
            ) =>
        {
            Some(serde_json::json!({ "type": "__noop" }))
        }
        Err(tungstenite::Error::Protocol(
            tungstenite::error::ProtocolError::ResetWithoutClosingHandshake,
        )) => None,
        Err(_) => None,
    }
}

fn remote_constant_eq(a: &str, b: &str) -> bool {
    let aa = a.as_bytes();
    let bb = b.as_bytes();
    let mut diff = aa.len() ^ bb.len();
    for i in 0..aa.len().max(bb.len()) {
        diff |= usize::from(aa.get(i).copied().unwrap_or(0) ^ bb.get(i).copied().unwrap_or(0));
    }
    diff == 0
}

fn remote_permission(perms: &HashMap<String, String>, path: &str) -> Option<String> {
    let target = if cfg!(windows) {
        path.replace('\\', "/").to_lowercase()
    } else {
        path.replace('\\', "/")
    };
    perms.iter().find_map(|(pattern, permission)| {
        let pattern = if cfg!(windows) {
            pattern
                .replace('\\', "/")
                .trim_end_matches('/')
                .to_lowercase()
        } else {
            pattern.replace('\\', "/").trim_end_matches('/').to_string()
        };
        if target == pattern || target.starts_with(&(pattern + "/")) {
            Some(permission.clone())
        } else {
            None
        }
    })
}

fn remote_resolve(root: &Path, raw: &str) -> Option<PathBuf> {
    if raw.is_empty() || raw.len() >= 4096 {
        return None;
    }
    let path = Path::new(raw);
    let candidate = if path.is_absolute() {
        path.to_path_buf()
    } else {
        root.join(path)
    };
    let base = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    let canonical = if candidate.exists() {
        fs::canonicalize(&candidate).ok()?
    } else {
        let parent = candidate.parent()?;
        fs::canonicalize(parent).ok()?.join(candidate.file_name()?)
    };
    canonical.starts_with(&base).then_some(canonical)
}

fn remote_broadcast(
    clients: &Arc<Mutex<HashMap<String, ServerClient>>>,
    except: &str,
    value: serde_json::Value,
) {
    if let Ok(guard) = clients.lock() {
        for (id, client) in guard.iter() {
            if id != except {
                remote_send(&client.socket, value.clone());
            }
        }
    }
}

fn remote_handle_file(
    app: &AppHandle,
    clients: &Arc<Mutex<HashMap<String, ServerClient>>>,
    root: &Path,
    id: &str,
    msg: &serde_json::Value,
) {
    let Some(client) = clients.lock().ok().and_then(|m| m.get(id).cloned()) else {
        return;
    };
    let kind = msg.get("type").and_then(|v| v.as_str()).unwrap_or("");
    let path = msg.get("path").and_then(|v| v.as_str()).unwrap_or("");
    let send_error = |suffix: &str, key: &str, message: &str| {
        remote_send(
            &client.socket,
            serde_json::json!({ "type": format!("{}:result", suffix), "path": path, "success": false, "error": message, "errorKey": key }),
        )
    };
    if kind == "file:editing:start" || kind == "file:editing:end" {
        if path.is_empty() || path.len() >= 4096 {
            remote_send(
                &client.socket,
                serde_json::json!({"type":"error","message":"无效路径","errorKey":"remote.invalidPath"}),
            );
            return;
        }
        if let Ok(mut map) = clients.lock() {
            if let Some(c) = map.get_mut(id) {
                if kind.ends_with("start") {
                    c.editing_files.insert(path.to_string());
                } else {
                    c.editing_files.remove(path);
                }
            }
        }
        remote_broadcast(
            clients,
            id,
            serde_json::json!({"type":if kind.ends_with("start") {"file:editing:started"} else {"file:editing:ended"},"path":path,"clientId":id}),
        );
        return;
    }
    if kind == "file:editing:list" {
        let mut editing = serde_json::Map::new();
        if let Ok(map) = clients.lock() {
            for (cid, c) in map.iter() {
                for file in &c.editing_files {
                    editing.insert(file.clone(), serde_json::json!(cid));
                }
            }
        }
        remote_send(
            &client.socket,
            serde_json::json!({"type":"file:editing:list:result","editing":editing}),
        );
        return;
    }
    if kind == "ping" {
        remote_send(&client.socket, serde_json::json!({"type":"pong"}));
        return;
    }
    if !["file:read", "file:write", "file:list", "file:delete"].contains(&kind) {
        return;
    }
    let result_type = match kind {
        "file:read" => "file:read",
        "file:write" => "file:write",
        "file:list" => "file:list",
        _ => "file:delete",
    };
    let Some(resolved) = remote_resolve(root, path) else {
        send_error(result_type, "remote.pathNotAllowed", "路径不允许");
        return;
    };
    let permission = remote_permission(&client.file_perms, path);
    if permission.as_deref() == Some("none") {
        send_error(
            result_type,
            if kind == "file:read" || kind == "file:list" {
                "remote.noReadPermission"
            } else if kind == "file:delete" {
                "remote.noDeletePermission"
            } else {
                "remote.noEditPermission"
            },
            "无权限访问此文件",
        );
        return;
    }
    match kind {
        "file:read" => match fs::read_to_string(resolved) {
            Ok(content) => remote_send(
                &client.socket,
                serde_json::json!({"type":"file:read:result","path":path,"success":true,"content":content}),
            ),
            Err(e) => remote_send(
                &client.socket,
                serde_json::json!({"type":"file:read:result","path":path,"success":false,"error":e.to_string()}),
            ),
        },
        "file:list" => {
            #[cfg(windows)]
            if path == "/" {
                let drives: Vec<_> = (b'A'..=b'Z').filter_map(|letter| { let drive = format!("{}:\\", letter as char); Path::new(&drive).exists().then(|| serde_json::json!({"name":format!("{}:",letter as char),"isDirectory":true,"path":drive})) }).collect();
                remote_send(
                    &client.socket,
                    serde_json::json!({"type":"file:list:result","path":path,"success":true,"files":drives}),
                );
                return;
            }
            match fs::read_dir(&resolved) {
                Ok(entries) => {
                    let files: Vec<_> = entries.flatten().map(|entry| { let entry_path = entry.path(); let is_directory = entry.file_type().map(|t| t.is_dir()).unwrap_or(false) || (entry.file_type().map(|t| t.is_symlink()).unwrap_or(false) && entry_path.is_dir()); serde_json::json!({"name":entry.file_name().to_string_lossy(),"isDirectory":is_directory,"path":entry_path.to_string_lossy()}) }).collect();
                    remote_send(
                        &client.socket,
                        serde_json::json!({"type":"file:list:result","path":path,"success":true,"files":files}),
                    );
                }
                Err(e) => remote_send(
                    &client.socket,
                    serde_json::json!({"type":"file:list:result","path":path,"success":false,"error":e.to_string()}),
                ),
            }
        }
        "file:write" => {
            let Some(content) = msg.get("content").and_then(|v| v.as_str()) else {
                send_error(result_type, "remote.invalidPath", "无效路径或内容");
                return;
            };
            if client.permission == "guest" {
                send_error(
                    result_type,
                    "remote.guestNoEditPermission",
                    "访客模式，无编辑权限",
                );
                return;
            }
            if client.permission == "confirm" || permission.as_deref() == Some("confirm") {
                remote_emit(
                    app,
                    "file:change:request",
                    serde_json::json!({"clientId":id,"ip":client.ip,"path":path,"content":content}),
                );
                remote_send(
                    &client.socket,
                    serde_json::json!({"type":"file:write:pending","path":path}),
                );
                return;
            }
            match fs::write(&resolved, content) {
                Ok(()) => {
                    remote_send(
                        &client.socket,
                        serde_json::json!({"type":"file:write:result","path":path,"success":true}),
                    );
                    remote_emit(
                        app,
                        "file:change:applied",
                        serde_json::json!({"clientId":id,"path":path}),
                    );
                }
                Err(e) => remote_send(
                    &client.socket,
                    serde_json::json!({"type":"file:write:result","path":path,"success":false,"error":e.to_string()}),
                ),
            }
        }
        "file:delete" => {
            if client.permission == "guest" {
                send_error(
                    result_type,
                    "remote.guestNoDeletePermission",
                    "访客模式，无删除权限",
                );
                return;
            }
            if client.permission == "confirm" || permission.as_deref() == Some("confirm") {
                remote_emit(
                    app,
                    "file:delete:request",
                    serde_json::json!({"clientId":id,"ip":client.ip,"path":path}),
                );
                remote_send(
                    &client.socket,
                    serde_json::json!({"type":"file:delete:pending","path":path}),
                );
                return;
            }
            match trash::delete(&resolved) {
                Ok(()) => {
                    remote_send(
                        &client.socket,
                        serde_json::json!({"type":"file:delete:result","path":path,"success":true}),
                    );
                    remote_emit(
                        app,
                        "file:delete:applied",
                        serde_json::json!({"clientId":id,"path":path}),
                    );
                }
                Err(e) => remote_send(
                    &client.socket,
                    serde_json::json!({"type":"file:delete:result","path":path,"success":false,"error":e.to_string()}),
                ),
            }
        }
        _ => {}
    }
}

fn remote_serve_peer(
    app: AppHandle,
    socket: Socket,
    ip: String,
    password: String,
    allow_versions: bool,
    root: PathBuf,
    clients: Arc<Mutex<HashMap<String, ServerClient>>>,
    pending: Arc<Mutex<HashMap<String, PendingClient>>>,
    id: String,
) {
    let mut authenticated = false;
    loop {
        let Some(message) = remote_recv(&socket) else {
            break;
        };
        let kind = message.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if kind == "__noop" {
            continue;
        }
        if !authenticated {
            if kind != "auth:request" {
                remote_send(
                    &socket,
                    serde_json::json!({"type":"error","message":"请先认证","errorKey":"remote.authenticateFirst"}),
                );
                continue;
            }
            let supplied = message
                .get("password")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if !remote_constant_eq(supplied, &password) {
                remote_send(
                    &socket,
                    serde_json::json!({"type":"auth:rejected","reason":"密码错误","errorKey":"remote.wrongPassword"}),
                );
                break;
            }
            let version = message
                .get("version")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let current = env!("CARGO_PKG_VERSION");
            if !version.is_empty() && version != current && !allow_versions {
                remote_send(
                    &socket,
                    serde_json::json!({"type":"auth:rejected","reason":format!("客户端版本 ({}) 与服务器版本 ({}) 不匹配，请在设置中开启\"允许不同版本\"",version,current),"errorKey":"remote.versionMismatch","errorKeyParams":{"client":version,"server":current}}),
                );
                break;
            }
            use rand::RngCore;
            let mut bytes = [0u8; 4];
            rand::thread_rng().fill_bytes(&mut bytes);
            let security_code: String = bytes.iter().map(|b| format!("{:02X}", b)).collect();
            if let Ok(mut map) = pending.lock() {
                map.insert(
                    id.clone(),
                    PendingClient {
                        socket: socket.clone(),
                        ip: ip.clone(),
                        security_code: security_code.clone(),
                    },
                );
            }
            remote_send(
                &socket,
                serde_json::json!({"type":"auth:challenge","securityCode":security_code}),
            );
            remote_emit(
                &app,
                "client:joined",
                serde_json::json!({"clientId":id,"ip":ip,"securityCode":security_code,"pending":true}),
            );
            authenticated = true;
            continue;
        }
        let pending_client = pending.lock().map(|m| m.contains_key(&id)).unwrap_or(false);
        if pending_client && kind != "disconnect" {
            continue;
        }
        let approved = clients.lock().map(|m| m.contains_key(&id)).unwrap_or(false);
        if approved {
            remote_handle_file(&app, &clients, &root, &id, &message);
        }
        if kind == "disconnect" {
            break;
        }
    }
    let editing = clients
        .lock()
        .ok()
        .and_then(|mut m| m.remove(&id))
        .map(|c| c.editing_files)
        .unwrap_or_default();
    let was_pending = if let Ok(mut map) = pending.lock() {
        map.remove(&id).is_some()
    } else {
        false
    };
    if was_pending {
        remote_emit(&app, "client:rejected", serde_json::json!({"clientId":id}));
    }
    if let Ok(mut map) = clients.lock() {
        map.remove(&id);
    }
    for path in editing {
        remote_broadcast(
            &clients,
            &id,
            serde_json::json!({"type":"file:editing:ended","path":path,"clientId":id}),
        );
    }
    remote_emit(&app, "client:left", serde_json::json!({"clientId":id}));
}

#[tauri::command]
fn remote_start_server(
    app: AppHandle,
    state: State<'_, AppState>,
    port: u16,
    password: String,
    allow_different_versions: Option<bool>,
) -> serde_json::Value {
    if port == 0 {
        return serde_json::json!({"success":false,"error":"Invalid port number"});
    }
    remote_stop_server_inner(&app, &state.remote);
    let listener = match TcpListener::bind(("0.0.0.0", port)) {
        Ok(v) => v,
        Err(e) => return serde_json::json!({"success":false,"error":e.to_string()}),
    };
    let _ = listener.set_nonblocking(true);
    let running = Arc::new(std::sync::atomic::AtomicBool::new(true));
    let clients = Arc::new(Mutex::new(HashMap::new()));
    let pending = Arc::new(Mutex::new(HashMap::new()));
    let root = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    let run = running.clone();
    let app_thread = app.clone();
    let cs = clients.clone();
    let ps = pending.clone();
    let root_thread = root.clone();
    let password_thread = password.clone();
    let allow = allow_different_versions.unwrap_or(false);
    let listener_thread = thread::spawn(move || {
        static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        while run.load(std::sync::atomic::Ordering::Relaxed) {
            match listener.accept() {
                Ok((stream, addr)) => {
                    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(10)));
                    let _ = stream.set_write_timeout(Some(std::time::Duration::from_secs(5)));
                    let Ok(ws) = accept(stream) else { continue };
                    let _ = ws
                        .get_ref()
                        .set_read_timeout(Some(std::time::Duration::from_millis(150)));
                    let socket = Arc::new(Mutex::new(ws));
                    let app_peer = app_thread.clone();
                    let c = cs.clone();
                    let p = ps.clone();
                    let r = root_thread.clone();
                    let pass = password_thread.clone();
                    let id = format!(
                        "client_{}",
                        NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1
                    );
                    thread::spawn(move || {
                        remote_serve_peer(
                            app_peer,
                            socket,
                            addr.ip().to_string(),
                            pass,
                            allow,
                            r,
                            c,
                            p,
                            id,
                        )
                    });
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(std::time::Duration::from_millis(50))
                }
                Err(e) => {
                    remote_emit(
                        &app_thread,
                        "server:error",
                        serde_json::json!({"message":e.to_string()}),
                    );
                    break;
                }
            }
        }
        run.store(false, std::sync::atomic::Ordering::Relaxed);
    });
    if let Ok(mut slot) = state.remote.server.lock() {
        *slot = Some(RemoteServer {
            allow_different_versions: allow,
            root,
            running,
            listener: Some(listener_thread),
            clients,
            pending,
        });
    }
    remote_emit(&app, "server:started", serde_json::json!({"port":port}));
    serde_json::json!({"success":true})
}

fn remote_stop_server_inner(app: &AppHandle, remote: &RemoteRuntime) {
    let server = remote.server.lock().ok().and_then(|mut slot| slot.take());
    let Some(mut server) = server else {
        return;
    };
    server
        .running
        .store(false, std::sync::atomic::Ordering::Relaxed);
    if let Ok(map) = server.clients.lock() {
        for c in map.values() {
            remote_send(&c.socket, serde_json::json!({"type":"server:stopped"}));
            if let Ok(mut ws) = c.socket.lock() {
                let _ = ws.close(None);
            }
        }
    }
    if let Ok(map) = server.pending.lock() {
        for c in map.values() {
            remote_send(&c.socket, serde_json::json!({"type":"server:stopped"}));
            if let Ok(mut ws) = c.socket.lock() {
                let _ = ws.close(None);
            }
        }
    }
    let ids: Vec<String> = server
        .clients
        .lock()
        .map(|m| m.keys().cloned().collect())
        .unwrap_or_default();
    for id in ids {
        remote_emit(app, "client:left", serde_json::json!({"clientId":id}));
    }
    let pending_ids: Vec<String> = server
        .pending
        .lock()
        .map(|m| m.keys().cloned().collect())
        .unwrap_or_default();
    for id in pending_ids {
        remote_emit(app, "client:left", serde_json::json!({"clientId":id}));
    }
    if let Some(join) = server.listener.take() {
        let _ = join.join();
    }
    if let Ok(mut m) = server.clients.lock() {
        m.clear();
    }
    if let Ok(mut m) = server.pending.lock() {
        m.clear();
    }
    remote_emit(app, "server:stopped", serde_json::json!({}));
}

#[tauri::command]
fn remote_stop_server(app: AppHandle, state: State<'_, AppState>) {
    remote_stop_server_inner(&app, &state.remote);
}

#[tauri::command]
fn remote_server_status(state: State<'_, AppState>) -> serde_json::Value {
    let Some(server) = state.remote.server.lock().ok().and_then(|s| {
        s.as_ref().map(|s| {
            (
                s.running.load(std::sync::atomic::Ordering::Relaxed),
                s.allow_different_versions,
                s.clients.clone(),
                s.pending.clone(),
            )
        })
    }) else {
        return serde_json::json!({"running":false});
    };
    if !server.0 {
        return serde_json::json!({"running":false});
    }
    let mut clients = Vec::new();
    if let Ok(map) = server.2.lock() {
        for (id, c) in map.iter() {
            clients.push(serde_json::json!({"id":id,"ip":c.ip,"securityCode":c.security_code,"approved":true,"permission":c.permission,"filePerms":c.file_perms}));
        }
    }
    if let Ok(map) = server.3.lock() {
        for (id, c) in map.iter() {
            clients.push(serde_json::json!({"id":id,"ip":c.ip,"securityCode":c.security_code,"approved":false,"pending":true}));
        }
    }
    serde_json::json!({"running":true,"clients":clients,"serverVersion":env!("CARGO_PKG_VERSION"),"allowDifferentVersions":server.1})
}

#[tauri::command]
fn remote_confirm_client(
    app: AppHandle,
    state: State<'_, AppState>,
    client_id: String,
) -> serde_json::Value {
    let Some(server) = state
        .remote
        .server
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| (s.clients.clone(), s.pending.clone())))
    else {
        return serde_json::json!({"success":false,"reason":"未找到待确认的客户端"});
    };
    let Some(p) = server.1.lock().ok().and_then(|mut m| m.remove(&client_id)) else {
        return serde_json::json!({"success":false,"reason":"未找到待确认的客户端"});
    };
    if let Ok(mut map) = server.0.lock() {
        map.insert(
            client_id.clone(),
            ServerClient {
                socket: p.socket.clone(),
                ip: p.ip,
                security_code: p.security_code,
                permission: "confirm".into(),
                file_perms: HashMap::new(),
                editing_files: HashSet::new(),
            },
        );
    }
    remote_send(
        &p.socket,
        serde_json::json!({"type":"auth:approved","permissions":{"level":"confirm","files":{}}}),
    );
    remote_emit(
        &app,
        "client:approved",
        serde_json::json!({"clientId":client_id,"permission":"confirm"}),
    );
    serde_json::json!({"success":true})
}

#[tauri::command]
fn remote_reject_client(
    app: AppHandle,
    state: State<'_, AppState>,
    client_id: String,
) -> serde_json::Value {
    let pending = state.remote.server.lock().ok().and_then(|s| {
        s.as_ref()
            .and_then(|s| s.pending.lock().ok().and_then(|mut m| m.remove(&client_id)))
    });
    if let Some(p) = pending {
        remote_send(
            &p.socket,
            serde_json::json!({"type":"auth:rejected","reason":"管理员拒绝了连接请求","errorKey":"remote.connectionRejectedByAdmin"}),
        );
        remote_emit(
            &app,
            "client:rejected",
            serde_json::json!({"clientId":client_id}),
        );
        serde_json::json!({"success":true})
    } else {
        serde_json::json!({"success":false,"reason":"未找到待确认的客户端"})
    }
}

#[tauri::command]
fn remote_set_client_permission(
    state: State<'_, AppState>,
    client_id: String,
    permission: String,
) -> serde_json::Value {
    let Some(clients) = state
        .remote
        .server
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| s.clients.clone()))
    else {
        return serde_json::json!({"success":false,"reason":"未找到客户端"});
    };
    let Some((socket, files)) = clients.lock().ok().and_then(|mut m| {
        m.get_mut(&client_id).map(|c| {
            c.permission = permission.clone();
            (c.socket.clone(), c.file_perms.clone())
        })
    }) else {
        return serde_json::json!({"success":false,"reason":"未找到客户端"});
    };
    remote_send(
        &socket,
        serde_json::json!({"type":"permission:update","permissions":{"level":permission,"files":files}}),
    );
    serde_json::json!({"success":true})
}

#[tauri::command]
fn remote_set_client_file_permission(
    state: State<'_, AppState>,
    client_id: String,
    file_path: String,
    permission: String,
) -> serde_json::Value {
    let Some(clients) = state
        .remote
        .server
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| s.clients.clone()))
    else {
        return serde_json::json!({"success":false,"reason":"未找到客户端"});
    };
    let Some((socket, level, files)) = clients.lock().ok().and_then(|mut m| {
        m.get_mut(&client_id).map(|c| {
            c.file_perms.insert(file_path, permission);
            (c.socket.clone(), c.permission.clone(), c.file_perms.clone())
        })
    }) else {
        return serde_json::json!({"success":false,"reason":"未找到客户端"});
    };
    remote_send(
        &socket,
        serde_json::json!({"type":"permission:update","permissions":{"level":level,"files":files}}),
    );
    serde_json::json!({"success":true})
}

#[tauri::command]
fn remote_disconnect_client(app: AppHandle, state: State<'_, AppState>, client_id: String) {
    remote_disconnect_client_inner(&app, &state.remote, client_id);
}

#[tauri::command]
fn remote_disconnect_all(app: AppHandle, state: State<'_, AppState>) {
    let ids = state
        .remote
        .server
        .lock()
        .ok()
        .and_then(|s| {
            s.as_ref().map(|s| {
                let mut ids: Vec<String> = s
                    .clients
                    .lock()
                    .map(|m| m.keys().cloned().collect())
                    .unwrap_or_default();
                ids.extend(
                    s.pending
                        .lock()
                        .map(|m| m.keys().cloned().collect::<Vec<_>>())
                        .unwrap_or_default(),
                );
                ids
            })
        })
        .unwrap_or_default();
    for id in ids {
        remote_disconnect_client_inner(&app, &state.remote, id);
    }
}

fn remote_disconnect_client_inner(app: &AppHandle, remote: &RemoteRuntime, client_id: String) {
    let pair = remote
        .server
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| (s.clients.clone(), s.pending.clone())));
    if let Some((clients, pending)) = pair {
        let c = clients.lock().ok().and_then(|mut m| m.remove(&client_id));
        let p = pending.lock().ok().and_then(|mut m| m.remove(&client_id));
        if let Some(v) = c {
            remote_send(
                &v.socket,
                serde_json::json!({"type":"disconnected","reason":"管理员断开了连接","errorKey":"remote.disconnectedByAdmin"}),
            );
            if let Ok(mut ws) = v.socket.lock() {
                let _ = ws.close(None);
            }
        }
        if let Some(v) = p {
            remote_send(
                &v.socket,
                serde_json::json!({"type":"disconnected","reason":"管理员断开了连接"}),
            );
            if let Ok(mut ws) = v.socket.lock() {
                let _ = ws.close(None);
            }
        }
    }
    remote_emit(
        app,
        "client:left",
        serde_json::json!({"clientId":client_id}),
    );
}

#[tauri::command]
fn remote_apply_approved_write(
    app: AppHandle,
    state: State<'_, AppState>,
    client_id: String,
    file_path: String,
    content: String,
) {
    let root = state
        .remote
        .server
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| s.root.clone()))
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());
    let Some(path) = remote_resolve(&root, &file_path) else {
        remote_emit(
            &app,
            "server:error",
            serde_json::json!({"message":"批准写入路径不允许"}),
        );
        return;
    };
    match fs::write(&path, content) {
        Ok(()) => {
            let socket = state.remote.server.lock().ok().and_then(|s| {
                s.as_ref().and_then(|s| {
                    s.clients
                        .lock()
                        .ok()
                        .and_then(|m| m.get(&client_id).map(|c| c.socket.clone()))
                })
            });
            if let Some(socket) = socket {
                remote_send(
                    &socket,
                    serde_json::json!({"type":"file:write:result","path":file_path,"success":true}),
                );
            }
            remote_emit(
                &app,
                "file:change:applied",
                serde_json::json!({"clientId":client_id,"path":file_path}),
            );
        }
        Err(e) => remote_emit(
            &app,
            "server:error",
            serde_json::json!({"message":format!("批准写入失败: {}",e)}),
        ),
    }
}

#[tauri::command]
fn remote_notify_write_rejected(state: State<'_, AppState>, client_id: String, file_path: String) {
    if let Some(socket) = state.remote.server.lock().ok().and_then(|s| {
        s.as_ref().and_then(|s| {
            s.clients
                .lock()
                .ok()
                .and_then(|m| m.get(&client_id).map(|c| c.socket.clone()))
        })
    }) {
        remote_send(
            &socket,
            serde_json::json!({"type":"file:write:result","path":file_path,"success":false,"error":"更改被管理员拒绝","errorKey":"remote.changeRejectedByAdmin"}),
        );
    }
}

#[tauri::command]
fn remote_apply_approved_delete(
    app: AppHandle,
    state: State<'_, AppState>,
    client_id: String,
    file_path: String,
) {
    let root = state
        .remote
        .server
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| s.root.clone()))
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default());
    let Some(path) = remote_resolve(&root, &file_path) else {
        remote_emit(
            &app,
            "server:error",
            serde_json::json!({"message":"批准删除路径不允许"}),
        );
        return;
    };
    match trash::delete(path) {
        Ok(()) => {
            let socket = state.remote.server.lock().ok().and_then(|s| {
                s.as_ref().and_then(|s| {
                    s.clients
                        .lock()
                        .ok()
                        .and_then(|m| m.get(&client_id).map(|c| c.socket.clone()))
                })
            });
            if let Some(socket) = socket {
                remote_send(
                    &socket,
                    serde_json::json!({"type":"file:delete:result","path":file_path,"success":true}),
                );
            }
            remote_emit(
                &app,
                "file:delete:applied",
                serde_json::json!({"clientId":client_id,"path":file_path}),
            );
        }
        Err(e) => remote_emit(
            &app,
            "server:error",
            serde_json::json!({"message":format!("批准删除失败: {}",e)}),
        ),
    }
}

#[tauri::command]
fn remote_notify_delete_rejected(state: State<'_, AppState>, client_id: String, file_path: String) {
    if let Some(socket) = state.remote.server.lock().ok().and_then(|s| {
        s.as_ref().and_then(|s| {
            s.clients
                .lock()
                .ok()
                .and_then(|m| m.get(&client_id).map(|c| c.socket.clone()))
        })
    }) {
        remote_send(
            &socket,
            serde_json::json!({"type":"file:delete:result","path":file_path,"success":false,"error":"管理员拒绝了删除请求","errorKey":"remote.deleteRejectedByAdmin"}),
        );
    }
}

fn remote_client_message(
    app: &AppHandle,
    remote: &RemoteRuntime,
    socket: &Socket,
    msg: serde_json::Value,
    auth: &Mutex<Option<std::sync::mpsc::Sender<serde_json::Value>>>,
) {
    let kind = msg.get("type").and_then(|v| v.as_str()).unwrap_or("");
    let data = match kind {
        "auth:challenge" => Some((
            "client:auth:challenge",
            serde_json::json!({"securityCode":msg.get("securityCode")}),
        )),
        "auth:approved" => Some((
            "client:auth:approved",
            serde_json::json!({"permissions":msg.get("permissions")}),
        )),
        "auth:rejected" => Some((
            "client:error",
            serde_json::json!({"message":msg.get("reason"),"errorKey":msg.get("errorKey")}),
        )),
        "permission:update" => Some((
            "client:permission:updated",
            serde_json::json!({"permissions":msg.get("permissions")}),
        )),
        "file:read:result" => Some((
            "client:file:read",
            serde_json::json!({"path":msg.get("path"),"success":msg.get("success"),"content":msg.get("content"),"error":msg.get("error"),"errorKey":msg.get("errorKey"),"errorKeyParams":msg.get("errorKeyParams")}),
        )),
        "file:write:result" => Some((
            "client:file:write:result",
            serde_json::json!({"path":msg.get("path"),"success":msg.get("success"),"error":msg.get("error"),"errorKey":msg.get("errorKey"),"errorKeyParams":msg.get("errorKeyParams")}),
        )),
        "file:write:pending" => Some((
            "client:file:write:pending",
            serde_json::json!({"path":msg.get("path")}),
        )),
        "file:list:result" => Some((
            "client:file:list",
            serde_json::json!({"path":msg.get("path"),"success":msg.get("success"),"files":msg.get("files"),"error":msg.get("error"),"errorKey":msg.get("errorKey"),"errorKeyParams":msg.get("errorKeyParams")}),
        )),
        "file:delete:result" => Some((
            "client:file:delete:result",
            serde_json::json!({"path":msg.get("path"),"success":msg.get("success"),"error":msg.get("error"),"errorKey":msg.get("errorKey"),"errorKeyParams":msg.get("errorKeyParams")}),
        )),
        "file:delete:pending" => Some((
            "client:file:delete:pending",
            serde_json::json!({"path":msg.get("path")}),
        )),
        "file:editing:started" => Some((
            "client:file:editing:started",
            serde_json::json!({"path":msg.get("path"),"clientId":msg.get("clientId")}),
        )),
        "file:editing:ended" => Some((
            "client:file:editing:ended",
            serde_json::json!({"path":msg.get("path"),"clientId":msg.get("clientId")}),
        )),
        "file:editing:list:result" => Some((
            "client:file:editing:list:result",
            serde_json::json!({"editing":msg.get("editing")}),
        )),
        "server:stopped" => Some(("client:server:stopped", serde_json::json!({}))),
        "disconnected" => Some((
            "client:disconnected",
            serde_json::json!({"reason":msg.get("reason"),"errorKey":msg.get("errorKey")}),
        )),
        "pong" => Some(("client:pong", serde_json::json!({}))),
        "error" => Some((
            "client:error",
            serde_json::json!({"message":msg.get("message"),"errorKey":msg.get("errorKey"),"errorKeyParams":msg.get("errorKeyParams")}),
        )),
        _ => None,
    };
    if let Some((event, payload)) = data {
        if kind.starts_with("auth:") {
            if let Ok(mut tx) = auth.lock() {
                if let Some(sender) = tx.take() {
                    let _ = sender.send(serde_json::json!({"type":kind,"payload":payload}));
                }
            }
        }
        remote_emit(app, event, payload);
    }
    if kind == "auth:rejected" || kind == "disconnected" {
        if let Ok(mut c) = remote.client.lock() {
            if c.as_ref().is_some_and(|c| Arc::ptr_eq(&c.socket, socket)) {
                *c = None;
            }
        }
    }
}

#[tauri::command]
fn remote_connect_to_server(
    app: AppHandle,
    state: State<'_, AppState>,
    host: String,
    port: u16,
    password: String,
    version: Option<String>,
) -> serde_json::Value {
    if host.is_empty() || port == 0 {
        return serde_json::json!({"success":false,"error":"Invalid server address"});
    }
    remote_disconnect_from_server_inner(&app, &state.remote);
    let address = if host.contains(':') && !host.starts_with('[') {
        format!("ws://[{}]:{}", host, port)
    } else {
        format!("ws://{}:{}", host, port)
    };
    let addresses = match (host.trim_matches(['[', ']']), port).to_socket_addrs() {
        Ok(v) => v.collect::<Vec<_>>(),
        Err(e) => return serde_json::json!({"success":false,"error":e.to_string()}),
    };
    let mut stream = None;
    let mut connect_error = String::from("Unable to connect to server");
    for address in addresses {
        match TcpStream::connect_timeout(&address, std::time::Duration::from_secs(10)) {
            Ok(value) => {
                stream = Some(value);
                break;
            }
            Err(e) => connect_error = e.to_string(),
        }
    }
    let Some(stream) = stream else {
        return serde_json::json!({"success":false,"error":connect_error});
    };
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(10)));
    let _ = stream.set_write_timeout(Some(std::time::Duration::from_secs(5)));
    let (ws, _) = match client(address.as_str(), stream) {
        Ok(v) => v,
        Err(e) => return serde_json::json!({"success":false,"error":e.to_string()}),
    };
    let _ = ws
        .get_ref()
        .set_read_timeout(Some(std::time::Duration::from_millis(150)));
    let socket = Arc::new(Mutex::new(ws));
    if let Ok(mut c) = state.remote.client.lock() {
        *c = Some(RemoteClient {
            socket: socket.clone(),
            host: host.clone(),
            port,
        });
    }
    let mut auth = serde_json::json!({"type":"auth:request","password":password});
    if let Some(v) = version {
        auth["version"] = serde_json::json!(v);
    }
    remote_send(&socket, auth);
    remote_emit(
        &app,
        "client:connecting",
        serde_json::json!({"host":host,"port":port}),
    );
    let (tx, rx) = std::sync::mpsc::channel();
    let auth_tx = Mutex::new(Some(tx));
    let app_thread = app.clone();
    let remote_thread = state.remote.clone();
    let sock = socket.clone();
    thread::spawn(move || {
        loop {
            match remote_recv(&sock) {
                Some(m) if m.get("type").and_then(|v| v.as_str()) == Some("__noop") => continue,
                Some(m) => {
                    remote_client_message(&app_thread, &remote_thread, &sock, m, &auth_tx);
                }
                None => break,
            }
        }
        remote_emit(&app_thread, "client:disconnected", serde_json::json!({}));
        if let Ok(mut c) = remote_thread.client.lock() {
            if c.as_ref().is_some_and(|c| Arc::ptr_eq(&c.socket, &sock)) {
                *c = None;
            }
        }
    });
    match rx.recv_timeout(std::time::Duration::from_secs(10)) {
        Ok(value) => {
            let kind = value.get("type").and_then(|v| v.as_str()).unwrap_or("");
            if kind == "auth:rejected" {
                remote_disconnect_from_server_inner(&app, &state.remote);
                serde_json::json!({"success":false,"error":value["payload"]["message"]})
            } else if kind == "auth:challenge" {
                serde_json::json!({"success":true,"stage":"challenge","securityCode":value["payload"]["securityCode"]})
            } else {
                serde_json::json!({"success":true,"stage":"approved","permissions":value["payload"]["permissions"]})
            }
        }
        Err(_) => {
            remote_disconnect_from_server_inner(&app, &state.remote);
            serde_json::json!({"success":false,"error":"认证超时或连接已断开"})
        }
    }
}

fn remote_disconnect_from_server_inner(app: &AppHandle, remote: &RemoteRuntime) {
    let client = remote.client.lock().ok().and_then(|mut c| c.take());
    if let Some(c) = client {
        remote_send(&c.socket, serde_json::json!({"type":"disconnect"}));
        if let Ok(mut ws) = c.socket.lock() {
            let _ = ws.close(None);
        }
        remote_emit(app, "client:disconnected", serde_json::json!({}));
    }
}

#[tauri::command]
fn remote_disconnect_from_server(app: AppHandle, state: State<'_, AppState>) {
    remote_disconnect_from_server_inner(&app, &state.remote);
}
#[tauri::command]
fn remote_client_status(state: State<'_, AppState>) -> serde_json::Value {
    state.remote.client.lock().ok().and_then(|c|c.as_ref().map(|c|serde_json::json!({"connected":true,"state":"open","serverInfo":{"host":c.host,"port":c.port}}))).unwrap_or_else(||serde_json::json!({"connected":false}))
}
fn remote_client_send(state: &AppState, kind: &str, path: Option<String>, content: Option<String>) {
    if let Some(socket) = state
        .remote
        .client
        .lock()
        .ok()
        .and_then(|c| c.as_ref().map(|c| c.socket.clone()))
    {
        let mut value = serde_json::json!({"type":kind});
        if let Some(path) = path {
            value["path"] = serde_json::json!(path);
        }
        if let Some(content) = content {
            value["content"] = serde_json::json!(content);
        }
        remote_send(&socket, value);
    }
}
#[tauri::command]
fn remote_request_file_read(state: State<'_, AppState>, file_path: String) {
    remote_client_send(&state, "file:read", Some(file_path), None);
}
#[tauri::command]
fn remote_request_file_write(state: State<'_, AppState>, file_path: String, content: String) {
    remote_client_send(&state, "file:write", Some(file_path), Some(content));
}
#[tauri::command]
fn remote_request_file_list(state: State<'_, AppState>, dir_path: String) {
    remote_client_send(&state, "file:list", Some(dir_path), None);
}
#[tauri::command]
fn remote_request_file_delete(state: State<'_, AppState>, file_path: String) {
    remote_client_send(&state, "file:delete", Some(file_path), None);
}
#[tauri::command]
fn remote_notify_editing_start(state: State<'_, AppState>, file_path: String) {
    remote_client_send(&state, "file:editing:start", Some(file_path), None);
}
#[tauri::command]
fn remote_notify_editing_end(state: State<'_, AppState>, file_path: String) {
    remote_client_send(&state, "file:editing:end", Some(file_path), None);
}
#[tauri::command]
fn remote_request_editing_list(state: State<'_, AppState>) {
    remote_client_send(&state, "file:editing:list", None, None);
}

#[tauri::command]
fn set_preview_payload(state: State<'_, AppState>, payload: Option<serde_json::Value>) -> bool {
    if let Ok(mut stored) = state.preview_payload.lock() {
        *stored = payload;
        true
    } else {
        false
    }
}

#[tauri::command]
fn get_preview_payload(state: State<'_, AppState>) -> Option<serde_json::Value> {
    state.preview_payload.lock().ok().and_then(|v| v.clone())
}

#[tauri::command]
fn update_preview_payload(
    app: AppHandle,
    state: State<'_, AppState>,
    payload: Option<serde_json::Value>,
) -> bool {
    if let Ok(mut stored) = state.preview_payload.lock() {
        *stored = payload.clone();
        let _ = app.emit("preview:update", payload);
        true
    } else {
        false
    }
}

#[tauri::command]
fn set_checks_payload(state: State<'_, AppState>, payload: Option<serde_json::Value>) -> bool {
    if let Ok(mut stored) = state.checks_payload.lock() {
        *stored = payload;
        true
    } else {
        false
    }
}

#[tauri::command]
fn get_checks_payload(state: State<'_, AppState>) -> Option<serde_json::Value> {
    state.checks_payload.lock().ok().and_then(|v| v.clone())
}

#[tauri::command]
fn request_checks_rescan(app: AppHandle) {
    let _ = app.emit_to("main", "checks:rescan", ());
}

#[tauri::command]
fn checks_goto_issue(app: AppHandle, issue: serde_json::Value) {
    let _ = app.emit_to("main", "checks:goto", issue);
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
}

#[tauri::command]
fn preview_edit_lore(app: AppHandle, request: serde_json::Value) {
    let _ = app.emit_to(
        "main",
        "preview:fromWindow",
        serde_json::json!({ "action": "editLore", "request": request }),
    );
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
    let source_is_dir = fs::metadata(&src_path).map(|m| m.is_dir()).unwrap_or(false);
    if source_is_dir {
        let Ok(source_real) = fs::canonicalize(&src_path) else {
            return err("无法解析源目录");
        };
        // Copy destinations normally do not exist yet, so canonicalizing the full
        // destination silently skipped the old guard. Resolve its existing parent
        // and append the new name before checking for a source/descendant copy.
        let destination_real = if dest_path.exists() {
            fs::canonicalize(&dest_path)
        } else if let (Some(parent), Some(name)) = (dest_path.parent(), dest_path.file_name()) {
            fs::canonicalize(parent).map(|parent| parent.join(name))
        } else {
            return err("无效目标路径");
        };
        let Ok(destination_real) = destination_real else {
            return err("无法解析目标目录");
        };
        if destination_real == source_real || destination_real.starts_with(&source_real) {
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
    let path = if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
    } else {
        app.path()
            .resource_dir()
            .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default())
    };
    path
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

fn walk_yaml_files(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 12 {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(v) => v,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path
            .file_name()
            .is_some_and(|n| n.to_string_lossy().starts_with('.'))
        {
            continue;
        }
        if path.is_dir() {
            walk_yaml_files(&path, depth + 1, out);
        } else if path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("yml") || e.eq_ignore_ascii_case("yaml"))
        {
            out.push(path);
        }
    }
}

fn yaml_to_json(value: serde_yaml::Value) -> serde_json::Value {
    serde_json::to_value(value).unwrap_or(serde_json::Value::Null)
}

fn lore_pack_namespace(root: &Path) -> String {
    if let Ok(text) = fs::read_to_string(root.join("pack.yml")) {
        for line in text.lines().take(64) {
            if let Some(value) = line.trim().strip_prefix("namespace:") {
                let value = value.trim().trim_matches(['"', '\'']);
                if !value.is_empty() {
                    return value.to_string();
                }
            }
        }
    }
    root.file_name()
        .map(|v| v.to_string_lossy().into_owned())
        .unwrap_or_else(|| "minecraft".into())
}

#[tauri::command]
fn lore_images(file: String, lang: Option<String>) -> serde_json::Value {
    let project = resolve_project_root(file);
    if !project
        .get("found")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        return serde_json::json!({ "success": false, "error": "Cannot locate the CraftEngine project" });
    }
    let pack_root = project
        .get("packRoot")
        .and_then(|v| v.as_str())
        .map(PathBuf::from);
    let plugin_root = project
        .get("pluginRoot")
        .and_then(|v| v.as_str())
        .map(PathBuf::from);
    let current_lang = lang.unwrap_or_else(|| "en_us".into());
    let mut roots = Vec::new();
    if let Some(pack) = pack_root.clone() {
        let parent = pack.parent().unwrap_or(Path::new("."));
        if let Ok(entries) = fs::read_dir(parent) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir()
                    && (path.join("configuration").is_dir() || path.join("configurations").is_dir())
                {
                    roots.push(path);
                }
            }
        }
        if let Some(plugin) = plugin_root.clone() {
            let resources = plugin.join("resources");
            if let Ok(entries) = fs::read_dir(resources) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_dir()
                        && (path.join("configuration").is_dir()
                            || path.join("configurations").is_dir())
                        && !roots.iter().any(|r| r == &path)
                    {
                        roots.push(path);
                    }
                }
            }
        }
    } else if let Some(plugin) = plugin_root.clone() {
        for parent in [plugin.clone(), plugin.join("resources")] {
            if let Ok(entries) = fs::read_dir(parent) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_dir()
                        && (path.join("configuration").is_dir()
                            || path.join("configurations").is_dir())
                        && !roots.iter().any(|r| r == &path)
                    {
                        roots.push(path);
                    }
                }
            }
        }
    }
    if let Some(pack) = pack_root.clone() {
        roots.retain(|root| root != &pack);
        roots.push(pack);
    }
    if roots.is_empty() {
        if let Some(pack) = pack_root.clone() {
            roots.push(pack);
        }
    }
    let mut language_rank: std::collections::HashMap<String, i32> =
        std::collections::HashMap::new();
    let mut images = serde_json::Map::new();
    let mut globals = serde_json::Map::new();
    let mut langs = serde_json::Map::new();
    for root in roots {
        for config_dir in ["configuration", "configurations"] {
            let mut files = Vec::new();
            walk_yaml_files(&root.join(config_dir), 0, &mut files);
            for path in files {
                let Ok(text) = fs::read_to_string(&path) else {
                    continue;
                };
                let Ok(doc) = serde_yaml::from_str::<serde_yaml::Value>(&text) else {
                    continue;
                };
                let Some(map) = doc.as_mapping() else {
                    continue;
                };
                let namespace = lore_pack_namespace(&root);
                for (key, section) in map {
                    let Some(key) = key.as_str() else { continue };
                    let base = key.split(['#', '@']).next().unwrap_or(key);
                    let Some(section) = section.as_mapping() else {
                        continue;
                    };
                    if base.eq_ignore_ascii_case("images") || base.eq_ignore_ascii_case("image") {
                        for (id, _definition) in section {
                            let Some(id) = id.as_str() else { continue };
                            let full_id = if id.contains(':') {
                                id.to_string()
                            } else {
                                format!("{}:{}", namespace, id)
                            };
                            let mut value = section
                                .get(&serde_yaml::Value::String(id.to_string()))
                                .map(|one| yaml_to_json(one.clone()))
                                .unwrap_or_else(|| serde_json::json!({}));
                            if let Some(obj) = value.as_object_mut() {
                                obj.insert(
                                    "_configPath".into(),
                                    serde_json::json!(path.to_string_lossy()),
                                );
                                obj.insert("_packNamespace".into(), serde_json::json!(namespace));
                                obj.insert(
                                    "_packRoot".into(),
                                    serde_json::json!(root.to_string_lossy()),
                                );
                            }
                            images.insert(full_id, value);
                        }
                    } else if base.eq_ignore_ascii_case("global_variables")
                        || base.eq_ignore_ascii_case("global_variable")
                    {
                        for (id, value) in section {
                            if let Some(id) = id.as_str() {
                                match value {
                                    serde_yaml::Value::String(v) => {
                                        globals.insert(id.into(), serde_json::json!(v));
                                    }
                                    serde_yaml::Value::Bool(v) => {
                                        globals.insert(id.into(), serde_json::json!(v.to_string()));
                                    }
                                    serde_yaml::Value::Number(v) => {
                                        globals.insert(id.into(), serde_json::json!(v.to_string()));
                                    }
                                    _ => {}
                                }
                            }
                        }
                    } else if [
                        "translations",
                        "languages",
                        "langs",
                        "i18n",
                        "l10n",
                        "localization",
                        "internationalization",
                    ]
                    .iter()
                    .any(|n| base.eq_ignore_ascii_case(n))
                    {
                        for (id, value) in section {
                            if let Some(localized) = value.as_mapping() {
                                for (lang_key, message) in localized {
                                    if let (Some(lang_key), Some(message)) =
                                        (lang_key.as_str(), message.as_str())
                                    {
                                        let id = id.as_str().unwrap_or("");
                                        let rank = if lang_key == current_lang {
                                            2
                                        } else if lang_key == "en_us" {
                                            1
                                        } else {
                                            0
                                        };
                                        if language_rank.get(id).copied().unwrap_or(-1) <= rank {
                                            langs.insert(id.into(), serde_json::json!(message));
                                            language_rank.insert(id.into(), rank);
                                        }
                                    }
                                }
                            } else if let (Some(id), Some(message)) = (id.as_str(), value.as_str())
                            {
                                let rank = 2;
                                if language_rank.get(id).copied().unwrap_or(-1) <= rank {
                                    langs.insert(id.into(), serde_json::json!(message));
                                    language_rank.insert(id.into(), rank);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    serde_json::json!({ "success": true, "pack": project, "images": images, "globals": globals, "langs": langs })
}

#[allow(dead_code)]
fn save_lore_variants_legacy(
    state: State<'_, AppState>,
    payload: serde_json::Value,
) -> FsResult<serde_json::Value> {
    let requests = match payload.get("requests").and_then(|v| v.as_array()) {
        Some(v) if v.len() <= 256 => v,
        _ => return err("Invalid lore resource request"),
    };
    let mut created = Vec::new();
    let mut results = Vec::new();
    for request in requests {
        let Some(path) = request.get("path").and_then(|v| v.as_str()) else {
            return err("Invalid save path");
        };
        let Some(id) = request.get("id").and_then(|v| v.as_str()) else {
            return err("Invalid image id");
        };
        let definition = request
            .get("definition")
            .cloned()
            .unwrap_or(serde_json::json!({}));
        if !Path::new(path).is_absolute()
            || !path.to_ascii_lowercase().ends_with(".yml")
                && !path.to_ascii_lowercase().ends_with(".yaml")
        {
            return err("Use an absolute YAML save path");
        }
        let mut images = serde_yaml::Mapping::new();
        images.insert(
            serde_yaml::Value::String(id.into()),
            serde_yaml::to_value(&definition).unwrap_or(serde_yaml::Value::Null),
        );
        let mut doc = serde_yaml::Mapping::new();
        doc.insert(
            serde_yaml::Value::String("images".into()),
            serde_yaml::Value::Mapping(images),
        );
        let content = serde_yaml::to_string(&serde_yaml::Value::Mapping(doc)).unwrap_or_default();
        if Path::new(path).exists() {
            if fs::read_to_string(path).ok().as_deref() != Some(&content) {
                return err("File already exists; choose another save path");
            }
        } else {
            if let Err(e) = fs::create_dir_all(Path::new(path).parent().unwrap_or(Path::new("."))) {
                return err(e.to_string());
            }
            if let Err(e) = fs::write(path, &content) {
                return err(e.to_string());
            }
            created.push(PathBuf::from(path));
        }
        results.push(serde_json::json!({
            "key": request.get("key").cloned().unwrap_or(serde_json::Value::Null),
            "id": id,
            "row": request.get("row").cloned().unwrap_or(serde_json::json!(0)),
            "col": request.get("col").cloned().unwrap_or(serde_json::json!(0)),
            "path": path,
            "definition": definition
        }));
    }
    let id = state
        .next_lore_save
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        + 1;
    if let Ok(mut saves) = state.lore_saves.lock() {
        saves.insert(id, created);
    }
    ok(serde_json::json!({ "results": results, "saveId": id }))
}

fn valid_lore_id(id: &str) -> bool {
    let Some((namespace, path)) = id.split_once(':') else {
        return false;
    };
    !namespace.is_empty()
        && !path.is_empty()
        && namespace
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_.-".contains(&b))
        && path
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_./-".contains(&b))
        && !path
            .split('/')
            .any(|part| part.is_empty() || part == "." || part == "..")
}

fn lore_path_key(path: &Path) -> String {
    let value = path.to_string_lossy().replace('\\', "/");
    if cfg!(windows) {
        value.to_lowercase()
    } else {
        value
    }
}

fn rollback_lore_files(files: &[(PathBuf, String)]) {
    for (path, content) in files {
        if fs::read_to_string(path).ok().as_deref() == Some(content.as_str()) {
            let _ = fs::remove_file(path);
        }
    }
}

fn remove_created_lore_files(files: &[(PathBuf, String)]) {
    for (path, _) in files {
        let _ = fs::remove_file(path);
    }
}

#[tauri::command]
fn save_lore_variants(
    state: State<'_, AppState>,
    payload: serde_json::Value,
) -> FsResult<serde_json::Value> {
    let Some(source_file) = payload.get("file").and_then(|v| v.as_str()) else {
        return err("Invalid lore resource request");
    };
    let Some(requests) = payload
        .get("requests")
        .and_then(|v| v.as_array())
        .filter(|v| v.len() <= 256)
    else {
        return err("Invalid lore resource request");
    };
    let project = resolve_project_root(source_file.to_string());
    let Some(source_pack) = project
        .get("packRoot")
        .and_then(|v| v.as_str())
        .map(PathBuf::from)
    else {
        return err("Cannot locate the CraftEngine resource pack");
    };
    let Some(source_parent) = source_pack.parent().and_then(|p| fs::canonicalize(p).ok()) else {
        return err("Cannot resolve the resource pack directory");
    };
    let catalog = lore_images(source_file.to_string(), None);
    let Some(existing_images) = catalog.get("images").and_then(|v| v.as_object()) else {
        return err("Could not load existing Lore images");
    };
    let mut plans: HashMap<String, (PathBuf, String)> = HashMap::new();
    let mut ids: HashMap<String, String> = HashMap::new();
    let mut results = Vec::with_capacity(requests.len());
    for request in requests {
        let Some(key) = request
            .get("key")
            .and_then(|v| v.as_str())
            .filter(|v| !v.is_empty())
        else {
            return err("Invalid glyph key");
        };
        let Some(id) = request
            .get("id")
            .and_then(|v| v.as_str())
            .filter(|v| valid_lore_id(v))
        else {
            return err("Invalid image id");
        };
        let Some(image_id) = request
            .get("imageId")
            .and_then(|v| v.as_str())
            .filter(|v| !v.is_empty())
        else {
            return err("Invalid source image id");
        };
        let source_matches = existing_images
            .keys()
            .filter(|candidate| {
                if image_id.contains(':') {
                    candidate.as_str() == image_id
                } else {
                    candidate
                        .split_once(':')
                        .map(|(_, name)| name == image_id)
                        .unwrap_or(false)
                }
            })
            .count();
        if source_matches != 1 {
            return err(format!(
                "Source image is missing or ambiguous: {}",
                image_id
            ));
        }
        let Some(dy) = request.get("dy").and_then(|v| v.as_i64()) else {
            return err("Invalid glyph offset");
        };
        if dy == 0 || dy.unsigned_abs() > 4096 {
            return err("Invalid glyph offset");
        }
        let Some(raw_path) = request.get("path").and_then(|v| v.as_str()) else {
            return err("Invalid save path");
        };
        let definition = request
            .get("definition")
            .cloned()
            .unwrap_or_else(|| serde_json::json!({}));
        if !definition.is_object() || raw_path.len() >= 4096 || raw_path.contains('\0') {
            return err("Invalid Lore variant definition or save path");
        }
        let raw = Path::new(raw_path);
        if !raw.is_absolute()
            || !(raw_path.to_ascii_lowercase().ends_with(".yml")
                || raw_path.to_ascii_lowercase().ends_with(".yaml"))
        {
            return err("Use an absolute YAML save path");
        }
        let mut target = PathBuf::new();
        for component in raw.components() {
            match component {
                std::path::Component::ParentDir => {
                    return err("Save path cannot contain parent traversal")
                }
                std::path::Component::CurDir => {}
                item => target.push(item.as_os_str()),
            }
        }
        let mut ancestor = target.parent().unwrap_or(Path::new(".")).to_path_buf();
        while !ancestor.exists() {
            let Some(parent) = ancestor.parent() else {
                return err("Invalid save path");
            };
            if parent == ancestor {
                return err("Invalid save path");
            }
            ancestor = parent.to_path_buf();
        }
        let destination = resolve_project_root(
            ancestor
                .join("__lore_destination__.yml")
                .to_string_lossy()
                .into_owned(),
        );
        let Some(destination_pack) = destination
            .get("packRoot")
            .and_then(|v| v.as_str())
            .map(PathBuf::from)
        else {
            return err(
                "Save image files inside this project's resource pack configuration/ directory",
            );
        };
        let Some(destination_pack_real) = fs::canonicalize(&destination_pack).ok() else {
            return err("Invalid destination resource pack");
        };
        let Some(destination_parent) = destination_pack_real.parent() else {
            return err("Invalid destination resource pack");
        };
        if destination_parent != source_parent {
            return err(
                "Save image files inside this project's resource pack configuration/ directory",
            );
        }
        let Some(relative) = target.strip_prefix(&destination_pack_real).ok() else {
            return err("Save path must stay inside the resource pack");
        };
        let mut parts = relative.components();
        if !matches!(parts.next(), Some(std::path::Component::Normal(v)) if v == "configuration" || v == "configurations")
            || parts.next().is_none()
        {
            return err(
                "Save image files inside this project's resource pack configuration/ directory",
            );
        }
        let Some(existing_ancestor) = fs::canonicalize(&ancestor).ok() else {
            return err("Invalid save path");
        };
        if !existing_ancestor.starts_with(&destination_pack_real) {
            return err("Save path escapes the resource pack");
        }
        let path_key = lore_path_key(&target);
        if ids.get(id).is_some_and(|previous| previous != &path_key) {
            return err("The same ascent variant must use one save path");
        }
        ids.insert(id.to_string(), path_key.clone());
        let mut reused_existing_image = false;
        if let Some(existing) = existing_images.get(id) {
            let mut old_definition = existing.clone();
            if let Some(obj) = old_definition.as_object_mut() {
                obj.remove("_configPath");
                obj.remove("_packNamespace");
                obj.remove("_packRoot");
            }
            let origin = existing
                .get("_configPath")
                .and_then(|v| v.as_str())
                .and_then(|p| fs::canonicalize(p).ok());
            if old_definition != definition || origin.as_deref() != Some(target.as_path()) {
                return err(format!("Image id already exists: {}", id));
            }
            reused_existing_image = true;
        }
        let mut image_map = serde_yaml::Mapping::new();
        image_map.insert(
            serde_yaml::Value::String(id.into()),
            serde_yaml::to_value(&definition).unwrap_or(serde_yaml::Value::Null),
        );
        let mut document = serde_yaml::Mapping::new();
        document.insert(
            serde_yaml::Value::String("images".into()),
            serde_yaml::Value::Mapping(image_map),
        );
        let content =
            serde_yaml::to_string(&serde_yaml::Value::Mapping(document)).unwrap_or_default();
        if !reused_existing_image {
            if let Some((_, previous)) = plans.get(&path_key) {
                if previous != &content {
                    return err(format!(
                        "Different glyphs use the same save path: {}",
                        raw_path
                    ));
                }
            } else {
                plans.insert(path_key, (target.clone(), content));
            }
        }
        results.push(serde_json::json!({
            "key": key, "id": id,
            "row": request.get("row").cloned().unwrap_or(serde_json::json!(0)),
            "col": request.get("col").cloned().unwrap_or(serde_json::json!(0)),
            "path": target.to_string_lossy(), "definition": definition
        }));
    }
    for (path, content) in plans.values() {
        if path.exists() {
            let Some(real) = fs::canonicalize(path).ok() else {
                return err("Invalid existing Lore path");
            };
            if !real.starts_with(&source_parent)
                || fs::read_to_string(path).ok().as_deref() != Some(content.as_str())
            {
                return err(format!(
                    "File already exists; choose another save path: {}",
                    path.display()
                ));
            }
        }
    }
    let mut created = Vec::new();
    for (path, content) in plans.values() {
        if path.exists() {
            continue;
        }
        if let Err(e) = fs::create_dir_all(path.parent().unwrap_or(Path::new("."))) {
            remove_created_lore_files(&created);
            return err(e.to_string());
        }
        let mut file = match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(path)
        {
            Ok(v) => v,
            Err(e) => {
                remove_created_lore_files(&created);
                return err(e.to_string());
            }
        };
        created.push((path.clone(), content.clone()));
        if let Err(e) = std::io::Write::write_all(&mut file, content.as_bytes()) {
            remove_created_lore_files(&created);
            return err(e.to_string());
        }
    }
    let id = state
        .next_lore_save
        .fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        + 1;
    let paths = created.iter().map(|(path, _)| path.clone()).collect();
    let contents = created.into_iter().collect();
    if let Ok(mut saves) = state.lore_saves.lock() {
        saves.insert(id, paths);
    }
    if let Ok(mut saves) = state.lore_save_contents.lock() {
        saves.insert(id, contents);
    }
    ok(serde_json::json!({ "results": results, "saveId": id }))
}

#[tauri::command]
fn finish_lore_save(
    state: State<'_, AppState>,
    id: u64,
    applied: bool,
) -> FsResult<serde_json::Value> {
    let _paths = state
        .lore_saves
        .lock()
        .ok()
        .and_then(|mut saves| saves.remove(&id))
        .unwrap_or_default();
    if !applied {
        let contents = state
            .lore_save_contents
            .lock()
            .ok()
            .and_then(|mut saves| saves.remove(&id))
            .unwrap_or_default();
        let items: Vec<_> = contents.into_iter().collect();
        rollback_lore_files(&items);
    } else if let Ok(mut saves) = state.lore_save_contents.lock() {
        saves.remove(&id);
    }
    done()
}

#[tauri::command]
async fn ai_chat(
    window: Window,
    endpoint: String,
    model: String,
    api_key: String,
    messages: Vec<serde_json::Value>,
    max_tokens: Option<u32>,
    temperature: Option<f64>,
    system_prompt: Option<String>,
) -> serde_json::Value {
    let mut body = serde_json::json!({
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens.unwrap_or(4096),
        "temperature": temperature.unwrap_or(0.7),
        "stream": true
    });
    if let Some(prompt) = system_prompt {
        if !prompt.is_empty() {
            if let Some(items) = body["messages"].as_array_mut() {
                items.insert(
                    0,
                    serde_json::json!({ "role": "system", "content": prompt }),
                );
            }
        }
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build();
    let request = match client {
        Ok(client) => {
            client
                .post(&endpoint)
                .bearer_auth(api_key)
                .json(&body)
                .send()
                .await
        }
        Err(error) => return ai_error(&window, error.to_string()),
    };
    let response = match request {
        Ok(response) => response,
        Err(error) => return ai_error(&window, error.to_string()),
    };
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        let error = serde_json::json!({
            "key": "ai.apiError",
            "params": { "status": status.as_u16(), "body": text },
            "fallback": format!("API 错误 {}: {}", status.as_u16(), text)
        });
        let _ = window.emit("ai:error", error.clone());
        return serde_json::json!({ "success": false, "error": error });
    }
    let mut stream = response.bytes_stream();
    // Keep incomplete UTF-8 bytes until a full SSE line is available. Network
    // chunks may split a Chinese character in the middle of its byte sequence.
    let mut pending = Vec::new();
    let mut full_content = String::new();
    let mut total_bytes = 0usize;
    while let Some(chunk) = stream.next().await {
        let chunk = match chunk {
            Ok(value) => value,
            Err(error) => return ai_error(&window, error.to_string()),
        };
        total_bytes += chunk.len();
        if total_bytes > 50 * 1024 * 1024 {
            return ai_error(&window, "响应超出大小限制".to_string());
        }
        pending.extend_from_slice(&chunk);
        while let Some(newline) = pending.iter().position(|byte| *byte == b'\n') {
            let line_bytes: Vec<u8> = pending.drain(..=newline).collect();
            let line = String::from_utf8_lossy(&line_bytes).trim().to_string();
            if let Some(data) = line.strip_prefix("data: ") {
                if data.trim() == "[DONE]" {
                    continue;
                }
                if let Ok(value) = serde_json::from_str::<serde_json::Value>(data.trim()) {
                    if let Some(content) = value
                        .pointer("/choices/0/delta/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(content);
                        let _ = window.emit("ai:chunk", content);
                    }
                }
            }
        }
    }
    let tail = String::from_utf8_lossy(&pending);
    let tail = tail.trim();
    if let Some(data) = tail.strip_prefix("data: ") {
        if data.trim() != "[DONE]" {
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(data.trim()) {
                if let Some(content) = value
                    .pointer("/choices/0/delta/content")
                    .and_then(|v| v.as_str())
                {
                    full_content.push_str(content);
                    let _ = window.emit("ai:chunk", content);
                }
            }
        }
    }
    let _ = window.emit("ai:done", full_content.clone());
    serde_json::json!({ "success": true, "content": full_content })
}

fn ai_error(window: &Window, message: String) -> serde_json::Value {
    let error = serde_json::json!({
        "key": "ai.requestFailed",
        "params": { "msg": message },
        "fallback": format!("请求失败: {}", message)
    });
    let _ = window.emit("ai:error", error.clone());
    serde_json::json!({ "success": false, "error": error })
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
fn window_confirm_close(window: Window, state: State<'_, AppState>) {
    if let Ok(mut allow) = state.allow_main_close.lock() {
        *allow = true;
    }
    let _ = window.destroy();
}

#[tauri::command]
fn window_is_maximized(window: Window) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
fn window_open_devtools(window: tauri::WebviewWindow, state: State<'_, AppState>) {
    window.open_devtools();
    if let Ok(mut open) = state.devtools_open.lock() {
        *open = true;
    }
}

#[tauri::command]
fn window_toggle_devtools(window: tauri::WebviewWindow, state: State<'_, AppState>) {
    if let Ok(mut open) = state.devtools_open.lock() {
        if *open {
            window.close_devtools();
            *open = false;
        } else {
            window.open_devtools();
            *open = true;
        }
    }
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
    let Some((scheme, _)) = url.split_once(':') else {
        return err("不允许的链接协议");
    };
    if !["http", "https", "mailto"]
        .iter()
        .any(|allowed| scheme.eq_ignore_ascii_case(allowed))
    {
        return err("不允许的链接协议");
    }
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", &url])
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

fn clean_font_name(raw: &str) -> Option<String> {
    let mut name = raw.trim().to_string();
    for suffix in [" (TrueType)", " (OpenType)"] {
        if name
            .to_ascii_lowercase()
            .ends_with(&suffix.to_ascii_lowercase())
        {
            name.truncate(name.len() - suffix.len());
            break;
        }
    }
    for suffix in [" Italic", " Oblique"] {
        if name
            .to_ascii_lowercase()
            .ends_with(&suffix.to_ascii_lowercase())
        {
            name.truncate(name.len() - suffix.len());
            break;
        }
    }
    let lower = name.to_ascii_lowercase();
    let variants = [
        "bold",
        "italic",
        "light",
        "medium",
        "semibold",
        "semilight",
        "semi bold",
        "black",
        "thin",
        "regular",
        "extrabold",
        "extralight",
        "condensed",
        "narrow",
        "heavy",
        "display",
        "outline",
        "rounded",
        "smallcaps",
    ];
    if variants.iter().any(|variant| {
        lower
            .strip_suffix(variant)
            .is_some_and(|prefix| prefix.chars().last().is_some_and(char::is_whitespace))
    }) || name.is_empty()
    {
        None
    } else {
        Some(name)
    }
}

fn list_font_files(directories: &[PathBuf]) -> Vec<String> {
    let mut names = Vec::new();
    for directory in directories {
        let Ok(entries) = fs::read_dir(directory) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.extension().is_some_and(|ext| {
                ["ttf", "otf", "ttc"]
                    .iter()
                    .any(|known| ext.eq_ignore_ascii_case(known))
            }) {
                continue;
            }
            let Some(stem) = path.file_stem().and_then(|value| value.to_str()) else {
                continue;
            };
            let mut name = stem.to_string();
            for variant in [
                "bold", "italic", "light", "medium", "semibold", "black", "thin", "regular",
            ] {
                for separator in ["-", "_"] {
                    let suffix = format!("{separator}{variant}");
                    if name.to_ascii_lowercase().ends_with(&suffix) {
                        name.truncate(name.len() - suffix.len());
                    }
                }
            }
            if name.len() > 1 {
                names.push(name);
            }
        }
    }
    names
}

#[tauri::command]
fn list_fonts() -> FsResult<serde_json::Value> {
    let mut fonts = Vec::new();
    #[cfg(target_os = "windows")]
    {
        // Registry entries contain the font family names that the font picker
        // needs; file names are only used when PowerShell is unavailable.
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let script = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n"
            .to_string()
            + "$ErrorActionPreference = 'SilentlyContinue'\n"
            + "$key = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'\n"
            + "(Get-ItemProperty -Path $key).PSObject.Properties | ForEach-Object { Write-Output $_.Name }";
        if let Ok(output) = std::process::Command::new("powershell.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .output()
        {
            if output.status.success() {
                fonts.extend(
                    String::from_utf8_lossy(&output.stdout)
                        .lines()
                        .filter_map(clean_font_name),
                );
            }
        }
        if fonts.is_empty() {
            let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
            fonts = list_font_files(&[Path::new(&windir).join("Fonts")]);
        }
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var_os("HOME")
            .map(PathBuf::from)
            .unwrap_or_default();
        fonts = list_font_files(&[
            PathBuf::from("/System/Library/Fonts"),
            PathBuf::from("/Library/Fonts"),
            home.join("Library/Fonts"),
        ]);
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let home = std::env::var_os("HOME")
            .map(PathBuf::from)
            .unwrap_or_default();
        fonts = list_font_files(&[
            PathBuf::from("/usr/share/fonts"),
            PathBuf::from("/usr/local/share/fonts"),
            home.join(".fonts"),
            home.join(".local/share/fonts"),
        ]);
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
        .manage(AppState::default())
        .plugin(tauri_plugin_dialog::init())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    let state = window.state::<AppState>();
                    let should_intercept = state
                        .allow_main_close
                        .lock()
                        .map(|mut allow| {
                            if *allow {
                                *allow = false;
                                false
                            } else {
                                true
                            }
                        })
                        .unwrap_or(true);
                    if should_intercept {
                        api.prevent_close();
                        let _ = window.emit_to("main", "app:beforeClose", ());
                    }
                }
            }
            if let tauri::WindowEvent::Destroyed = event {
                if window.label() == "preview" {
                    let _ = window.app_handle().emit_to("main", "preview:closed", ());
                }
                if window.label() == "main" {
                    let state = window.state::<AppState>();
                    remote_stop_server_inner(&window.app_handle(), &state.remote);
                    remote_disconnect_from_server_inner(&window.app_handle(), &state.remote);
                }
            }
        })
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
            window_confirm_close,
            window_is_maximized,
            window_open_devtools,
            window_toggle_devtools,
            show_item_in_folder,
            open_external,
            list_fonts,
            app_version,
            user_data_path,
            load_prompts,
            save_user_prompt,
            delete_user_prompt,
            ai_chat,
            set_preview_payload,
            get_preview_payload,
            update_preview_payload,
            set_checks_payload,
            get_checks_payload,
            request_checks_rescan,
            checks_goto_issue,
            preview_edit_lore,
            lore_images,
            save_lore_variants,
            finish_lore_save,
            remote_start_server,
            remote_stop_server,
            remote_server_status,
            remote_confirm_client,
            remote_reject_client,
            remote_set_client_permission,
            remote_set_client_file_permission,
            remote_disconnect_client,
            remote_disconnect_all,
            remote_apply_approved_write,
            remote_notify_write_rejected,
            remote_apply_approved_delete,
            remote_notify_delete_rejected,
            remote_connect_to_server,
            remote_disconnect_from_server,
            remote_client_status,
            remote_request_file_read,
            remote_request_file_write,
            remote_request_file_list,
            remote_request_file_delete,
            remote_notify_editing_start,
            remote_notify_editing_end,
            remote_request_editing_list
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
