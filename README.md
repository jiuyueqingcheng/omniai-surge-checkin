# OmniAI 每日签到 · Surge 模块

版本：1.0.0  
目标：https://sub.omniai.cc/custom/daily-checkin  
流程参考：[jiuyueqingcheng/myapi-surge-checkin](https://github.com/jiuyueqingcheng/myapi-surge-checkin)，根据 OmniAI 的公开前端独立实现，**不是只替换域名**。

## 功能

- 邮箱密码登录，每日默认 **09:00** 执行，可修改小时、分钟和启用开关。
- 先查状态：今日已经签到，不再提交签到；未签到且服务器允许时，仅提交一次。
- 提交后再次查询状态。只有同一站点日期的状态确认已领取，才显示“今日签到已确认”。
- 通知显示今日奖励、连续签到天数、本月签到次数/累计领取、明日预期额度和当前余额（有对应有效字段时）。
- 金额使用站点返回的 `$` 站内调用额度，**不代表可提现现金**；不照搬 New-API 的额度除数，不写死奖励金额。
- 无需 MITM、安装证书、抓 Cookie、BoxJS 或 API Key。单账号；不注册到其他签到汇总插件。

## 文件

| 文件 | 用途 |
|---|---|
| `OmniAI.sgmodule` | Surge 定时模块 |
| `omniai-checkin.js` | 实际签到脚本 |
| `encode-parameters.html` | 离线参数编码工具，不联网、不保存输入 |
| `test.js` | 可复现的 Node.js 离线 mock 测试 |
| `API-NOTES.md` | 公开接口依据及未实测边界 |
| `SHA256SUMS` | 发布文件校验值 |

## 安装（推荐：远程模块）

仓库：https://github.com/jiuyueqingcheng/omniai-surge-checkin

**v1.0.0 安装地址（复制到 Surge → 模块 → 安装新模块）：**

```text
https://cdn.jsdelivr.net/gh/jiuyueqingcheng/omniai-surge-checkin@v1.0.0/OmniAI.sgmodule
```

[点击唤起 Surge 安装](surge:///install-module?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2Fjiuyueqingcheng%2Fomniai-surge-checkin%40v1.0.0%2FOmniAI.sgmodule)（若网页不允许打开此协议，请手动粘贴上方地址。）

1. 安装模块后编辑参数。用本仓库的 `encode-parameters.html` 离线转换你的登录邮箱和密码，分别填入 `email` / `password`。编码不是加密；不要把密码发到聊天里，也不要使用第三方在线编码网站。
2. `script_url` **保持默认即可**：已绑定经审核的脚本提交 `4c224ea89b8dffe8bf4137376bcd990d51b58c01`，不必另存 JS，也无需抓 Cookie。
3. 默认每日 09:00，可修改小时和分钟；首次手动执行一次，核对通知与网站签到日历。尚未使用真实账号或 Surge 实机验收。

模块备用直链：

```text
https://raw.githubusercontent.com/jiuyueqingcheng/omniai-surge-checkin/v1.0.0/OmniAI.sgmodule
```

### 可选：纯本地安装

1. 下载源码或解压发布包。
2. 把 `omniai-checkin.js` 放进 **Surge 当前 profile 配置目录**，不是只留在“下载”目录或其他应用工作区。相对 `script-path` 以 Surge profile 目录为基准，不以模块 URL 为基准。
3. 按 Surge 的本地模块方式添加 `OmniAI.sgmodule`，并把 `script_url` 从默认 HTTPS 地址改成 `omniai-checkin.js`。
4. 按上述方式填写编码后的邮箱/密码并启用模块。不要分享包含凭据的配置或截图。

官方说明：[Script path](https://manual.nssurge.com/scripting/overview.html) · [Local Modules / Parameter Tables](https://manual.nssurge.com/profile/module.html)

### 模块参数

| 参数 | 默认值 | 说明 |
|---|---|---|
| `email` | `YOUR_EMAIL` | URI 编码后的网页登录邮箱 |
| `password` | `YOUR_PASSWORD` | URI 编码后的网页登录密码，**不是模型 API Key** |
| `checkin_hour` | `9` | 执行小时，0–23 |
| `checkin_minute` | `0` | 执行分钟，0–59 |
| `enable` | `true` | `false` 时零网络请求，不签到、不发通知 |
| `debug` | `false` | `true` 仅输出接口路径、HTTP 状态等脱敏信息 |
| `script_url` | 本仓库固定提交的 HTTPS 地址 | 通常无需修改；纯本地安装时改为 `omniai-checkin.js` |

模块参数与脚本的 `argument` 是两层不同的语法。密码中的 `&`、`%`、逗号、引号、空格、`#` 等可能破坏未经编码的配置，所以建议始终使用随包编码工具。编码后的值仍是完整凭据，不是加密；脚本只解码一次，保留密码首尾空格和 `+`。

### 脚本镜像与供应链安全

默认脚本地址固定到上述审核提交。若 jsDelivr 不可达，可以仅将 `script_url` 替换为同一提交的 GitHub Raw 直链：

```text
https://raw.githubusercontent.com/jiuyueqingcheng/omniai-surge-checkin/4c224ea89b8dffe8bf4137376bcd990d51b58c01/omniai-checkin.js
```

脚本 SHA-256：`c105b18e538e74b1cd8a188b52478f31638499d6c61f37dd0d44c45a958cc080`。

不要把参考 MyAPI 的 JS 地址填入本模块。远程脚本有读取模块凭据的能力，应审查并固定可信版本。安装地址固定到 v1.0.0；以后升级需主动选择新版本。`minis://...` 只是本地文件预览链接，不能当 Surge 的 HTTPS 下载地址。仓库仅包含无账号参数的源码与文档，不包含研究抓取文件或凭据。

## 执行流程和结果判断

1. `GET /api/v1/settings/public`：确认不需要人机验证或登录协议确认；读取失败、字段未知时停止，不盲发密码。
2. `POST /api/v1/auth/login`：JSON `{email,password}`，提取本次 access_token。
3. `GET /api/checkin/status`：使用 Bearer token；要求 `code === 0` 和有效状态字段。
4. 今日已签直接跳过；否则要求 `enabled` 和 `can_checkin` 均为 true，才 `POST /api/checkin`，无请求体。
5. 再读 `/api/checkin/status`。HTTP 409、超时、异常响应都不会自动重发 POST。若状态确认今日已领取，可报告已签；否则显示“结果未确认/待复核”。
6. `GET /api/v1/auth/me` 更新余额，失败不会覆盖已经确认的签到结果。

“当前余额”可能与奖励不简单对应，因为账号可能同时产生消费。未经认证的公开资源只能证明前端声明的接口契约，不能证明某个账号一定能登录。

## 时区、权限和限制

- cron 按 **Surge/设备时区**调度。网站签到日按北京时间划分，脚本采用服务器 `period_key` 判断，而不是手机日期。
- 避免在北京时间 00:00 附近运行；查询前后跨日时，脚本提示人工核对，不把新一天状态误判成前一天成功。
- `wake-system=true` 是 Surge iOS 的唤醒选项，**不保证在任何系统/后台/VPN状态下一定准时执行**。模块并非 Minis 的定时任务，也未替你安装或开启 Surge 设置。
- 使用支持 `auto-redirect` / `auto-cookie` 的 **Surge iOS 5.9.0+ 或 Mac 5.5.0+**，推荐最新版。旧版可能不执行安全选项，**不支持旧版，请勿运行**。模块参数编辑能力仍以你的版本为准。
- 若站点启用 Turnstile、腾讯/阿里验证码、二次验证或登录协议确认，模块停止并提示，不绕过、不自动同意。网页完成登录也不会自动把会话传给此模块；此时请网页签到，自动化流程需要另行适配。
- 一次运行最多一个签到 POST；不要并行手动运行多份相同账号模块。每次执行重新登录，不复用/刷新长期会话。

## 安全说明

- 只向固定 `https://sub.omniai.cc` 的白名单接口发请求，强制正常 TLS 校验，关闭自动重定向与自动 Cookie。
- access_token / refresh_token 不写持久化存储，不输出请求/响应全文或服务端原始错误。通知只显示掩码邮箱。
- 账号密码仍保存在 **Surge 模块参数/配置** 中；URI 编码不是加密。配置导出、同步、调试流量查看、截图都可能泄漏凭据，请自行保护。
- 离线编码页面无网络请求、无 localStorage，但输入结果仍在页面内存中。使用后清空并关闭，注意剪贴板残留；不要分享已填写状态。
- 本次制作未读取你的账号密码、浏览器令牌或其他应用凭据，未更改你的 Surge 配置。

## 验证

在装有 Node.js 的电脑上执行：

```sh
node --check omniai-checkin.js
node test.js
```

所有请求由 VM 中的 `$httpClient` 替身响应，不会发真实网络请求。覆盖正常签到、已签跳过、停用、验证要求、登录失败、接口字段异常、重复签到、超时、跨日、编码与脱敏等分支。

**尚未使用真实账号完成登录/签到，也未在 Surge 真机执行。** 首次导入后请以通知和网站签到日历为准；反馈问题时只提供脱敏日志，不提供账号、密码、token 或完整请求。
