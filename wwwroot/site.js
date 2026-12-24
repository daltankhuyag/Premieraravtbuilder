'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wrap = (n, total) => ((n % total) + total) % total;
const pressed = (buttons, active) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === active)));
const makeButton = (text, onClick) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
};

// The homepage and the front elevation viewer share one project rendering.
const arlington = {
  key:'arlington', title:'Arlington, Virginia · Concept rendering', photo:true,
  src:'images/arlington.jpg', thumb:'images/arlington-sm.webp',
  alt:'Twin-gable Arlington home with an illuminated front porch at dusk'
};

function drawing(key, title, sheet, note, area = '') {
  return {key, title, sheet, note, area, src:'drawings/' + key + '.png',
    thumb:'images/' + key + '-sm.png', alt:title + ' from sheet ' + sheet + '. ' + note};
}

const residence = [
  {title:'Floor plans', selected:1, views:[
    drawing('basement', 'Basement', 'A-004', 'A wet bar serves the recreation room. The central stairs separate it from a flex room, bath and storage. The basement is excluded from the above-grade area.', 'Below grade'),
    drawing('first', 'First floor', 'A-001', 'The kitchen opens to the great room and family dining area. Wide sliding doors lead to the covered porch. A bedroom and a home office sit on this level.', '2,025 sq ft'),
    drawing('second', 'Second floor', 'A-002', 'The primary suite opens onto a roof terrace above the rear porch. Three more bedrooms, each with a bath, share this floor with the laundry room.', '2,277 sq ft'),
    drawing('third', 'Third floor', 'A-003', 'A bedroom with a closet and a full bath sits under the roof. The stairs lead to a landing beside the mechanical room.', '731 sq ft')
  ]},
  {title:'Elevations', selected:0, gallery:true, views:[
    drawing('front', 'Full elevation', 'A-005', 'Two front gables frame the central dormer and covered entry. The drawing shows how the garage, porch and projecting bays align.'),
    drawing('left-elevation', 'Left side elevation', 'A-006', 'Revised left side elevation showing the side windows, garage, deck and foundation levels.'),
    drawing('right-elevation', 'Right side elevation', 'A-007', 'Revised right side elevation showing the sliding doors, side stairs and basement openings.'),
    drawing('rear-elevation', 'Rear elevation', 'A-008', 'Revised rear elevation showing the rear windows, balcony, doors and exterior stairs.'),
    {...arlington, title:'Exterior concept', note:'The rendering illustrates one possible combination of materials and colors for the Arlington home. See sheet A-005 for the architectural elevation.'},
    drawing('entrance', 'Porch detail', 'A-005', 'A closer view of the steps, railing and front door beneath the porch roof. This detail comes from the front elevation.'),
    drawing('gable', 'Gable detail', 'A-005', 'The projecting window bay sits under a gable on the garage side of the house. This detail comes from the same elevation.')
  ]}
];

const office = [
  {title:'Elevations', selected:0, gallery:true, views:[
    drawing('office-front', 'Front', 'G-001', 'A balcony runs across the front of the office, above the garage door.'),
    drawing('office-right', 'Right side', 'G-001', 'An exterior stair connects the ground to the balcony and upper entry.'),
    drawing('office-rear', 'Rear', 'G-001', 'The rear gable frames the upper windows above the storage level.'),
    drawing('office-left', 'Left side', 'G-001', 'A wide shed dormer brings light into the space under the roof.')
  ]},
  {title:'Floor plans', selected:0, views:[
    drawing('office', 'Office level', 'G-001', 'The balcony entry leads to a private office, a wet bar and a bath.'),
    drawing('garage', 'Garage level', 'G-001', 'The lower plan shows storage behind the overhead door, with a separate stair on the side.')
  ]}
];

