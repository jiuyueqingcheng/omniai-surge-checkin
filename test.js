'use strict';
// 全部 HTTP 均为 VM mock，绝不访问站点；所有账号和 token 都是虚构测试值。
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const source = fs.readFileSync(__dirname + '/omniai-checkin.js', 'utf8');
const BASE = 'https://sub.omniai.cc';
const P = {settings:'/api/v1/settings/public',login:'/api/v1/auth/login',status:'/api/checkin/status',claim:'/api/checkin',me:'/api/v1/auth/me'};
const EMAIL = 'unit+surge@example.invalid';
const PASS = 'mock &p,a%s=+\\" 密码 ';
const TOKEN = 'TEST_ACCESS_NEVER_LOG';
const REFRESH = 'TEST_REFRESH_NEVER_LOG';
const ARG = 'email=' + encodeURIComponent(EMAIL) + '&password=' + encodeURIComponent(PASS) + '&enable=true&debug=true';
const settings = {turnstile_enabled:false,tencent_captcha_enabled:false,aliyun_captcha_enabled:false,login_agreement_enabled:false};
const state = {enabled:true,can_checkin:true,checked_in:false,period_key:'2026-12-07',amount:'100.000000',streak:2,month_count:2,month_total:'190',tomorrow_amount:'110',history:[]};
const signed = {...state,can_checkin:false,checked_in:true,streak:3,month_count:3,month_total:'290'};
function ok(name, data) { return {name,http:200,json:{code:0,data}}; }
function setting(s={}) { return ok('settings',{...settings,...s}); }
function login(s={}) { return ok('login',{access_token:TOKEN,refresh_token:REFRESH,user:{balance:200},...s}); }
function status(s={}) { return ok('status',{...state,...s}); }
function me(s={}) { return ok('me',{balance:'300.125',...s}); }
function prefix(s={}) { return [setting(),login(),status(s)]; }
async function run(responses, arg=ARG, runtime={}) {
  const queue = responses.slice(), calls=[], logs=[], notices=[], problems=[], timers=[];
  let doneCount=0;
  let pendingTimer=null;
  let complete;
  const done = new Promise(resolve=>complete=resolve);
  const request = method => (req, cb) => {
    calls.push({method,req});
    const next=queue.shift();
    try {
      assert(next,'Unexpected request '+req.url);
      assert.equal(req.url,BASE+P[next.name]);
      assert.equal(method,next.name==='login'||next.name==='claim'?'POST':'GET');
      assert.strictEqual(req['auto-redirect'],false);
      assert.strictEqual(req['auto-cookie'],false);
      assert.strictEqual(req.insecure,false);
      assert.equal(req.timeout,12);
      assert(!Object.prototype.hasOwnProperty.call(req.headers,'Cookie'));
      if (next.name==='settings'||next.name==='login') assert(!req.headers.Authorization);
      else assert.equal(req.headers.Authorization,'Bearer '+TOKEN);
      if (next.name==='claim') assert(!Object.prototype.hasOwnProperty.call(req,'body'));
      if (next.name==='login') assert.deepStrictEqual(JSON.parse(req.body),{email:EMAIL,password:PASS});
      if (next.name==='me') assert.equal(req.headers['X-User-UI-Request'],'1');
    } catch(e) { problems.push(e); }
    if (!next) { cb('Unexpected test request',{},''); return; }
    if (next.throw) throw new Error('transport '+TOKEN);
    if (next.noCallback) { const timer=pendingTimer; clearTimeout(timer.id); setImmediate(timer.fn); return; }
    setImmediate(()=>{
      const response=next.statusCode?{statusCode:next.http}:{status:next.http};
      const text=next.text!==undefined?next.text:JSON.stringify(next.json);
      cb(next.error||null,response,text);
      if(next.doubleCallback) cb('SECOND '+TOKEN,response,text);
    });
  };
  const context={
    $argument:arg,
    $httpClient:{get:request('GET'),post:request('POST')},
    $notification:{post:(...n)=>notices.push(n)},
    $done:()=>{doneCount++;timers.forEach(clearTimeout);complete();},
    console:{log:(...v)=>logs.push(v.join(' '))},
    setTimeout:(fn,ms)=>{const id=setTimeout(fn,ms);timers.push(id);pendingTimer={id,fn};return id;},clearTimeout
  };
  if (runtime.noClearTimeout) delete context.clearTimeout;
  vm.runInNewContext(source,context,{filename:'omniai-checkin.js',timeout:1000});
  await Promise.race([done,new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Script never finished')),2500);t.unref();})]);
  await new Promise(resolve=>setImmediate(resolve));
  if(problems.length) throw problems[0];
  assert.equal(doneCount,1,'$done must run once');
  assert.equal(queue.length,0,'Missing expected requests');
  const text=JSON.stringify({logs,notices});
  for(const secret of [EMAIL,PASS,TOKEN,REFRESH,encodeURIComponent(PASS)]) assert(!text.includes(secret),'Sensitive value leaked');
  assert(calls.filter(x=>x.req.url===BASE+P.claim).length<=1,'Repeated claim POST');
  return {calls,logs,notices,text};
}
const cases=[];
function test(name,fn){cases.push({name,fn});}
function has(r,s){assert(r.text.includes(s),'Missing expected text: '+s);}
function not(r,s){assert(!r.text.includes(s),'Unexpected text: '+s);}
test('成功登录、单次签到、复核及余额',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:'100.000000'}),status(signed),me()]);
  has(r,'今日签到已确认');has(r,'$100');has(r,'$300.125');has(r,'连续签到：3 天');has(r,'本月已领取：$290');
  assert.equal(r.calls.length,6);assert.equal(r.notices.length,1);
});
test('已签到不再提交POST',async()=>{const r=await run([...prefix(signed),me()]);has(r,'今日已签到');assert(!r.calls.some(x=>x.req.url===BASE+P.claim));});
test('签到关闭不POST',async()=>{const r=await run(prefix({enabled:false,can_checkin:false}));has(r,'签到已暂停');});
test('can_checkin=false不POST',async()=>{const r=await run(prefix({can_checkin:false}));has(r,'今日暂不可签到');});
test('三类人机验证均停止于公开设置',async()=>{
  for(const field of ['turnstile_enabled','tencent_captcha_enabled','aliyun_captcha_enabled']) has(await run([setting({[field]:true})]),'人机验证');
});
test('未知验证配置不提交密码',async()=>{has(await run([setting({turnstile_enabled:undefined})]),'验证设置无法确认');});
test('登录协议不自动同意',async()=>{has(await run([setting({login_agreement_enabled:true})]),'不代替你同意');});
test('设置读取失败不继续登录',async()=>{has(await run([{name:'settings',http:503,json:{code:503}}]),'读取站点设置失败');});
test('登录401隐藏错误正文',async()=>{const r=await run([setting(),{name:'login',http:401,json:{code:401,message:TOKEN}}]);has(r,'登录失败');});
test('登录业务码非零不当成功',async()=>{has(await run([setting(),{name:'login',http:200,json:{code:1,message:PASS}}]),'登录失败');});
test('二次验证码需要人工处理',async()=>{has(await run([setting(),login({requires_2fa:true,temp_token:REFRESH})]),'二次验证');});
test('缺少access_token不继续',async()=>{has(await run([setting(),login({access_token:undefined})]),'缺少有效 access_token');});
test('access_token空白拒绝',async()=>{has(await run([setting(),login({access_token:'x\r\ny'})]),'缺少有效 access_token');});
test('状态401不重复登录或签到',async()=>{has(await run([setting(),login(),{name:'status',http:401,json:{code:401}}]),'登录状态已失效');});
test('状态HTML不盲签',async()=>{has(await run([setting(),login(),{name:'status',http:200,text:'<html>captcha</html>'}]),'有效 JSON');});
test('状态schema严格检查',async()=>{
  for(const bad of [{checked_in:'false'},{can_checkin:1},{enabled:undefined},{period_key:'2026-02-30'},{period_key:REFRESH}]) has(await run(prefix(bad)),'状态字段异常');
});
test('POST成功但状态未确认不能报确认成功',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:100}),status(),me()]);has(r,'接口成功，待复核');not(r,'今日签到已确认');not(r,'今日已领取');has(r,'接口回报奖励');
});
test('POST成功但复核网络失败保持待复核',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:100}),{name:'status',http:0,error:'SECRET '+TOKEN},me()]);has(r,'待复核');not(r,'今日签到已确认');
});
test('409必须有状态确认才判已签到',async()=>{
  const r=await run([...prefix(),{name:'claim',http:409,json:{code:409}},status(signed),me()]);has(r,'今日已签到');has(r,'服务器状态已确认');
});
test('409但状态未确认不能报成功',async()=>{
  const r=await run([...prefix(),{name:'claim',http:409,json:{code:409}},status(),me()]);has(r,'签到结果未确认');not(r,'今日已领取');
});
test('POST超时但状态确认可报告今日已签',async()=>{
  const r=await run([...prefix(),{name:'claim',http:0,error:'timeout '+PASS},status(signed),me()]);has(r,'今日签到已确认');has(r,'提交回执未确认成功');
});
test('POST未返回时超时兜底且不重发',async()=>{
  const r=await run([...prefix(),{name:'claim',http:0,noCallback:true},status(),me()]);has(r,'超时');has(r,'签到结果未确认');
});
test('POST transport抛异常且不泄漏原文',async()=>{
  const r=await run([...prefix(),{name:'claim',http:0,throw:true},status(),me()]);has(r,'网络异常');
});
test('POST业务失败不相信amount',async()=>{
  const r=await run([...prefix(),{name:'claim',http:200,json:{code:1,data:{amount:999}}},status(),me()]);has(r,'签到结果未确认');not(r,'$999');
});
test('跨日不能把新一天状态算本次成功',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:100}),status({...signed,period_key:'2026-12-08'}),me()]);has(r,'跨日结果需核对');not(r,'今日签到已确认');not(r,'今日已领取');
});
test('余额查询失败不覆盖已确认签到',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:100}),status(signed),{name:'me',http:500,json:{code:500}}]);has(r,'今日签到已确认');has(r,'余额查询未成功');
});
test('零奖励零余额可正确显示',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:0}),status({...signed,amount:0}),me({balance:0})]);has(r,'今日已领取：$0');has(r,'当前余额：$0');
});
test('金额字段拒绝任意文本与空值',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:TOKEN}),status({...signed,amount:null,month_total:PASS,tomorrow_amount:REFRESH}),me({balance:null})]);not(r,'今日已领取：');has(r,'余额查询未成功');
});
test('关闭签到开关零请求零通知',async()=>{
  const r=await run([],'enable=false&debug=true');assert.equal(r.calls.length,0);assert.equal(r.notices.length,0);
});
test('缺失凭据不能发送请求',async()=>{has(await run([],''),'填写 OmniAI');});
test('参数特殊字符完整保留不丢加号与空格',async()=>{
  // run()会校验登录JSON中的email/password与原始复杂字符串逐字一致。
  await run([...prefix(signed),me()]);
});
test('未知、重复、坏编码与非法开关拒绝',async()=>{
  for(const arg of [ARG+'&foo=bar',ARG+'&email=x',ARG+'&raw', 'email=%zz&password=x','enable=maybe']) has(await run([],arg),'未完成签到');
});
test('状态使用站点日期不依赖手机时区日期',async()=>{
  const r=await run([...prefix({...signed,period_key:'2030-01-01'}),me()]);has(r,'2030-01-01（站点北京时间）');
});
test('重定向不转发凭据且可识别',async()=>{
  const r=await run([setting(),{name:'login',http:302,text:'redirect '+TOKEN}]);has(r,'重定向');
});
test('429限流不自动重试',async()=>{
  const r=await run([...prefix(),{name:'claim',http:429,json:{code:429}},status(),me()]);has(r,'频率限制');
});
test('HTTP statusCode响应字段兼容',async()=>{
  const responses=[...prefix(signed),me()].map(x=>({...x,statusCode:true}));has(await run(responses),'今日已签到');
});
test('回调重复不重复通知与done',async()=>{
  const responses=[...prefix(),ok('claim',{amount:100}),status(signed),me()].map(x=>({...x,doubleCallback:true}));
  const r=await run(responses);assert.equal(r.notices.length,1);
});
test('403拒绝不绕过或重发',async()=>{
  const r=await run([...prefix(),{name:'claim',http:403,json:{code:403,message:TOKEN}},status(),me()]);has(r,'被拒绝');has(r,'签到结果未确认');
});
test('模块模板参数可完整替换且绑定审核后的HTTPS脚本',async()=>{
  const module=fs.readFileSync(__dirname+'/OmniAI.sgmodule','utf8');
  const line=module.split('\n').find(x=>x.startsWith('#!arguments='));
  const params={};
  for(const field of line.slice(12).split(',')){const i=field.indexOf(':');params[field.slice(0,i)]=field.slice(i+1);}
  params.email=encodeURIComponent(EMAIL);params.password=encodeURIComponent(PASS);
  const rendered=module.replace(/\{\{\{([A-Za-z0-9_]+)\}\}\}/g,(_,key)=>{assert(Object.hasOwn(params,key));return params[key];});
  assert(!rendered.includes('{{{'));
  const script=rendered.split('\n').find(x=>x.startsWith('OmniAI签到 ='));
  assert(script.includes('cronexp="0 9 * * *"'));
  assert(script.includes('script-path=https://cdn.jsdelivr.net/gh/jiuyueqingcheng/omniai-surge-checkin@4c224ea89b8dffe8bf4137376bcd990d51b58c01/omniai-checkin.js'));
  assert(script.includes('timeout=90,wake-system=true'));
  assert(!module.includes('[MITM]'));assert(!module.includes('[URL Rewrite]'));
  const argument=script.match(/,argument=([^,]+),timeout=/)[1];
  const r=await run([...prefix(signed),me()],argument);has(r,'今日已签到');
});
test('离线编码工具保留密码且可清空、不联网',async()=>{
  const html=fs.readFileSync(__dirname+'/encode-parameters.html','utf8');
  assert(html.includes("connect-src 'none'"));assert(html.includes("form-action 'none'"));
  const js=html.match(/<script>([\s\S]+)<\/script>/)[1];
  const elements={};
  for(const key of ['email','password','outEmail','outPassword','encode','clear','status'])elements[key]={value:'',textContent:''};
  elements.email.value=EMAIL;elements.password.value=PASS;
  vm.runInNewContext(js,{document:{getElementById:id=>elements[id]},fetch:()=>{throw Error('Unexpected network');}},{timeout:1000});
  elements.encode.onclick();
  assert.equal(decodeURIComponent(elements.outEmail.value),EMAIL);
  assert.equal(decodeURIComponent(elements.outPassword.value),PASS);
  assert.equal(elements.password.value,'');
  for(const key of ['outEmail','outPassword'])assert(!/[&,#'"\s]/.test(elements[key].value));
  elements.clear.onclick();
  for(const key of ['email','password','outEmail','outPassword'])assert.equal(elements[key].value,'');
});
test('JSC没有clearTimeout仍正常完成与处理超时',async()=>{
  const r=await run([...prefix(),ok('claim',{amount:100}),status(signed),me()],ARG,{noClearTimeout:true});has(r,'今日签到已确认');
  const timeout=await run([...prefix(),{name:'claim',http:0,noCallback:true},status(),me()],ARG,{noClearTimeout:true});has(timeout,'签到结果未确认');
});
(async()=>{
  let passed=0;
  for(const c of cases){await c.fn();passed++;console.log('PASS '+String(passed).padStart(2,'0')+' '+c.name);}
  console.log('\n'+passed+'/'+cases.length+' passed · 所有网络请求均为模拟 · 未执行真实登录/签到');
})().catch(e=>{console.error(e);process.exitCode=1;});
