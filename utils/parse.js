/**
 * utils/parse.js — 自然语言解析 & 查询命令
 */
var cats = require('./cats');
var amountUtil = require('./amount');
var CATS = cats.CATS;
var CMAP = cats.CMAP;
var GENERIC_SHOP_WORDS = { '买': true, '购': true };
var ENTITY_SKIP_WORDS = {
  '买': true, '购': true, '吃': true, '喝': true, '餐': true, '饮': true,
  '食': true, '馆': true, '堂': true, '点了': true, '消费': true, '支付': true
};
var MEASURE_WORDS = '杯份个场位本张件双套盒瓶包袋支只条台次顿枚';
var LEADING_MEASURE_WORDS = '杯份个场位本张件双盒瓶包袋支只条次顿枚';
var DATE_RX = /(?:20\d{2}年)?\d{1,2}月\d{1,2}[日号]?|[一二三四五六七八九十]{1,3}月[一二三四五六七八九十]{1,3}[日号]?/g;
var TIME_WORDS = /大前天|上周[一二三四五六日天]|上周末|这周末|周末|今天|今日|昨天|前天|早上|上午|中午|下午|晚上|今晚|昨晚|刚刚|刚才|\d{1,2}点/g;
var ACTION_WORDS = /玩了一场|玩了|吃了一顿|吃了|一顿|一场|总共|一共|共|合计|花了|用了|用掉|消费了|消费|买了|购买了|购买|买|点了|点|去了|去|付了|支付了|支付|记一笔|记了|记|人均|每人|每位|玩/g;

/* 从文本提取金额和分类 */
function parseText(t) {
  var normalized = normalizeChineseAmounts(String(t || ''));
  var amountInfo = extractAmount(normalized);
  var amount = amountInfo.amount;
  var peopleInfo = getAaPeopleInfo(normalized);
  if (shouldSplitAa(normalized, peopleInfo, amountInfo) && amount > 0) {
    amount = amountUtil.truncateAmount(amount / peopleInfo.count, 2);
  }

  var bestId = classifyText(normalized);
  var explicitName = extractExplicitName(normalized);
  var name = explicitName || extractEntityName(normalized, bestId);
  if (name.length > 12) name = name.slice(0, 12);
  if (!name || /^[的了]+$/.test(name)) name = CMAP[bestId].name;

  return { amount: amount, catId: bestId, name: name };
}

function extractEntityName(text, catId) {
  var cleaned = cleanSemanticNoise(text);
  var entity = findKnownEntity(cleaned, catId) || findKnownEntity(text, catId);
  return entity || cleaned;
}

function cleanSemanticNoise(text) {
  return String(text || '')
    .replace(/[一二两三四五六七八九十\d]+个人?AA/ig, '')
    .replace(/[一二两三四五六七八九十\d]+人AA/ig, '')
    .replace(/[一二两三四五六七八九十\d]+(?:个)?人/ig, '')
    .replace(/AA/ig, '')
    .replace(new RegExp('[一二两三四五六七八九十\\d]+[' + MEASURE_WORDS + ']', 'g'), '')
    .replace(new RegExp('^[' + LEADING_MEASURE_WORDS + ']'), '')
    .replace(/给[^给，,。；;、\d]{1,8}买/g, '')
    .replace(/(^|[^鲜])(支付|花|用|付)(?=\d+\.?\d*(?:元|块钱|块|钱)?)/g, '$1')
    .replace(DATE_RX, '')
    .replace(/[￥¥]\s*\d+\.?\d*/g, '')
    .replace(/\d+\.?\d*\s*(?:元|块钱|块|钱)?/g, '')
    .replace(TIME_WORDS, '')
    .replace(ACTION_WORDS, '')
    .replace(new RegExp('^[' + LEADING_MEASURE_WORDS + ']'), '')
    .replace(/[，,。；;、]/g, '')
    .trim();
}

function findKnownEntity(text, catId) {
  var source = String(text || '');
  if (!source) return '';
  var kws = [];
  var addKw = function(kw) {
    if (!kw || ENTITY_SKIP_WORDS[kw]) return;
    if (kw.length < 2 && source !== kw) return;
    kws.push(kw);
  };
  var preferred = CMAP[catId];
  if (preferred && preferred.kw) preferred.kw.forEach(addKw);
  CATS.forEach(function(c) {
    if (!preferred || c.id !== preferred.id) c.kw.forEach(addKw);
  });
  kws.sort(function(a, b) { return b.length - a.length; });
  for (var i = 0; i < kws.length; i++) {
    if (source.indexOf(kws[i]) >= 0) return kws[i];
  }
  return '';
}

function extractExplicitName(t) {
  var m = String(t || '').match(/(?:人均|每人|每位)\d+\.?\d*(?:元|块钱|块|钱)?的([^，,。；;、\d]+)/);
  if (m && m[1]) return m[1];
  return '';
}

