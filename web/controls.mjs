import { SIZES } from '../dist/index.js';
import { levels, instructions } from './practice.mjs';

const $ = id => document.getElementById(id);
const themeHelp = { light: '浅色棋盘，深绿文字', warm: '暖色纸面，降低白色亮度', dark: '深色棋盘，保留黑棋轮廓' };

export function readSettings(raw) {
  return {
    theme: Object.keys(themeHelp).includes(raw.theme) ? raw.theme : 'light',
    zoom: raw.zoom === true,
    check: raw.check !== false
  };
}

export function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

function choice(parent, name, value, title) {
  const label = document.createElement('label'), span = document.createElement('span');
  const input = document.createElement('input');
  Object.assign(input, { type: 'radio', name, value });
  span.textContent = title;
  label.append(input, span);
  $(parent).append(label);
}

export function initControls({ getSettings, saveSettings, getPractice, changePractice }) {
  for (const n of SIZES) choice('sizes', 'size', n, n + '×' + n);
  for (const [level, label] of Object.entries(levels)) choice('levels', 'level', level, label);

  const options = $('options'), preferences = $('preferences');
  const spec = () => ({ size: Number(options.elements.size.value), level: options.elements.level.value });
  const changed = () => spec().size !== getPractice().size || spec().level !== getPractice().level;
  function describe() {
    $('level-help').textContent = instructions[spec().level];
    $('start').textContent = changed() ? '开始新题' : '继续本局';
  }
  $('size').onclick = () => {
    options.elements.size.value = String(getPractice().size);
    options.elements.level.value = getPractice().level;
    describe();
    $('practice-dialog').showModal();
  };
  options.onchange = describe;
  options.onsubmit = event => {
    event.preventDefault();
    $('practice-dialog').close();
    if (changed()) changePractice(spec());
  };

  function previewTheme() {
    const theme = preferences.elements.theme.value;
    applyTheme(theme);
    $('theme-help').textContent = themeHelp[theme];
  }
  $('settings').onclick = () => {
    const { theme, zoom, check } = getSettings();
    preferences.elements.theme.value = theme;
    $('zoom').checked = zoom;
    $('auto-check').checked = check;
    previewTheme();
    $('display-dialog').showModal();
  };
  preferences.onchange = previewTheme;
  preferences.onsubmit = event => {
    event.preventDefault();
    const next = { theme: preferences.elements.theme.value, zoom: $('zoom').checked, check: $('auto-check').checked };
    $('display-dialog').close();
    saveSettings(next);
  };
  $('display-dialog').onclose = () => {
    if (!$('display-dialog').open) applyTheme(getSettings().theme);
  };

  $('menu').onclick = () => $('menu-dialog').showModal();
  $('open-rules').onclick = () => {
    $('menu-dialog').close();
    const dialog = $('rules-dialog');
    if (!dialog.querySelector('section')) {
      const copy = $('rules').cloneNode(true);
      copy.removeAttribute('id');
      copy.removeAttribute('aria-labelledby');
      copy.querySelector('h2').removeAttribute('id');
      dialog.append(copy);
    }
    dialog.showModal();
  };
  for (const dialog of document.querySelectorAll('dialog')) {
    const close = dialog.querySelector('.close');
    if (close) close.onclick = () => dialog.close();
    if (dialog.id === 'confirm-dialog') continue;
    dialog.onclick = e => {
      if (e.target !== dialog) return;
      const { left, top, right, bottom } = dialog.getBoundingClientRect();
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dialog.close();
    };
  }
}
