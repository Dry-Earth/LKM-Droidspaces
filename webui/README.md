# phDroid WebUI 使用说明

## 发布包里的 WebUI

上游的 WebUI 就是 **`webui/` 下的 React + Vite 应用**（MDUI 3，概览 / 配置 / 日志 三标签页）。
`build-yunluo.yml` 和 `build-hummer-ota.yml` 在打包前都会：

1. `npm --prefix webui ci`
2. `VITE_PHDROID_FLAVOR=main-native VITE_OUT_DIR=dist npm --prefix webui run build`
3. 清空 `module/webroot`，把 `webui/dist/.` 拷进去，再打 zip

所以发布包 `module/webroot/` 里是构建后的 React 产物（`index.html` + 哈希命名的
JS/CSS），与上游 `module.yml` 的打包方式一致（上游构建三种 flavor 后用
`gradle packageAllFlavors` 打进 `webroot/`）。

`module/webroot/index.html` + `module/webroot/main.js` 是 fork 保留的经典静态页面
（不依赖前端构建，通过 `window.ksu.exec` 执行只读探测脚本和 `service.sh install`），
仅作为**没有执行 WebUI 构建步骤时的兜底**（例如 `repackage-upstream.yml` 直接重打包、
`build-hummer-ota-full.yml` / `build-hummer-ota-manifest.yml` 或本地 `ci/package.sh`）。
上游在 `9f20c3a` 之后已不再携带这份文件。

> 注意：Vite 产物是 `type="module"` 的 ESM + 哈希资源，如果某个 KernelSU 管理器的
> WebView 以 `file://` 打开时按 CORS 拒绝模块脚本会白屏；真遇到时把
> `module/webroot` 换回经典 `index.html` + `main.js` 即可。

## React 版能做什么

| 区域 | 内容 |
|---|---|
| 概览 | 加载状态 / 阻断横幅、KMI 选择与确认、自动加载开关、手动加载（长按确认）、模块树 |
| 配置 | `route`、`gate`、`mqueue`、`nspid`、`pid_impl`、`verbose` 等参数表单，保存配置 / 立即加载 |
| 日志 | 模块日志与 dmesg 分页、搜索、只看 `phdroid`、只看 warn/err、复制、清空 |
| 外观 | 中英切换、深浅色、主题色板、悬浮/停靠底部导航 |

## 经典兜底页面能做什么

| 区域 | 内容 |
|---|---|
| 状态卡 | `droid_lkm` 状态、内核版本、配置模块、开机自启、加载阻断、构建版本 |
| 按钮 | **刷新**、**重试加载**、**清空日志** |
| 参数 | `/sys/module/droid_lkm/parameters/*` 与 vendor 参数（只读） |
| 日志 | `/data/adb/phdroid/phdroid.log` 末尾 200 行 |

## 它读写的路径

| 路径 | 内容 |
|---|---|
| `/data/adb/modules/phdroid` | 模块目录（`bin/<KMI>/*.ko`、`config.conf`、`service.sh`） |
| `/data/adb/phdroid` | 运行状态（`auto`、`blocked`、`phdroid.log`、WebUI 保存的 `config.conf`） |

> WebUI 保存配置写的是 `/data/adb/phdroid/config.conf`。
> `service.sh` 优先读这个文件，其次才读模块目录里的 `config.conf`。

## 和模块脚本的对应关系

| WebUI 操作 | 实际执行 |
|---|---|
| 刷新 / 状态读取 | 内联只读探测（`/proc/modules`、`config.conf`、`blocked`/`auto`、sysfs 参数、日志） |
| 重试加载 | `rm -f /data/adb/phdroid/blocked /data/adb/phdroid/insmod; sh service.sh install` |
| 清空日志 | `: > /data/adb/phdroid/phdroid.log` |
| 保存配置 | 写 `/data/adb/phdroid/config.conf`（经典兜底页面没有此项，手改后执行 `sh service.sh install`） |
