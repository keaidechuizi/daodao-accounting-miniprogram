// pages/stats/stats.js
var app  = getApp();
var cats = require('../../utils/cats');
var amountUtil = require('../../utils/amount');
var CATS = cats.CATS;
var CMAP = cats.CMAP;

var PRIMARY_FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'food', name: '餐饮' },
  { id: 'tran', name: '交通' },
  { id: 'shop', name: '购物' }
];
var MORE_FILTERS = [
  { id: 'family', name: '家庭' },
  { id: 'health', name: '医疗' },
  { id: 'fun', name: '娱乐' },
  { id: 'travel', name: '旅行' },
  { id: 'income', name: '收入' },
  { id: 'pet', name: '宠物' },
  { id: 'baby', name: '育儿' },
  { id: 'other', name: '其它' }
];

Page({
  data: {
    monthLabel: '',
    totalAmt: '0',
    maxRecord: null,
    budget: 0,
    budgetRemain: 0,
    budgetPct: 0,
    trendDays: [],
    period: 'current',
    periodSpendLabel: '本月支出',
    periodMaxLabel: '本月最大笔',
    trendDeltaLabel: '与前7天持平',
    primaryFilters: PRIMARY_FILTERS,
    moreFilters: MORE_FILTERS,
    activeCat: 'all',
    showMoreCats: false,
    keyword: '',
    filteredCount: 0,
    billGroups: []
  },

  onLoad: function() {
    this.refreshStats();
  },

  onShow: function() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    this.refreshStats();
  },

  refreshStats: function() {
    this._calc();
  },

  onFilterTap: function(e) {
    this.setData({ activeCat: e.currentTarget.dataset.catid || 'all' });
    this._calc();
  },

  onPeriodTap: function(e) {
    this.setData({ period: e.currentTarget.dataset.period || 'current' });
    this._calc();
  },

  toggleMoreCats: function() {
    this.setData({ showMoreCats: !this.data.showMoreCats });
  },

  onSearchInput: function(e) {
    this.setData({ keyword: e.detail.value || '' });
    this._calc();
  },

  onBillTap: function(e) {
    wx.navigateTo({ url: '/pages/edit/edit?id=' + e.currentTarget.dataset.id });
  },

  _calc: function() {
    var now = new Date();
    var recs = (app.globalData.recs || []).slice().sort(function(a, b) { return b.time - a.time; });
    var range = getPeriodRange(this.data.period, now);
    var periodRecs = recs.filter(function(r) {
      if (range.all) return true;
      return r.time >= range.start && r.time < range.end;
    });
    var expenseRecs = periodRecs.filter(function(r) { return normalizeCatId(r.catId) !== 'income'; });
    var total = expenseRecs.reduce(function(sum, r) { return sum + Number(r.amount || 0); }, 0);
    var maxRecord = expenseRecs.reduce(function(max, r) {
      if (!max || Number(r.amount || 0) > Number(max.amount || 0)) return r;
      return max;
    }, null);

    var activeCat = this.data.activeCat;
    var keyword = (this.data.keyword || '').trim();
    var visible = periodRecs.filter(function(r) {
      var catOk = activeCat === 'all' || normalizeCatId(r.catId) === activeCat;
      var keyOk = !keyword || matchKeyword(r, keyword);
      return catOk && keyOk;
    });

    var budget = app.globalData.budget || 0;
    var remain = budget - total;
    var trendRange = getTrendRange(range, now);
    var trendExpenseRecs = recs.filter(function(r) {
      return normalizeCatId(r.catId) !== 'income' && r.time >= trendRange.start && r.time < trendRange.end;
    });
    var trendTotal = trendExpenseRecs.reduce(function(sum, r) { return sum + Number(r.amount || 0); }, 0);
    var prevTrendTotal = recs.filter(function(r) {
      return normalizeCatId(r.catId) !== 'income' && r.time >= trendRange.prevStart && r.time < trendRange.start;
    }).reduce(function(sum, r) { return sum + Number(r.amount || 0); }, 0);
    var trendDays = buildTrendDays(trendExpenseRecs, trendRange.start);
    var maxTrend = trendDays.reduce(function(max, d) { return Math.max(max, d.rawAmount); }, 1);
    trendDays = trendDays.map(function(d) {
      return Object.assign({}, d, { barPct: Math.max(10, Math.round(d.rawAmount / maxTrend * 100)) });
    });

    this.setData({
      monthLabel: range.title,
      periodSpendLabel: range.spendLabel,
      periodMaxLabel: range.maxLabel,
      totalAmt: amountUtil.formatAmount(total),
      maxRecord: formatMaxRecord(maxRecord),
      budget: budget,
      budgetRemain: remain,
      budgetPct: budget > 0 ? Math.min(amountUtil.truncateAmount(total / budget * 100, 1), 100) : 0,
      trendDays: trendDays,
      trendDeltaLabel: formatTrendDelta(trendTotal, prevTrendTotal),
      filteredCount: visible.length,
      billGroups: groupRecords(visible)
    });
  }
});

