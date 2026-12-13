// Independent 4×4 brute-force truth set. No production rule or solver calls.
export function legal(c, n=4) {
  if(c.length!==n*n || c.some(v=>v!==0&&v!==1)) return false;
  const rows=Array.from({length:n},(_,r)=>c.slice(r*n,(r+1)*n));
  const cols=Array.from({length:n},(_,k)=>Array.from({length:n},(_,r)=>c[r*n+k]));
  for(const lines of [rows,cols]) {
    if(new Set(lines.map(v=>v.join(''))).size!==n) return false;
    for(const a of lines) {
      if(a.reduce((s,v)=>s+v,0)!==n/2) return false;
      for(let i=2;i<n;i++) if(a[i]===a[i-1]&&a[i]===a[i-2]) return false;
    }
  }
  return true;
}
export const all4 = Array.from({length:65536},(_,mask)=>Array.from({length:16},(_,k)=>(mask>>k)&1)).filter(c=>legal(c));
export const compatible = cells => all4.filter(s=>cells.every((v,i)=>v===-1||v===s[i]));
