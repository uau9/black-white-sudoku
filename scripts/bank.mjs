import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generatePuzzle, publishPuzzle, verifyPublished, SIZES } from '../dist/index.js';

function args(argv) {
  const result={};
  for(let i=0;i<argv.length;i+=2) {
    if(!['--size','--count','--seed','--out','--verify'].includes(argv[i])||argv[i+1]===undefined||result[argv[i]]!==undefined) throw Error('Unknown, missing or duplicate option');
    result[argv[i]]=argv[i+1];
  }
  return result;
}
export function verifyBank(bank) {
  if(bank?.schemaVersion!==1||!Array.isArray(bank.puzzles)||!bank.puzzles.length) throw Error('Invalid bank');
  const ids=new Set();
  for(const p of bank.puzzles) {
    verifyPublished(p);
    if(ids.has(p.id)) throw Error('Duplicate puzzle');
    ids.add(p.id);
  }
}
export async function main(argv) {
  const a=args(argv);
  if(a['--verify']) {
    if(Object.keys(a).length!==1) throw Error('--verify cannot be combined with generation options');
    const bank=JSON.parse(await readFile(a['--verify'],'utf8')); verifyBank(bank);
    console.log(`Verified ${bank.puzzles.length} puzzles`); return;
  }
  const size=Number(a['--size']??8), count=Number(a['--count']??1), seed=Number(a['--seed']??1);
  if(!SIZES.includes(size)||!Number.isSafeInteger(count)||count<1||count>10000||!Number.isInteger(seed)||seed<0||seed>0xffffffff) throw Error('Invalid size/count/uint32 seed');
  const puzzles=[], seen=new Set();
  for(let attempts=0;attempts<count*20&&puzzles.length<count;attempts++) {
    const p=publishPuzzle(generatePuzzle(size,{seed:(seed+attempts)>>>0}));
    if(!seen.has(p.id)) {seen.add(p.id);puzzles.push(p);}
  }
  if(puzzles.length!==count) throw Error('Unable to create enough distinct puzzles within attempt budget');
  const bank={schemaVersion:1,puzzles}; verifyBank(bank);
  const target=resolve(a['--out']??'artifacts/bank.json');
  await mkdir(dirname(target),{recursive:true});
  // Exclusive temporary file + atomic rename; errors never publish a partial bank.
  const temporary=`${target}.${process.pid}.tmp`;
  try { await writeFile(temporary,JSON.stringify(bank,null,2)+'\n',{flag:'wx'}); await rename(temporary,target); }
  catch(error) { const {rm}=await import('node:fs/promises'); await rm(temporary,{force:true}); throw error; }
  console.log(`Published ${puzzles.length} verified puzzles to ${target}`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
}
