const viewport = document.getElementById('viewport');
const wrap = viewport.parentElement;
const axes = { row: document.getElementById('rows'), column: document.getElementById('columns') };
let position = null;

function align() {
  axes.column.style.transform = 'translateX(' + -viewport.scrollLeft + 'px)';
  axes.row.style.transform = 'translateY(' + -viewport.scrollTop + 'px)';
}
viewport.addEventListener('scroll', align, { passive: true });
new ResizeObserver(align).observe(viewport);

export function resetViewport() {
  position = null;
  viewport.scrollTo(0, 0);
  align();
}

export function renderViewport(size, violations, zoom, overview) {
  for (const [axis, strip] of Object.entries(axes)) {
    if (strip.children.length !== size) {
      strip.replaceChildren(...Array.from({ length: size }, (_, i) => {
        const number = document.createElement('span');
        number.textContent = i + 1;
        return number;
      }));
    }
    [...strip.children].forEach((el, i) => el.classList.toggle('invalid',
      violations.some(v => v.axis === axis && (v.line === i || v.otherLine === i))));
  }
  if (overview && !position) position = { left: viewport.scrollLeft, top: viewport.scrollTop };
  wrap.style.setProperty('--min-grid', (size * 45 - 1) + 'px');
  wrap.classList.toggle('magnified', zoom && !overview);
  if (!overview && position) {
    if (zoom) viewport.scrollTo(position);
    position = null;
  }
  align();
  return viewport.scrollWidth > viewport.clientWidth + 1;
}

// Touch uses native two-axis scrolling. Give a mouse the same drag gesture
// without cancelling a normal click, keyboard activation or browser pinch zoom.
let drag = null, suppressClick = false;
viewport.addEventListener('pointerdown', e => {
  suppressClick = false;
  if (e.pointerType !== 'mouse' || e.button !== 0 || viewport.scrollWidth <= viewport.clientWidth) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
});
window.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const x = drag.x - e.clientX, y = drag.y - e.clientY;
  if (!suppressClick && Math.hypot(x, y) < 6) return;
  if (!suppressClick) {
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('dragging');
    suppressClick = true;
  }
  viewport.scrollTo(drag.left + x, drag.top + y);
});
function release() {
  drag = null;
  viewport.classList.remove('dragging');
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
window.addEventListener('blur', release);
viewport.addEventListener('click', e => {
  if (suppressClick && e.detail) e.stopPropagation();
  suppressClick = false;
}, true);
