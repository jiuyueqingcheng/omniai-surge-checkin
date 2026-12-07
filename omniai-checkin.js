/*
 * OmniAI 每日签到 · Surge · v1.0.0
 * 目标固定为 https://sub.omniai.cc ，不是模型 API Key 签到。
 * 设计参考 jiuyueqingcheng/myapi-surge-checkin；根据 OmniAI 公开前端重新实现。
 * 参数：email=<URI编码邮箱>&password=<URI编码密码>&enable=true&debug=false
 * 仅本次内存使用登录 token；不写 persistentStore，不捕获浏览器凭据。
 */
'use strict';
const OMNI = 'https://sub.omniai.cc';
const PAGE = OMNI + '/custom/daily-checkin';
const PATHS = {
  settings: '/api/v1/settings/public', login: '/api/v1/auth/login',
  status: '/api/checkin/status', claim: '/api/checkin', me: '/api/v1/auth/me'
};
let debug = false;
let accountLabel = '';
let finished = false;
function finish() { if (!finished) { finished = true; $done(); } }
function safeError(text) { const e = new Error(text); e.safe = true; return e; }
function log(text) { if (debug) console.log('[OmniAI] ' + text); }
function notify(title, lines) {
  $notification.post('OmniAI 每日签到', title,
    (accountLabel ? '账号：' + accountLabel + '\n' : '') + lines.filter(Boolean).join('\n'),
    {url: PAGE});
}
function args() {
  const raw = typeof $argument === 'string' ? $argument : '';
  const out = {};
  for (const part of raw.split('&')) {
    if (!part) continue;
    const pos = part.indexOf('=');
    if (pos <= 0) throw safeError('参数格式不正确；请按说明对邮箱、密码做 URI 编码。');
    let key, value;
    try { key = decodeURIComponent(part.slice(0, pos)); value = decodeURIComponent(part.slice(pos + 1)); }
    catch (_) { throw safeError('参数编码无效；含 % 的密码也需要先做 URI 编码。'); }
    if (!['email', 'password', 'enable', 'debug'].includes(key) || Object.prototype.hasOwnProperty.call(out, key)) {
      throw safeError('参数重复或未知；密码含 &、逗号等特殊字符时请先做 URI 编码。');
    }
    out[key] = value;
  }
  for (const key of ['enable', 'debug']) {
    if (out[key] !== undefined && !/^(true|false)$/i.test(out[key])) throw safeError('开关参数只能填写 true 或 false。');
  }
  out.enable = out.enable === undefined || out.enable.toLowerCase() === 'true';
  out.debug = out.debug !== undefined && out.debug.toLowerCase() === 'true';
  return out;
}
function isObject(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
function amount(x) {
  if (typeof x !== 'number' && !(typeof x === 'string' && /^\d+(?:\.\d+)?$/.test(x))) return null;
  const n = Number(x);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function money(x) {
  const n = amount(x);
  return n === null ? '' : '$' + n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}
function dateKey(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function successful(r) { return !r.error && r.status >= 200 && r.status < 300 && isObject(r.json) && r.json.code === 0 && isObject(r.json.data); }
function checkedState(r) {
  if (!successful(r)) return null;
  const s = r.json.data;
  return typeof s.checked_in === 'boolean' && typeof s.enabled === 'boolean' &&
    typeof s.can_checkin === 'boolean' && dateKey(s.period_key) ? s : null;
}
function reason(r, stage) {
  if (r.error) return stage + '网络异常或超时；未自动重试。';
  if (r.status === 401) return stage === '登录' ? '登录失败：请在网站检查邮箱、密码及账号状态。' : '登录状态已失效；本次不重复登录或提交签到。';
  if (r.status === 403) return stage + '被拒绝：可能是账号限制、验证要求或签到暂停，请到网站核对。';
  if (r.status === 429) return stage + '触发频率限制；请稍后再运行。';
  if (r.status >= 300 && r.status < 400) return stage + '遇到重定向；已停止，未向其他地址转发凭据。';
  if (!isObject(r.json)) return stage + '未返回有效 JSON；可能有网页验证或接口变更。';
  return stage + '失败（HTTP ' + r.status + '）；请在网站核对。';
}
function request(method, path, token, body) {
  if (!Object.keys(PATHS).some(k => PATHS[k] === path)) throw safeError('请求地址不在允许列表中。');
  return new Promise(resolve => {
    const headers = {Accept: 'application/json', 'Accept-Language': 'zh-CN', 'Cache-Control': 'no-cache'};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (path === PATHS.me) headers['X-User-UI-Request'] = '1';
    const options = {url: OMNI + path, headers, timeout: 12, insecure: false, 'auto-redirect': false, 'auto-cookie': false};
    if (body !== undefined) { options.body = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
    let settled = false;
    const settle = r => { if (settled) return; settled = true; if (typeof clearTimeout === 'function') clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => settle({error: true, status: 0, json: null}), 13000);
    try {
      $httpClient[method.toLowerCase()](options, (error, response, text) => {
        if (settled) return;
        const rawStatus = response && (response.status || response.statusCode);
        const status = Number(rawStatus) || 0;
        let json = null;
        try { json = JSON.parse(text); } catch (_) {}
        // 不输出响应正文、错误原文、请求头、邮箱、密码或任何 token。
        log(method + ' ' + path + ' → HTTP ' + status + (error ? '，网络异常' : ''));
        settle({error: !!error, status, json});
      });
    } catch (_) { settle({error: true, status: 0, json: null}); }
  });
}
function stats(s) {
  if (!s) return [];
  const lines = [];
  if (Number.isSafeInteger(s.streak) && s.streak >= 0) lines.push('连续签到：' + s.streak + ' 天');
  if (Number.isSafeInteger(s.month_count) && s.month_count >= 0) lines.push('本月签到：' + s.month_count + ' 天');
  if (money(s.month_total)) lines.push('本月已领取：' + money(s.month_total) + ' 站内额度');
  if (s.enabled && money(s.tomorrow_amount)) lines.push('明日继续签到预计：' + money(s.tomorrow_amount) + '（以站点实际为准）');
  return lines;
}
async function balance(token) {
  const r = await request('GET', PATHS.me, token);
  if (successful(r) && money(r.json.data.balance)) return '当前余额：' + money(r.json.data.balance) + ' 站内额度';
  return '余额查询未成功；不影响上述签到结果。';
}
async function main() {
  const config = args();
  debug = config.debug;
  if (!config.enable) { log('签到开关已关闭；没有发送请求。'); return; }
  const email = (config.email || '').trim();
  const password = config.password || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || /^(请填写密码|YOUR_PASSWORD)$/.test(password) || /\{\{\{/.test(email + password)) {
    throw safeError('请在模块参数中填写 OmniAI 登录邮箱和密码；不要填写模型 API Key。');
  }
  accountLabel = email.slice(0, 1) + '***@' + email.split('@')[1].slice(0, 1) + '***';
  const settings = await request('GET', PATHS.settings);
  if (!successful(settings)) throw safeError(reason(settings, '读取站点设置'));
  const flags = settings.json.data;
  if (['turnstile_enabled', 'tencent_captcha_enabled', 'aliyun_captcha_enabled'].some(k => flags[k] !== false)) {
    throw safeError('站点启用了人机验证，或验证设置无法确认；本次不提交密码，请在网页登录。');
  }
  if (flags.login_agreement_enabled !== false) throw safeError('站点登录协议需要确认或设置无法识别；请先在网页查看，不代替你同意。');
  const login = await request('POST', PATHS.login, null, {email, password});
  if (!successful(login)) throw safeError(reason(login, '登录'));
  const auth = login.json.data;
  if (auth.requires_2fa === true) throw safeError('账号需要二次验证；本模块不处理验证码，请在网页完成登录与签到。');
  const token = auth.access_token;
  if (typeof token !== 'string' || !token || /\s/.test(token)) throw safeError('登录响应缺少有效 access_token；请检查网站登录流程是否变化。');
  const beforeResponse = await request('GET', PATHS.status, token);
  const before = checkedState(beforeResponse);
  if (!before) throw safeError(successful(beforeResponse) ? '签到状态字段异常；为避免误操作，本次未提交签到。' : reason(beforeResponse, '查询签到状态'));
  const dayLine = '签到日期：' + before.period_key + '（站点北京时间）';
  if (before.checked_in) {
    notify('ℹ️ 今日已签到', [dayLine, money(before.amount) ? '今日已领取：' + money(before.amount) + ' 站内额度' : '',
      '服务器状态已确认，本次未重复提交。', ...stats(before), await balance(token)]);
    return;
  }
  if (!before.enabled || !before.can_checkin) {
    notify(!before.enabled ? '⏸ 签到已暂停' : 'ℹ️ 今日暂不可签到', [dayLine, '服务器未开放签到，本次未提交。']);
    return;
  }
  // 一轮最多提交一次；超时、冲突、响应异常均不重发 POST。
  const claim = await request('POST', PATHS.claim, token);
  const accepted = successful(claim);
  const afterResponse = await request('GET', PATHS.status, token);
  const after = checkedState(afterResponse);
  const sameDay = after && after.period_key === before.period_key;
  const confirmed = sameDay && after.checked_in === true;
  const reward = accepted ? money(claim.json.data.amount) : '';
  let title, detail;
  if (confirmed) {
    title = claim.status === 409 ? 'ℹ️ 今日已签到' : '✅ 今日签到已确认';
    detail = accepted ? '签到接口及状态查询均已确认。' : '提交回执未确认成功，但服务器状态已确认今日领取；未重复提交。';
    if (claim.status === 409) detail = '接口报告重复签到，且服务器状态已确认。';
  } else if (after && !sameDay) {
    title = '⚠️ 跨日结果需核对';
    detail = '查询前后站点日期不同，请到签到日历核对；没有再次提交。';
  } else if (accepted) {
    title = '⚠️ 接口成功，待复核';
    detail = after ? '接口返回成功，但状态暂未确认今日领取；没有再次提交。' : '接口返回成功，但状态复核失败；没有再次提交。';
  } else {
    title = '⚠️ 签到结果未确认';
    detail = claim.status === 409 ? '接口报告重复签到，但未取得状态确认；请到网页核对。' : reason(claim, '提交签到');
    detail += ' 本次不重发签到请求。';
  }
  // checked_in=false 时 amount 是“可领取”，绝不显示成“已领取”。
  const earned = confirmed && money(after.amount) ? '今日已领取：' + money(after.amount) + ' 站内额度' :
    reward ? '接口回报奖励：' + reward + ' 站内额度（以到账记录为准）' : '';
  notify(title, [dayLine, detail, earned, ...(confirmed ? stats(after) : []), await balance(token)]);
}
main().catch(e => {
  notify('❌ 未完成签到', [e && e.safe ? e.message : '脚本运行异常；未输出敏感错误内容，请核对参数或更新脚本。']);
}).finally(finish);