function normalizeCatId(id) {
  if (id === 'life') return 'family';
  if (id === 'edu') return 'shop';
  if (id === 'mart') return 'family';
  return id || 'other';
}

function getPeriodRange(period, now) {
  if (period === 'last') {
    var lastStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    var thisStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return {
      title: (new Date(lastStart).getMonth() + 1) + '月账本',
      spendLabel: '上月支出',
      maxLabel: '上月最大笔',
      start: lastStart,
      end: thisStart,
      trendAnchor: getLastMonthAnchor(now).getTime()
    };
  }
  if (period === 'all') {
    return {
      title: '全部账本',
      spendLabel: '累计支出',
      maxLabel: '最大一笔',
      trendAnchor: getDayStart(now).getTime(),
      all: true
    };
  }
  return {
    title: (now.getMonth() + 1) + '月账本',
    spendLabel: '本月支出',
    maxLabel: '本月最大笔',
    start: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime(),
    trendAnchor: getDayStart(now).getTime()
  };
}

function getLastMonthAnchor(now) {
  var lastMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  var day = Math.min(now.getDate(), lastMonthLastDay);
  return new Date(now.getFullYear(), now.getMonth() - 1, day);
}

function getDayStart(date) {
  var d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getTrendRange(range, now) {
  var anchor = new Date(range.trendAnchor || getDayStart(now).getTime());
  anchor.setHours(0, 0, 0, 0);
  var start = new Date(anchor);
  start.setDate(anchor.getDate() - 6);
  return {
    prevStart: start.getTime() - 7 * 24 * 60 * 60 * 1000,
    start: start.getTime(),
    end: anchor.getTime() + 24 * 60 * 60 * 1000
  };
}

function formatTrendDelta(current, previous) {
  if (!current && !previous) return '与前7天持平';
  if (!previous) return '前7天无支出';
  var pct = amountUtil.truncateAmount((current - previous) / previous * 100, 1);
  if (pct === 0) return '与前7天持平';
  return pct > 0 ? '较前7天 +' + pct + '%' : '较前7天 ' + pct + '%';
}

function buildTrendDays(recs, trendStartTs) {
  var list = [];
  for (var i = 0; i < 7; i++) {
    var d = new Date(trendStartTs + i * 24 * 60 * 60 * 1000);
    var start = d.getTime();
    var end = start + 24 * 60 * 60 * 1000;
    var amount = recs.reduce(function(sum, r) {
      return r.time >= start && r.time < end ? sum + Number(r.amount || 0) : sum;
    }, 0);
    list.push({
      label: (d.getMonth() + 1) + '/' + d.getDate(),
      rawAmount: amount,
      amount: amountUtil.formatAmount(amount)
    });
  }
  return list;
}

function matchKeyword(r, keyword) {
  var cat = CMAP[normalizeCatId(r.catId)] || CMAP.other;
  var d = new Date(r.time);
  var haystack = [
    r.name,
    cat.name,
    amountUtil.formatAmount(r.amount),
    (d.getMonth() + 1) + '月' + d.getDate() + '日',
    (d.getMonth() + 1) + '/' + d.getDate(),
    d.getFullYear() + '-' + _pad(d.getMonth() + 1) + '-' + _pad(d.getDate())
  ].join(' ');
  return haystack.indexOf(keyword) >= 0;
}

function formatMaxRecord(r) {
  if (!r) return { amount: '0', desc: '暂无记录' };
  var d = new Date(r.time);
  var cat = CMAP[normalizeCatId(r.catId)] || CMAP.other;
  return {
    amount: amountUtil.formatAmount(r.amount),
    desc: (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + cat.name
  };
}

function groupRecords(recs) {
  var now = new Date();
  var yest = new Date(now); yest.setDate(now.getDate() - 1);
  var groups = {};
  var order = [];
  recs.forEach(function(r) {
    var d = new Date(r.time);
    var k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    if (!groups[k]) { groups[k] = { d: d, items: [] }; order.push(k); }
    groups[k].items.push(r);
  });
  return order.map(function(k) {
    var g = groups[k], d = g.d;
    var label = d.toDateString() === now.toDateString() ? '今天'
      : d.toDateString() === yest.toDateString() ? '昨天'
      : (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return {
      dateKey: k,
      dateLabel: label,
      items: g.items.map(formatRecord)
    };
  });
}

function formatRecord(r) {
  var cat = CMAP[normalizeCatId(r.catId)] || CMAP.other;
  var d = new Date(r.time);
  return {
    id: r.id,
    name: r.name,
    catName: cat.name,
    e: cat.e,
    bg: cat.bg,
    amount: amountUtil.formatAmount(r.amount),
    timeStr: _pad(d.getHours()) + ':' + _pad(d.getMinutes())
  };
}

function _pad(n) { return n < 10 ? '0' + n : String(n); }
