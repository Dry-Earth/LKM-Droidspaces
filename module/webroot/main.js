"use strict";
const MOD = "/data/adb/modules/phdroid";
const DATA = "/data/adb/phdroid";
const CMD_STATUS =
    `MOD=${MOD}; DATA=${DATA}; CFG="$DATA/config.conf"; [ -f "$CFG" ] || CFG="$MOD/config.conf"; ` +
    `printf 'kernel=%s\\n' "$(uname -r)"; ` +
    `if grep -q '^droid_lkm ' /proc/modules 2>/dev/null; then echo loaded=1; else echo loaded=0; fi; ` +
    `[ -f "$DATA/blocked" ] && echo blocked=1 || echo blocked=0; ` +
    `[ -f "$DATA/auto" ] && echo auto=1 || echo auto=0; ` +
    `printf 'modules=%s\\n' "$(sed -n 's/^modules=//p' "$CFG" 2>/dev/null | tail -n 1)"; ` +
    `printf 'version=%s\\n' "$(sed -n 's/^version=//p' "$MOD/module.prop" 2>/dev/null)"; ` +
    `printf 'build=%s\\n' "$(sed -n 's/^release=//p' "$MOD/build-id.txt" 2>/dev/null)"; ` +
    `echo '---params---'; ` +
    `for p in /sys/module/droid_lkm/parameters/*; do [ -e "$p" ] && printf '%s = %s\\n' "\${p##*/}" "$(cat "$p" 2>/dev/null)"; done; ` +
    `for n in ghost ghost_match; do p=/sys/module/droid_lkm_vendor/parameters/$n; [ -r "$p" ] && printf 'vendor.%s = %s\\n' "$n" "$(cat "$p" 2>/dev/null)"; done; ` +
    `echo '---log---'; tail -n 200 "$DATA/phdroid.log" 2>/dev/null; true`;
const CMD_RETRY = `rm -f ${DATA}/blocked ${DATA}/insmod; sh ${MOD}/service.sh install 2>&1; echo; tail -n 20 ${DATA}/phdroid.log 2>/dev/null; true`;
const CMD_CLEAR_LOG = `mkdir -p ${DATA}; : > ${DATA}/phdroid.log`;
let seq = 0;
let busy = false;
function el(id) {
    const node = document.getElementById(id);
    if (!node) {
        throw new Error(`missing element #${id}`);
    }
    return node;
}
const out = el("log");
const sub = el("sub");
// 第三个参数是回调函数名，不是函数本身；回调挂在 window 上由 JSBridge 调用
function sh(command) {
    return new Promise((resolve) => {
        const bridge = window.ksu;
        if (!bridge || typeof bridge.exec !== "function") {
            resolve({ errno: -1, stdout: "", stderr: "WebUI API unavailable (KernelSU/APatch required)" });
            return;
        }
        const name = `ph_cb_${Date.now()}_${seq++}`;
        const holder = window;
        let timer = 0;
        let done = false;
        const finish = (errno, stdout, stderr) => {
            if (done) {
                return;
            }
            done = true;
            if (timer) {
                window.clearTimeout(timer);
            }
            delete holder[name];
            resolve({ errno: errno | 0, stdout: stdout || "", stderr: stderr || "" });
        };
        holder[name] = finish;
        try {
            bridge.exec(command, "{}", name);
        }
        catch (e) {
            finish(-1, "", String(e));
            return;
        }
        timer = window.setTimeout(() => finish(-1, "", "timeout after 8s"), 8000);
    });
}
function parseStatus(text) {
    const paramsAt = text.indexOf("---params---");
    const logAt = text.indexOf("---log---");
    const headEnd = paramsAt >= 0 ? paramsAt : logAt >= 0 ? logAt : text.length;
    const head = text.slice(0, headEnd);
    const params = paramsAt >= 0
        ? text.slice(paramsAt + 12, logAt >= 0 ? logAt : text.length)
        : "";
    const log = logAt >= 0 ? text.slice(logAt + 9) : "";
    const map = {};
    head.split("\n").forEach((raw) => {
        const line = raw.trim();
        if (!line) {
            return;
        }
        const eq = line.indexOf("=");
        if (eq < 0) {
            return;
        }
        map[line.slice(0, eq)] = line.slice(eq + 1);
    });
    return { map, params: params.trim(), log: log.trim() };
}
function setBadge(id, text, cls) {
    const node = el(id);
    node.textContent = text;
    node.className = cls ? `badge ${cls}` : "badge";
}
function render(text) {
    const status = parseStatus(text);
    const m = status.map;
    const loaded = m.loaded === "1";
    const blocked = m.blocked === "1";
    const auto = m.auto === "1";
    const stateText = loaded ? "已加载" : blocked ? "已阻断" : "未加载";
    setBadge("state", stateText, loaded ? "on" : blocked ? "warn" : "off");
    setBadge("blocked", blocked ? "是（上次 insmod 崩溃）" : "否", blocked ? "warn" : "on");
    setBadge("auto", auto ? "开" : "关", auto ? "on" : "off");
    el("kernel").textContent = m.kernel || "–";
    el("modules").textContent = m.modules || "–";
    el("build").textContent = m.build || "–";
    sub.textContent = `${m.version || ""} · droid_lkm · KernelSU`;
    el("params").textContent = status.params || "（模块未加载或参数不可读）";
    out.textContent = status.log || "（空）";
}
function syncButtons() {
    ["btn-refresh", "btn-load", "btn-log"].forEach((id) => {
        el(id).disabled = busy;
    });
}
async function withBusy(label, task) {
    if (busy) {
        return;
    }
    busy = true;
    syncButtons();
    if (label) {
        out.textContent = label;
    }
    try {
        await task();
    }
    finally {
        busy = false;
        syncButtons();
    }
}
async function fetchStatus() {
    const result = await sh(CMD_STATUS);
    if (result.errno !== 0 && !result.stdout) {
        return `读取失败 (errno ${result.errno})\n${result.stderr}`;
    }
    return result.stdout;
}
function refresh() {
    return withBusy("", async () => {
        render(await fetchStatus());
    });
}
el("btn-refresh").addEventListener("click", () => {
    void refresh();
});
el("btn-load").addEventListener("click", () => {
    void withBusy("解除阻断并重新加载 …", async () => {
        const result = await sh(CMD_RETRY);
        const status = await fetchStatus();
        render(status);
        const extra = result.stdout.trim();
        if (extra && result.errno !== 0) {
            out.textContent = `${extra}\n\n${out.textContent}`;
        }
    });
});
el("btn-log").addEventListener("click", () => {
    void withBusy("清空日志 …", async () => {
        await sh(CMD_CLEAR_LOG);
        render(await fetchStatus());
    });
});
void refresh();
