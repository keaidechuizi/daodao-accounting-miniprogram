// custom-tab-bar/index.js
Component({
  data: {
    selected: 0,
    tabs: [
      { text: '首页', icon: '⌂', path: '/pages/home/home', type: 'tab' },
      { text: '', icon: '+', path: '/pages/add/add', type: 'add' },
      { text: '统计', icon: '◔', path: '/pages/stats/stats', type: 'tab' }
    ]
  },

  methods: {
    onTap: function(e) {
      var path  = e.currentTarget.dataset.path;
      var type  = e.currentTarget.dataset.type;
      var index = e.currentTarget.dataset.index;
      if (type === 'add') {
        wx.navigateTo({ url: path });
        return;
      }
      this.setData({ selected: index });
      wx.switchTab({ url: path });
    }
  }
});
