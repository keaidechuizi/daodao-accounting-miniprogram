// pages/add/add.js
var app  = getApp();
var api  = require('../../utils/api');
var cats = require('../../utils/cats');
var parse = require('../../utils/parse');
var CATS = cats.CATS;
var CMAP = cats.CMAP;

Page({
  data: {
    inputText: '',
    messages: [],
    draftRecs: [],
    hasDraft: false,
    allCats: CATS,
    scrollTarget: '',
    scrollTop: 0,
    composerBottom: 'calc(20rpx + env(safe-area-inset-bottom))'
  },

  onLoad: function() {
    var session = app.globalData.addSession || readStoredSession();
    if (session && session.draftRecs && session.draftRecs.length) {
      this.setData({
        inputText: session.inputText || '',
        messages: getVisibleSessionMessages(session.messages),
        draftRecs: session.draftRecs || [],
        hasDraft: !!(session.draftRecs && session.draftRecs.length)
      });
      this._scrollToBottom();
      return;
    }
    this.setData({ messages: [{ role: 'bot', text: '说一句就能记账。' }] });
    this._persistSession();
    this._scrollToBottom();
  },

  onUnload: function() {
    this._persistSession();
  },

  onInput: function(e) { this.setData({ inputText: e.detail.value }); },

  onComposerFocus: function() {
    this._scrollToBottom();
  },

  onComposerBlur: function() {
    this.setData({ composerBottom: 'calc(20rpx + env(safe-area-inset-bottom))' });
  },

  onKeyboardHeightChange: function(e) {
    var h = e && e.detail ? Number(e.detail.height || 0) : 0;
    this.setData({
      composerBottom: h > 0 ? (h + 8) + 'px' : 'calc(20rpx + env(safe-area-inset-bottom))'
    });
    this._scrollToBottom();
  },

  onSend: function() {
    var text = this.data.inputText.trim();
    if (!text) return;
    var handled = this._tryApplyCorrection(text);
    var messages = this.data.messages.concat([{ role: 'user', text: text }]);

    if (handled) {
      messages.push({ role: 'bot', text: '已帮你更新待确认记录，检查后保存即可。' });
      this.setData({ messages: keepRecentMessages(messages), inputText: '' });
      this._persistSession();
      this._scrollToBottom();
      return;
    }
    if (isCorrectionText(text)) {
      messages.push({ role: 'bot', text: '当前没有可修改的待确认记录，请先输入一笔账。' });
      this.setData({ messages: keepRecentMessages(messages), inputText: '' });
      this._persistSession();
      this._scrollToBottom();
      return;
    }

    var entries = parse.parseEntries(text);
    if (!entries.length) {
      messages.push({ role: 'bot', text: '未识别到金额，请包含数字，例如“咖啡20”。' });
      this.setData({ messages: keepRecentMessages(messages), inputText: '' });
      this._persistSession();
      this._scrollToBottom();
      return;
    }

    var draftRecs = entries.map(function(entry) {
      return formatDraft(entry);
    });
    messages.push({
      role: 'bot',
      text: draftRecs.length > 1 ? '我拆成了 ' + draftRecs.length + ' 笔，先放到待确认。' : '我识别出 1 笔，先放到待确认。'
    });
    this.setData({
      messages: keepRecentMessages(messages),
      draftRecs: draftRecs,
      hasDraft: draftRecs.length > 0,
      inputText: ''
    });
    this._persistSession();
    this._scrollToBottom();
  },

  onName: function(e) {
    this._updateDraft(e.currentTarget.dataset.index, { name: e.detail.value });
  },

  onAmt: function(e) {
    this._updateDraft(e.currentTarget.dataset.index, { amtStr: normalizeAmountInput(e.detail.value) });
  },

  onDate: function(e) {
    var idx = e.currentTarget.dataset.index;
    var ds = e.detail.value;
    var p = ds.split('-');
    var draft = this.data.draftRecs[idx];
    var d = new Date(draft._ts || Date.now());
    d.setFullYear(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    this._updateDraft(idx, { dateStr: ds, _ts: d.getTime() });
  },

  onCat: function(e) {
    this._updateDraft(e.currentTarget.dataset.index, { catId: e.currentTarget.dataset.catid });
  },

  onRemoveDraft: function(e) {
    var idx = Number(e.currentTarget.dataset.index);
    var list = this.data.draftRecs.filter(function(_item, i) { return i !== idx; });
    this.setData({ draftRecs: list, hasDraft: list.length > 0 });
    this._persistSession();
    this._scrollToBottom();
  },

  onSaveAll: function() {
    var list = this.data.draftRecs;
    if (!list.length) return;

    var valid = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var amt = parseFloat(normalizeAmountInput(r.amtStr));
      if (!r.name || !amt || amt <= 0 || !r.catId) {
        wx.showToast({ title: '请完善第 ' + (i + 1) + ' 笔', icon: 'none' });
        return;
      }
      valid.push({
        id: _genId(),
        catId: r.catId,
        name: r.name,
        amount: amt,
        time: r._ts || Date.now()
      });
    }

    app.globalData.recs = valid.concat(app.globalData.recs || []).sort(function(a, b) { return b.time - a.time; });
    app.saveLocal();
    app.globalData.recs = normalizeRecordsForDisplay(app.globalData.recs);
    app.saveLocal();
    valid.forEach(function(r) { api.syncAdd(r); });
    wx.showToast({ title: '已保存 ' + valid.length + ' 笔', icon: 'success' });
    this.setData({
      messages: this.data.messages.concat([{ role: 'bot', text: '已保存 ' + valid.length + ' 笔。' }]),
      draftRecs: [],
      hasDraft: false,
      inputText: ''
    });
    this._persistSession();
    clearStoredSession();
    wx.navigateBack();
  },

  _updateDraft: function(index, patch) {
    var idx = Number(index);
    var list = this.data.draftRecs.slice();
    list[idx] = Object.assign({}, list[idx], patch);
    list[idx] = formatDraft(list[idx]);
    this.setData({ draftRecs: list });
    this._persistSession();
    this._scrollToBottom();
  },

  _tryApplyCorrection: function(text) {
    var list = this.data.draftRecs.slice();
    if (!list.length || text.indexOf('改成') < 0) return false;
    var m = text.match(/(.+?)改成(\d+\.?\d*)/);
    if (!m) return false;
    var target = m[1].replace(/不对|刚才|那个|这笔|的/g, '').trim();
    var amount = m[2];
    for (var i = 0; i < list.length; i++) {
      if (!target || list[i].name.indexOf(target) >= 0 || target.indexOf(list[i].name) >= 0) {
        list[i] = formatDraft(Object.assign({}, list[i], { amtStr: amount, amount: Number(amount) }));
        this.setData({ draftRecs: list, hasDraft: true });
        this._persistSession();
        this._scrollToBottom();
        return true;
      }
    }
    return false;
  },

  _persistSession: function() {
    var session = {
      inputText: this.data.inputText || '',
      messages: (this.data.messages || []).slice(-30),
      draftRecs: this.data.draftRecs || []
    };
    app.globalData.addSession = session;
    try { wx.setStorageSync('jz_add_session', session); } catch(e) {}
  },

  _scrollToBottom: function() {
    var self = this;
    this.setData({ scrollTarget: '' });
    setTimeout(function() {
      self.setData({ scrollTarget: self.data.hasDraft ? 'latest-draft' : 'chat-bottom' });
    }, 120);
  }
});

