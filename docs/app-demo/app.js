(function () {
  'use strict'

  const $ = (selector, root) => (root || document).querySelector(selector)
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector))

  const ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
    medicine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="7" width="18" height="12" rx="3"/><path d="M12 7v12"/></svg>',
    plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>',
    record: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h10v16H7z"/><path d="M10 8h4M10 12h4M10 16h4"/></svg>',
    alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>',
    device: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M9 17h6"/></svg>',
    guardian: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><path d="M15 15c3 0 6 2 6 5"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="6" width="16" height="12" rx="4"/><path d="M9 12h6M12 9v6"/></svg>',
    env: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 18h16"/><path d="M7 15l4-5 3 3 4-6"/></svg>',
    profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg>'
  }

  const NAV = [
    { group: '新手引导', items: [
      { screen: 'home', label: '首页 · 今日用药', caption: '老人打开 APP 先看今天三个格子分别几点开、吃没吃。' },
      { screen: 'guardian', label: '监护绑定', caption: '监护人输入老人用户 ID，老人确认后才生效。' },
      { screen: 'device', label: '设备登记', caption: '先有 ACTIVE 监护关系，再登记药箱主控 ID。' }
    ]},
    { group: '日常使用', items: [
      { screen: 'medicine', label: '药品档案', caption: '纯文字记录，不与格位绑定，不记库存和有效期。' },
      { screen: 'plan', label: '服药计划', caption: '设置几点开哪个格，保存后看同步状态。' },
      { screen: 'record', label: '服药记录', caption: '按格看已取药 / 未取药、按时 / 未按时；漏服不是记录状态。' },
      { screen: 'reminder', label: '到点提醒', caption: '药箱本地亮灯响铃解锁；APP 提前 10 分钟推送提醒。' }
    ]},
    { group: '异常处理', items: [
      { screen: 'alarm', label: '告警处理', caption: '漏服 / 环境 / 设备离线 / 设备故障四类告警。' },
      { screen: 'recordMakeup', label: '补录与纠错', caption: '设备漏报时补录；结论错了只纠正取药结论。' },
      { screen: 'env', label: '环境监测', caption: '温湿光由药箱上报；没设阈值就不判越界。' }
    ]},
    { group: '设置与账号', items: [
      { screen: 'ai', label: 'AI 问答助手', caption: '纯聊天问答：语音转文字、引用、图表、免责声明。' },
      { screen: 'settings', label: '告警设置', caption: '漏服容忍与温湿光阈值生效；提前期输入框当前不生效。' },
      { screen: 'profile', label: '我的', caption: '老人 ID、监护关系、开发调试、关于与适老显示。' }
    ]}
  ]

  const REF_IMAGES = [
    '6769E32AFC58B8052BA606D36E411328.jpg',
    '6E72AD3B18625ED1BD779DED7A381BF8.jpg',
    '7AEF95687D02A67131276AC81E634978.jpg',
    '8FEEC40C8392CE5A3553D7898B167587.jpg',
    'AFB8EE8C734DD18A87331A4C10D85089.jpg',
    'B65F40DE0C0EB2112F9BACA7C9BF4FCF.jpg',
    'E6AB2755AF3504881ACD8D485DF205D8.jpg'
  ]

  const state = {
    screen: 'home',
    elderId: '13900000001',
    elderName: '张桂英',
    guardianBound: false,
    guardianPending: false,
    deviceRegistered: false,
    deviceOnline: false,
    plan: {
      1: { on: true, time: '08:00' },
      2: { on: true, time: '12:30' },
      3: { on: true, time: '18:00' }
    },
    sync: 'synced',
    meds: [
      { name: '氨氯地平片', spec: '5mg × 28 片', cat: '慢病用药', note: '每日一次，饭前服用' },
      { name: '阿托伐他汀钙片', spec: '20mg × 7 片', cat: '慢病用药', note: '睡前服用' }
    ],
    medCategory: '全部',
    records: [
      { id: 'r1', time: '08:00', cell: 1, result: 'TAKEN', onTime: true, note: '' },
      { id: 'r2', time: '12:30', cell: 2, result: 'UNTAKEN', onTime: false, note: '抓拍留证' },
      { id: 'r3', time: '18:00', cell: 3, result: '', onTime: null, note: '未到点' }
    ],
    alarmFilter: '全部',
    alarms: [
      { id: 'a1', type: '漏服', level: 'WARN', text: '08:00 1 号格（早间）未按时取药', read: false },
      { id: 'a2', type: '环境', level: 'WARN', text: '温度 30.5℃ 超出上限 30℃', read: false },
      { id: 'a3', type: '设备离线', level: 'INFO', text: '药箱主控心跳超时，请检查网络', read: true },
      { id: 'a4', type: '设备故障', level: 'CRITICAL', text: '开门超时，请检查 2 号格', read: true }
    ],
    chat: [],
    modal: null,
    drawer: false,
    coach: { text: '您好，我是小药丸。先带您完成首次配置：绑定家人、登记药箱、设置服药时间。', next: 'startBind', nextLabel: '开始配置' },
    elderMode: false
  }

  function mascot() {
    return '<div class="mascot"><div class="mascot__helmet"></div><div class="mascot__body"></div><div class="mascot__eyes"><i></i><i></i></div><div class="mascot__clock"></div></div>'
  }

  function tag(text, kind) {
    return '<span class="tag tag--' + (kind || 'gray') + '">' + text + '</span>'
  }

  function coachCard(label, title, text, actionLabel, action) {
    return '<div class="coach-card"><span class="coach-card__label">' + label + '</span>' +
      '<h3>' + title + '</h3><p>' + text + '</p><div class="coach-card__actions">' +
      '<button class="link" data-action="dismissCoach">先看看</button>' +
      '<button class="btn" data-action="' + action + '">' + actionLabel + ' →</button></div></div>'
  }

  function headerPlain(title, rightHtml) {
    return '<div class="header-row"><button class="icon-btn" data-action="goHome" aria-label="返回">' + ICONS.back + '</button>' +
      '<h2>' + title + '</h2>' + (rightHtml || '<span style="width:32px"></span>') + '</div>'
  }

  const SCREENS = {
    home: {
      tabs: true,
      caption: '首页把"今天要吃几次、吃了没有、家人和药箱状态"放在一屏。',
      header: function () {
        return '<div class="header-row"><h2>您好，我是小药丸。<br>让每一服药都被记得。</h2>' +
          '<button class="header-link" data-action="drawer">更多功能</button></div>' + mascot()
      },
      body: function () {
        const dates = [14, '今', 16, 17, 18, 19, 20].map(function (d) {
          return '<div class="' + (d === '今' ? 'active' : '') + '">' + d + '</div>'
        }).join('')
        const slots = [
          { cell: 1, time: '08:00', name: '早间', tag: tag('已取药 · 按时', 'green') },
          { cell: 2, time: '12:30', name: '午间', tag: tag('待取药', 'blue') },
          { cell: 3, time: '18:00', name: '晚间', tag: tag('未到点', 'gray') }
        ].map(function (s) {
          return '<div class="slot-row"><div class="slot-cell">' + s.cell + '</div><div class="slot-main"><b>' +
            s.time + ' · ' + s.name + '</b><small>' + s.cell + ' 号格</small></div>' + s.tag + '</div>'
        }).join('')
        const family = state.guardianBound
          ? '<div class="person-row"><div class="avatar">张</div><div style="flex:1"><b style="font-size:13px">张伟 · 监护人</b><p class="card__sub">正在照看您</p></div>' + tag('已生效', 'green') + '</div>'
          : coachCard('初次见面', '家人用药，一起看顾。', '先从添加一位家人开始吧。', '添加一位家人', 'startBind')
        const device = state.deviceRegistered
          ? '<div class="person-row"><div class="avatar">药</div><div style="flex:1"><b style="font-size:13px">药箱主控 BOXA1001</b><p class="card__sub">最近心跳：刚刚</p></div>' + tag(state.deviceOnline ? '在线' : '离线', state.deviceOnline ? 'green' : 'gray') + '</div>'
          : '<div class="person-row"><div class="avatar">药</div><div style="flex:1"><b style="font-size:13px">还没有登记药箱</b><p class="card__sub">由监护人填写设备 ID 登记</p></div><button class="btn btn--small" data-action="nav" data-screen="device">去登记</button></div>'
        return '<div class="date-strip">' + dates + '</div>' +
          '<div class="card"><div class="card__title">今日服药 <span class="card__sub">按药格看</span></div>' +
          '<div class="progress"><strong>1 / 3</strong><span>已取药 / 今日计划</span></div>' + slots + '</div>' +
          '<div class="card"><div class="card__title">家人看顾</div>' + family + '</div>' +
          '<div class="card"><div class="card__title">我的药箱</div>' + device + '</div>'
      }
    },

    guardian: {
      caption: '监护关系是两步生效：监护人发起，老人确认；未确认前访问老人数据会被拒绝。',
      header: function () {
        return headerPlain('成员管理', '<button class="header-link" data-action="toast" data-text="权限管理：可查看/管理已绑定老人数据">权限管理</button>')
      },
      body: function () {
        const me = '<div class="card"><div class="person-row"><div class="avatar">本</div><div><b style="font-size:13px">本人</b><p class="card__sub">老人账号 · ' + state.elderId + '</p></div></div></div>'
        if (state.guardianPending) {
          return me + '<div class="card"><h3 style="font-size:14px;margin:0 0 8px">申请已发出</h3><p class="card__sub">等待老人在「监护关系」页确认。</p><button class="btn btn--block" style="margin-top:12px" data-action="confirmGuardian">模拟老人确认</button></div>'
        }
        if (!state.guardianBound) {
          return me + coachCard('初次见面', '家人用药，一起看顾。', '先从添加一位家人开始吧。', '添加一位家人', 'startBind') +
            '<div class="empty"><div class="empty__box"></div>添加用药成员，连接心的距离~</div>'
        }
        return me + '<div class="card"><div class="card__title">已照看的家人</div>' +
          '<div class="person-row"><div class="avatar">张</div><div style="flex:1"><b style="font-size:13px">' + state.elderName + '</b><p class="card__sub">老人 · 用户 ID ' + state.elderId + '</p></div>' + tag('ACTIVE', 'green') + '</div></div>' +
          '<div class="card"><div class="card__title">监护人</div><div class="person-row"><div class="avatar">伟</div><div style="flex:1"><b style="font-size:13px">张伟</b><p class="card__sub">可以管理计划、药品、告警</p></div>' + tag('已绑定', 'blue') + '</div></div>'
      }
    },

    guardianAdd: {
      caption: '老人用户 ID 在老人 APP「我的」页；监护人输入后发起申请。',
      header: function () { return headerPlain('添加家人') },
      body: function () {
        return coachCard('第 1 步', '输入老人用户 ID', '让老人打开「我的」页，把用户 ID 告诉您。', '知道了', 'dismissCoach') +
          '<div class="card"><div class="form-row"><label>老人用户 ID</label><input id="elderIdInput" value="' + state.elderId + '" placeholder="如：13900000001"></div>' +
          '<button class="btn btn--block" data-action="submitGuardian">发起申请</button><p class="card__sub" style="margin-top:10px">发起后状态为 PENDING，老人确认后才生效。</p></div>'
      }
    },

    guardianPending: {
      caption: '申请处于 PENDING：老人确认前，监护人访问老人数据会返回"监护关系未生效"。',
      header: function () { return headerPlain('等待确认') },
      body: function () {
        return '<div class="empty"><div class="empty__box"></div>申请已发出，等待老人确认</div>' +
          '<button class="btn btn--block" data-action="confirmGuardian">模拟老人点「确认」</button>'
      }
    },

    device: {
      caption: '设备 ID 由药箱固件生成并固化；登记后初始离线，连上网络才显示在线。',
      header: function () {
        return '<div class="header-row"><h2>我的设备</h2><button class="header-link" data-action="drawer">更多功能</button></div>'
      },
      body: function () {
        if (!state.deviceRegistered) {
          return coachCard('登记前', '先确认监护关系', '设备只能登记到已生效监护关系的老人名下。', '知道了', 'dismissCoach') +
            '<div class="card"><div class="card__title">登记药箱</div>' +
            '<div class="form-row"><label>设备自生成 ID</label><input id="deviceIdInput" value="BOXA1001" placeholder="如：BOXA1001"></div>' +
            '<div class="form-row"><label>老人用户 ID</label><input id="deviceElderInput" value="' + state.elderId + '" placeholder="老人「我的」页的用户 ID"></div>' +
            '<button class="btn btn--block" data-action="registerDevice">登记药箱</button></div>'
        }
        const online = state.deviceOnline
        return '<div class="card"><div class="card__title">药箱主控 <span class="tag tag--' + (online ? 'green' : 'gray') + '">' + (online ? '在线' : '离线') + '</span></div>' +
          '<div class="person-row"><div class="avatar">药</div><div style="flex:1"><b style="font-size:13px">BOXA1001</b><p class="card__sub">最近心跳：' + (online ? '刚刚' : '暂无') + '</p></div></div>' +
          '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
          '<button class="btn btn--small" data-action="remote">远程控制</button>' +
          '<button class="btn btn--small btn--ghost" data-action="nav" data-screen="env">环境监测</button>' +
          (online ? '' : '<button class="btn btn--small btn--line" data-action="simulateOnline">模拟药箱联网</button>') +
          '</div></div>' +
          '<div class="card"><div class="card__title">设备事件</div><div class="slot-row"><div class="slot-cell">✓</div><div class="slot-main"><b>计划已同步到药箱</b><small>今天 07:59</small></div></div>' +
          '<div class="slot-row"><div class="slot-cell">!</div><div class="slot-main"><b>2 号格开门超时</b><small>昨天 18:05</small></div>' + tag('故障', 'red') + '</div></div>'
      }
    },

    medicine: {
      tabs: true,
      caption: '药品档案是纯记录：只属于某位老人，不记数量、有效期，也不与格位绑定。',
      header: function () {
        return '<div class="header-row"><h2>家庭药箱</h2><button class="icon-btn" data-action="addMedicine" aria-label="新增">＋</button></div>'
      },
      body: function () {
        const cats = ['全部', '慢病用药', '急救药', '保健品', '其他']
        const catHtml = cats.map(function (c) {
          return '<button class="cat ' + (state.medCategory === c ? 'active' : '') + '" data-action="medCat" data-cat="' + c + '">' + c + '</button>'
        }).join('')
        const list = state.meds.filter(function (m) {
          return state.medCategory === '全部' || m.cat === state.medCategory
        })
        const medHtml = list.length ? list.map(function (m) {
          return '<div class="med-item"><b>' + m.name + '</b> ' + tag(m.cat, 'blue') + '<p>' + m.spec + ' · ' + m.note + '</p></div>'
        }).join('') : '<div class="empty"><div class="empty__box"></div>暂无药品哦~</div>'
        return '<div class="pill-tabs"><button class="pill active">全部 (' + state.meds.length + ')</button><button class="pill">待补充</button></div>' +
          '<div class="card"><input placeholder="搜索药品名" style="width:100%;border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-size:13px"></div>' +
          '<div class="card"><div class="med-layout"><div class="cat-list">' + catHtml + '</div><div>' + medHtml + '</div></div></div>'
      }
    },

    plan: {
      tabs: true,
      caption: '每位老人只有一份计划；一格一个时间；保存后看"待同步 / 已同步设备 / 同步失败"。',
      header: function () {
        return '<div class="header-row"><h2>服药计划</h2><button class="header-link" data-action="timeline">时间线</button></div>'
      },
      body: function () {
        const names = { 1: '早间', 2: '午间', 3: '晚间' }
        const rows = [1, 2, 3].map(function (n) {
          const p = state.plan[n]
          return '<div class="slot-row"><div class="slot-cell">' + n + '</div><div class="slot-main"><b>' + names[n] + ' · ' + n + ' 号格</b><small>格内放什么药由家人自己布置</small></div>' +
            '<input type="time" value="' + p.time + '" data-time-cell="' + n + '" style="border:1px solid var(--border);border-radius:8px;padding:6px">' +
            '<div class="switch ' + (p.on ? 'on' : '') + '" data-action="toggleSlot" data-cell="' + n + '"></div></div>'
        }).join('')
        const status = state.sync === 'pending'
          ? tag('待同步', 'orange')
          : state.sync === 'failed' ? tag('同步失败', 'red') : tag('已同步设备', 'green')
        return '<div class="card"><div class="card__title">张桂英的计划 ' + status + '</div>' + rows +
          '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn" data-action="savePlan">保存计划</button>' +
          '<button class="btn btn--line" data-action="syncNow">立即同步</button>' +
          '<button class="btn btn--danger" data-action="toast" data-text="原型：删除计划会移除该老人排程">删除</button></div></div>' +
          '<div class="card"><div class="card__title">小提醒</div><p class="card__sub">时间是药箱本地时间（默认北京时间）。关掉的格子当天不提醒、不解锁。计划里不选药。</p></div>'
      }
    },

    record: {
      tabs: true,
      caption: '记录标签只有：已取药/未取药 + 按时/未按时/未判定；"漏服"是告警，不是记录状态。',
      header: function () { return '<div class="header-row"><h2>服药记录</h2><button class="header-link" data-action="toast" data-text="原型：监护人可导出 CSV">导出</button></div>' },
      body: function () {
        const rows = state.records.map(function (r) {
          const result = r.result === 'TAKEN' ? tag('已取药', 'green') : r.result === 'UNTAKEN' ? tag('未取药', 'red') : tag('未到点', 'gray')
          const timeTag = r.onTime === true ? tag('按时', 'green') : r.onTime === false ? tag('未按时', 'orange') : tag('未判定', 'gray')
          return '<div class="slot-row" data-action="openRecord" data-id="' + r.id + '" style="cursor:pointer"><div class="slot-cell">' + r.cell + '</div>' +
            '<div class="slot-main"><b>' + r.time + ' · ' + r.cell + ' 号格</b><small>' + (r.note || '设备上报') + '</small></div>' + result + timeTag + '</div>'
        }).join('')
        return '<div class="pill-tabs"><button class="pill active">今天</button><button class="pill">近 7 天</button><button class="pill">全部</button></div>' +
          '<div class="card"><div class="card__title">依从性 <span class="card__sub">近 7 天</span></div><div class="progress"><strong>86%</strong><span>按时率 · 漏服 1 次</span></div>' +
          '<div class="mini-bars"><i class="good" style="height:70%"></i><i class="good" style="height:90%"></i><i style="height:40%"></i><i class="good" style="height:80%"></i><i class="good" style="height:95%"></i><i style="height:55%"></i><i class="good" style="height:75%"></i></div></div>' +
          '<div class="card card--flush"><div style="padding:14px 14px 0"><div class="card__title">今日明细</div></div>' + rows + '</div>'
      }
    },

    alarm: {
      caption: '告警分四类；点通知落到列表，再点详情才能看格位或读数。老人只能标记已读，处理仅监护人。',
      header: function () { return '<div class="header-row"><h2>告警</h2><button class="header-link" data-action="nav" data-screen="settings">告警设置</button></div>' },
      body: function () {
        const filters = ['全部', '未读', '漏服', '环境', '设备']
        const pills = filters.map(function (f) {
          return '<button class="pill ' + (state.alarmFilter === f ? 'active' : '') + '" data-action="alarmFilter" data-filter="' + f + '">' + f + '</button>'
        }).join('')
        const list = state.alarms.filter(function (a) {
          if (state.alarmFilter === '全部') return true
          if (state.alarmFilter === '未读') return !a.read
          if (state.alarmFilter === '设备') return a.type === '设备离线' || a.type === '设备故障'
          return a.type === state.alarmFilter
        })
        const items = list.length ? list.map(function (a) {
          const kind = a.type === '漏服' ? 'red' : a.type === '环境' ? 'orange' : 'blue'
          return '<div class="slot-row" data-action="openAlarm" data-id="' + a.id + '" style="cursor:pointer"><div class="slot-cell">!</div>' +
            '<div class="slot-main"><b>' + a.text + '</b><small>' + a.type + ' · ' + a.level + '</small></div>' +
            (a.read ? tag('已读', 'gray') : tag('未读', kind)) + '</div>'
        }).join('') : '<div class="empty">没有符合条件的告警</div>'
        return '<div class="pill-tabs">' + pills + '</div><div class="card card--flush">' + items + '</div>'
      }
    },

    env: {
      caption: '温湿光由药箱主控上报；阈值没配的项不告警；数值恢复正常也不发恢复通知。',
      header: function () { return headerPlain('环境监测') },
      body: function () {
        return '<div class="env-grid"><div class="env-cell"><b>26.5℃</b><span>温度</span></div><div class="env-cell"><b>58%</b><span>湿度</span></div><div class="env-cell"><b>320</b><span>光照 lux</span></div></div>' +
          '<div class="card" style="margin-top:12px"><div class="card__title">近 24 小时曲线</div>' +
          '<svg viewBox="0 0 300 90" style="width:100%;height:90px"><path d="M0 70 L30 62 L60 66 L90 40 L120 48 L150 30 L180 36 L210 22 L240 28 L270 18 L300 24" fill="none" stroke="#3f7bf5" stroke-width="2"/><path d="M0 70 L30 62 L60 66 L90 40 L120 48 L150 30 L180 36 L210 22 L240 28 L270 18 L300 24 L300 90 L0 90 Z" fill="rgba(63,123,245,.08)"/></svg></div>' +
          '<div class="card"><div class="card__title">已设阈值</div><p class="card__sub">温度 15~30℃ · 湿度 30~70% · 光照上限 500 lux</p><button class="btn btn--ghost btn--small" style="margin-top:10px" data-action="nav" data-screen="settings">去修改阈值</button></div>'
      }
    },

    ai: {
      caption: 'AI 问答是纯聊天：语音转文字后要确认再发；回答带引用、图表和不可折叠的免责声明。',
      header: function () {
        return '<div class="header-row"><button class="header-link" data-action="aiConfig">≡ 配置</button><h2>AI 问答助手</h2><button class="header-link" data-action="newChat">＋ 新对话</button></div>'
      },
      body: function () {
        if (!state.chat.length) {
          const qs = ['这个药是治什么的？', '我最近服药怎么样？', '这两种药能一起吃吗？', '环境对健康有什么影响？']
          return '<div class="chat-empty">' + mascot() + '<p>你好，我能帮你什么？</p><div class="suggest-grid">' +
            qs.map(function (q) { return '<button class="suggest" data-action="aiSuggest" data-q="' + q + '">' + q + '</button>' }).join('') +
            '</div></div>' + chatInput()
        }
        const msgs = state.chat.map(function (m) {
          if (m.role === 'user') return '<div class="bubble bubble--user">' + m.content + '</div>'
          return '<div class="bubble bubble--ai"><b>小药丸</b><p>' + m.content + '</p>' +
            (m.citations ? '<span class="cite">引用来源 2 条</span>' : '') +
            '<small>本回答由 AI 生成，仅供参考，用药与设备调整请由监护人 / 医生决策。</small></div>'
        }).join('')
        return '<div class="chat-stream">' + msgs + '</div>' + chatInput()
      }
    },

    settings: {
      caption: '真正生效的是漏服容忍与温湿光阈值；页面上的"服药提醒提前期"和"光照下限"当前不落库。',
      header: function () { return headerPlain('告警设置') },
      body: function () {
        return '<div class="card"><div class="card__title">提醒与容忍</div>' +
          '<div class="form-row"><label>服药提醒提前期（分钟）· 当前不生效，固定 10 分钟</label><input value="10" disabled></div>' +
          '<div class="form-row"><label>漏服容忍（分钟，老人级）</label><input value="15"></div></div>' +
          '<div class="card"><div class="card__title">环境阈值</div>' +
          '<div class="form-row form-row--inline"><label>温度（℃）</label><input value="15" style="width:70px"> ~ <input value="30" style="width:70px"></div>' +
          '<div class="form-row form-row--inline"><label>湿度（%）</label><input value="30" style="width:70px"> ~ <input value="70" style="width:70px"></div>' +
          '<div class="form-row form-row--inline"><label>光照上限（lux）· 下限不使用</label><input value="500" style="width:90px"></div>' +
          '<button class="btn btn--block" data-action="saveSettings">保存设置</button></div>'
      }
    },

    profile: {
      caption: '我的页提供老人 ID、绑定引导、开发调试、关于更新；适老显示是原型演示的设计建议。',
      header: function () { return '<div class="header-row"><h2>我的</h2><button class="header-link" data-action="drawer">更多功能</button></div>' + mascot() },
      body: function () {
        return '<div class="card"><div class="person-row"><div class="avatar">张</div><div style="flex:1"><b style="font-size:14px">' + state.elderName + '</b><p class="card__sub">' + (state.guardianBound ? '已被家人照看' : '把用户 ID 告诉监护人') + '</p></div></div>' +
          '<div style="margin-top:12px;background:var(--blue-light);border-radius:10px;padding:10px;font-size:12px">用户 ID：' + state.elderId + ' <button class="btn btn--small btn--ghost" data-action="copyUserId">复制</button></div></div>' +
          '<div class="card"><div class="slot-row" data-action="nav" data-screen="guardian"><div class="slot-cell">1</div><div class="slot-main"><b>监护关系</b><small>发起 / 确认 / 解除</small></div></div>' +
          '<div class="slot-row" data-action="nav" data-screen="device"><div class="slot-cell">2</div><div class="slot-main"><b>我的设备</b><small>设备 ID 与在线状态</small></div></div>' +
          '<div class="slot-row" data-action="toast" data-text="原型：服务器地址在 我的 → 开发调试，保存后需重启 APP"><div class="slot-cell">3</div><div class="slot-main"><b>开发调试</b><small>服务器地址（由家人配置）</small></div></div>' +
          '<div class="slot-row" data-action="toast" data-text="原型：检查更新显示已是最新版本"><div class="slot-cell">4</div><div class="slot-main"><b>关于</b><small>检查更新 · 版本信息</small></div></div></div>' +
          '<div class="card"><div class="card__title">适老显示 <span class="card__sub">原型建议</span></div>' +
          '<div class="form-row form-row--inline"><label>放大字号，方便老人阅读</label><div class="switch ' + (state.elderMode ? 'on' : '') + '" data-action="toggleElder"></div></div></div>'
      }
    }
  }

  function chatInput() {
    const voice = state.aiMode === 'voice'
    return '<div class="chat-input"><button class="btn btn--small ' + (voice ? '' : 'btn--ghost') + '" data-action="aiMode" data-mode="voice">按住说话</button>' +
      '<button class="btn btn--small ' + (voice ? 'btn--ghost' : '') + '" data-action="aiMode" data-mode="text">打字</button>' +
      (voice ? '<button class="btn btn--small btn--line" data-action="voice">模拟语音</button>' : '<input id="aiInput" placeholder="输入问题">' ) +
      '<button class="btn btn--small" data-action="sendAi">发送</button></div>'
  }

  function modalHTML() {
    const m = state.modal
    if (!m) return ''
    if (m.type === 'timeline') {
      return panel('未来服药时间线', '<p class="card__sub">按格展开，不含药品名</p>' +
        [1, 2, 3].map(function (n) {
          return '<div class="slot-row"><div class="slot-cell">' + n + '</div><div class="slot-main"><b>' + state.plan[n].time + ' · ' + n + ' 号格</b><small>未来 7 天 · 每天</small></div></div>'
        }).join(''))
    }
    if (m.type === 'reminder') {
      return panel('服药提醒', '<div class="coach-card"><span class="coach-card__label">提前 10 分钟</span><h3>1 号格（早间）即将到点</h3><p>08:00 会亮灯、响铃并解锁 1 号格。真正的开格由药箱本地执行。</p></div>' +
        '<button class="btn btn--block" data-action="closeModal">知道了</button>')
    }
    if (m.type === 'remote') {
      return panel('远程控制', '<p class="card__sub">仅监护人可用，请谨慎操作</p><div style="display:grid;gap:8px;margin-top:12px">' +
        ['蜂鸣', '解锁 1 号格', '校准时间', '重启设备'].map(function (c) {
          return '<button class="btn btn--ghost" data-action="toast" data-text="原型：已下发「' + c + '」命令">' + c + '</button>'
        }).join('') + '</div>')
    }
    if (m.type === 'recordDetail') {
      const r = state.records.find(function (x) { return x.id === m.id }) || state.records[0]
      const result = r.result === 'TAKEN' ? '已取药' : r.result === 'UNTAKEN' ? '未取药' : '未到点'
      return panel('记录详情 · ' + r.time, '<div class="card"><div class="card__title">' + r.cell + ' 号格 ' + tag(result, r.result === 'UNTAKEN' ? 'red' : 'green') + '</div>' +
        '<p class="card__sub">计划时间 ' + r.time + ' · 实际时间 ' + r.time + ' · ' + (r.onTime ? '按时' : '未判定') + '</p></div>' +
        (r.note === '抓拍留证' ? '<div class="card"><div class="card__title">抓拍留证</div><div class="empty" style="padding:18px"><div class="empty__box"></div>未取药时才会抓拍原图</div></div>' : '') +
        '<div style="display:flex;gap:8px"><button class="btn btn--ghost" data-action="correction" data-id="' + r.id + '">纠错结论</button>' +
        '<button class="btn btn--line" data-action="makeup">补录新记录</button></div>')
    }
    if (m.type === 'correction') {
      return panel('纠错现有记录', '<p class="card__sub">只改取药结论，不改计划时间。</p>' +
        '<div class="form-row"><label>取药结论</label><select id="correctionResult"><option value="TAKEN">已取药</option><option value="UNTAKEN">未取药</option></select></div>' +
        '<button class="btn btn--block" data-action="saveCorrection" data-id="' + m.id + '">保存纠错</button>')
    }
    if (m.type === 'makeup') {
      return panel('补录新记录', '<div class="form-row"><label>计划 ID（原型可留空）</label><input id="makeupPlan" placeholder="如：p-3301"></div>' +
        '<div class="form-row"><label>格号</label><select id="makeupCell"><option>1</option><option>2</option><option>3</option></select></div>' +
        '<div class="form-row"><label>取药结论</label><select id="makeupResult"><option value="TAKEN">已取药</option><option value="UNTAKEN">未取药</option></select></div>' +
        '<button class="btn btn--block" data-action="saveMakeup">保存补录</button>')
    }
    if (m.type === 'alarmDetail') {
      const a = state.alarms.find(function (x) { return x.id === m.id }) || state.alarms[0]
      return panel('告警详情 · ' + a.type, '<div class="card"><b style="font-size:14px">' + a.text + '</b><p class="card__sub">' + a.level + ' · ' + (a.read ? '已读' : '未读') + '</p></div>' +
        '<div style="display:flex;gap:8px"><button class="btn btn--ghost" data-action="markRead" data-id="' + a.id + '">标记已读</button>' +
        '<button class="btn" data-action="handleAlarm" data-id="' + a.id + '">处理 / 确认</button></div>')
    }
    if (m.type === 'aiConfig') {
      return panel('AI 配置（仅监护人）', '<div class="form-row"><label>当前老人</label><input value="' + state.elderName + '（' + state.elderId + '）" disabled></div>' +
        '<div class="form-row"><label>大模型 API Key</label><input value="sk-************" disabled></div>' +
        '<p class="card__sub">原型演示：老人端看不到 Key；聊天记录不落库。</p>')
    }
    if (m.type === 'voice') {
      return panel('语音输入', '<div class="coach-card"><span class="coach-card__label">按住说话</span><h3>松开后转成文字</h3><p>转写结果会填入输入框，确认后再发送；上滑可取消。</p></div>' +
        '<button class="btn btn--block" data-action="voiceDone">松开并转文字</button>')
    }
    if (m.type === 'medicineAdd') {
      return panel('新增药品', '<div class="form-row"><label>名称</label><input id="medName" placeholder="如：二甲双胍"></div>' +
        '<div class="form-row"><label>规格</label><input id="medSpec" placeholder="如：0.5g × 20 片"></div>' +
        '<div class="form-row"><label>药品说明</label><input id="medNote" placeholder="照抄说明书或药盒"></div>' +
        '<button class="btn btn--block" data-action="saveMedicine">保存</button>')
    }
    if (m.type === 'ref') {
      return panel('参考示例', '<img src="' + m.src + '" alt="参考示例">')
    }
    return ''
  }

  function panel(title, bodyHtml) {
    return '<div class="modal__panel"><button class="modal__close" data-action="closeModal">×</button><h3>' + title + '</h3>' + bodyHtml + '</div>'
  }

  function toast(text) {
    const el = $('#toast')
    el.textContent = text
    el.classList.remove('hidden')
    clearTimeout(toast.timer)
    toast.timer = setTimeout(function () { el.classList.add('hidden') }, 1900)
  }

  function setScreen(name) {
    state.screen = name
    state.modal = null
    state.drawer = false
    if (name === 'recordMakeup') {
      state.screen = 'record'
      setTimeout(function () {
        state.modal = { type: 'makeup' }
        render()
      }, 0)
    } else {
      render()
    }
  }

  function ask(question) {
    state.screen = 'ai'
    state.modal = null
    state.chat.push({ role: 'user', content: question })
    state.chat.push({
      role: 'ai',
      content: question.indexOf('服药') >= 0
        ? '近 7 天按时率约 86%，主要有一次 08:00 1 号格未按时取药。建议先核对当天放药与抓拍图。'
        : '根据药品档案，氨氯地平片常用于血压管理；具体用法请照说明书并遵从医生意见。',
      citations: true
    })
    render()
    setTimeout(function () {
      const stream = $('.bubble--ai:last-of-type')
      if (stream) stream.scrollIntoView({ behavior: 'smooth' })
    }, 30)
  }

  function renderNav() {
    const nav = $('#flowNav')
    nav.innerHTML = NAV.map(function (group) {
      return '<h2>' + group.group + '</h2><div class="flow-group">' + group.items.map(function (item) {
        const active = (item.screen === state.screen || (item.screen === 'record' && state.screen === 'recordMakeup'))
        return '<button class="flow-btn ' + (active ? 'active' : '') + '" data-action="nav" data-screen="' + item.screen + '"><span class="dot"></span>' + item.label + '</button>'
      }).join('') + '</div>'
    }).join('')
  }

  function renderRefs() {
    $('#refThumbs').innerHTML = REF_IMAGES.map(function (src) {
      return '<img src="' + src + '" data-action="openRef" data-src="' + src + '" alt="参考示例">'
    }).join('')
  }

  function render() {
    const s = SCREENS[state.screen] || SCREENS.home
    const info = NAV.flatMap(function (g) { return g.items }).find(function (i) { return i.screen === state.screen })
    $('#appHeader').className = 'app-header' + (s.tabs === false ? '' : '')
    $('#appHeader').innerHTML = s.header(state)
    $('#screen').innerHTML = s.body(state)
    $('#tabbar').innerHTML = ['home', 'medicine', 'plan', 'record'].map(function (key) {
      const labels = { home: '首页', medicine: '药品', plan: '计划', record: '记录' }
      return '<button class="tab ' + (state.screen === key ? 'active' : '') + '" data-action="tab" data-screen="' + key + '">' + ICONS[key] + '<span>' + labels[key] + '</span></button>'
    }).join('')
    $('#captionTitle').textContent = s.tabs ? (info ? info.label : '首页') : (info ? info.label : '详情')
    $('#captionText').textContent = s.caption || (info ? info.caption : '')

    const drawer = $('#drawer')
    drawer.innerHTML = '<h3>更多功能</h3>' + [
      ['device', '我的设备', 'device'], ['alarm', '告警', 'alarm'], ['guardian', '监护关系', 'guardian'],
      ['ai', 'AI 问答助手', 'ai'], ['env', '环境监测', 'env'], ['settings', '告警设置', 'alarm'],
      ['profile', '我的', 'profile']
    ].map(function (d) {
      return '<button class="drawer-item" data-action="nav" data-screen="' + d[0] + '">' + ICONS[d[2]] + d[1] + '</button>'
    }).join('')
    drawer.classList.toggle('hidden', !state.drawer)

    $('#modal').innerHTML = modalHTML()
    $('#modal').classList.toggle('hidden', !state.modal)
    $('#phone').classList.toggle('elder-mode', state.elderMode)

    $$('.coach-highlight').forEach(function (el) { el.classList.remove('coach-highlight') })
    const coach = $('#coach')
    if (state.coach) {
      coach.innerHTML = '<div>' + state.coach.text + '</div><div class="coach__row">' +
        (state.coach.next ? '<button data-action="coachNext" data-next="' + state.coach.next + '">' + (state.coach.nextLabel || '下一步') + '</button>' : '') +
        '<button class="primary" data-action="dismissCoach">知道了</button></div>'
      coach.classList.remove('hidden')
    } else {
      coach.classList.add('hidden')
    }
    renderNav()
  }

  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-action]')
    if (!el) return
    const action = el.dataset.action
    switch (action) {
      case 'nav':
      case 'tab':
        state.coach = null
        setScreen(el.dataset.screen)
        break
      case 'goHome':
        state.coach = null
        setScreen('home')
        break
      case 'drawer':
        state.drawer = !state.drawer
        render()
        break
      case 'closeModal':
        state.modal = null
        render()
        break
      case 'dismissCoach':
        state.coach = null
        render()
        break
      case 'coachNext':
        state.coach = null
        setScreen(el.dataset.next)
        break
      case 'startBind':
        state.coach = null
        setScreen('guardianAdd')
        break
      case 'submitGuardian': {
        const v = $('#elderIdInput') && $('#elderIdInput').value.trim()
        if (!v) { toast('请先填写老人用户 ID'); return }
        state.elderId = v
        state.guardianPending = true
        state.coach = null
        setScreen('guardianPending')
        break
      }
      case 'confirmGuardian':
        state.guardianPending = false
        state.guardianBound = true
        toast('监护关系已生效')
        setScreen('guardian')
        break
      case 'registerDevice': {
        const id = $('#deviceIdInput') && $('#deviceIdInput').value.trim()
        const elder = $('#deviceElderInput') && $('#deviceElderInput').value.trim()
        if (!id || !elder) { toast('请填写设备 ID 和老人用户 ID'); return }
        state.deviceRegistered = true
        state.deviceOnline = false
        state.coach = { text: '登记完成后初始显示"离线"。药箱真正连上家里网络后才会变成在线。', next: 'simulateOnline', nextLabel: '模拟联网' }
        render()
        break
      }
      case 'simulateOnline':
        state.deviceOnline = true
        state.coach = null
        render()
        toast('药箱已上线，最近心跳：刚刚')
        break
      case 'remote':
        state.modal = { type: 'remote' }
        render()
        break
      case 'toggleSlot': {
        const n = Number(el.dataset.cell)
        state.plan[n].on = !state.plan[n].on
        state.sync = 'pending'
        render()
        break
      }
      case 'savePlan':
      case 'syncNow':
        state.sync = 'pending'
        render()
        setTimeout(function () {
          state.sync = 'synced'
          if (state.screen === 'plan') render()
          toast('计划已同步到药箱')
        }, 900)
        break
      case 'timeline':
        state.modal = { type: 'timeline' }
        render()
        break
      case 'reminder':
        state.modal = { type: 'reminder' }
        render()
        break
      case 'medCat':
        state.medCategory = el.dataset.cat
        render()
        break
      case 'addMedicine':
        state.modal = { type: 'medicineAdd' }
        render()
        break
      case 'saveMedicine': {
        const name = $('#medName') && $('#medName').value.trim()
        if (!name) { toast('请填写药品名称'); return }
        state.meds.push({
          name: name,
          spec: ($('#medSpec') && $('#medSpec').value.trim()) || '规格未填',
          cat: state.medCategory === '全部' ? '其他' : state.medCategory,
          note: ($('#medNote') && $('#medNote').value.trim()) || '说明未填'
        })
        state.modal = null
        render()
        toast('药品已保存到当前老人名下')
        break
      }
      case 'openRecord':
        state.modal = { type: 'recordDetail', id: el.dataset.id }
        render()
        break
      case 'correction':
        state.modal = { type: 'correction', id: el.dataset.id }
        render()
        break
      case 'saveCorrection': {
        const r = state.records.find(function (x) { return x.id === el.dataset.id })
        if (r) r.result = $('#correctionResult').value
        state.modal = null
        render()
        toast('取药结论已纠正，依从性报告已更新')
        break
      }
      case 'makeup':
        state.modal = { type: 'makeup' }
        render()
        break
      case 'saveMakeup': {
        const cell = $('#makeupCell').value
        const result = $('#makeupResult').value
        state.records.push({
          id: 'r' + Date.now(), time: '09:15', cell: Number(cell), result: result,
          onTime: true, note: '手工补录'
        })
        state.modal = null
        render()
        toast('补录成功，来源标记为手工')
        break
      }
      case 'alarmFilter':
        state.alarmFilter = el.dataset.filter
        render()
        break
      case 'openAlarm':
        state.modal = { type: 'alarmDetail', id: el.dataset.id }
        render()
        break
      case 'markRead':
      case 'handleAlarm': {
        const a = state.alarms.find(function (x) { return x.id === el.dataset.id })
        if (a) a.read = true
        state.modal = null
        render()
        toast(action === 'handleAlarm' ? '告警已处理并置为已读' : '告警已标记已读')
        break
      }
      case 'aiMode':
        state.aiMode = el.dataset.mode
        render()
        break
      case 'voice':
        state.modal = { type: 'voice' }
        render()
        break
      case 'voiceDone':
        state.modal = null
        state.aiMode = 'text'
        render()
        setTimeout(function () {
          const input = $('#aiInput')
          if (input) input.value = '我最近服药情况怎么样？'
        }, 0)
        toast('已转成文字，请确认后再发送')
        break
      case 'aiSuggest':
        ask(el.dataset.q)
        break
      case 'sendAi': {
        if (state.aiMode === 'voice') {
          state.modal = { type: 'voice' }
          render()
          break
        }
        const input = $('#aiInput')
        const q = input && input.value.trim()
        if (!q) { toast('请先输入问题'); return }
        ask(q)
        break
      }
      case 'newChat':
        state.chat = []
        render()
        break
      case 'aiConfig':
        state.modal = { type: 'aiConfig' }
        render()
        break
      case 'toggleElder':
        state.elderMode = !state.elderMode
        render()
        break
      case 'copyUserId':
        toast('已复制用户 ID ' + state.elderId)
        break
      case 'saveSettings':
        toast('设置已保存（原型演示）')
        break
      case 'openRef':
        state.modal = { type: 'ref', src: el.dataset.src }
        render()
        break
      case 'toast':
        toast(el.dataset.text || '原型演示')
        break
      default:
        break
    }
  })

  document.addEventListener('change', function (e) {
    const target = e.target
    if (target && target.dataset && target.dataset.timeCell) {
      state.plan[target.dataset.timeCell].time = target.value
      state.sync = 'pending'
      render()
    }
  })

  renderRefs()
  render()
})()