function normalizeChineseAmounts(text) {
  return String(text || '').replace(/([一二两三四五六七八九十百]+)(元|块钱|块|钱)?/g, function(full, cn, unit, offset, src) {
    if (isChineseDateContext(src, offset, full.length)) return full;
    var n = chineseToNumber(cn);
    return n > 0 ? String(n) + (unit || '') : full;
  });
}

function isChineseDateContext(src, offset, len) {
  var before = src[offset - 1] || '';
  var after = src[offset + len] || '';
  var tail = src.slice(offset + len, offset + len + 4);
  return before === '周' || before === '月' || after === '月' || after === '日' || after === '号' || after === '人' || (after && MEASURE_WORDS.indexOf(after) >= 0) || /^个人?AA/i.test(tail);
}

function chineseToNumber(cn) {
  var map = { '零':0, '一':1, '二':2, '两':2, '三':3, '四':4, '五':5, '六':6, '七':7, '八':8, '九':9 };
  if (/^\d+$/.test(cn)) return Number(cn);
  if (cn === '十') return 10;
  var hundred = cn.indexOf('百');
  if (hundred >= 0) {
    var h = cn.slice(0, hundred);
    var rest = cn.slice(hundred + 1);
    return (h ? map[h] : 1) * 100 + (rest ? chineseToNumber(rest) : 0);
  }
  var ten = cn.indexOf('十');
  if (ten >= 0) {
    var a = cn.slice(0, ten);
    var b = cn.slice(ten + 1);
    return (a ? map[a] : 1) * 10 + (b ? map[b] : 0);
  }
  return map[cn] || 0;
}

function extractAmount(text) {
  var cleaned = maskDateNumbers(text);
  var patterns = [
    /(?:人均|每人|每位)\s*(\d+\.?\d*)\s*(?:元|块钱|块|钱)?/,
    /(?:花了|用了|消费|支付|付|总共|一共|共|合计)\s*(\d+\.?\d*)\s*(?:元|块钱|块|钱)?/,
    /[￥¥]\s*(\d+\.?\d*)/,
    /(\d+\.?\d*)\s*(?:元|块钱|块|钱)/,
    /(\d+\.?\d*)/
  ];
  for (var i = 0; i < patterns.length; i++) {
    var m = cleaned.match(patterns[i]);
    if (m) return { amount: parseFloat(m[1]), raw: m[0], index: m.index, pattern: i };
  }
  return { amount: 0, raw: '', index: -1, pattern: -1 };
}

function maskDateNumbers(text) {
  return String(text || '').replace(DATE_RX, function(m) {
    return new Array(m.length + 1).join(' ');
  }).replace(/\d{1,2}点/g, function(m) {
    return new Array(m.length + 1).join(' ');
  }).replace(/\d{1,2}(?:个)?人(?:AA)?/ig, function(m) {
    return new Array(m.length + 1).join(' ');
  }).replace(new RegExp('\\d{1,2}[' + MEASURE_WORDS + ']', 'g'), function(m) {
    return new Array(m.length + 1).join(' ');
  });
}

function shouldSplitAa(text, peopleInfo, amountInfo) {
  if (!peopleInfo.count || peopleInfo.count <= 1) return false;
  if (/人均|每人|每位/.test(text)) return false;
  if (/AA/i.test(text)) return amountInfo.amount > 0;
  return amountInfo.amount > 0 && peopleInfo.index > amountInfo.index;
}

function splitEntries(text) {
  var rough = String(text || '').split(/[，,。；;、]/).filter(function(part) {
    return hasAmountLike(part) || isPeopleTail(part);
  });
  if (rough.length > 1) return rough;
  return splitByAmountAnchors(text);
}

function hasAmountLike(part) {
  return extractAmount(part).amount > 0;
}

function splitByAmountAnchors(text) {
  var s = String(text || '');
  var re = /(?:[￥¥]?\d+\.?\d*(?:元|块钱|块|钱)?|(?:人均|每人|每位)\d+\.?\d*(?:元|块钱|块|钱)?)/g;
  var matches = [], m;
  while ((m = re.exec(maskDateNumbers(s))) !== null) {
    matches.push({ index: m.index, end: m.index + m[0].length });
  }
  if (matches.length <= 1) return hasAmountLike(s) ? [s] : [];
  var parts = [];
  for (var i = 0; i < matches.length; i++) {
    var start = i === 0 ? 0 : matches[i - 1].end;
    var end = i === matches.length - 1 ? s.length : matches[i].end;
    var part = s.slice(start, end);
    if (hasAmountLike(part)) parts.push(part);
  }
  return parts;
}

function getAaPeopleInfo(t) {
  var m = String(t).match(/([一二两三四五六七八九十]{1,3}|\d{1,2})(?:个)?人(?:AA)?/i);
  if (!m) return { count: 0, index: -1 };
  var n = parseInt(m[1], 10);
  if (!isNaN(n)) return { count: n, index: m.index };
  return { count: chineseToNumber(m[1]), index: m.index };
}