// The image fits its viewport at 100%. All offsets use screen pixels, so the
// same constraints work for landscape elevations and portrait floor plans.
function createViewer(host, expanded = false) {
  host.append($('#viewer-template').content.cloneNode(true));
  const view = $('.viewport', host), img = $('img', view), message = $('.loading', view);
  const sheet = $('.sheet', host), title = $('.drawing-title', host);
  const buttons = Object.fromEntries($$('[data-action]', host).map(b => [b.dataset.action,b]));
  const pointers = new Map();
  let z = 1, x = 0, y = 0, item, onExpand, start, drag, changed, errored = false;
  let lastTap = 0, lastPoint, timer;
  const max = 8;

  function paint(){
    const w = view.clientWidth, h = view.clientHeight;
    const ratio = img.naturalWidth / img.naturalHeight || 1;
    const boundX = Math.max(0,(Math.min(w,h*ratio)*z-w)/2);
    const boundY = Math.max(0,(Math.min(h,w/ratio)*z-h)/2);
    x = clamp(x, -boundX, boundX);
    y = clamp(y, -boundY, boundY);
    img.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + z + ')';
    view.classList.toggle('magnified', z > 1);
    buttons.fit.textContent = Math.round(z*100) + '%';
    buttons.minus.disabled = z <= 1 || errored;
    buttons.plus.disabled = z >= max || errored;
  }
  function reset(){z = 1; x = y = 0; paint();}
  function zoom(next, point = {x:0,y:0}) {
    if (errored) return;
    const target = clamp(next,1,max);
    x = point.x - (point.x - x) * target/z;
    y = point.y - (point.y - y) * target/z;
    z = target;
    paint();
  }
  function show(data, open) {
    onExpand = open;
    if(!expanded) img.loading = "lazy";
    item = data;
    lastTap = 0;
    pointers.clear();
    clearTimeout(timer);
    title.textContent = data.sheet ? data.sheet + '  ·  ' + data.title : data.title;
    sheet.hidden = !data.sheet;
    if (data.sheet) {
      sheet.href = 'sheets/' + data.sheet + '.pdf';
      sheet.setAttribute('aria-label','Open full sheet ' + data.sheet + ' PDF in a new tab');
    } else sheet.removeAttribute('href');
    message.hidden = true;
    errored = false;
    img.classList.add('waiting');
    img.alt = data.alt;
    img.onload = () => {
      clearTimeout(timer);
      message.hidden = true;
      img.classList.remove('waiting');
      paint();
    };
    img.onerror = () => {
      clearTimeout(timer);
      message.textContent = data.title + ' unavailable.' + (data.sheet ? ' Open the full PDF above.' : '');
      message.hidden = false;
      errored = true;
      paint();
    };
    img.src = data.src;
    if (img.complete && img.naturalWidth) img.onload();
    else timer = setTimeout(() => {
      message.textContent = 'Loading ' + data.title.toLowerCase() + '…';
      message.hidden = false;
    },350);
    reset();
  }
  buttons.plus.onclick = () => zoom(z * 1.5);
  buttons.minus.onclick = () => zoom(z / 1.5);
  buttons.reset.onclick = buttons.fit.onclick = reset;
  buttons.expand.onclick = () => onExpand?.(item);
  const center = p => {
    const rect = view.getBoundingClientRect();
    return {x:p.x-rect.left-rect.width/2,y:p.y-rect.top-rect.height/2};
  };
  const midpoint = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function begin(){
    const [one,two] = [...pointers.values()];
    if(!one) return;
    start = one;
    drag = {x,y,z};
    if (two) {
      drag.middle = center(midpoint(one,two));
      drag.distance = Math.max(1,distance(one,two));
    }
  }
  view.addEventListener('pointerdown',e => {
    if (e.button !== 0 || pointers.size >= 2) return;
    view.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    changed = pointers.size > 1;
    begin();
  });
  view.addEventListener('pointermove',e => {
    if(!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const [a,b] = [...pointers.values()];
    if (b) {
      const mid = center(midpoint(a,b));
      z = clamp(drag.z * distance(a,b) / drag.distance,1,max);
      x = mid.x - (drag.middle.x - drag.x)*z/drag.z;
      y = mid.y - (drag.middle.y - drag.y)*z/drag.z;
      paint();
    } else if(distance(a,start)>5 || changed) {
      changed = true;
      if (z>1) {x = drag.x+a.x-start.x;y = drag.y+a.y-start.y;paint();}
    }
  });
  function release(e) {
    if(!pointers.has(e.pointerId)) return;
    const point = {x:e.clientX,y:e.clientY};
    pointers.delete(e.pointerId);
    if(pointers.size) {changed = true; begin();return;}
    if(changed || e.type !== 'pointerup' || distance(start,point)>5) return;
    if(e.pointerType === 'touch') {
      const now = performance.now();
      if(!lastPoint || now-lastTap>320 || distance(lastPoint,point)>35) {
        lastTap = now;
        lastPoint = point;
        return;
      }
      lastTap = 0;
    }
    zoom(z>1?1:2.5,center(point));
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(event => view.addEventListener(event,release));
  // Keep ordinary page scrolling available over the embedded drawing.
  view.addEventListener('wheel',e => {
    if((!expanded && !e.ctrlKey && !e.metaKey) || !e.deltaY) return;
    e.preventDefault();
    zoom(z*Math.exp(-clamp(e.deltaY,-120,120)*.0035),center({x:e.clientX,y:e.clientY}));
  },{passive:false});
  function keys(e){
    if(e.metaKey || e.altKey || e.ctrlKey || e.defaultPrevented) return;
    switch (e.key) {
      case '+': case '=': zoom(z*1.5);break;
      case '-': case '_': zoom(z/1.5);break;
      case '0': reset();break;
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowDown': case 'ArrowUp':
        if (z === 1) return;
        x += (e.key==='ArrowLeft'?70:e.key==='ArrowRight'?-70:0);
        y += (e.key==='ArrowUp'?70:e.key==='ArrowDown'?-70:0);
        paint();break;
      default:return;
    }
    e.preventDefault();
  }
  if (!expanded) host.addEventListener('keydown',keys);
  new ResizeObserver(paint).observe(view);
  return {show, keys, reset, image:img};
}

const dialog = $('#presentation');
const large = createViewer($('#large-viewer'),true);
const reel = $('.reel',dialog);
let activeCollection, activeIndex, selectOrigin;
function present(title, views, selected, onSelect) {
  activeCollection = views;
  selectOrigin = onSelect;
  $('#presentation-title').textContent = title;
  const single = views.length === 1;
  dialog.classList.toggle('rendering',single && views[0].photo);
  $('.dialog-controls',dialog).hidden = single;
  reel.replaceChildren();
  if (!single) views.forEach((entry,index) => {
    reel.append(makeButton(entry.title,() => changeView(index)));
  });
  dialog.showModal();
  changeView(selected);
}
function changeView(index) {
  activeIndex = wrap(index,activeCollection.length);
  pressed([...reel.children],activeIndex);
  large.show(activeCollection[activeIndex]);
  const chosen = reel.children[activeIndex];
  if (!chosen) return;
  reel.scrollLeft += chosen.getBoundingClientRect().left - reel.getBoundingClientRect().left - (reel.clientWidth-chosen.offsetWidth)/2;
}
$('.exit',dialog).onclick = () => dialog.close();
$('.dialog-controls button:first-child',dialog).onclick = () => changeView(activeIndex-1);
$('.dialog-controls > button:last-child',dialog).onclick = () => changeView(activeIndex+1);
dialog.addEventListener('keydown',e => {
  large.keys(e);
  if(activeCollection.length < 2 || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if(e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    changeView(activeIndex+(e.key==='ArrowLeft'?-1:1));
  }
});
dialog.addEventListener('close',() => {
  selectOrigin?.(activeIndex);
  large.reset();
  large.image.onload = large.image.onerror = null;
  large.image.removeAttribute('src');
});

function createStudy(id, name, groups) {
  const el = $(id), types = $('.groups',el), choices = $('.choices',el);
  const description = $('.description',el);
  const viewer = createViewer($('.viewer',el));
  let group;
  function load(){
    viewer.show(group.views[group.selected],()=>present(name+' · '+group.title,group.views,group.selected,select));
  }
  function select(n) {
    group.selected = n;
    const entry = group.views[n];
    pressed([...choices.children],n);
    const heading = document.createElement('h3'), note = document.createElement('p');
    heading.textContent = entry.title;
    note.textContent = entry.note;
    description.replaceChildren(heading,note);
    load();
  }
  function useGroup(n){
    group = groups[n];
    pressed([...types.children],n);
    choices.replaceChildren();
    choices.classList.toggle('thumbs',!!group.gallery);
    group.views.forEach((entry,index) => {
      const button = makeButton(entry.title,()=>select(index));
      if(group.gallery) {
        const thumb = new Image();
        thumb.src = entry.thumb;
        thumb.alt = '';
        thumb.loading = 'lazy';
        if(entry.photo) thumb.className = 'photo';
        button.prepend(thumb);
      } else if(entry.area) {
        const area = document.createElement('small');
        area.textContent = entry.area;
        button.append(area);
      }
      choices.append(button);
    });
    select(group.selected);
  }
  groups.forEach((g,i)=>types.append(makeButton(g.title,()=>useGroup(i))));
  useGroup(0);
}
createStudy('#house-study','Our first home',residence);
createStudy('#office-study','Detached office',office);

$('.rendering-open').onclick = () => present('Our first home',[arlington],0);

// Main navigation, mobile disclosure and accessible email copy.
const nav = $('#nav'), menu = $('.nav-toggle'), mast = $('#mast');
const targets = $$('a',nav).map(a=>({link:a,section:$(a.hash)}));
function toggleMenu(open) {
  menu.setAttribute('aria-expanded',String(open));
  menu.setAttribute('aria-label',open?'Close menu':'Open menu');
  nav.classList.toggle('shown',open);
}
menu.onclick = () => toggleMenu(!nav.classList.contains('shown'));
document.addEventListener('click',e => {
  if(!menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener('focusin',e=>{
  if(!mast.contains(e.target)) toggleMenu(false);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && nav.classList.contains('shown')) {
    toggleMenu(false);
    menu.focus();
  }
});
window.matchMedia('(max-width:1140px)').addEventListener('change',()=>toggleMenu(false));
function markSection() {
  const offset = mast.offsetHeight + Math.min(130,innerHeight*.16);
  const bottom = scrollY+innerHeight>=document.documentElement.scrollHeight-3;
  let active = targets[0];
  for(const target of targets) if(target.section.getBoundingClientRect().top<=offset || bottom) active=target;
  targets.forEach(({link})=>{
    if(link===active.link)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll',markSection,{passive:true});
window.addEventListener('resize',markSection);
window.addEventListener('load',markSection);
markSection();
let copyTimer;
$('#copy-email').onclick = async () => {
  const email = $('.email-row a'), status = $('#copy-status');
  try {
    await navigator.clipboard.writeText(email.textContent.trim());
    status.textContent = 'Email copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(email);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    status.textContent = 'Email selected. Use Copy.';
  }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(()=>{status.textContent='';},3500);
};
