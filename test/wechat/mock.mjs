import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { STORAGE_KEY } from '../../wechat/src/game.mjs';

export const clone = value => JSON.parse(JSON.stringify(value));
export function mockWx(options = {}) {
  const state = { time: Date.parse('2026-12-14T12:00:00Z'), storage: new Map(), handlers: {}, modals: [], threads: [], drawCalls: 0, ticks: [], sheet: null, sheets: [], texts: [] };
  const ctx = new Proxy({ font: '12px sans-serif', createLinearGradient: () => ({addColorStop(){}}),
    fillText(value) { state.texts.push(String(value)); }, clearRect() { state.texts=[]; },
    measureText(value) { return { width: [...String(value)].length * (parseInt(this.font.match(/\d+/)?.[0] || 12) * .65) }; } }, {
    get(target, key) { return key in target ? target[key] : () => { state.drawCalls++; }; }
  });
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const api = {
    createCanvas: () => canvas,
    getMenuButtonBoundingClientRect: () => ({ bottom: options.capsuleBottom ?? (options.top ?? 24) + 44 }),
    getWindowInfo: () => ({ windowWidth: options.width || 375, windowHeight: options.height || 812, pixelRatio: options.ratio || 2,
      safeArea: { top: options.top ?? 24, bottom: (options.height || 812) - (options.bottom ?? 20) } }),
    getStorageSync: key => { if (options.readFail) throw Error('storage unavailable'); return state.storage.has(key) ? clone(state.storage.get(key)) : ''; },
    setStorageSync: (key, value) => { if (options.writeFail) throw Error('storage full'); state.storage.set(key, clone(value)); },
    showModal: value => state.modals.push(value),
    showActionSheet: value => {
      state.sheet = null; state.sheets.push(value);
      // wx.showActionSheet accepts at most six items, including on real phones.
      if (value.itemList.length > 6 || options.sheetFail) {
        value.fail?.({ errMsg: 'showActionSheet:fail invalid itemList or unavailable menu' }); return;
      }
      state.sheet = value;
    },
    createWorker: path => {
      if (options.workerFail) throw Error('worker unavailable');
      if (path !== 'workers/logic.js') throw Error('Wrong worker path');
      if (state.threads.some(thread => !thread.dead)) throw Error('Only one WeChat Worker is allowed');
      let input, output, errorCallback, force = false;
      const thread = { dead: false, pending: [], onMessage: fn => { output = fn; }, onError: fn => { errorCallback = fn; }, terminate: () => { thread.dead = true; },
        postMessage: value => { thread.pending.push(clone(value)); if (!options.deferWorker) thread.flush(); },
        flush: (late = false) => {
          if (thread.dead && !late) return;
          force = late;
          for (const request of thread.pending.splice(0)) { try { input(request); } catch (error) { errorCallback?.(error); } }
          force = false;
        } };
      const context = vm.createContext({ worker: { onMessage: fn => { input = fn; }, postMessage: value => { if (!thread.dead || force) output(clone(value)); } }, console });
      if (options.oldEngine) vm.runInContext('Array.prototype.at=undefined;Array.prototype.flatMap=undefined;Object.fromEntries=undefined;', context);
      vm.runInContext(readFileSync('build/black-white-sudoku-wechat-1.0.2/workers/logic.js','utf8'), context);
      state.threads.push(thread); return thread;
    }
  };
  for (const name of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize']) {
    api[`on${name}`] = callback => { state.handlers[name] = callback; };
    api[`off${name}`] = () => { delete state.handlers[name]; };
  }
  state.api = api; state.canvas = canvas;
  state.tap = (x, y) => { state.handlers.TouchStart({ touches: [{ clientX:x,clientY:y }] }); state.handlers.TouchEnd({ touches:[], changedTouches:[{clientX:x,clientY:y}] }); };
  state.saved = () => clone(state.storage.get(STORAGE_KEY));
  state.confirm = (confirm = true) => state.modals.at(-1).success?.({ confirm, cancel: !confirm });
  state.choose = index => { const sheet = state.sheet; state.sheet = null; sheet.success({ tapIndex:index }); };
  state.cancelSheet = () => { const sheet = state.sheet; state.sheet = null; sheet.fail?.({ errMsg: 'showActionSheet:fail cancel' }); };
  return state;
}
export function bootBundle(options = {}) {
  const m = mockWx(options);
  if (options.raw) m.storage.set(STORAGE_KEY, clone(options.raw));
  class MockDate extends Date { constructor(...args) { super(...(args.length ? args : [m.time])); } static now() { return m.time; } }
  const context = vm.createContext({ wx:m.api, Date:MockDate, console, setInterval: fn => { m.ticks.push(fn); return 0; }, clearInterval() {} });
  if (options.oldEngine) vm.runInContext('Array.prototype.at=undefined;Array.prototype.flatMap=undefined;Object.fromEntries=undefined;', context);
  vm.runInContext(readFileSync('build/black-white-sudoku-wechat-1.0.2/game.js','utf8'),context,{ timeout:10000 });
  return m;
}
