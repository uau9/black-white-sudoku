self.worker = {onMessage:fn=>{self.onmessage=e=>fn(e.data);},postMessage:data=>self.postMessage(data)};
self.module={exports:{}};self.exports=module.exports;
importScripts('/workers/logic.js');
