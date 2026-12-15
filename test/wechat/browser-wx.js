// Test-only wx API simulator. This file is never included in the downloadable game.
(() => {
  const canvas = document.querySelector('canvas'), handlers = {};
  const ctx=canvas.getContext('2d'), fillText=ctx.fillText.bind(ctx), clearRect=ctx.clearRect.bind(ctx), arc=ctx.arc.bind(ctx);
  ctx.fillText=(value,...args)=>{(window.__canvasText ||= []).push(String(value));fillText(value,...args);};
  ctx.clearRect=(...args)=>{window.__canvasText=[];window.__canvasArcs=[];clearRect(...args);};
  ctx.arc=(x,y,r,...args)=>{
    const t=ctx.getTransform(),d=Math.max(1,Math.min(devicePixelRatio,3));
    (window.__canvasArcs ||= []).push({x:(t.a*x+t.c*y+t.e)/d,y:(t.b*x+t.d*y+t.f)/d,r:r*Math.hypot(t.a,t.b)/d});
    arc(x,y,r,...args);
  };
  const send = (phase, e) => handlers[phase]?.({ touches: phase === 'TouchEnd' ? [] : [{ clientX:e.clientX, clientY:e.clientY }], changedTouches:[{ clientX:e.clientX,clientY:e.clientY }] });
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);send('TouchStart',e);});
  canvas.addEventListener('pointermove',e=>send('TouchMove',e)); canvas.addEventListener('pointerup',e=>send('TouchEnd',e));
  canvas.addEventListener('pointercancel',e=>send('TouchCancel',e));
  window.wx = {
    createCanvas:()=>canvas,
    getMenuButtonBoundingClientRect:()=>({bottom:window.__safe?.capsuleBottom??(window.__safe?.top??24)+44}),
    getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:devicePixelRatio,safeArea:{top:window.__safe?.top??24,bottom:innerHeight-(window.__safe?.bottom??20)}}),
    getStorageSync:key=>JSON.parse(localStorage.getItem(key)||'null'), setStorageSync:(key,value)=>localStorage.setItem(key,JSON.stringify(value)),
    showModal:opts=>{
      const d=document.querySelector('#modal'); d.querySelector('h2').textContent=opts.title;d.querySelector('p').textContent=opts.content;d.querySelector('.actions').replaceChildren();
      for(const confirm of opts.showCancel===false?[true]:[false,true]) {const b=document.createElement('button');b.textContent=confirm?opts.confirmText||'确定':opts.cancelText||'取消';b.className=confirm?'primary':'';b.onclick=()=>{d.close();opts.success?.({confirm,cancel:!confirm});};d.querySelector('.actions').append(b);}
      d.showModal();
    },
    showActionSheet:opts=>{
      (window.__actionSheets ||= []).push([...opts.itemList]);
      if(opts.itemList.length>6){opts.fail?.({errMsg:'showActionSheet:fail itemList exceeds six items'});return;}
      const d=document.querySelector('#sheet');d.querySelector('div').replaceChildren();opts.itemList.forEach((text,tapIndex)=>{const b=document.createElement('button');b.textContent=text;b.onclick=()=>{d.close();opts.success({tapIndex});};d.querySelector('div').append(b);});d.showModal();
      const cancel=document.createElement('button');cancel.textContent='取消';cancel.onclick=()=>{d.close();opts.fail?.({errMsg:'showActionSheet:fail cancel'});};d.querySelector('div').append(cancel);
      d.oncancel=()=>opts.fail?.({errMsg:'showActionSheet:fail cancel'});
    },
    createWorker:()=>{
      const thread=new Worker('/worker-bridge.js');let receive,error;
      thread.onmessage=e=>receive?.(e.data);thread.onerror=e=>error?.(e);
      return {onMessage:fn=>{receive=fn;},onError:fn=>{error=fn;},postMessage:value=>thread.postMessage(value),terminate:()=>thread.terminate()};
    }
  };
  for(const name of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize']) {
    wx[`on${name}`]=fn=>{handlers[name]=fn;};wx[`off${name}`]=()=>{delete handlers[name];};
  }
  addEventListener('resize',()=>handlers.WindowResize?.());
  document.addEventListener('visibilitychange',()=>handlers[document.hidden?'Hide':'Show']?.());
  window.module={exports:{}};window.exports=module.exports;
})();
