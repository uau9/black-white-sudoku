export const colours = { bg: '#f5f4ef', ink: '#293329', muted: '#829078', green: '#526e45', soft: '#eaf1e2', line: '#dce3d4', white: '#ffffff', error: '#f8e4dc' };
export function box(ctx, x, y, w, h, fill, radius = 8, stroke) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
export function text(ctx, value, x, y, size = 12, colour = colours.ink, align = 'left', bold = false) {
  ctx.fillStyle = colour; ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(String(value), x, y);
}
export function wrapped(ctx, value, x, y, width, size = 12, colour = colours.ink, lineHeight = 20) {
  ctx.font = `${size}px sans-serif`;
  let line = '', offset = 0;
  for (const char of String(value)) {
    if (char === '\n' || line && ctx.measureText(line + char).width > width) {
      text(ctx, line, x, y + offset, size, colour); offset += lineHeight; line = char === '\n' ? '' : char;
    } else line += char;
  }
  if (line) { text(ctx, line, x, y + offset, size, colour); offset += lineHeight; }
  return offset;
}
export function piece(ctx, value, x, y, radius, digits = false) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = value === 0 ? '#ffffff' : colours.ink; ctx.fill();
  if (value === 0) { ctx.strokeStyle = '#aebda1'; ctx.lineWidth = 1; ctx.stroke(); }
  if (digits) text(ctx, value, x, y + .5, Math.max(8, radius * .85), value ? '#ffffff' : colours.ink, 'center');
}
