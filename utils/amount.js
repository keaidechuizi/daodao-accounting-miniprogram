function truncateAmount(value, decimals) {
  var n = Number(value) || 0;
  var scale = Math.pow(10, decimals == null ? 2 : decimals);
  if (n >= 0) return Math.floor(n * scale) / scale;
  return Math.ceil(n * scale) / scale;
}

function formatAmount(value, decimals) {
  var n = truncateAmount(value, decimals == null ? 2 : decimals);
  if (n === 0) n = 0;
  return String(n).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

module.exports = {
  truncateAmount: truncateAmount,
  formatAmount: formatAmount
};