function parseEntries(t, baseTs) {
  var normalized = normalizeChineseAmounts(String(t || '').replace(/\s+/g, ' ').trim());
  var rawParts = splitEntries(normalized);
  var parts = mergeAaTailParts(rawParts);
  if (parts.length <= 1) {
    var one = parseText(normalized);
    return one.amount > 0 ? [withTime(one, normalized, baseTs)] : [];
  }
  return parts.map(function(part) {
    return withTime(parseText(part), part, baseTs);
  }).filter(function(r) {
    return r.amount > 0;
  });
}

function mergeAaTailParts(parts) {
  var list = [];
  parts.forEach(function(part) {
    if (isPeopleTail(part) && list.length) {
      list[list.length - 1] += part;
      return;
    }
    list.push(part);
  });
  return list;
}

function isAaTail(part) {
  return /^([一二两三四五六七八九十]{1,3}|\d{1,2})个人?AA$/i.test(part || '') || /^([一二两三四五六七八九十]{1,3}|\d{1,2})人AA$/i.test(part || '');
}

function isPeopleTail(part) {
  return isAaTail(part) || /^([一二两三四五六七八九十]{1,3}|\d{1,2})(?:个)?人$/i.test(part || '');
}

function withTime(r, text, baseTs) {
  return {
    name: r.name,
    amount: r.amount,
    catId: r.catId,
    time: resolveTime(text, baseTs)
  };
}

function classifyText(t) {
  var scores = {};
  CATS.forEach(function(c){ scores[c.id] = 0; });
  CATS.forEach(function(c){
    c.kw.forEach(function(kw){
      if (t.indexOf(kw) < 0) return;
      var weight = kw.length;
      if (c.id === 'shop' && GENERIC_SHOP_WORDS[kw]) weight = 0.5;
      scores[c.id] += weight;
    });
  });

  var bestId = 'other', bestScore = 0;
  for (var id in scores) {
    if (id !== 'other' && scores[id] > bestScore) {
      bestScore = scores[id]; bestId = id;
    }
  }
  return bestId;
}

function resolveTime(t, baseTs) {
  var now = baseTs ? new Date(baseTs) : new Date();
  var d = new Date(now);
  var exact = parseExactDate(t, now);
  if (exact) {
    d = exact;
  } else if (t.indexOf('大前天') >= 0) {
    d.setDate(now.getDate() - 3);
  } else if (t.indexOf('前天') >= 0) {
    d.setDate(now.getDate() - 2);
  } else if (t.indexOf('昨晚') >= 0 || t.indexOf('昨天') >= 0) {
    d.setDate(now.getDate() - 1);
  } else {
    var wk = String(t || '').match(/上周([一二三四五六日天])/);
    if (wk) {
      var target = { '一':1, '二':2, '三':3, '四':4, '五':5, '六':6, '日':7, '天':7 }[wk[1]];
      var cur = now.getDay() || 7;
      d.setDate(now.getDate() - cur - 7 + target);
    }
  }
  return d.getTime();
}

function parseExactDate(text, now) {
  var s = String(text || '');
  var m = s.match(/(?:(20\d{2})年)?(\d{1,2})月(\d{1,2})[日号]?/);
  if (m) {
    return new Date(m[1] ? Number(m[1]) : now.getFullYear(), Number(m[2]) - 1, Number(m[3]));
  }
  m = s.match(/([一二三四五六七八九十]{1,3})月([一二三四五六七八九十]{1,3})[日号]?/);
  if (m) {
    return new Date(now.getFullYear(), chineseToNumber(m[1]) - 1, chineseToNumber(m[2]));
  }
  return null;
}

/* 判断是否为查询命令 */
var QTYPES = {
  today: ['今天', '今日'],
  week:  ['本周', '这周'],
  month: ['本月', '这个月', '这月']
};
function isQuery(t) {
  for (var k in QTYPES) {
    var arr = QTYPES[k];
    for (var i = 0; i < arr.length; i++) {
      if (t.indexOf(arr[i]) >= 0) return k;
    }
  }
  return null;
}

/* 按时间段汇总金额 */
function queryAmt(recs, type) {
  var now = new Date(), total = 0;
  var day = now.getDay() || 7;
  var wkStart = new Date(now);
  wkStart.setDate(now.getDate() - day + 1);
  wkStart.setHours(0, 0, 0, 0);

  recs.forEach(function(r) {
    var d = new Date(r.time);
    var ok = false;
    if (type === 'today') ok = (d.toDateString() === now.toDateString());
    else if (type === 'week')  ok = (d >= wkStart);
    else if (type === 'month') ok = (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth());
    if (ok) total += r.amount;
  });
  return total;
}

module.exports = {
  parseText: parseText,
  parseEntries: parseEntries,
  classifyText: classifyText,
  resolveTime: resolveTime,
  isQuery: isQuery,
  queryAmt: queryAmt
};
