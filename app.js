/**
 * app.js — 全局入口
 */
var api = require('./utils/api');
var cats = require('./utils/cats');
var CMAP = cats.CMAP;

App({
  globalData: {
    recs: [],        // 所有账单记录
    budget: 0,       // 月预算（0 表示未设置）
    loaded: false    // 数据是否已从本地加载
  },

  onLaunch: function() {
    this._loadLocal();
    this._initCloud();
  },

  /* 从本地存储加载数据 */
  _loadLocal: function() {
    try {
      var recs   = wx.getStorageSync('jz_recs')   || [];
      var budget = wx.getStorageSync('jz_budget') || 0;
      var normalized = normalizeExistingRecordsWithMeta(recs);
      this.globalData.recs   = normalized.records;
      this.globalData.budget = budget;
      this.globalData.loaded = true;
      if (normalized.changed) this.saveLocal();
    } catch(e) {
      this.globalData.recs   = [];
      this.globalData.budget = 0;
      this.globalData.loaded = true;
    }
  },

  /* 云同步初始化 */
  _initCloud: function() {
    var self = this;
    if (!api.apiReady()) return;
    api.login().then(function(userInfo) {
      if (!userInfo) return;
      if (typeof userInfo.budget === 'number') {
        self.globalData.budget = userInfo.budget;
        self.saveLocal();
      }
      // 拉取服务端数据并与本地合并
      api.pullRecords().then(function(res) {
        if (!res || res.code !== 0) return;
        var serverNormalized = normalizeExistingRecordsWithMeta(res.data || []);
        serverNormalized.removedIds.forEach(function(id) { api.syncDel(id); });
        serverNormalized.changedRecords.forEach(function(r) { api.replaceRecord(r.id, r); });
        var serverRecs = serverNormalized.records;
        var localRecs  = self.globalData.recs;
        // 以服务端为准，补入本地独有记录
        var serverIds  = {};
        serverRecs.forEach(function(r){ serverIds[r.id] = true; });
        var onlyLocal  = localRecs.filter(function(r){ return !serverIds[r.id]; });
        if (onlyLocal.length > 0) {
          api.batchSync(onlyLocal);
        }
        var merged = serverRecs.concat(onlyLocal);
        merged.sort(function(a,b){ return b.time - a.time; });
        self.globalData.recs = normalizeExistingRecords(merged);
        self.saveLocal();
        // 通知已打开的页面刷新
        var pages = getCurrentPages();
        pages.forEach(function(p){
          if (typeof p.refreshHome === 'function') p.refreshHome();
          if (typeof p.refreshStats === 'function') p.refreshStats();
        });
      });
    });
  },

  /* 持久化到本地 */
  saveLocal: function() {
    try {
      wx.setStorageSync('jz_recs',   this.globalData.recs);
      wx.setStorageSync('jz_budget', this.globalData.budget);
    } catch(e) {}
  },

  /* 生成唯一 ID */
  genId: function() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
});

function normalizeExistingRecords(recs) {
  return normalizeExistingRecordsWithMeta(recs).records;
}

function normalizeExistingRecordsWithMeta(recs) {
  var meta = {
    records: [],
    removedIds: [],
    changedRecords: [],
    changed: false
  };
  (recs || []).forEach(function(r) {
    if (!r) return r;
    var name = String(r.name || '').trim();
    if (isBadRecordName(name)) {
      if (r.id) meta.removedIds.push(r.id);
      meta.changed = true;
      return;
    }
    var cleaned = cleanDirtyName(name, r.catId);
    if (cleaned === name) {
      meta.records.push(r);
      return;
    }
    var next = Object.assign({}, r, { name: cleaned });
    meta.records.push(next);
    if (next.id) meta.changedRecords.push(next);
    meta.changed = true;
  });
  return meta;
}

function cleanDirtyName(name, catId) {
  var m = name.match(/人均的(.+)$/);
  if (m && m[1]) return m[1];
  var cleaned = name
    .replace(/^大?吃了?一顿人均的/, '')
    .replace(/^玩了?一?场?/, '')
    .replace(/^(吃了|吃|买了|买|花了|花|去了|去|付了|付|支付了|支付|用了|用|消费了|消费)$/, '');
  if (cleaned) return cleaned;
  var cat = CMAP[catId] || CMAP.other;
  return cat.name;
}

function isBadRecordName(name) {
  return /^(个人|人)$/.test(name);
}
