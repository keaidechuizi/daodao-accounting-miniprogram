// pages/home/home.js
var app  = getApp();
var api  = require('../../utils/api');
var cats = require('../../utils/cats');
var amountUtil = require('../../utils/amount');
var CATS = cats.CATS;
var CMAP = cats.CMAP;

Page({
  data: {
    monthTotal: '0.00', todayTotal: '0', weekTotal: '0', totalCnt: 0,
    budget: 0, budgetInput: '', budgetRemainText: '', budgetOver: false,
    progressPct: 0, barColor: '#fff', progressTip: '',
    billGroups: [],
    budgetModalVisible: false,
    dupModalVisible: false, dupDesc: '',
    _pendingRec: null
  },

  _scrollTop: 0,

  onLoad: function() {
    this.refreshHome();
  },

  onShow: function() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 });
    }
    this.refreshHome();
    if (this._scrollTop > 0) {
      var st = this._scrollTop;
      this._scrollTop = 0;
      setTimeout(function() {
        wx.pageScrollTo({ scrollTop: st, duration: 0 });
      }, 50);
    }
  },

  /* ── 首页刷新 ── */
  refreshHome: function() {
    var gd = app.globalData, recs = gd.recs || [], budget = gd.budget || 0;
    var now = new Date();
    var monthAmt = 0, todayAmt = 0, weekAmt = 0;
    var day = now.getDay() || 7;
    var wkStart = new Date(now);
    wkStart.setDate(now.getDate() - day + 1); wkStart.setHours(0,0,0,0);

    recs.forEach(function(r) {
      if (r.catId === 'income') return;
      var d = new Date(r.time);
      var sm = d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth();
      if (sm) monthAmt += r.amount;
      if (sm && d.toDateString()===now.toDateString()) todayAmt += r.amount;
      if (d >= wkStart) weekAmt += r.amount;
    });

    var pct=0, barColor='#fff', tip='', over=false, remainText='';
    if (budget > 0) {
      pct = Math.min(monthAmt/budget*100, 100);
      var remain = budget - monthAmt;
      over = remain < 0;
      remainText = over ? '超支 ¥'+amountUtil.formatAmount(-remain) : '还剩 ¥'+amountUtil.formatAmount(remain);
      barColor = pct<70 ? '#fff' : pct<90 ? '#FFD060' : '#FF7060';
      if      (pct<50)  tip='💪 开支健康，继续保持！';
      else if (pct<70)  tip='😊 消费适中，节奏不错';
      else if (pct<90)  tip='⚠️ 快到预算上限，稍微克制一下';
      else if (pct<100) tip='🚨 已用'+pct.toFixed(0)+'%，注意控制！';
      else              tip='😅 本月已超支，下月加把劲～';
    }

    var groups={}, order=[];
    recs.slice(0,20).forEach(function(r) {
      var d=new Date(r.time), k=d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();
      if (!groups[k]) { groups[k]={d:d,items:[]}; order.push(k); }
      groups[k].items.push(r);
    });
    var yest = new Date(now); yest.setDate(now.getDate()-1);
    var billGroups = order.map(function(k) {
      var g=groups[k], d=g.d;
      var lbl = d.toDateString()===now.toDateString() ? '今天'
              : d.toDateString()===yest.toDateString() ? '昨天'
              : (d.getMonth()+1)+'月'+d.getDate()+'日';
      var daySum = g.items.reduce(function(s,r){return r.catId === 'income' ? s : s+r.amount;},0);
      var items = g.items.map(function(r) {
        var cat=CMAP[r.catId]||CMAP['other'], hm=new Date(r.time);
        return {id:r.id, name:r.name, catName:cat.name, e:cat.e, bg:cat.bg,
                amtStr:amountUtil.formatAmount(r.amount), timeStr:_pad(hm.getHours())+':'+_pad(hm.getMinutes())};
      });
      return {dateKey:k, dateLabel:lbl, daySum:amountUtil.formatAmount(daySum), items:items};
    });

    this.setData({
      monthTotal:amountUtil.formatAmount(monthAmt), todayTotal:amountUtil.formatAmount(todayAmt),
      weekTotal:amountUtil.formatAmount(weekAmt),   totalCnt:recs.length,
      budget:budget, budgetRemainText:remainText, budgetOver:over,
      progressPct:pct.toFixed(1), barColor:barColor, progressTip:tip,
      billGroups:billGroups
    });
  },

  goStats: function() { wx.switchTab({url:'/pages/stats/stats'}); },

  /* ── 点击账单 → 编辑页 ── */
  onBillTap: function(e) {
    var id = e.currentTarget.dataset.id;
    var self = this;
    wx.createSelectorQuery().selectViewport().scrollOffset(function(res) {
      self._scrollTop = res ? res.scrollTop : 0;
    }).exec();
    wx.navigateTo({ url: '/pages/edit/edit?id=' + id });
  },

  /* ── 预算 Modal ── */
  openBudgetModal: function() { this.setData({budgetModalVisible:true, budgetInput:''}); },
  closeBudgetModal: function() { this.setData({budgetModalVisible:false}); },
  onBudgetInput: function(e) { this.setData({budgetInput:e.detail.value}); },
  onSaveBudget: function() {
    var v = parseInt(this.data.budgetInput, 10);
    if (v > 0) {
      app.globalData.budget = v; app.saveLocal(); api.syncBudget(v);
      this.setData({budgetModalVisible:false}); this.refreshHome();
    } else {
      wx.showToast({title:'请输入有效金额', icon:'none'});
    }
  },

  /* ── 重复确认 Modal（保留供外部调用，home 页本身不再主动触发） ── */
  confirmDup: function() {
    var nr = this.data._pendingRec;
    this.setData({dupModalVisible:false, _pendingRec:null});
    if (nr) { app.globalData.recs.unshift(nr); app.saveLocal(); api.syncAdd(nr); this.refreshHome(); }
  },
  cancelDup: function() { this.setData({dupModalVisible:false, _pendingRec:null}); }
});

function _pad(n) { return n < 10 ? '0' + n : String(n); }
