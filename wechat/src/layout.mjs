export const VERSION = '1.0.0';
export function inside(rect, x, y) { return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h; }
export function layout(width, height, safeTop = 20, safeBottom = 0, hint = false) {
  if (!(width >= 240 && height >= 400)) throw Error('Unsupported window dimensions');
  const top = Math.max(0, safeTop), bottom = Math.max(0, safeBottom);
  const boardY = top + (hint ? 62 : 153);
  const size = Math.floor(Math.min(width - 32, 540, hint ? height * .36 : Infinity, height - bottom - boardY - (hint ? 200 : 150)));
  const board = { x: (width - size) / 2, y: boardY, w: size, h: size };
  const barY = boardY + size + 14, gap = 7, buttonWidth = (width - 32 - gap * 3) / 4;
  const buttons = ['undo', 'redo', 'hint', 'new'].map((id, i) => ({ id, x: 16 + i * (buttonWidth + gap), y: barY, w: buttonWidth, h: 40 }));
  const panel = { x: 12, y: barY + 50, w: width - 24, h: height - bottom - 12 - barY - 50 };
  const panelBody = { x: panel.x + 12, y: panel.y + 39, w: panel.w - 24, h: panel.h - 89 };
  return { width, height, top, bottom, board, buttons, panel, panelBody, tabsY: top + 94, metricsY: boardY - 16,
    footerY: barY + 73,
    close: { x: width - 99, y: panel.y + 7, w: 75, h: 29 },
    apply: { x: panel.x + 12, y: panel.y + panel.h - 40, w: panel.w - 24, h: 31 } };
}
