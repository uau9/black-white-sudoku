import { createBoard, validate, puzzleId, verifyPublished } from '../../dist/index.js';
import { newSession, play, undo, redo, restoreSession, dailyPuzzle, utcDate, recordCompletion } from '../../web/session.mjs';
import { explainHint, cellName, colourName } from '../../web/hint-view.mjs';
import { layout, inside, VERSION } from './layout.mjs';
import { box, text, wrapped, piece, icon, pebble, colours as C } from './draw.mjs';

export const STORAGE_KEY = 'takuzu.wechat.v1';
const ruleTitles = { 'no-triple': '从「不能三连」出发', balance: '从「黑白平衡」出发', uniqueness: '每行每列都不同', 'line-consensus': '比较合法补全', contradiction: '排除一个不可能的假设' };
const time = ms => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export class WechatGame {
  constructor(api, bank, options = {}) {
    this.wx = api; this.bank = bank;
    this.now = options.now || (() => Date.now()); this.schedule = options.schedule || ((callback, delay) => setInterval(callback, delay));
    this.canvas = api.createCanvas(); this.ctx = this.canvas.getContext('2d');
    this.visible = true; this.lastAt = this.now(); this.lastSave = this.now(); this.serial = 0;
    this.records = {}; this.digits = false; this.pending = null; this.explanation = null;
    this.hintOpen = false; this.hintScroll = 0; this.hintContentHeight = 0; this.busy = null; this.winOpen = false;
    this.note = '点击格子：白 → 黑 → 空'; this.regions = []; this.saveProtected = false;
    this.resize(); this.restore();
  }
  start() {
    this.handlers = {
      start: event => this.touchStart(event), move: event => this.touchMove(event), end: event => this.touchEnd(event),
      cancel: () => { this.gesture = null; },
      hide: () => { this.tick(); this.visible = false; this.cancelWork(false); this.save(); },
      show: () => { this.lastAt = this.now(); this.visible = true; this.draw(); },
      resize: () => { this.resize(); this.hintScroll = 0; this.draw(); }
    };
    for (const [method, handler] of [['onTouchStart','start'],['onTouchMove','move'],['onTouchEnd','end'],['onTouchCancel','cancel'],['onHide','hide'],['onShow','show'],['onWindowResize','resize']]) {
      if (typeof this.wx[method] === 'function') this.wx[method](this.handlers[handler]);
    }
    this.interval = this.schedule(() => {
      this.tick(); if (this.visible) this.draw();
      if (this.now() - this.lastSave >= 5000) { this.save(); this.lastSave = this.now(); }
    }, 1000);
    this.draw(); return this;
  }
  destroy() {
    this.cancelWork(false); clearInterval(this.interval);
    for (const [method, handler] of [['offTouchStart','start'],['offTouchMove','move'],['offTouchEnd','end'],['offTouchCancel','cancel'],['offHide','hide'],['offShow','show'],['offWindowResize','resize']]) {
      if (typeof this.wx[method] === 'function') this.wx[method](this.handlers[handler]);
    }
  }
  resize() {
    const info = this.wx.getWindowInfo ? this.wx.getWindowInfo() : this.wx.getSystemInfoSync();
    this.width = info.windowWidth; this.height = info.windowHeight;
    const screenTop = info.screenTop || 0;
    this.top = Math.max(0, info.safeArea ? info.safeArea.top - screenTop : info.statusBarHeight || 20);
    this.bottom = Math.max(0, info.safeArea ? this.height + screenTop - info.safeArea.bottom : 0);
    this.capsuleBottom = 0;
    try { this.capsuleBottom = this.wx.getMenuButtonBoundingClientRect?.().bottom || 0; } catch { /* Older clients use the safe-area fallback. */ }
    const ratio = Math.max(1, Math.min(info.pixelRatio || 1, 3));
    this.canvas.width = Math.round(this.width * ratio); this.canvas.height = Math.round(this.height * ratio);
    if (this.ctx.setTransform) this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0); else this.ctx.scale(ratio, ratio);
  }
  restore() {
    let raw;
    try {
      raw = this.wx.getStorageSync(STORAGE_KEY);
      if (raw) {
        if (raw.schemaVersion !== 1 || raw.puzzle.id !== puzzleId(raw.puzzle.clues)) throw Error('Invalid saved puzzle');
        verifyPublished(raw.puzzle);
        this.session = restoreSession(raw.session, raw.puzzle); this.puzzle = raw.puzzle; this.digits = raw.digits === true;
        this.records = Object.fromEntries(Object.entries(raw.records || {}).filter(([, r]) => r && Number.isFinite(r.elapsedMs) && r.elapsedMs >= 0 && Number.isInteger(r.hints) && r.hints >= 0 && [4,6,8,10,12,14,16].includes(r.size)));
        this.records = recordCompletion(this.records, this.session); this.note = '已恢复上次进度'; return;
      }
    } catch {
      if (raw) {
        try { this.wx.setStorageSync(`${STORAGE_KEY}.backup.${this.now()}`, raw); }
        catch { this.saveProtected = true; }
      }
      this.note = raw ? '旧进度异常，已尝试保留备份' : '本机存储暂不可用';
    }
    this.puzzle = this.bank.practice[6][0]; this.session = newSession(this.puzzle); this.save();
  }
  save() {
    if (this.saveProtected) { this.note = '原存档已保留，本局暂不保存'; return false; }
    try {
      this.wx.setStorageSync(STORAGE_KEY, { schemaVersion: 1, puzzle: this.puzzle, session: this.session, digits: this.digits, records: this.records }); return true;
    } catch { this.note = '暂时无法保存，请保持游戏打开'; return false; }
  }
  tick() {
    const now = this.now();
    if (this.session && this.visible && !this.session.complete && this.busy?.type !== 'generate') this.session.elapsedMs += Math.max(0, now - this.lastAt);
    this.lastAt = now;
  }
  begin(puzzle, kind = 'practice', date = null) {
    this.tick(); this.puzzle = puzzle; this.session = newSession(puzzle, kind, date);
    this.hintOpen = false; this.winOpen = false; this.clearHint(); this.note = '点击格子：白 → 黑 → 空'; this.lastAt = this.now(); this.save(); this.draw();
  }
  clearHint() { this.pending = null; this.explanation = null; this.hintScroll = 0; }
  change(next) {
    if (next === this.session) return;
    const won = !this.session.complete && next.complete;
    this.session = next; this.clearHint(); this.note = '点击格子：白 → 黑 → 空'; this.records = recordCompletion(this.records, this.session);
    if (won) this.hintOpen = false;
    this.save(); this.draw(); if (won) this.showWin();
  }
  modal(title, content, confirmText = '确定', showCancel = false, onConfirm) {
    this.wx.showModal({ title, content, confirmText, cancelText: '取消', showCancel,
      success: result => { if (result.confirm && onConfirm) onConfirm(); } });
  }
  confirmReplace(action) {
    if (this.session.history.length && !this.session.complete) this.modal('开始新的一局？', '当前棋盘的落子将被替换。', '开始新题', true, action);
    else action();
  }
  showWin() {
    if (!this.session.complete) return;
    this.winOpen = true; this.draw();
  }
  request(type, payload) {
    if (this.busy) return;
    this.tick();
    let thread;
    try { thread = this.wx.createWorker('workers/logic.js'); }
    catch { this.modal('后台推理暂不可用', '当前环境无法启动后台推理，原棋盘已保留。可以稍后重试或更新微信，内置题目与基础操作仍可使用。'); return; }
    const id = ++this.serial; this.busy = { thread, id, type };
    const fail = () => {
      if (this.busy?.id !== id) return;
      this.cancelWork(); this.note = '这次推理未完成，原棋盘已保留'; this.draw();
    };
    thread.onMessage(data => {
      if (this.busy?.id !== id || data.id !== id) return;
      this.tick(); thread.terminate(); this.busy = null;
      if (data.error) { this.note = '这次推理未完成，原棋盘已保留'; this.draw(); return; }
      if (type === 'generate') { this.begin(data.puzzle); return; }
      if (data.result.status === 'hint') {
        this.pending = data.result.hint; this.explanation = explainHint(createBoard(this.session.size, this.session.cells), this.pending);
        this.session.hints++; this.hintScroll = 0; this.save();
      } else { this.clearHint(); this.note = ['impossible','contradiction'].includes(data.result.status) ? '当前落子无法补成合法棋盘，请返回检查。' : '暂时找不到确定的一步，可以换个角度思考。'; }
      this.draw();
    });
    if (thread.onError) thread.onError(fail);
    if (thread.onProcessKilled) thread.onProcessKilled(fail);
    this.draw();
    try { thread.postMessage({ id, type, ...payload }); } catch { fail(); }
  }
  cancelWork(redraw = true) {
    if (!this.busy) return;
    this.tick(); const { thread } = this.busy; this.busy = null; thread.terminate();
    if (redraw) { this.note = '任务已取消，原进度已保留'; this.draw(); }
  }
  newPuzzle() { this.confirmReplace(() => this.request('generate', { size: this.session.size, seed: (Math.floor(this.now()) + ++this.serial) >>> 0, excludeId: this.puzzle.id })); }
  chooseSize(more = false) {
    if (this.session.kind === 'daily') return;
    // wx.showActionSheet allows at most six items. Keep all seven sizes reachable.
    const sizes = more ? [14,16] : [4,6,8,10,12];
    const itemList = sizes.map(n => `${n} × ${n}`);
    if (!more) itemList.push('更多尺寸（14 / 16）');
    this.wx.showActionSheet({ itemList, success: result => {
      if (!more && result.tapIndex === sizes.length) { this.chooseSize(true); return; }
      const n = sizes[result.tapIndex]; if (n && n !== this.session.size) this.confirmReplace(() => this.begin(this.bank.practice[n][0]));
    }, fail: error => {
      if (error?.errMsg?.includes('cancel')) return;
      this.note = '尺寸菜单暂时无法打开，请重试'; this.draw();
    } });
  }
  action(id) {
    if (this.winOpen) {
      if (id === 'win:close') { this.winOpen = false; this.draw(); }
      else if (id === 'win:next') {
        this.winOpen = false;
        this.session.kind === 'daily' ? this.begin(this.bank.practice[6][0]) : this.newPuzzle();
      }
      return;
    }
    if (this.busy) { if (id === 'cancel') this.cancelWork(); return; }
    this.tick();
    if (id.startsWith('cell:')) {
      const i = Number(id.slice(5)), value = this.session.cells[i];
      this.change(play(this.session, this.puzzle, i, value === -1 ? 0 : value === 0 ? 1 : -1)); return;
    }
    if (id === 'undo') this.change(undo(this.session));
    else if (id === 'redo') this.change(redo(this.session));
    else if (id === 'digits') { this.digits = !this.digits; this.save(); this.draw(); }
    else if (id === 'size') this.chooseSize();
    else if (id === 'menu') this.wx.showActionSheet({ itemList: ['玩法规则','重新开始本题',`关于 · ${VERSION}`], success: result => {
      if (result.tapIndex === 0) this.action('rules');
      else if (result.tapIndex === 1) this.action('restart');
      else if (result.tapIndex === 2) this.modal('黑白数独', `一次只想一步。\n版本 ${VERSION}\n进度与成绩保存在本机。`);
    } });
    else if (id === 'new') this.newPuzzle();
    else if (id === 'hint') { this.hintOpen = true; this.request('hint', { size: this.session.size, cells: [...this.session.cells] }); this.draw(); }
    else if (id === 'close') { this.hintOpen = false; this.clearHint(); this.draw(); }
    else if (id === 'apply' && this.pending) { const h = this.pending; this.change(play(this.session, this.puzzle, h.target.row * this.session.size + h.target.column, h.value)); }
    else if (id === 'restart') this.modal('重新开始这一题？', '落子、计时和提示数将恢复初始状态。', '重新开始', true, () => this.begin(this.puzzle, this.session.kind, this.session.date));
    else if (id === 'daily') {
      const date = utcDate(new Date(this.now()));
      if (this.session.kind !== 'daily' || this.session.date !== date) this.confirmReplace(() => this.begin(dailyPuzzle(this.bank.daily, date), 'daily', date));
    } else if (id === 'practice' && this.session.kind !== 'practice') this.confirmReplace(() => this.begin(this.bank.practice[6][0]));
    else if (id === 'result') this.showWin();
    else if (id === 'rules') this.modal('黑白数独 · 玩法', '填满棋盘，满足三个条件：\n\n① 每行每列，黑白各占一半。\n② 横向纵向，都不能连续三个同色。\n③ 不能有相同的两行或两列。\n\n初始线索带小点，不能修改。返回会直接清空最近落子的格子。每道题均经唯一解验证。', '明白了');
  }
  touchStart(event) {
    const p = event.touches?.[0]; if (!p) return;
    const x = p.clientX ?? p.x, y = p.clientY ?? p.y;
    this.gesture = { x, y, scroll: this.hintScroll, moved: false, panel: !this.winOpen && this.hintOpen && inside(this.ui.panelBody, x, y) };
  }
  touchMove(event) {
    const p = event.touches?.[0], g = this.gesture; if (!p || !g) return;
    const dy = (p.clientY ?? p.y) - g.y, dx = (p.clientX ?? p.x) - g.x;
    if (Math.abs(dy) + Math.abs(dx) > 7) g.moved = true;
    if (g.panel && !this.busy) { this.hintScroll = Math.max(0, Math.min(this.hintContentHeight - this.ui.panelBody.h, g.scroll - dy)); this.draw(); }
  }
  touchEnd() {
    const g = this.gesture; this.gesture = null; if (!g || g.moved) return;
    const hit = [...this.regions].reverse().find(r => inside(r, g.x, g.y)); if (hit) this.action(hit.id);
  }
  button(id, label, rect, enabled = true, strong = false) {
    box(this.ctx, rect.x, rect.y, rect.w, rect.h, strong ? C.green : '#edf2e6', 7);
    text(this.ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, 12, enabled ? (strong ? '#ffffff' : C.green) : '#b8c1af', 'center', strong);
    if (enabled) this.regions.push({ id, ...rect });
  }
  tab(id, label, rect, active = false, enabled = true) {
    if (active) box(this.ctx, rect.x, rect.y + 6, rect.w, 32, '#e2eada', 16);
    text(this.ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, 12, enabled ? C.green : '#a5af9d', 'center', active);
    if (enabled) this.regions.push({ id, ...rect });
  }
  tool(id, label, rect, enabled) {
    const { ctx } = this, x = rect.x + rect.w / 2, y = rect.y + (rect.h < 50 ? 13 : 18);
    if (id === 'new') box(ctx,x-19,y-19,38,38,'#e3ebda',19);
    icon(ctx,id,x,y,22,enabled ? C.green : '#b4bfaa');
    text(ctx,label,x,rect.y+rect.h-9,10,enabled ? C.green : '#aeb9a5','center');
    if (enabled) this.regions.push({ id, ...rect });
  }
  draw() {
    if (!this.session) return;
    const ctx = this.ctx, w = this.width, s = this.session;
    this.ui = layout(w, this.height, this.top, this.bottom, this.hintOpen, this.capsuleBottom); const l = this.ui;
    this.regions = []; ctx.clearRect(0, 0, w, this.height);
    const background = ctx.createLinearGradient(0,0,w*.4,this.height);
    background.addColorStop(0,'#fafaf1'); background.addColorStop(1,'#eaf0e0');
    ctx.fillStyle = background; ctx.fillRect(0,0,w,this.height);
    ctx.save(); ctx.globalAlpha=.18; ctx.strokeStyle='#bbcbaa'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.arc(w+35,this.height-20,105,0,Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.arc(w+8,this.height+12,90,0,Math.PI*2); ctx.stroke(); ctx.restore();
    piece(ctx,1,25,l.brandY-3,7); piece(ctx,0,31,l.brandY+3,6);
    text(ctx, '黑白数独', 48, l.brandY, 18, C.ink, 'left', true);
    if (this.digits) text(ctx,'0 1',l.digits.x+l.digits.w/2,l.brandY,12,C.green,'center');
    else { piece(ctx,1,l.digits.x+18,l.brandY,4.5); piece(ctx,0,l.digits.x+30,l.brandY,4.5); }
    this.regions.push({id:'digits',...l.digits});
    icon(ctx,'menu',l.menu.x+l.menu.w/2,l.brandY,21); this.regions.push({id:'menu',...l.menu});
    if (!this.hintOpen) {
      this.tab('practice','自由练习',l.practice,s.kind==='practice');
      this.tab('daily','每日一题',l.daily,s.kind==='daily');
      this.tab('size',`${s.size} × ${s.size} ▾`,l.size,false,s.kind!=='daily');
    }
    icon(ctx,'clock',28,l.metricsY,15,C.muted); text(ctx,time(s.elapsedMs),42,l.metricsY,12,C.green);
    text(ctx,`已填 ${s.cells.filter(v => v !== -1).length} / ${s.size ** 2}`,w-24,l.metricsY,12,C.green,'right');
    this.drawBoard();
    l.buttons.forEach((rect, i) => this.tool(rect.id, ['返回','重做','提示','新题'][i], rect,
      !this.busy && (i === 0 ? !!s.history.length : i === 1 ? !!s.future.length : i === 2 ? !s.complete : s.kind !== 'daily')));
    if (this.hintOpen) this.drawHint();
    else {
      const label = s.complete ? '棋局已完成 · 查看成绩' : s.kind === 'daily' ? `${s.date} · 每日一题` : this.note;
      if (s.complete) {
        this.regions.push({id:'result',x:24,y:l.statusY-16,w:w-48,h:44});
      }
      text(ctx,label,w/2,l.statusY,10,C.green,'center');
      text(ctx,`本机完成 ${Object.keys(this.records).length} 局  ·  本局 ${s.hints} 次提示`,w/2,l.footerY,10,C.muted,'center');
      const times = Object.values(this.records).filter(r => r.size === s.size && r.hints === 0).map(r => r.elapsedMs);
      if (!l.compact) text(ctx,times.length ? `${s.size} 阶无提示最佳 ${time(Math.min(...times))}` : `一次只想一步 · ${VERSION}`,w/2,l.footerY+21,9,C.muted,'center');
    }
    if (this.busy) this.drawBusy();
    if (this.winOpen) this.drawVictory();
  }
  drawVictory() {
    const { ctx, session:s } = this, {card,dismiss,next} = this.ui.result, cx=card.x+card.w/2;
    ctx.fillStyle='rgba(46,66,46,0.16)'; ctx.fillRect(0,0,this.width,this.height);
    this.regions=[{id:'win:close',x:0,y:0,w:this.width,h:this.height},{id:'win:noop',...card}];
    pebble(ctx,card);
    piece(ctx,1,cx-7,card.y+26,12); piece(ctx,0,cx+8,card.y+34,11);
    icon(ctx,'hint',cx-58,card.y+30,10,'#b79a65'); icon(ctx,'hint',cx+61,card.y+42,8,'#b79a65');
    text(ctx,'解开了，漂亮！',cx,card.y+64,19,C.ink,'center',true);
    text(ctx,`${s.size} × ${s.size}  ·  ${s.kind==='daily'?'每日一题':'自由练习'}`,cx,card.y+86,10,C.muted,'center');
    text(ctx,time(s.elapsedMs),cx-62,card.y+118,24,C.green,'center');
    text(ctx,s.hints,cx+62,card.y+118,24,C.green,'center');
    text(ctx,'完成用时',cx-62,card.y+142,10,C.muted,'center');
    text(ctx,'提示次数',cx+62,card.y+142,10,C.muted,'center');
    text(ctx,'欣赏棋盘',dismiss.x+dismiss.w/2,dismiss.y+dismiss.h/2,12,C.muted,'center');
    text(ctx,s.kind==='daily'?'自由练习':'再来一局  ›',next.x+next.w/2,next.y+next.h/2,12,C.green,'center',true);
    this.regions.push({id:'win:close',...dismiss},{id:'win:next',...next});
  }
  drawBoard() {
    const { ctx, session:s, puzzle:p, ui:l } = this, b = l.board, n = s.size, cell = b.w / n;
    const invalid = new Set(validate(createBoard(n,s.cells)).violations.flatMap(v => v.indices)), evidence = new Set(this.pending?.evidence || []);
    const target = this.pending ? this.pending.target.row * n + this.pending.target.column : -1;
    for (let i=0;i<n;i++) {
      const font=n>12?8:9;
      text(ctx,i+1,b.x+(i+.5)*cell,b.y-11,font,C.muted,'center');
      text(ctx,i+1,b.x-13,b.y+(i+.5)*cell,font,C.muted,'center');
    }
    box(ctx,b.x-1,b.y-1,b.w+2,b.h+2,C.line,5);
    s.cells.forEach((value, i) => {
      const x = b.x + i % n * cell, y = b.y + Math.floor(i/n)*cell, given = p.clues.cells[i] !== -1;
      ctx.fillStyle = invalid.has(i) ? C.error : evidence.has(i) ? '#e1edD7' : given ? '#eff3e9' : '#f9fbf6'; ctx.fillRect(x+.5,y+.5,cell-1,cell-1);
      if (i === target) { ctx.strokeStyle = '#78935e'; ctx.lineWidth = 2; ctx.strokeRect(x+1.5,y+1.5,cell-3,cell-3); }
      if (value !== -1) piece(ctx,value,x+cell/2,y+cell/2,cell*.29,this.digits);
      if (given) { ctx.fillStyle = '#98aa86'; ctx.beginPath(); ctx.arc(x+cell*.88,y+cell*.12,Math.max(1,cell*.025),0,Math.PI*2); ctx.fill(); }
      if (!given && !s.complete) this.regions.push({ id:`cell:${i}`,x,y,w:cell,h:cell });
    });
  }
  drawHint() {
    const { ctx, ui:l } = this, p = l.panel, body = l.panelBody;
    box(ctx,p.x,p.y,p.w,p.h,C.soft,11,C.line); text(ctx,'✧ 推理笔记 · 上下滑动看详解',p.x+12,p.y+21,10,C.green);
    this.button('close','退出 ×',l.close,!this.busy);
    ctx.save(); ctx.beginPath(); ctx.rect(body.x,body.y,body.w,body.h); ctx.clip();
    const initialY = body.y + 7 - this.hintScroll, compact = body.h < 160; let y = initialY;
    const line = (value, size = 12, colour = C.green) => { y += wrapped(ctx,value,body.x,y,body.w,size,colour,size+(compact?5:8)) + (compact?4:8); };
    if (!this.pending) line(this.busy ? '正在寻找确定的一步…' : this.note === '点击格子：白 → 黑 → 空' ? '棋盘留在上方。点击「提示」，查看下一步的逻辑依据。' : this.note);
    else {
      const h = this.pending, model = this.explanation;
      line(ruleTitles[h.rule],14); line(`${cellName(h.target)} → ${colourName(h.value)}`,12);
      const diagrams = [model.diagrams[model.diagrams.length-1],...model.diagrams.slice(0,-1)];
      diagrams.forEach((d,i) => {
        line(i === 0 ? '图示 · 高亮格是这一步的答案' : d.label,10);
        const cw = body.w / d.cells.length;
        d.cells.forEach((c,k) => {
          const x = body.x + k*cw;
          box(ctx,x,y,cw-2,38,c.target ? '#e0edD3' : '#f8fbf3',3,c.target ? '#78935e' : C.line);
          text(ctx,(h.axis === 'column' ? c.position.row : c.position.column)+1,x+(cw-2)/2,y+7,8,C.muted,'center');
          if (c.value === -1) text(ctx,c.target?'?':'·',x+(cw-2)/2,y+25,11,C.green,'center');
          else piece(ctx,c.value,x+(cw-2)/2,y+25,Math.max(2,Math.min(9,(cw-6)/2)),this.digits);
        }); y += 51;
      });
      model.steps.forEach((step,i) => line(`${i+1}. ${step}`));
      if (model.proof.length) { line('反证详解',13); model.proof.forEach(step => line(step,11)); }
    }
    this.hintContentHeight = y - initialY; ctx.restore();
    this.button('apply',this.pending ? `填入这一步 · ${this.session.hints} 次提示` : '请先点击上方「提示」',l.apply,!!this.pending && !this.busy,true);
  }
  drawBusy() {
    const ctx = this.ctx, b = this.ui.board;
    box(ctx,b.x,b.y,b.w,b.h,'rgba(247,250,242,0.94)',4);
    text(ctx,this.busy.type === 'generate' ? '正在审核新题…' : '正在寻找逻辑依据…',b.x+b.w/2,b.y+b.h/2-22,13,C.green,'center',true);
    this.button('cancel','取消',{x:b.x+b.w/2-48,y:b.y+b.h/2+6,w:96,h:34},true);
  }
}
