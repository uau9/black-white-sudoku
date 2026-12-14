// Small local polyfills for older WeChat JS engines; no DOM or Node globals.
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', {
  value(index) { const k = Math.trunc(Number(index) || 0); return this[k < 0 ? this.length + k : k]; }, configurable: true, writable: true
});
if (!Array.prototype.flatMap) Object.defineProperty(Array.prototype, 'flatMap', {
  value(fn, that) { return this.reduce((all, value, index, array) => all.concat(fn.call(that, value, index, array)), []); }, configurable: true, writable: true
});
if (!Object.fromEntries) Object.defineProperty(Object, 'fromEntries', {
  value(entries) { const object = {}; for (const [key, value] of entries) Object.defineProperty(object, key, { value, enumerable: true, configurable: true, writable: true }); return object; }, configurable: true, writable: true
});
