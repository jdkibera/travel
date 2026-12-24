// A single Web Mercator view for both street tiles and the offline schematic.
// Charts have their own projections. Never align them to a guessed extent.
function eventAtlas(points, onSelect, area, route=false) {
  const root=attr(el('div','event-atlas'),{role:'region','aria-label':'Map of places'});
  if(!points.length && !area) {
    root.append(el('p','atlas-empty','No mapped locations in this selection.'));
    return root;
  }
  const colors={Booked:'booked',Planned:'planned',Maybe:'maybe'};
  const legend=area ? el('span','atlas-area',area.label+' area · No event pins') :
    el('div','atlas-legend',Object.keys(colors).map(s=>
      el('span',colors[s],s)));
  const tiles=attr(el('div','atlas-tiles'),{'aria-hidden':'true'});
  const pins=el('div','atlas-pins');
  const ns='http://www.w3.org/2000/svg';
  const trace=route && points.length>1 ? attr(document.createElementNS(ns,'svg'),
    {class:'atlas-trace','aria-hidden':'true'}) : null;
  const layer=el('div','atlas-layer',tiles,pins);
  const scale=el('span','atlas-scale');
  const view=attr(el('div','atlas-view',layer),{tabindex:0,role:'group',
    'aria-label':'Map, north up. Drag or use arrow keys to pan. Use plus and minus to zoom, Home to fit.'});
  const menu=attr(el('div','atlas-menu'),{role:'group',hidden:''});
  const mode=attr(el('span','atlas-mode'),{role:'status'});
  const retry=button('atlas-retry','Retry',()=>{
    failed=false;
    root.classList.remove('atlas-unavailable');
    view.focus({preventScroll:true});
    render();
  });
  const credit=link('© OpenStreetMap contributors','https://www.openstreetmap.org/copyright');
  credit.referrerPolicy='no-referrer';
  function control(label,text,action) {
    return attr(button('',text,action),{'aria-label':label,title:label});
  }
  const minus=control('Zoom out','−',()=>zoomBy(-1));
  const plus=control('Zoom in','+',()=>zoomBy(1));
  const fit=control(area?'Fit region':'Fit all places',area?'Fit region':'Fit all',()=>frame(locations));
  root.append(el('div','atlas-bar',legend,el('div','atlas-controls',minus,plus,fit)),
    el('div','atlas-frame',view,menu),
    el('div','atlas-foot',el('div','atlas-info',mode,retry,scale),credit));

  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  // Cut the world in the longest empty longitude interval, including across 180°.
  const project=phi=>clamp((1-Math.asinh(Math.tan(phi))/Math.PI)/2,0,1);
  const locations=(area?area.points:points).map(p=>{
    const phi=p.lat*Math.PI/180;
    return {p,phi,x:(p.lon+180)/360,y:project(phi)};
  });
  const xs=locations.map(v=>v.x).sort((a,b)=>a-b);
  let gap=1+xs[0]-xs.at(-1), start=xs[0];
  for(let i=1;i<xs.length;i++) {
    if(xs[i]-xs[i-1]>gap) { gap=xs[i]-xs[i-1]; start=xs[i] }
  }
  for(const v of locations) if(v.x<start) v.x++;
  // Follow the shorter spherical arc, then project it. A straight line in
  // Mercator follows a constant compass bearing instead. Cache the samples
  // across pan and zoom, keeping the original points for selection.
  const paths=[];
  if(trace) {
    const seen=new Set();
    const cut=start-gap/2;
    for(let i=1;i<locations.length;i++) {
      const a=locations[i-1], b=locations[i];
      const key=[a,b].map(v=>v.x+','+v.y).sort().join('/');
      if(seen.has(key) || (a.x===b.x && a.y===b.y)) continue;
      seen.add(key); // Return flights retrace the same dashes.
      const end={...b,x:b.x+Math.round(a.x-b.x)};
      const arc=[a];
      // Spherical midpoint relative to the first longitude. Longitudes
      // stay unwrapped even when a flight crosses the international date line.
      function sample(u,v,depth) {
        const dx=v.x-u.x, dy=v.y-u.y;
        if(depth<11 && Math.max(Math.abs(dx),Math.abs(dy))>1/512) {
          const phi=u.phi, psi=v.phi, angle=dx*2*Math.PI;
          const x=Math.cos(phi)+Math.cos(psi)*Math.cos(angle);
          const y=Math.cos(psi)*Math.sin(angle), z=Math.sin(phi)+Math.sin(psi);
          const horizontal=Math.hypot(x,y);
          // Exactly antipodal endpoints admit many shortest paths.
          const latitude=Math.hypot(horizontal,z)<1e-12 ? 0 : Math.atan2(z,horizontal);
          const mid={phi:latitude,y:project(latitude),
            x:horizontal<1e-12 ? (u.x+v.x)/2 : u.x+Math.atan2(y,x)/(2*Math.PI)};
          sample(u,mid,depth+1);
          sample(mid,v,depth+1);
        } else arc.push(v);
      }
      sample(a,end,0);
      // A round-the-world itinerary may cross the map's empty seam.
      // Split there rather than connecting opposite edges of the map.
      if(end.x===b.x) paths.push(arc);
      else {
        const shift=b.x-end.x, edge=shift>0?cut:cut+1;
        const k=arc.findIndex(p=>shift>0?p.x<=edge:p.x>=edge);
        const u=arc[k-1],v=arc[k];
        const y=u.y+(v.y-u.y)*(edge-u.x)/(v.x-u.x);
        paths.push([...arc.slice(0,k),{x:edge,y}],
          [{x:edge+shift,y},...arc.slice(k).map(p=>({x:p.x+shift,y:p.y}))]);
      }
    }
  }
  const lines=paths.map(()=>document.createElementNS(ns,'polyline'));
  if(trace) trace.append(...lines);
  let width,height,cx,cy,zoom,trigger,failed=false,delay,expiry;
  const world=()=>256*2**zoom;
  function frame(list) {
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    function include(v) {
      left=Math.min(left,v.x); right=Math.max(right,v.x);
      top=Math.min(top,v.y); bottom=Math.max(bottom,v.y);
    }
    list.forEach(include);
    // Include arc crests in both initial framing and Fit all.
    if(list===locations) for(const path of paths) path.forEach(include);
    const dx=right-left,dy=bottom-top;
    cx=left+dx/2;
    cy=top+dy/2;
    // Leave a 22px radius plus 2px clearance at each edge. Labels can
    // move to the other side of the marker on smaller screens.
    const size=Math.min(Math.max(1,width-48)/(dx||1e-12),Math.max(1,height-48)/(dy||1e-12));
    const maxZoom=area?13:list===locations?16:19;
    zoom=clamp(Math.floor(Math.log2(size/256)),0,maxZoom);
    render();
  }
  function zoomBy(delta,x=width/2,y=height/2) {
    const size=world();
    zoom=clamp(zoom+delta,0,19);
    cx+=(x-width/2)*(1/size-1/world());
    cy+=(y-height/2)*(1/size-1/world());
    render();
  }
  function dismiss(restore=false) {
    if(!trigger) return;
    trigger.setAttribute('aria-expanded','false');
    menu.hidden=true;
    menu.replaceChildren();
    if(restore) trigger.focus({preventScroll:true});
    trigger=null;
  }
  function choose(items,pin) {
    if(trigger===pin) return dismiss(true);
    dismiss();
    trigger=pin;
    pin.setAttribute('aria-expanded','true');
    menu.setAttribute('aria-label',items.length+' nearby places');
    const close=control('Close nearby places','×',()=>dismiss(true));
    const closer=button('','Zoom here',()=>{
      view.focus({preventScroll:true});
      frame(items);
    });
    const choices=items.map(({p})=>button('atlas-choice '+colors[p.status],[
      el('b','',String(p.index)),el('span','',p.name),el('small','',p.status)
    ],()=>{ dismiss(true); onSelect(p.index) }));
    menu.replaceChildren(el('div','atlas-menu-head',el('strong','',items.length+' places'),closer,close),
      el('div','atlas-options',choices));
    menu.hidden=false;
    choices[0].focus({preventScroll:true});
  }
  // WebKit can move focus outside the menu on mouse-down, removing the
  // button before click. Keep focus inside and let click handle activation.
  menu.addEventListener('mousedown',e=>{
    if(e.button!==0) return;
    const control=e.target.closest('button');
    if(!control) return;
    e.preventDefault();
    control.focus({preventScroll:true});
  });
  menu.addEventListener('keydown',e=>{
    if(e.key==='Escape') { e.preventDefault(); e.stopPropagation(); dismiss(true); return }
    const choices=Array.from(menu.querySelectorAll('.atlas-choice'));
    const i=choices.indexOf(e.target);
    if(i<0 || !['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?choices.length-1:
      (i+(e.key==='ArrowUp'?-1:1)+choices.length)%choices.length;
    choices[next].focus();
  });
  menu.addEventListener('focusout',e=>{
    if(e.relatedTarget && !menu.contains(e.relatedTarget)) dismiss();
  });

  function drawPins(left,top) {
    // Merge again after each centroid shift so even a chain of overlaps has
    // one reachable button per group. Keep the original order in the picker.
    const groups=[];
    for(const loc of locations) {
      const x=loc.x*world()-left,y=loc.y*world()-top;
      if(x<0 || x>width || y<0 || y>height) continue;
      const g={x:clamp(x,22,width-22),y:clamp(y,22,height-22),items:[loc]};
      let i;
      while((i=groups.findIndex(b=>Math.abs(b.x-g.x)<46 && Math.abs(b.y-g.y)<46))>=0) {
        const [other]=groups.splice(i,1);
        const weight=other.items.length/(other.items.length+g.items.length);
        g.x+=(other.x-g.x)*weight;
        g.y+=(other.y-g.y)*weight;
        g.items.push(...other.items);
      }
      groups.push(g);
    }
    for(const g of groups) g.items.sort((a,b)=>a.p.index-b.p.index);
    groups.sort((a,b)=>a.items[0].p.index-b.items[0].p.index);
    const occupied=groups.map(({x,y})=>[x-22,y-22,x+22,y+22]);
    pins.replaceChildren(...groups.map(g=>{
      const {items,x,y}=g,p=items[0].p,n=items.length;
      const title=n>1?n+' nearby places including '+p.name+'. Choose a place':p.index+'. '+p.name+' · '+p.status;
      const pin=control(title,el('b','',n>1?'×'+n:String(p.index)),
        ()=>n>1?choose(items,pin):onSelect(p.index));
      pin.className='atlas-pin '+(n>1?'cluster':colors[p.status]);
      pin.dataset.indices=items.map(item=>item.p.index).join(',');
      if(n>1) pin.setAttribute('aria-expanded','false');
      pin.style.left=x+'px';
      pin.style.top=y+'px';
      g.label=el('span','atlas-name',p.name+(n>1?' +'+(n-1):''));
      pin.append(g.label);
      return pin;
    }));
    const widths=groups.map(g=>g.label.offsetWidth);
    groups.forEach(({label,x,y},i)=>{
      const w=widths[i],center=clamp(x-w/2,5,width-w-5);
      for(const [a,b] of [[center,y+22],[center,y-44],[x+23,y-11],[x-23-w,y-11]]) {
        if(a<4 || b<4 || a+w>width-4 || b+22>height-4 ||
          occupied.some(([l,t,r,d])=>a<r && a+w>l && b<d && b+22>t)) continue;
        label.style.left=(a-x+22)+'px';
        label.style.top=(b-y+22)+'px';
        label.style.visibility='visible';
        occupied.push([a-3,b-3,a+w+3,b+25]);
        break;
      }
    });
  }

  const visible=()=>root.isConnected && (route || !!root.closest('dialog[open]')) &&
    !root.closest('[hidden],[inert]') && view.clientWidth && view.clientHeight;
  function clearTiles() {
    clearTimeout(delay);
    clearTimeout(expiry);
    for(const img of Array.from(tiles.children)) {
      img.onload=img.onerror=null;
      img.removeAttribute('src');
      img.remove();
    }
  }
  function schematic() {
    clearTiles();
    failed=true;
    mode.textContent=area?'Street map unavailable':'Schematic · North up';
    if(area) root.classList.add('atlas-unavailable');
    retry.hidden=false;
  }
  function streets(left,top) {
    if(!visible()) return;
    if(failed || !navigator.onLine) return schematic();
    const count=2**zoom;
    const needed=new Map();
    for(let j=Math.max(0,Math.floor(top/256));j<Math.min(count,Math.ceil((top+height)/256));j++) {
      for(let i=Math.floor(left/256);i<Math.ceil((left+width)/256);i++) {
        needed.set(zoom+'/'+i+'/'+j,{i,j});
      }
    }
    const existing=new Map();
    for(const img of Array.from(tiles.children)) {
      const key=img.dataset.tile;
      if(needed.has(key)) existing.set(key,img);
      else {
        img.onload=img.onerror=null;
        img.removeAttribute('src');
        img.remove();
      }
    }
    function loaded() {
      if(!visible() || !Array.from(tiles.children).every(img=>img.complete && img.naturalWidth)) return;
      clearTimeout(expiry);
      mode.textContent='North up';
    }
    expiry=setTimeout(schematic,10000);
    for(const [key,{i,j}] of needed) {
      let img=existing.get(key);
      if(!img) {
        img=el('img');
        img.alt='';
        img.referrerPolicy='origin';
        img.dataset.tile=key;
        img.src='https://tile.openstreetmap.org/'+zoom+'/'+((i%count+count)%count)+'/'+j+'.png';
        tiles.append(img);
      }
      img.onload=loaded;
      img.onerror=schematic;
      img.style.left=(256*i-left)+'px';
      img.style.top=(256*j-top)+'px';
    }
    if(Array.from(tiles.children).some(img=>img.complete && !img.naturalWidth)) return schematic();
    loaded();
  }
  function render() {
    if(!visible()) return;
    dismiss();
    clearTimeout(delay);
    clearTimeout(expiry);
    cy=clamp(cy,0,1);
    const left=Math.round(cx*world()-width/2),top=Math.round(cy*world()-height/2);
    layer.style.transform='';
    layer.style.transformOrigin='';
    minus.disabled=zoom===0;
    plus.disabled=zoom===19;
    const meters=40075016.69/world()/Math.cosh(Math.PI*(1-2*cy));
    const unit=10**Math.floor(Math.log10(72*meters));
    const distance=[5,2,1].find(n=>unit*n<=72*meters)*unit;
    scale.style.width=distance/meters+'px';
    scale.textContent=distance>=1000?distance/1000+' km':Number(distance.toPrecision(2))+' m';
    pins.style.backgroundPosition=(-left%64)+'px '+(-top%64)+'px';
    if(!area) drawPins(left,top);
    if(trace) {
      const size=world();
      paths.forEach((path,i)=>lines[i].setAttribute('points',
        path.map(v=>[v.x*size-left,v.y*size-top].join(',')).join(' ')));
      pins.prepend(trace);
    }
    if(failed || !navigator.onLine) return schematic();
    mode.textContent='Loading streets…';
    retry.hidden=true;
    // Drop stale geography immediately. Wait for rapid zoom/resize to settle.
    for(const img of tiles.children) img.onload=img.onerror=null;
    tiles.style.visibility='hidden';
    delay=setTimeout(()=>{
      streets(left,top);
      tiles.style.visibility='';
    },100);
  }
  view.addEventListener('keydown',e=>{
    const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(Object.hasOwn(arrows,e.key)) {
      e.preventDefault();
      view.focus({preventScroll:true});
      const [dx,dy]=arrows[e.key];
      cx+=dx*width*.25/world();
      cy+=dy*height*.25/world();
      render();
    } else if(['+','=','-','Home'].includes(e.key)) {
      e.preventDefault();
      view.focus({preventScroll:true});
      if(e.key==='Home') frame(locations);
      else zoomBy(e.key==='-'?-1:1);
    }
  });
  view.addEventListener('wheel',e=>{
    if(!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const box=view.getBoundingClientRect();
    zoomBy(e.deltaY<0?1:-1,e.clientX-box.left,e.clientY-box.top);
  },{passive:false});
  view.addEventListener('dblclick',e=>{
    if(e.target.closest('button')) return;
    const box=view.getBoundingClientRect();
    zoomBy(1,e.clientX-box.left,e.clientY-box.top);
  });

  // During a gesture, move the existing image. Fetch only the final viewport.
  const pointers=new Map();
  let gesture;
  function position() {
    const [a,b=a]=pointers.values();
    const box=view.getBoundingClientRect();
    return {x:(a.x+b.x)/2-box.left,y:(a.y+b.y)/2-box.top,
      span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  view.addEventListener('pointerdown',e=>{
    if(e.button!==0 || pointers.size===2) return;
    if(!trigger?.contains(e.target)) dismiss();
    pointers.set(e.pointerId,e);
    e.target.setPointerCapture(e.pointerId);
    gesture=position();
    layer.style.transformOrigin=gesture.x+'px '+gesture.y+'px';
  });
  view.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,e);
    const {x,y,span}=position(),dx=x-gesture.x,dy=y-gesture.y;
    if(!gesture.moved && pointers.size===1 && Math.hypot(dx,dy)<5) return;
    gesture.moved=true;
    const ratio=clamp(span/gesture.span,.25,4);
    layer.style.transform='translate('+dx+'px,'+dy+'px) scale('+ratio+')';
  });
  view.addEventListener('pointerup',e=>{
    if(!pointers.has(e.pointerId)) return;
    const {x,y,span}=position();
    pointers.clear();
    if(!gesture.moved) return;
    const before=world();
    zoom=clamp(zoom+Math.round(Math.log2(span/gesture.span)),0,19);
    cx+=(gesture.x-width/2)/before-(x-width/2)/world();
    cy+=(gesture.y-height/2)/before-(y-height/2)/world();
    render();
  });
  view.addEventListener('pointercancel',()=>{ pointers.clear(); layer.style.transform='' });
  const resize=new ResizeObserver(()=>{
    if(!visible()) {
      pointers.clear();
      clearTiles();
      if(!root.isConnected) resize.disconnect();
      return;
    }
    width=view.clientWidth;
    height=view.clientHeight;
    frame(locations);
  });
  resize.observe(view);
  return root;
}
