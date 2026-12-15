export const colours = { bg: '#f7f7ef', ink: '#283b30', muted: '#7e8b77', green: '#47634c', soft: '#edf2e5', line: '#dce3d4', white: '#ffffff', error: '#f8e4dc' };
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
export function icon(ctx, name, x, y, size = 24, colour = colours.green) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = colour; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  if (name === 'undo' || name === 'redo') {
    if (name === 'redo') ctx.scale(-1, 1);
    ctx.moveTo(-8, -5); ctx.lineTo(1, -5); ctx.bezierCurveTo(12, -5, 12, 9, 1, 9);
    ctx.moveTo(-3, -10); ctx.lineTo(-8, -5); ctx.lineTo(-3, 0);
  } else if (name === 'new') { ctx.moveTo(-4, -8); ctx.lineTo(4, 0); ctx.lineTo(-4, 8); }
  else if (name === 'hint') {
    ctx.moveTo(0,-10); ctx.quadraticCurveTo(1,-1,9,0); ctx.quadraticCurveTo(1,1,0,10);
    ctx.quadraticCurveTo(-1,1,-9,0); ctx.quadraticCurveTo(-1,-1,0,-10);
  } else if (name === 'menu') {
    for (const line of [-6,0,6]) { ctx.moveTo(-8,line); ctx.lineTo(8,line); }
  } else if (name === 'clock') { ctx.arc(0,0,9,0,Math.PI*2); ctx.moveTo(0,-5); ctx.lineTo(0,0); ctx.lineTo(4,2); }
  else if (name === 'check') { ctx.moveTo(-7,0); ctx.lineTo(-2,5); ctx.lineTo(8,-6); }
  ctx.stroke(); ctx.restore();
}
export function pebble(ctx, { x, y, w, h }) {
  ctx.beginPath(); ctx.moveTo(x+w*.44,y);
  ctx.bezierCurveTo(x+w*.9,y,x+w,y+h*.1,x+w,y+h*.43);
  ctx.bezierCurveTo(x+w,y+h*.89,x+w*.83,y+h,x+w*.48,y+h);
  ctx.bezierCurveTo(x+w*.08,y+h,x,y+h*.86,x,y+h*.48);
  ctx.bezierCurveTo(x,y+h*.1,x+w*.12,y,x+w*.44,y); ctx.closePath();
  ctx.fillStyle='#fffaf0'; ctx.fill(); ctx.strokeStyle=colours.green; ctx.lineWidth=1.25; ctx.stroke();
}
