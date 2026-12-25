#!/usr/bin/env python3
"""DSH local bridge. No external dependencies; bind only to 127.0.0.1.

The workspace boundary is a scoped filesystem root, not an OS sandbox. This
server deliberately has no shell, arbitrary plugin loader, or filesystem-write
API. Credentials are kept in a private 0600 file (not hardware encrypted).
"""
import argparse
import hashlib
import http.client
import http.server
import itertools
import json
import os
from pathlib import Path
import secrets
import socket
import threading
import time
import urllib.error
import urllib.request
import urllib.parse
import uuid


CATALOG = [{"pluginId": "dsh-workspace-index", "name": "工作区文件清单",
            "publisher": "DSH 内置", "purpose": "只列出当前工作区根目录的文件名称",
            "version": "1.0.0", "compatibility": "本地桥接服务 v1",
            "capabilities": ["列出当前工作区根目录名称"]}]


class BridgeError(Exception):
    def __init__(self, message, status=400, code="invalid"):
        super().__init__(message)
        self.status, self.code = status, code


def uid(prefix):
    return prefix + "-" + uuid.uuid4().hex


def ident(value, field):
    if not isinstance(value, str) or not 1 <= len(value) <= 90 or not all(
            c.isascii() and (c.isalnum() or c in "-_") for c in value):
        raise BridgeError(field + " 无效")
    return value


def atomic_json(path, data):
    temp = path.with_name(path.name + "." + secrets.token_hex(8) + ".tmp")
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(data, stream, ensure_ascii=False, separators=(",", ":"))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if temp.exists():
            temp.unlink()


class ChatRequest:
    """One upstream connection; cancellation can interrupt a blocking read."""
    def __init__(self):
        self.cancelled = threading.Event()
        self.connection = None
        self.transport = None
        self.lock = threading.RLock()

    def check(self):
        if self.cancelled.is_set():
            raise BridgeError('响应已手动停止', 409, 'cancelled')

    def attach(self, connection):
        with self.lock:
            self.check()
            self.connection = connection

    def cancel(self):
        with self.lock:
            self.cancelled.set()
            connection = self.connection
            if connection:
                try:
                    transport = self.transport or connection.sock
                    if transport:
                        transport.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
                connection.close()

    def attach_transport(self, transport):
        with self.lock:
            self.check()
            self.transport = transport