function formatDraft(entry) {
  var ts = entry._ts || entry.time || Date.now();
  var d = new Date(ts);
  var cat = CMAP[entry.catId] || CMAP.other;
  var amtStr = normalizeAmountInput(entry.amtStr || String(entry.amount || ''));
  return {
    name: entry.name || cat.name,
    amtStr: amtStr,
    amountDisplay: amtStr ? '¥' + amtStr : '',
    catId: entry.catId || 'other',
    catName: cat.name,
    catIcon: cat.e,
    catBg: cat.bg,
    catColor: cat.c,
    dateStr: d.getFullYear() + '-' + _pad(d.getMonth() + 1) + '-' + _pad(d.getDate()),
    _ts: ts
  };
}

function _genId() { return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2,5); }
function _pad(n)  { return n < 10 ? '0' + n : String(n); }
function normalizeAmountInput(v) {
  return String(v || '').replace(/[￥¥,\s]/g, '').replace(/[^\d.]/g, '');
}
function isCorrectionText(text) {
  return /改成|不对|不是|应该是|是\d+/.test(text || '');
}
function keepRecentMessages(messages) {
  return (messages || []).slice(-6);
}
function getVisibleSessionMessages(messages) {
  var list = (messages && messages.length) ? messages : [{ role: 'bot', text: '说一句就能记账。' }];
  var userIndex = -1;
  for (var i = list.length - 1; i >= 0; i--) {
    if (list[i].role === 'user') {
      userIndex = i;
      break;
    }
  }
  if (userIndex >= 0) return list.slice(userIndex, userIndex + 2);
  return list.slice(-1);
}
function readStoredSession() {
  try { return wx.getStorageSync('jz_add_session') || null; } catch(e) { return null; }
}
function clearStoredSession() {
  app.globalData.addSession = null;
  try { wx.removeStorageSync('jz_add_session'); } catch(e) {}
}
function normalizeRecordsForDisplay(recs) {
  return (recs || []).map(function(r) {
    if (!r) return r;
    if (/^(吃了|吃|买了|买|花了|花|去了|去|付了|付|支付了|支付|用了|用|消费了|消费)$/.test(r.name || '')) {
      var cat = CMAP[r.catId] || CMAP.other;
      return Object.assign({}, r, { name: cat.name });
    }
    if (/人均的(.+)$/.test(r.name || '')) return Object.assign({}, r, { name: RegExp.$1 });
    if (/^玩了?一?场?/.test(r.name || '')) return Object.assign({}, r, { name: String(r.name).replace(/^玩了?一?场?/, '') });
    return r;
  }).filter(function(r) { return !!r && !/^(个人|人)$/.test(r.name || ''); });
}
