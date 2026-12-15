export const VERSION = '1.0.2';
export function inside(rect, x, y) { return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h; }
export function layout(width, height, safeTop = 20, safeBottom = 0, hint = false, capsuleBottom = 0) {
  if (!(width >= 240 && height >= 400)) throw Error('Unsupported window dimensions');
  const top = Math.max(0, safeTop), bottom = Math.max(0, safeBottom);
  const safeStart = Math.max(top + 44, capsuleBottom), safeEnd = height - bottom;
  const available = safeEnd - safeStart, compact = available < 620;
  const footerSpace = compact ? 112 : 148;
  // Center the visible board, reserving real space for the HUD and controls.
  const size = Math.floor(hint ? Math.min(width - 56, height * (compact ? .28 : .32), available * .38)
    : Math.min(width - 56, 540, available - 126 - footerSpace - 24));
  const boardY = hint ? safeStart + 60 : Math.max(safeStart + 138, Math.min(
    (safeStart + safeEnd - size) / 2, safeEnd - footerSpace - size - 12));
  const board = { x: (width - size) / 2, y: boardY, w: size, h: size };
  const headerY = hint ? safeStart : boardY - 126, barY = boardY + size + (hint ? 10 : compact ? 28 : 38);
  const step = Math.min(84, (width - 32) / 4), buttonWidth = Math.min(64, step);
  const buttons = ['undo', 'redo', 'hint', 'new'].map((id, i) => ({ id, x: width / 2 + (i - 1.5) * step - buttonWidth / 2, y: barY, w: buttonWidth, h: hint ? 46 : 58 }));
  const panel = { x: 16, y: barY + 56, w: width - 32, h: height - bottom - 12 - barY - 56 };
  const panelBody = { x: panel.x + 12, y: panel.y + 39, w: panel.w - 24, h: panel.h - 89 };
  const tabsY = headerY + 40;
  const cardWidth = Math.min(360, width - 40), cardHeight = 208;
  const card = { x: (width - cardWidth) / 2, y: (safeStart + safeEnd - cardHeight) / 2, w: cardWidth, h: cardHeight };
  return { width, height, top, bottom, safeStart, safeEnd, compact, headerY, board, buttons, panel, panelBody, tabsY,
    brandY: headerY + 18, metricsY: boardY - (hint ? 25 : 32), statusY: boardY + size + 17,
    footerY: boardY + size + (compact ? 98 : 116),
    practice: { x: 20, y: tabsY, w: 86, h: 44 }, daily: { x: 110, y: tabsY, w: 82, h: 44 },
    size: { x: width - 109, y: tabsY, w: 89, h: 44 },
    menu: { x: width - 64, y: headerY - 4, w: 44, h: 44 },
    digits: { x: width - 116, y: headerY - 4, w: 48, h: 44 },
    close: { x: width - 106, y: panel.y + 2, w: 78, h: 36 },
    apply: { x: panel.x + 12, y: panel.y + panel.h - 44, w: panel.w - 24, h: 36 },
    result: { card,
      dismiss: { x: card.x + 22, y: card.y + 157, w: (cardWidth - 52) / 2, h: 44 },
      next: { x: card.x + cardWidth / 2 + 4, y: card.y + 157, w: (cardWidth - 52) / 2, h: 44 } }
  };
}
