# OmniAI 公开接口核对记录

核对日期：2026-12-07（UTC+8）。仅 GET 公开页面、公开脚本、公开设置和未带凭据的状态接口；**没有任何真实/虚构账号登录 POST，也没有签到 POST**。本次未提取浏览器 Cookie 或本地存储。

## 页面与契约依据

1. https://sub.omniai.cc/custom/daily-checkin 是 Sub2API 的鉴权路由。公开设置的 `custom_menu_items` 把 `daily-checkin` 映射到同源 https://sub.omniai.cc/checkin/。
2. https://sub.omniai.cc/api/v1/settings/public 使用 `{code:0,message,data}`。调查时三类验证码、登录协议、TOTP均关闭，`server_timezone=Asia/Shanghai`。运行时仍会重新读取，不能把本次配置写死。
3. https://sub.omniai.cc/assets/LoginView-CKt2CA0b.js：邮箱密码 JSON，条件性携带验证码字段；遇 `requires_2fa` 展示二次验证，不代表普通登录已完成。
4. https://sub.omniai.cc/assets/index-DMg62JAm.js：API 前缀 `/api/v1`，`POST /auth/login`，成功数据含 `access_token`、`refresh_token`、`user`；后续 Bearer 鉴权。`GET /auth/me` 需 `X-User-UI-Request: 1`（本站前端在用户界面请求里添加），用于读取用户余额。前端支持刷新令牌，本模块不保存/使用刷新令牌，而是每轮重新登录。
5. https://sub.omniai.cc/checkin/calendar.js?v=calendar-20261203：
   - `GET /api/checkin/status`（可选 month），`POST /api/checkin` **无 body**，Authorization Bearer。
   - HTTP 2xx 且 `code===0` 才返回 `data`。
   - 状态字段：`enabled`、`can_checkin`、`checked_in`、`period_key`、`amount`、`streak`、`month_count`、`month_total`、`tomorrow_amount`、`next_reset_at`、`history`（date/amount/at）。
   - 状态 `amount` 在未签时表示“可领取”，已签时才表示“已领取”。
   - POST 的奖励是 `data.amount`，不是 `quota_awarded`。
   - HTTP 401为未登录/失效，409为重复，403为暂停或账号权限问题。前端在 POST 后会刷新状态，本模块进一步区分“接口成功”和“状态确认”。
6. 不带凭据的 `GET /api/checkin/status` 实际返回 HTTP 401、`{"code":401,"message":"请先登录"}`。这只是鉴权保护的证据，不是认证后返回结构的实测。

## 参考仓库与官方文档

参考仓库固定版本：
https://github.com/jiuyueqingcheng/myapi-surge-checkin/commit/3be0166db23e70d33ffae62084b08f0c8722a7e3

借鉴参数表、可配置 cron、先查后签和简短通知的组织方式。该仓库无 LICENSE，故不复制其主体代码或 Env 库；本模块根据本站公开协议独立实现。其 New-API 认证与额度规则不能用于本站。

Surge 官方：
- https://manual.nssurge.com/scripting/overview.html
- https://manual.nssurge.com/profile/module.html
- https://manual.nssurge.com/scripting/cron.html
- https://manual.nssurge.com/scripting/api.html

`script-path` 支持相对 profile 配置目录的本地路径以及 HTTPS URL。`insecure:false`、`auto-redirect:false`、`auto-cookie:false` 为请求对象顶层字段，后两项依赖 iOS 5.9.0+ / Mac 5.5.0+。本模块不使用未被当前官方文档证实的 `no-redirect`。

## 证据摘要哈希（SHA-256）

- calendar.js：`b45c97089291b41296a024cfe818daeec154a3d68f6779b28f37f48f2b4a56ed`
- LoginView-CKt2CA0b.js：`8fe9dc6e16123b673cbca86b3a9d6ab6156af96c336584ee7d3536a18e840bf0`
- index-DMg62JAm.js：`1d500029f70875f83f04e92f5e023c8a059c540552db6c42e4817a08c90d6679`

原始公开文件保留在制作工作区 research/ 与 reference/，不混入安装压缩包。它们只是研究资料，不是模块依赖。

## 验证边界

Node VM 使用人工构造、匹配上述前端契约的 fixture，测试不联网。通过模拟测试**不等于**真实账号可登录、真实奖励已到账或 Surge 已实机验证。目标站点如改变接口/验证方式，需重新适配，不做绕过。
