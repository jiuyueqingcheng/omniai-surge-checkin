# OmniAI 1.0.0 发布验证

2026-12-07T11:19:40+08:00

所有请求均为离线 VM mock；未执行真实登录/签到、未在 Surge 实机运行。

独立审查发现的 JSC clearTimeout 缺失问题已修复，并纳入回归；旧 Surge 版本不支持，配置/流量查看的凭据保护仍由使用者负责。

```text
$ node --check omniai-checkin.js

$ node --check test.js

$ node test.js
PASS 01 成功登录、单次签到、复核及余额
PASS 02 已签到不再提交POST
PASS 03 签到关闭不POST
PASS 04 can_checkin=false不POST
PASS 05 三类人机验证均停止于公开设置
PASS 06 未知验证配置不提交密码
PASS 07 登录协议不自动同意
PASS 08 设置读取失败不继续登录
PASS 09 登录401隐藏错误正文
PASS 10 登录业务码非零不当成功
PASS 11 二次验证码需要人工处理
PASS 12 缺少access_token不继续
PASS 13 access_token空白拒绝
PASS 14 状态401不重复登录或签到
PASS 15 状态HTML不盲签
PASS 16 状态schema严格检查
PASS 17 POST成功但状态未确认不能报确认成功
PASS 18 POST成功但复核网络失败保持待复核
PASS 19 409必须有状态确认才判已签到
PASS 20 409但状态未确认不能报成功
PASS 21 POST超时但状态确认可报告今日已签
PASS 22 POST未返回时超时兜底且不重发
PASS 23 POST transport抛异常且不泄漏原文
PASS 24 POST业务失败不相信amount
PASS 25 跨日不能把新一天状态算本次成功
PASS 26 余额查询失败不覆盖已确认签到
PASS 27 零奖励零余额可正确显示
PASS 28 金额字段拒绝任意文本与空值
PASS 29 关闭签到开关零请求零通知
PASS 30 缺失凭据不能发送请求
PASS 31 参数特殊字符完整保留不丢加号与空格
PASS 32 未知、重复、坏编码与非法开关拒绝
PASS 33 状态使用站点日期不依赖手机时区日期
PASS 34 重定向不转发凭据且可识别
PASS 35 429限流不自动重试
PASS 36 HTTP statusCode响应字段兼容
PASS 37 回调重复不重复通知与done
PASS 38 403拒绝不绕过或重发
PASS 39 模块模板参数可完整替换且绑定审核后的HTTPS脚本
PASS 40 离线编码工具保留密码且可清空、不联网
PASS 41 JSC没有clearTimeout仍正常完成与处理超时

41/41 passed · 所有网络请求均为模拟 · 未执行真实登录/签到

```
