/**
 * utils/api.js — 服务端 HTTP 封装
 *
 * 配置 API_BASE 后启用云同步，留空则纯本地模式
 */

var API_BASE = 'http://jizhang-api.51vchat.com'; // 测试服务地址

function apiReady() {
  return !!API_BASE;
}

function getToken() {
  try { return wx.getStorageSync('jz_token') || ''; } catch(e) { return ''; }
}

function setToken(t) {
  try { wx.setStorageSync('jz_token', t); } catch(e) {}
}

/* 通用请求（返回 Promise） */
function request(method, path, data) {
  return new Promise(function(resolve) {
    wx.request({
      url: API_BASE + path,
      method: method,
      data: data || {},
      header: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + getToken()
      },
      success: function(res) { resolve(res.data); },
      fail: function(err) {
        console.warn('[API]', method, path, err);
        resolve(null);
      }
    });
  });
}

/* 微信登录 → 换 token */
function login() {
  if (!apiReady()) return Promise.resolve(null);
  return new Promise(function(resolve) {
    wx.login({
      success: function(res) {
        if (!res.code) { resolve(null); return; }
        request('POST', '/api/auth/login', { code: res.code }).then(function(r) {
          if (r && r.code === 0) {
            setToken(r.data.token);
            resolve(r.data);
          } else {
            resolve(null);
          }
        });
      },
      fail: function() { resolve(null); }
    });
  });
}

function syncAdd(r) {
  if (!apiReady() || !getToken()) return Promise.resolve(null);
  return request('POST', '/api/records', {
    id: r.id, catId: r.catId, name: r.name, amount: r.amount, time: r.time
  });
}

function syncDel(id) {
  if (!apiReady() || !getToken()) return Promise.resolve(null);
  return request('DELETE', '/api/records/' + id);
}

function syncBudget(val) {
  if (!apiReady() || !getToken()) return Promise.resolve(null);
  return request('PUT', '/api/budget', { budget: val });
}

function replaceRecord(id, r) {
  if (!apiReady() || !getToken()) return Promise.resolve(null);
  return syncDel(id).then(function() {
    return syncAdd(r);
  });
}

function normalizeRecord(r) {
  if (!r) return null;
  return {
    id: r.id,
    catId: r.catId || r.cat_id || 'other',
    name: r.name || '',
    amount: Number(r.amount) || 0,
    time: Number(r.time) || Date.now()
  };
}

function pullRecords() {
  return request('GET', '/api/records?limit=200').then(function(res) {
    if (!res || res.code !== 0) return res;
    var raw = Array.isArray(res.data) ? res.data : (res.data && res.data.list) || [];
    var list = raw.map(normalizeRecord).filter(function(r) { return !!r && !!r.id; });
    return {
      code: 0,
      data: list,
      total: res.data && typeof res.data.total === 'number' ? res.data.total : list.length
    };
  });
}

function batchSync(records) {
  return request('POST', '/api/records/sync', { records: records });
}

module.exports = {
  apiReady: apiReady,
  login: login,
  syncAdd: syncAdd,
  syncDel: syncDel,
  replaceRecord: replaceRecord,
  syncBudget: syncBudget,
  pullRecords: pullRecords,
  batchSync: batchSync,
  normalizeRecord: normalizeRecord
};
