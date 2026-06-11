// pages/edit/edit.js
var app  = getApp();
var api  = require('../../utils/api');
var cats = require('../../utils/cats');
var CATS = cats.CATS;
var CMAP = cats.CMAP;

Page({
  data: {
    rec: { id:'', name:'', amtStr:'', catId:'', dateStr:'', _origTime:0 },
    allCats: CATS
  },

  onLoad: function(query) {
    var id = query.id;
    var recs = app.globalData.recs || [];
    var found = null;
    for (var i = 0; i < recs.length; i++) {
      if (recs[i].id === id) { found = recs[i]; break; }
    }
    if (!found) {
      wx.showToast({ title: '记录不存在', icon: 'none' });
      wx.navigateBack();
      return;
    }
    var d = new Date(found.time);
    var dateStr = d.getFullYear() + '-' + _pad(d.getMonth()+1) + '-' + _pad(d.getDate());
    this.setData({
      rec: {
        id: found.id,
        name: found.name,
        amtStr: String(found.amount),
        catId: found.catId,
        dateStr: dateStr,
        _origTime: found.time
      }
    });
  },

  onName: function(e) { this.setData({ 'rec.name': e.detail.value }); },
  onAmt:  function(e) { this.setData({ 'rec.amtStr': e.detail.value }); },

  onDate: function(e) {
    var dateStr = e.detail.value;
    var orig = new Date(this.data.rec._origTime);
    var p = dateStr.split('-');
    orig.setFullYear(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2]));
    this.setData({ 'rec.dateStr': dateStr, 'rec._origTime': orig.getTime() });
  },

  onCat: function(e) {
    this.setData({ 'rec.catId': e.currentTarget.dataset.catid });
  },

  onSave: function() {
    var ed = this.data.rec;
    var amt = parseFloat(ed.amtStr);
    if (!ed.name || !amt || amt <= 0 || !ed.catId) {
      wx.showToast({ title: '请填写完整信息', icon: 'none' });
      return;
    }
    var recs = app.globalData.recs;
    var updated = null;
    for (var i = 0; i < recs.length; i++) {
      if (recs[i].id === ed.id) {
        recs[i].name   = ed.name;
        recs[i].amount = amt;
        recs[i].catId  = ed.catId;
        recs[i].time   = ed._origTime;
        updated = recs[i];
        break;
      }
    }
    app.globalData.recs = recs.slice().sort(function(a, b) { return b.time - a.time; });
    app.saveLocal();
    if (updated) api.replaceRecord(ed.id, updated);
    wx.showToast({ title: '修改已保存', icon: 'success' });
    wx.navigateBack();
  },

  onDelete: function() {
    var id = this.data.rec.id;
    wx.showModal({
      title: '删除记录',
      content: '确定删除这条记录？',
      confirmColor: '#FF6060',
      success: function(res) {
        if (!res.confirm) return;
        app.globalData.recs = app.globalData.recs.filter(function(r){ return r.id !== id; });
        app.saveLocal();
        api.syncDel(id);
        wx.showToast({ title: '已删除', icon: 'none' });
        wx.navigateBack();
      }
    });
  },

  onCancel: function() {
    wx.navigateBack();
  }
});

function _pad(n) { return n < 10 ? '0' + n : String(n); }