class Bridge:
    def __init__(self, state_dir, html):
        self.root = Path(state_dir).expanduser().resolve()
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.chmod(self.root, 0o700)
        self.workdir = self.root / "workspaces"
        self.workdir.mkdir(mode=0o700, exist_ok=True)
        self.html = Path(html).resolve()
        self.lock = threading.RLock()
        self.draining = False
        self.active_chats = {}
        self.cancelled_chats = {}
        self.csrf = secrets.token_urlsafe(32)
        self.state_path, self.vault_path = self.root / "state.json", self.root / "credentials.json"
        self.state = self._read(self.state_path, {"workspaces": {}, "requests": {}, "usage": {},
            "messages": {}, "tasks": {}, "installations": {}, "bindings": {}})
        if self.state.get('schemaVersion', 1) != 1:
            raise RuntimeError('工作台数据格式不兼容，未自动迁移')
        self.state['schemaVersion'] = 1
        self.vault = self._read(self.vault_path, {})
        for request in list(self.state["requests"].values()):
            if request.get("status") == "creating":
                item = self._workspace(request["workspaceId"], request["displayName"])
                self.state["workspaces"][item["workspaceId"]] = item
                request["status"] = "directory-ready"
        for record in self.state["usage"].values():
            if record.get("status") == "running":
                record["status"] = "unknown"
        for workspace_id, name in (("workspace", "dsh-workspace"), ("folder-2", "分组文件夹 2")):
            if workspace_id not in self.state["workspaces"]:
                self.state["workspaces"][workspace_id] = self._workspace(workspace_id, name, legacy=True)
        self._save()

    @staticmethod
    def _read(path, default):
        if not path.exists():
            return default
        if path.is_symlink() or path.stat().st_mode & 0o077:
            raise RuntimeError("状态文件权限不安全：" + str(path))
        with path.open(encoding="utf-8") as stream:
            value = json.load(stream)
        if not isinstance(value, dict):
            raise RuntimeError("状态文件格式错误：" + str(path))
        return value

    def _save(self, vault_changed=False):
        atomic_json(self.state_path, self.state)
        if vault_changed or not self.vault_path.exists():
            atomic_json(self.vault_path, self.vault)

    def _workspace(self, workspace_id, name, legacy=False):
        directory = self.workdir / workspace_id
        directory.mkdir(mode=0o700, exist_ok=True)
        if directory.is_symlink() or directory.resolve().parent != self.workdir.resolve():
            raise BridgeError("工作区路径不安全")
        return {"workspaceId": workspace_id, "displayName": name,
                "rootRef": workspace_id, "sandboxId": None,
                "status": "directory-ready", "legacy": legacy,
                "isolationCapabilities": {"fileRoot": True, "process": False,
                    "dependencies": False, "credentials": False, "quota": False}}

    def workspace(self, workspace_id):
        workspace_id = ident(workspace_id, "workspaceId")
        item = self.state["workspaces"].get(workspace_id)
        if not item:
            raise BridgeError("工作区不存在", 404)
        return item

    def create_workspace(self, data):
        request_id = ident(data.get("requestId"), "requestId")
        name = str(data.get("displayName", "")).strip()[:32]
        if not name:
            raise BridgeError("名称不能为空")
        with self.lock:
            old = self.state["requests"].get(request_id)
            if old:
                if old["displayName"] != name:
                    raise BridgeError("同一请求不能更换名称", 409)
                if old["status"] == "directory-ready":
                    return self.workspace(old["workspaceId"])
                workspace_id = old["workspaceId"]
            else:
                workspace_id = uid("ws")
                self.state["requests"][request_id] = {"workspaceId": workspace_id,
                    "displayName": name, "status": "creating"}
                self._save()
            item = self._workspace(workspace_id, name)
            self.state["workspaces"][workspace_id] = item
            self.state["requests"][request_id]["status"] = "directory-ready"
            self._save()
            return item

    def mkdir(self, data):
        workspace = self.workspace(data.get("workspaceId"))
        relative = str(data.get("relativePath", ""))
        parts = relative.split("/")
        if not parts or len(parts) > 12 or any(p in ("", ".", "..") or len(p) > 80 or "\\" in p for p in parts):
            raise BridgeError("目录路径无效")
        base = self.workdir / workspace["workspaceId"]
        fd = os.open(base, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            for part in parts[:-1]:
                child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
                os.close(fd)
                fd = child
            os.mkdir(parts[-1], 0o700, dir_fd=fd)
        except FileExistsError:
            raise BridgeError("目录已存在", 409)
        except OSError as exc:
            raise BridgeError("目录无法创建：" + exc.strerror)
        finally:
            os.close(fd)
        return {"workspaceId": workspace["workspaceId"], "relativePath": relative, "created": True}

    def list_directory(self, workspace_id, relative_path="", offset=0):
        self.workspace(workspace_id)
        parts = relative_path.split("/") if relative_path else []
        if len(parts) > 12 or any(p in ("", ".", "..") or len(p) > 80 or "\\" in p for p in parts):
            raise BridgeError("目录路径无效")
        if not isinstance(offset, int) or offset < 0 or offset > 100000:
            raise BridgeError("分页位置无效")
        fd = os.open(self.workdir / workspace_id, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            for part in parts:
                child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
                os.close(fd)
                fd = child
            with os.scandir(fd) as entries:
                names = sorted(e.name for e in entries if not e.is_symlink() and e.is_dir(follow_symlinks=False))
            return {"workspaceId": workspace_id, "relativePath": relative_path,
                "folders": names[offset:offset + 40], "nextOffset": offset + 40 if offset + 40 < len(names) else None}
        except OSError as exc:
            raise BridgeError("无法读取目录：" + exc.strerror)
        finally:
            os.close(fd)

    def rename_workspace(self, data):
        name = str(data.get("displayName", "")).strip()[:32]
        if not name:
            raise BridgeError("名称不能为空")
        with self.lock:
            item = self.workspace(data.get("workspaceId"))
            if item["legacy"]:
                raise BridgeError("旧版分组尚未迁移")
            item["displayName"] = name
            self._save()
            return item

    def store_credential(self, data):
        if data.get("providerType") != "deepseek":
            raise BridgeError("当前仅接入 DeepSeek 凭据")
        secret = data.get("secret")
        if not isinstance(secret, str) or not 8 <= len(secret) <= 4096 or "\n" in secret:
            raise BridgeError("Key 无效")
        ref = uid("cred")
        with self.lock:
            self.vault[ref] = secret
            self._save(vault_changed=True)
        return {"credentialRef": ref}

    def revoke_credential(self, data):
        ref = ident(data.get("credentialRef"), "credentialRef")
        with self.lock:
            if ref not in self.vault:
                raise BridgeError("凭据不存在", 404)
            del self.vault[ref]
            self._save(vault_changed=True)
            return {"revoked": True}

    def _key(self, profile):
        if profile.get("providerType") != "deepseek":
            raise BridgeError("仅支持 DeepSeek", 400, "unsupported")
        base = str(profile.get("baseUrl") or "https://api.deepseek.com").rstrip("/")
        if base not in ("https://api.deepseek.com", "https://api.deepseek.com/v1"):
            raise BridgeError("DeepSeek 服务地址只能使用官方地址")
        key = self.vault.get(profile.get("credentialRef"))
        if not key:
            raise BridgeError("凭据已失效，请重新绑定", 403, "forbidden")
        return base, key

    @staticmethod
    def _provider_call(url, key, payload=None):
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=body,
            headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"},
            method="GET" if body is None else "POST")
        try:
            with urllib.request.urlopen(req, timeout=65) as response:
                raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise BridgeError("服务响应过大", 502)
            return json.loads(raw)
        except urllib.error.HTTPError as exc:
            code = "forbidden" if exc.code in (401, 403) else "provider-error"
            raise BridgeError("服务返回 HTTP " + str(exc.code), 502, code)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            raise BridgeError("服务不可用或响应无效", 502, "provider-error") from exc

    def balance(self, data):
        profile = data.get("profile") or data
        _, key = self._key(profile)
        result = self._provider_call("https://api.deepseek.com/user/balance", key)
        infos = result.get("balance_infos") if isinstance(result, dict) else None
        if not isinstance(infos, list) or not infos:
            return {"status": "unsupported", "scopeType": "account", "value": None,
                    "fetchedAt": int(time.time() * 1000), "capability": "unknown"}
        entries = []
        for entry in infos:
            try:
                value = float(entry["total_balance"])
            except (KeyError, ValueError, TypeError):
                continue
            entries.append({"value": value, "unit": str(entry.get("currency") or ""),
                            "status": "zero" if value == 0 else "ready"})
        if not entries:
            raise BridgeError("余额数据格式无效", 502)
        return {**entries[0], "entries": entries, "scopeType": "account",
                "billingAccountRef": "deepseek-account", "source": "DeepSeek API",
                "capability": "queryable", "fetchedAt": int(time.time() * 1000)}

    @staticmethod
    def _provider_chat_call(url, key, payload, job):
        parsed = urllib.parse.urlsplit(url)
        connection = http.client.HTTPSConnection(parsed.hostname, parsed.port, timeout=65)
        connection.auto_open = 0  # cancellation must never reconnect implicitly
        job.attach(connection)
        response = None
        try:
            job.check()
            connection.connect()
            job.attach_transport(connection.sock)
            job.check()
            connection.request('POST', parsed.path, json.dumps(payload).encode('utf-8'),
                {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
            response = connection.getresponse()
            job.check()
            if response.status != 200:
                raise BridgeError('服务返回 HTTP ' + str(response.status), 502,
                    'forbidden' if response.status in (401, 403) else 'provider-error')
            raw = bytearray()
            while True:
                job.check()
                chunk = response.read(65536)
                if not chunk:
                    break
                raw.extend(chunk)
                if len(raw) > 2_000_000:
                    raise BridgeError('服务响应过大', 502)
            job.check()
            return json.loads(raw)
        except (OSError, http.client.HTTPException, ValueError) as exc:
            job.check()
            raise BridgeError('服务不可用或响应无效', 502, 'provider-error') from exc
        finally:
            if response:
                response.close()
            connection.close()

    def cancel_chat(self, data):
        request_id = ident(data.get('requestId'), 'requestId')
        workspace_id = ident(data.get('workspaceId'), 'workspaceId')
        self.workspace(workspace_id)
        with self.lock:
            record = self.state['usage'].get(request_id)
            old = self.cancelled_chats.get(request_id)
            if (record and record['workspaceId'] != workspace_id) or (old and old[0] != workspace_id):
                raise BridgeError('请求 ID 归属冲突', 409)
            job = self.active_chats.get(request_id)
            if job:
                job.cancel()
                record['status'] = 'cancelled'
                self._save()
            elif record:
                return {'requestId': request_id, 'cancelled': record['status'] == 'cancelled', 'usage': dict(record)}
            else:
                # A stop can overtake the original HTTP POST. Do not admit that
                # delayed request; bounded tombstones carry no Key or content.
                now = time.monotonic()
                self.cancelled_chats = {key: value for key, value in self.cancelled_chats.items() if now - value[1] < 120}
                if len(self.cancelled_chats) >= 512:
                    raise BridgeError('停止请求过多，请稍后重试', 429)
                self.cancelled_chats[request_id] = (workspace_id, now)
            return {'requestId': request_id, 'cancelled': True, 'usage': dict(record) if record else None}

    def chat(self, data):
        request_id = ident(data.get("requestId"), "requestId")
        workspace_id = ident(data.get("workspaceId"), "workspaceId")
        self.workspace(workspace_id)
        text = data.get("text")
        if not isinstance(text, str) or not text.strip() or len(text) > 12000:
            raise BridgeError("消息为空或过长")
        profile = data.get("profile") or {}
        base, key = self._key(profile)
        model = str(data.get("modelId") or "")
        if not model or len(model) > 90:
            raise BridgeError("模型 ID 无效")
        history = data.get("history") or []
        if not isinstance(history, list) or len(history) > 20 or any(not isinstance(m, dict)
                or m.get("role") not in ("user", "assistant") or not isinstance(m.get("content"), str)
                or len(m["content"]) > 12000 for m in history):
            raise BridgeError("历史消息格式无效")
        with self.lock:
            existing = self.state["usage"].get(request_id)
            cancelled = self.cancelled_chats.get(request_id)
            if self.draining:
                raise BridgeError('服务正在更新，未发起模型请求', 503)
            if cancelled:
                if cancelled[0] != workspace_id:
                    raise BridgeError('请求 ID 归属冲突', 409)
                raise BridgeError('响应已手动停止，未发起模型请求', 409, 'cancelled')
            if existing:
                if existing["workspaceId"] != workspace_id:
                    raise BridgeError("请求 ID 归属冲突", 409)
                raise BridgeError("同一请求不会再次调用模型；查看用量记录", 409, "duplicate")
            started = int(time.time() * 1000)
            record = {"requestId": request_id, "workspaceId": workspace_id,
                "spaceId": str(data.get("spaceId") or "main"), "modelId": model,
                "profileId": str(profile.get("profileId") or ""), "providerId": "deepseek",
                "startedAt": started, "status": "running", "source": "actual",
                "inputTokens": None, "outputTokens": None}
            self.state["usage"][request_id] = record
            job = ChatRequest()
            self.active_chats[request_id] = job
            self._save()
        try:
            params = {"model": model, "stream": False,
                      "messages": [*history, {"role": "user", "content": text}]}
            effort = data.get("reasoningLevel")
            if effort in ("off", "low", "high"):
                params["reasoning_effort"] = {"off": "none", "low": "low", "high": "high"}[effort]
            response = self._provider_chat_call(base + "/chat/completions", key, params, job)
            answer = response["choices"][0]["message"]["content"]
            if not isinstance(answer, str):
                raise BridgeError("模型没有返回文字；不执行工具调用", 502)
            usage = response.get("usage") or {}
            with self.lock:
                job.check()
                record.update(status="completed", inputTokens=usage.get("prompt_tokens"),
                              outputTokens=usage.get("completion_tokens"),
                              cacheReadTokens=usage.get("prompt_cache_hit_tokens"))
                return {"text": answer, "usage": dict(record)}
        except (KeyError, IndexError, TypeError) as exc:
            record["status"] = "cancelled" if job.cancelled.is_set() else "failed"
            raise BridgeError("模型响应格式无效", 502) from exc
        except BridgeError:
            record["status"] = "cancelled" if job.cancelled.is_set() else "failed"
            raise
        finally:
            with self.lock:
                self.active_chats.pop(request_id, None)
                self.state["usage"][request_id] = record
                self._save()

    def message(self, data):
        workspace_id = ident(data.get("workspaceId"), "workspaceId")
        self.workspace(workspace_id)
        message_id = ident(data.get("messageId"), "messageId")
        if data.get("roomId") != "SPACE-TEAM:" + urllib.parse.quote(workspace_id, safe=""):
            raise BridgeError("团队房间归属错误")
        text = str(data.get("text") or "").strip()
        if not text or len(text) > 12000:
            raise BridgeError("团队消息为空或过长")
        with self.lock:
            old = self.state["messages"].get(message_id)
            if old:
                if old["workspaceId"] != workspace_id or old["text"] != text:
                    raise BridgeError("消息 ID 冲突", 409)
                return old
            item = {"messageId": message_id, "workspaceId": workspace_id,
                    "roomId": data["roomId"], "text": text, "createdAt": int(time.time() * 1000),
                    "sourceActor": "local-user"}
            self.state["messages"][message_id] = item
            self._save()
            return item

    def task(self, data):
        source = self.state["messages"].get(data.get("sourceMessageId"))
        if not source or source["workspaceId"] != data.get("workspaceId"):
            raise BridgeError("来源消息不存在", 404)
        task_id = ident(data.get("taskId"), "taskId")
        with self.lock:
            old = self.state["tasks"].get(task_id)
            if old:
                if old["workspaceId"] != source["workspaceId"] or old["sourceMessageId"] != source["messageId"]:
                    raise BridgeError("任务 ID 不能更换工作区或来源", 409)
                return old
            item = {"taskId": task_id, "workspaceId": source["workspaceId"],
                "roomId": source["roomId"], "sourceMessageId": source["messageId"],
                "sourceActor": "local-user", "targetActor": "local-user",
                "title": str(data.get("title") or source["text"][:24])[:80],
                "summary": "本机待处理 · 查看不等于执行", "createdAt": int(time.time() * 1000),
                "viewedState": "unread", "executionState": "pending"}
            self.state["tasks"][task_id] = item
            self._save()
            return item

    def task_status(self, data):
        task_id = ident(data.get("taskId"), "taskId")
        status = data.get("executionState")
        transitions = {"pending": ("running", "cancelled"), "running": ("completed", "failed", "cancelled"),
                       "failed": ("running",), "completed": (), "cancelled": ()}
        with self.lock:
            item = self.state["tasks"].get(task_id)
            if not item or item["workspaceId"] != data.get("workspaceId"):
                raise BridgeError("任务不存在", 404)
            if status not in transitions[item["executionState"]]:
                raise BridgeError("状态转移无效", 409)
            item["executionState"] = status
            self._save()
            return item

    def plugin(self, operation, data):
        workspace_id = ident(data.get("workspaceId"), "workspaceId")
        self.workspace(workspace_id)
        with self.lock:
            installed = self.state["installations"]
            binding = self.state["bindings"]
            if operation == "install":
                if data.get("pluginId") != CATALOG[0]["pluginId"] or data.get("version") != "1.0.0":
                    raise BridgeError("插件不在内置目录")
                if set(data.get("requestedCapabilities") or []) != set(CATALOG[0]["capabilities"]):
                    raise BridgeError("插件能力声明不匹配")
                item = next((v for v in installed.values() if v["pluginId"] == data["pluginId"]), None)
                if item is None:
                    item = {"installationId": uid("installation"), "pluginId": data["pluginId"],
                            "version": "1.0.0", "status": "installed"}
                    installed[item["installationId"]] = item
                binding.setdefault(workspace_id + ":" + item["installationId"], {"configured": False, "enabled": False})
                self._save()
                return {**item, "binding": dict(binding[workspace_id + ":" + item["installationId"]])}
            installation_id = ident(data.get("installationId"), "installationId")
            item = installed.get(installation_id)
            if not item:
                raise BridgeError("插件未安装", 404)
            key = workspace_id + ":" + installation_id
            current = binding.get(key)
            if not current:
                raise BridgeError("当前工作区未绑定插件", 404)
            if operation == "configure":
                current.update(configured=True, configRef=uid("config"))
                result = {"confirmed": True, "configRef": current["configRef"]}
            elif operation == "enable":
                enabled = data.get("enabled")
                if not isinstance(enabled, bool) or (enabled and not current["configured"]):
                    raise BridgeError("启用前需要完成配置")
                current["enabled"] = enabled
                result = {"confirmed": True, "enabled": enabled}
            elif operation == "update":
                result = {"confirmed": True, "version": "1.0.0"}
            elif operation == "uninstall":
                for b in list(binding):
                    if b.endswith(":" + installation_id):
                        del binding[b]
                del installed[installation_id]
                result = {"confirmed": True}
            elif operation == "run":
                if not current["enabled"]:
                    raise BridgeError("插件尚未启用", 409)
                base = self.workdir / workspace_id
                fd = os.open(base, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
                try:
                    with os.scandir(fd) as entries:
                        result = {"entries": [{"name": e.name, "type": "directory" if e.is_dir(follow_symlinks=False) else "file"}
                            for e in itertools.islice(entries, 500) if not e.is_symlink()][:100], "workspaceId": workspace_id}
                finally:
                    os.close(fd)
            else:
                raise BridgeError("插件操作不支持", 404)
            if operation != "run":
                self._save()
            return result


def handler_for(bridge, port, release=None, instance_id=''):
    release = release or {}
    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            # Never log POST data, credentials, or provider payloads.
            if not self.path.startswith("/api/"):
                super().log_message(fmt, *args)

        def reply(self, value, status=200):
            body = json.dumps(value, ensure_ascii=False).encode("utf-8")
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass  # an aborted composer request has no receiver

        def do_GET(self):
            if self.path in ("/", '/' + bridge.html.name):
                body = bridge.html.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if self.path == '/api/health':
                with bridge.lock:
                    self.reply({'applicationId': 'dsh-prototype', 'version': release.get('version'),
                        'releaseId': release.get('releaseId'), 'bridgeProtocol': 1, 'bridgeDataSchema': 1,
                        'instanceId': hashlib.sha256(instance_id.encode()).hexdigest() if instance_id else None, 'draining': bridge.draining,
                        'busyRequests': sum(r.get('status') == 'running' for r in bridge.state['usage'].values())})
                return
            if self.path == "/api/bootstrap":
                with bridge.lock:
                    self.reply({"token": bridge.csrf, "version": 1,
                    "workspaces": list(bridge.state["workspaces"].values()), "catalog": CATALOG,
                    "installations": list(bridge.state["installations"].values()),
                    "bindings": bridge.state["bindings"], "usage": list(bridge.state["usage"].values()),
                    "messages": list(bridge.state["messages"].values()),
                        "tasks": list(bridge.state["tasks"].values())})
                return
            if self.path.startswith("/api/directories?"):
                if self.headers.get("X-DSH-Token") != bridge.csrf:
                    self.reply({"error": "会话令牌无效"}, 403)
                    return
                try:
                    params = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
                    item = bridge.list_directory((params.get("workspaceId") or [None])[0],
                        (params.get("relativePath") or [""])[0], int((params.get("offset") or ["0"])[0]))
                    self.reply(item)
                except (BridgeError, ValueError) as exc:
                    self.reply({"error": str(exc)}, exc.status if isinstance(exc, BridgeError) else 400)
                return
            self.reply({"error": "未找到"}, 404)

        def do_POST(self):
            if self.headers.get("Origin") not in (None, "http://127.0.0.1:" + str(port)) or self.headers.get("X-DSH-Token") != bridge.csrf:
                self.reply({"error": "来源或会话令牌无效"}, 403)
                return
            if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
                self.reply({"error": "只接受 JSON"}, 415)
                return
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if size < 2 or size > 1_000_000:
                    raise BridgeError("请求体大小无效")
                data = json.loads(self.rfile.read(size))
                if not isinstance(data, dict):
                    raise BridgeError("需要 JSON 对象")
                with bridge.lock:
                    if self.path == '/api/control/shutdown':
                        if not instance_id or self.headers.get('X-DSH-Control') != instance_id:
                            raise BridgeError('启动器控制凭据无效', 403)
                        if bridge.active_chats or any(r.get('status') == 'running' for r in bridge.state['usage'].values()):
                            raise BridgeError('仍有模型请求进行中', 409, 'busy')
                        bridge.draining = True
                        self.reply({'confirmed': True})
                        threading.Thread(target=self.server.shutdown, daemon=True).start()
                        return
                    if bridge.draining:
                        raise BridgeError('服务正在更新，请稍后操作', 503)
                routes = {"/api/workspaces": bridge.create_workspace,
                    "/api/workspaces/rename": bridge.rename_workspace,
                    "/api/directories": bridge.mkdir, "/api/credentials": bridge.store_credential,
                    "/api/credentials/revoke": bridge.revoke_credential,
                    "/api/validate": bridge.balance, "/api/balance": bridge.balance,
                    "/api/chat": bridge.chat, "/api/chat/cancel": bridge.cancel_chat, "/api/messages": bridge.message,
                    "/api/tasks": bridge.task, "/api/tasks/status": bridge.task_status}
                if self.path in routes:
                    result = routes[self.path](data)
                elif self.path.startswith("/api/plugins/"):
                    result = bridge.plugin(self.path.rsplit("/", 1)[-1], data)
                else:
                    raise BridgeError("接口不存在", 404)
                self.reply(result)
            except BridgeError as exc:
                self.reply({"error": str(exc), "code": exc.code}, exc.status)
            except (ValueError, TypeError, json.JSONDecodeError):
                self.reply({"error": "请求格式无效"}, 400)
    return Handler


def main():
    parser = argparse.ArgumentParser(description="DSH 本机工作台服务，仅监听 127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--state-dir", default=str(Path.home() / ".dsh-bridge"))
    parser.add_argument('--manifest', default=str(Path(__file__).resolve().parent.parent / 'manifest.json'))
    parser.add_argument('--instance-id', default='')
    parser.add_argument("--html", default=None)
    args = parser.parse_args()
    os.umask(0o077)
    manifest_path = Path(args.manifest).resolve()
    release = json.loads(manifest_path.read_text())
    if release.get('applicationId') != 'dsh-prototype' or release.get('bridgeProtocol') != 1 or release.get('bridgeDataSchema') != 1:
        raise RuntimeError('工程清单与服务不兼容')
    html = Path(args.html).resolve() if args.html else manifest_path.parent / release['frontend']
    if not html.resolve().is_relative_to(manifest_path.parent):
        raise RuntimeError('页面入口不在工程包内')
    bridge = Bridge(args.state_dir, html)
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler_for(bridge, args.port, release, args.instance_id)) as server:
        print(f"DSH 本机服务已启动：http://127.0.0.1:{args.port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
