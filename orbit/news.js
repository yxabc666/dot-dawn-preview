(()=>{
'use strict'
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s))
const root=document.documentElement,day=root.dataset.day
const motion=()=>root.dataset.dawnMotion==='live'
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ico=k=>'<svg class="ico" aria-hidden="true"><use href="#i-'+k+'"/></svg>'
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('dot-orbit-'+key))??fallback}catch{return fallback}}
const store=(k,v)=>{try{localStorage.setItem('dot-orbit-'+k,JSON.stringify(v));return true}catch{return false}}
const norm=t=>String(t).normalize('NFKC').toLowerCase().trim()
const isToday=day===new Date(Date.now()+28800000).toISOString().slice(0,10)
const news=JSON.parse($('#articles')?.textContent||'[]')
const dialog=$('#reader'),finder=$('#locator'),query=$('#locator input')
// Pointer optics stay above opaque cards. This ribbon fades before the underlying fluid.
{
 const root=document.documentElement, live=()=>root.dataset.dawnMotion==='live';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('class','tip-glass');svg.setAttribute('aria-hidden','true');
 document.body.append(svg);
 const tracks=[10,3,1.3].map((w,i)=>{
   const path=document.createElementNS(svg.namespaceURI,'path');
   path.setAttribute('stroke-width',w);path.setAttribute('fill','none');
   path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
   svg.append(path);return path;
 });
 let pts=[],raf=0;
 const erase=()=>{pts=[];cancelAnimationFrame(raf);raf=0;svg.style.opacity='0'};
 function paint(now){
   raf=0;pts=pts.filter(p=>now-p.t<365);
   if(!live()||pts.length<2){erase();return}
   const end=pts[pts.length-1];
   svg.style.opacity=Math.max(0,1-(now-end.t)/350);
   tracks.forEach((path,i)=>{
     const seg=pts.slice(Math.floor(pts.length*i*.24));
     path.setAttribute('d',seg.map((p,j)=>{
       const age=Math.max(0,now-p.t)/365;
       const v=age*age*(14+i*10)*Math.sin(p.x*.026+p.y*.017+age*3);
       return (j?'L':'M')+(p.x+v).toFixed(1)+' '+(p.y-v*1.2-age*9).toFixed(1);
     }).join(' '));
   });
   raf=requestAnimationFrame(paint);
 }
 addEventListener('pointermove',e=>{
   if(!live()||e.pointerType==='touch'||e.target.closest?.('input,dialog'))return;
   const p=pts[pts.length-1],t=performance.now();
   if(p&&t-p.t>145)pts=[];
   if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<2)return;
   pts.push({x:e.clientX,y:e.clientY,t});if(pts.length>48)pts.shift();
   svg.style.color=e.clientX<innerWidth*.5?'#ff9961':'#47efff';
   if(!raf&&pts.length>1)raf=requestAnimationFrame(paint);
 },{passive:true});
 for(const type of ['pointercancel','blur','resize'])addEventListener(type,erase);
 root.addEventListener('pointerleave',erase);
 new MutationObserver(()=>{if(!live())erase()}).observe(root,{attributes:true,attributeFilter:['data-dawn-motion']});
}
const field=window.mountDawn($('#press-field'),$('#press-toggle'))
let current=0,reading=0,prevFocus=null,timer,catalog='search'
const toast=t=>{const el=$('.toast');(dialog.open?dialog:document.body).append(el);el.textContent=t;el.classList.add('on');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('on'),2000)}
const run=(el,frames,duration)=>motion()&&el?.animate&&el.animate(frames,{duration,easing:'cubic-bezier(.2,.72,.24,1)'})
const idFor=i=>day+'#'+news[i]?.anchor
let saved=get('collection',[])
if(!Array.isArray(saved))saved=[]
function syncMarks(){
 $('.saved').classList.toggle('has',!!saved.length)
 for(const b of $$('[data-save]')){
  const on=saved.some(n=>n.id===idFor(Number(b.dataset.save)))
  b.setAttribute('aria-pressed',String(on))
  b.title=on?'取消收藏':'收藏文章';b.setAttribute('aria-label',b.title)
 }
}
function save(i){
 const n=news[i];if(!n)return
 const id=idFor(i),on=saved.some(n=>n.id===id)
 if(on)saved=saved.filter(n=>n.id!==id)
 else saved.unshift({day,id,title:n.title,category:n.category,anchor:n.anchor})
 const persisted=store('collection',saved)
 syncMarks()
 toast((on?'已取消收藏':'已收藏')+(persisted?'':'，仅在本次阅读中有效'))
}
function showModal(el){
 if(!dialog.open&&!finder.open)prevFocus=document.activeElement
 if(el.open)return
 root.classList.add('in-dialog');field.pause(true)
 el.showModal()
}
function closeModal(el){
 if(!el.open)return
 el.close()
 if(!dialog.open&&!finder.open){
  root.classList.remove('in-dialog')
  field.pause(false)
  if(prevFocus?.isConnected)prevFocus.focus({preventScroll:true})
 }
}
for(const box of [finder,dialog]){
 box.addEventListener('cancel',e=>{e.preventDefault();closeModal(box)})
 box.addEventListener('click',e=>{if(e.target===box){
  const b=box.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal(box)
 }})
 $('.quit',box).onclick=()=>closeModal(box)
}
function read(i,origin,dir=1){
 if(!news.length)return
 reading=(i+news.length)%news.length
 const n=news[reading],article=$('.article',dialog)
 const wasOpen=dialog.open
 $('time',dialog).textContent=day.replaceAll('-','.')
 $('[data-save]',dialog).dataset.save=reading
 article.innerHTML='<div class="sub">'+escape(n.category)+'</div><h2 id="reader-title">'+escape(n.title)+'</h2>'+n.body
 groupWords($('#reader-title'))
 const sources=$('.sources',article)
 if(sources){
  const caption=document.createElement('h3');caption.textContent='原文与来源';sources.before(caption)
  for(const a of $$('a',sources))a.insertAdjacentHTML('beforeend',ico('upRight'))
 }
 $('output',dialog).textContent=(reading+1)+' / '+news.length
 $('.paper').scrollTop=0
 syncMarks()
 const viaFinder=finder.open;if(viaFinder)finder.close()
 if(!wasOpen){
  const returnTo=prevFocus;showModal(dialog);if(viaFinder)prevFocus=returnTo
  const r=origin?.getBoundingClientRect()
  const x=r?.width?(r.x+r.width/2-innerWidth/2)*.26:0,y=r?.height?(r.y+r.height/2-innerHeight/2)*.24:0
  if(motion()||$('#press-toggle').getAttribute('aria-pressed')==='true')
   dialog.animate?.([{opacity:.15,transform:'translate('+x+'px,'+y+'px) scale(.88)'},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.15,.78,.3,1)'})
  $('.paper').focus({preventScroll:true})
 }else if($('#press-toggle').getAttribute('aria-pressed')==='true'){
  article.animate?.([{opacity:.06,transform:'perspective(800px) translateX('+dir*38+'px) rotateY('+dir*6+'deg)'},{opacity:1,transform:'none'}],{duration:290,easing:'ease-out'})
 }
}
let first
dialog.addEventListener('touchcancel',()=>{first=null},{passive:true})
dialog.addEventListener('touchstart',e=>{first=e.touches.length===1?e.touches[0]:null},{passive:true})
dialog.addEventListener('touchend',e=>{
 if(!first||!e.changedTouches[0])return
 const x=e.changedTouches[0].clientX-first.clientX,y=e.changedTouches[0].clientY-first.clientY
 const flip=e.target.closest('[data-flip]')
 const allow=e.cancelable&&e.touches.length===0
 if(Math.abs(x)>64&&Math.abs(y)<Math.abs(x)*.48){
  if(allow)e.preventDefault()
  const d=x>0?-1:1;read(reading+d,null,d)
 }else if(allow&&flip&&Math.hypot(x,y)<9){
  // A tap right after a horizontal swipe may lose its synthesized click on Chromium.
  e.preventDefault();flip.click()
 }
 first=null
},{passive:false})
const words=window.Intl?.Segmenter?new Intl.Segmenter('zh',{granularity:'word'}):null
function groupWords(el){
 if(!words||!el)return
 const runs=[]
 for(const {segment} of words.segment(el.textContent)){
  if(runs.length&&/^[，。、：；？！）”%]$/.test(segment))runs[runs.length-1]+=segment
  else runs.push(segment)
 }
 el.innerHTML=runs.map(t=>t.length>1&&t.length<10?'<wbr><span class="unit">'+escape(t)+'</span>':escape(t)).join('')
}
function showText(copy,item,index){
 const h=$('h1',copy)
 h.textContent=item.title
 h.dataset.size=item.title.length>28?'long':item.title.length>21?'middle':'short'
 // Break a balanced lead at its clause boundary; never cut the full title.
 const phrases=item.title.match(/^([^，]{6,8})([^，]{5,7}，)(.{5,9})$/)
 // Prefer clauses on wide layouts and keep multi-character words intact on narrow ones.
 if(phrases&&phrases[1].length===8&&phrases[2].length===6){
   phrases[2]=phrases[1].slice(-1)+phrases[2];phrases[1]=phrases[1].slice(0,-1)
 }
 if(phrases)h.innerHTML=phrases.slice(1).map(a=>'<span>'+escape(a)+'</span>').join('')
 else groupWords(h)
 $('.kicker strong',copy).textContent=index?'本期要闻':isToday?'今日头条':'本期头条'
 $('.kicker span',copy).textContent=item.category
 $('.dek',copy).textContent=item.desc
}
// Measure the whole edition in one layout pass, keeping the next button under the user's thumb.
function stableLead(){
 const copy=$('.lead-text')
 let last=0
 function fit(){
  const w=copy.getBoundingClientRect().width
  if(!w||w===last)return
  last=w
  const group=document.createElement('div')
  group.className='lead-sizer';group.style.width=w+'px';group.setAttribute('aria-hidden','true')
  const samples=news.map((item,i)=>{
   const el=copy.cloneNode(true);el.style.minHeight='';el.removeAttribute('aria-live')
   showText(el,item,i);group.append(el);return el
  })
  copy.after(group)
  const height=Math.ceil(Math.max(...samples.map(el=>el.getBoundingClientRect().height)))
  group.remove()
  copy.style.minHeight=height+'px'
 }
 fit();new ResizeObserver(fit).observe(copy)
}
function feature(i,transition=true){
 current=(i+news.length)%news.length
 const item=news[current],copy=$('.lead-text')
 const dir=i<0||i<Number(copy.dataset.current)?-1:1
 copy.dataset.current=current
 showText(copy,item,current)
 $('.actions [data-read]').dataset.read=current
 $('.actions [data-save]').dataset.save=current
 $('.page-num b').textContent=String(current+1).padStart(2,'0')
 $$('[data-show]').forEach((b,j)=>b.setAttribute('aria-current',String(j===current)))
 window.showPlanet?.(item,current)
 syncMarks()
 if(transition){
  run(copy,[{opacity:.08,transform:'translateX('+18*dir+'px)',filter:'blur(5px)'},{opacity:1,transform:'none',filter:'blur(0)'}],375)
 }
}
function layout(value,animate=false){
 const el=$('.tiles');if(!el)return
 el.classList.toggle('rows',value==='rows')
 for(const t of $$('[data-layout]'))t.setAttribute('aria-pressed',String(t.dataset.layout===value))
 if(animate)run(el,[{opacity:.4,transform:'translateY(8px)'},{opacity:1,transform:'none'}],280)
}
function onLink(){
 let a
 try{a=decodeURIComponent(location.hash.slice(1))}catch{return}
 const target=document.getElementById(a==='today-digest'?'overview':a)
 if(!target)return
 if(a.startsWith('hot-')&&target.classList.contains('hot-board')){
   if(target.hidden){$('#hot-reset').click()}
   const d=$('details',target)
   if(d&&!d.hidden)d.open=true
   $$('.hot-jumps a').forEach(el=>el.hash===location.hash?el.setAttribute('aria-current','location'):el.removeAttribute('aria-current'))
   // Both sticky bars cover the viewport. Use their actual heights at this breakpoint.
   const scrollBoard=()=>{
    const inset=$('.mast').offsetHeight+$('.hot-jumps').offsetHeight+22
    window.scrollTo({top:scrollY+target.getBoundingClientRect().top-inset,behavior:'instant'})
   }
   scrollBoard()
   requestAnimationFrame(scrollBoard)
   return
 }
 if(target.classList.contains('tile')||a==='lead'){
  const idx=news.findIndex(n=>n.anchor===a)
  if(idx>=0&&location.search.includes('read=1')){read(idx);return}
  if(a==='lead')feature(0)
  run(target,[{boxShadow:'0 0 0 2px #ff8854'},{boxShadow:'0 0 0 2px transparent'}],1150)
 }
 if(target.matches('.tile,#lead,#overview,#hot-topics,#google-us')){
  target.scrollIntoView({block:'start',behavior:'instant'})
 }
}
for(const strip of $$('.mast nav,.hot-jumps,.brain-jumps,.tabs')){
 strip.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
  const opts=$$('a:not([hidden]),button:not([hidden])',strip)
  if(!opts.length)return
  const i=opts.indexOf(e.target),j=e.key==='Home'?0:e.key==='End'?opts.length-1:i+(e.key==='ArrowLeft'?-1:1)
  e.preventDefault();opts[(j+opts.length)%opts.length].focus()
 })
}
let followBoards=()=>{}
function hotBoards(){
 const input=$('#hot-search'),only=$('#hot-only'),status=$('#hot-match')
 if(!input)return
 const boards=$$('.hot-board').map(b=>{
  const rows=$$('.hot-rows li',b).map(li=>[li,norm($('.hot-title',li).textContent)])
  const tab=$$('.hot-jumps a').find(a=>a.hash==='#'+b.id),more=$('details',b)
  const h=$('h3',b)
  if(h){
   const code=b.id.substring(4),letter={baidu:'百',weibo:'微',bilibili:'B',douyin:'♪',zhihu:'知',heybox:'盒',x:'𝕏',toutiao:'头','qq-news':'腾',youtube:'▶'}[code]
   const badge=document.createElement('b');badge.className='board-logo';badge.setAttribute('aria-hidden','true');badge.textContent=letter||h.textContent[0];h.prepend(badge)
  }
  return {b,rows,tab,more,empty:$('.hot-board-empty',b)}
 })
 // Keep the visible platform tab in view without moving the rest of the page.
 const bar=$('.hot-jumps')
 followBoards=()=>{
  if(bar.hidden||bar.getBoundingClientRect().top>innerHeight)return
  const y=bar.getBoundingClientRect().bottom+innerHeight*.18
  const list=boards.filter(r=>r.tab&&!r.b.hidden&&r.b.getBoundingClientRect().top<y&&r.b.getBoundingClientRect().bottom>y)
  if(!list.length)return
  const item=list.find(r=>r.tab.getAttribute('aria-current'))||list[0]
  for(const {tab} of boards)if(tab&&tab!==item.tab)tab.removeAttribute('aria-current')
  item.tab.setAttribute('aria-current','location')
  if(followBoards.last!==item.tab){
   followBoards.last=item.tab
   const left=item.tab.offsetLeft,end=left+item.tab.offsetWidth
   if(left<bar.scrollLeft||end>bar.scrollLeft+bar.clientWidth)
     bar.scrollTo({left:left-(bar.clientWidth-item.tab.offsetWidth)/2,behavior:motion()?'smooth':'instant'})
  }
 }
 function filter(){
  const q=norm(input.value);let count=0
  for(const {b,rows,tab,more,empty} of boards){
   let n=0
   for(const [row,text] of rows){row.hidden=!!q&&!text.includes(q);if(!row.hidden)n++}
   if(empty&&rows.length)empty.hidden=!q||n>0
   if(more){
    if(q){
     if(!('prior' in more.dataset))more.dataset.prior=String(more.open)
     more.hidden=!$('.hot-rows li:not([hidden])',more);more.open=!more.hidden
    }else{
     more.hidden=false
     if('prior' in more.dataset){more.open=more.dataset.prior==='true';delete more.dataset.prior}
    }
   }
   b.hidden=!!q&&!!only?.checked&&n===0
   if(tab)tab.hidden=b.hidden
   count+=n
  }
  status.textContent=q?(count?'找到 '+count+' 条':'没有匹配条目，换个关键词试试。'):''
  $('.hot-jumps').hidden=!!q&&!!only?.checked&&count===0
 }
 input.addEventListener('input',filter);only?.addEventListener('change',filter)
 $('#hot-reset').onclick=()=>{input.value='';filter();input.focus({preventScroll:true})}
 for(const {more} of boards){
  if(!more)continue
  const sum=$('summary',more),copy=sum.textContent
  more.ontoggle=()=>sum.textContent=more.open?'收起榜单':copy
 }
}
function listResults(){
 const content=$('.results'),q=norm(query.value),entries=[]
 const include=str=>q.split(/\s+/).every(t=>norm(str).includes(t))
 const row=(hint,title,attr,icon='right')=>{
  const tag=attr.startsWith('href=')?'a':'button'
  entries.push('<'+tag+' '+attr+'><span><small>'+escape(hint)+'</small><b>'+escape(title)+'</b></span>'+ico(icon)+'</'+tag+'>')
 }
 if(catalog==='saved'){
  for(const n of saved){
   if(!/^\d{4}-\d\d-\d\d$/.test(n.day)||!/^lead$|^brief-story-\d+$/.test(n.anchor))continue
   const index=news.findIndex(item=>item.anchor===n.anchor)
   const attr=n.day===day&&index>=0?'data-read="'+index+'"':'href="'+n.day+'.html?read=1#'+n.anchor+'"'
   row(n.day+'　'+n.category,n.title,attr)
  }
 }else{
  news.forEach((n,i)=>{if(include(n.category+n.title+n.desc+n.source))row(n.category,n.title,'data-read="'+i+'"')})
  for(const el of $$('.hot-title,.google-rows h3')){
   if(!q||!include(el.textContent))continue
   const board=el.closest('.hot-board'),source=el.closest('a')||$('a',el.closest('article'))
   if(!source)continue
   const hint=board?$('.hot-jumps a[href="#'+board.id+'"]')?.textContent:'Google 美国趋势'
   row(hint+' · 搜索词',el.textContent,'href="'+escape(source.href)+'" target="_blank" rel="noopener noreferrer"','upRight')
  }
  for(const el of $$('.archive-entry,article[data-category],.brain-section')){
   if(!include(el.textContent))continue
   const title=$('.reader-archive-headline,h3,h4,h2',el)?.textContent
   if(title)row(el.matches('a')?$('time',el).textContent:el.dataset.category||'练脑计划',title,el.matches('a')?'href="'+escape(el.getAttribute('href'))+'"':'data-locate="'+$$('.archive-entry,article[data-category],.brain-section').indexOf(el)+'"')
  }
 }
 const empty=catalog==='saved'?'还没有收藏。在文章旁点书签，稍后就能在这里找到。':'没有匹配的内容，请换一个关键词。'
 content.innerHTML=entries.join('')||'<p>'+empty+'</p>'
 content.scrollTop=0
}
function search(mode){
 catalog=mode;query.value=''
 $('.query').hidden=mode==='saved'
 query.placeholder=news.length?'输入关键词，查本期新闻、热搜和趋势':'搜索当前栏目'
 $('#locator-title').textContent=mode==='saved'?'我的收藏':'搜索'
 listResults();showModal(finder)
 if(mode==='search')query.focus()
}
query.oninput=listResults
query.onkeydown=e=>{
 if(e.isComposing)return
 if(e.key==='Enter')$('.results :is(button,a)')?.click()
 if(e.key==='ArrowDown'){e.preventDefault();$('.results :is(button,a)')?.focus()}
}
$('.find').onclick=()=>search('search')
$('.saved').onclick=()=>search('saved')
document.addEventListener('click',e=>{
 const card=e.target.closest('.tile')
 const b=e.target.closest('button,a')||(card&&$('[data-read]',card))
 if(!b)return
 const d=b.dataset
 if(d.save!=null){save(Number(d.save));return}
 if(d.read!=null)read(Number(d.read),card||b)
 if(d.turn)feature(current+Number(d.turn))
 if(d.show!=null)feature(Number(d.show))
 if(d.flip)read(reading+Number(d.flip),null,Number(d.flip))
 if(d.layout){layout(d.layout,true);store('layout',d.layout)}
 if(d.locate!=null){
  closeModal(finder);$('#ai-clear')?.click()
  const row=$$('.archive-entry,article[data-category],.brain-section')[+d.locate]
  row.scrollIntoView({block:'center'});run(row,[{outline:'2px solid #ff8855'},{outline:'2px solid transparent'}],1700)
 }
 if(b.matches('.hot-jumps a')&&b.hash===location.hash){e.preventDefault();onLink()}
})
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing)return
 if(dialog.open){
  if(['ArrowLeft','ArrowRight'].includes(e.key)){const d=e.key==='ArrowRight'?1:-1;e.preventDefault();read(reading+d,null,d)}
  return
 }
 if(finder.open){
  if(e.target.closest('.results')&&['ArrowDown','ArrowUp'].includes(e.key)){
   const a=$$('.results :is(button,a)'),i=a.indexOf(e.target.closest('button,a'))
   const nxt=a[i+(e.key==='ArrowDown'?1:-1)]
   e.preventDefault();(nxt||(catalog==='saved'?(e.key==='ArrowDown'?a[0]:a.at(-1)):query)).focus()
  }
  return
 }
 if(e.target.matches('input,textarea,select'))return
 if((e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey))||e.key==='/'){e.preventDefault();search('search');return}
 if(news.length&&scrollY<200&&e.target.closest('.hero,body')&&!e.target.closest('.orb,.hot-jumps,nav')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();feature(current+(e.key==='ArrowRight'?1:-1))
 }
})
function ai(){
 const input=$('#ai-search');if(!input)return
 const tabs=$$('[data-filter]'),items=$$('article[data-category]'),more=$('#ai-expand')
 let which='全部'
 const sync=()=>{
  const sections=$$('article[data-category]:not([hidden]) details')
  const on=sections.length>0&&sections.every(el=>el.open)
  more.disabled=more.hidden=!sections.length;more.textContent=on?'收起详情':'展开详情';more.setAttribute('aria-pressed',String(on))
 }
 function update(){
  const words=norm(input.value).split(/\s+/)
  const found=items.filter(a=>words.every(w=>norm(a.textContent).includes(w)))
  const visible=found.filter(a=>which==='全部'||a.dataset.section===which)
  for(const n of items)n.hidden=!visible.includes(n)
  for(const t of tabs){
   const c=t.dataset.filter
   t.setAttribute('aria-pressed',String(c===which));t.textContent=c+' · '+found.filter(r=>c==='全部'||r.dataset.section===c).length
  }
  for(const section of $$('.ai-stream,.ai-library'))section.hidden=!$('article:not([hidden])',section)
  $('#result').textContent='显示 '+visible.length+' / '+items.length+' 条';$('#ai-empty').hidden=visible.length>0
  sync()
 }
 for(const t of tabs)t.onclick=()=>{which=t.dataset.filter;update()}
 input.oninput=update
 $('#ai-clear').onclick=()=>{input.value='';which='全部';update()}
 more.onclick=()=>{const open=more.getAttribute('aria-pressed')==='false';for(const d of $$('article[data-category]:not([hidden]) details'))d.open=open;sync()}
 document.addEventListener('toggle',sync,true);update()
}
if(news.length){
 $$('.tile h3 button').forEach(groupWords)
 feature(0,false);stableLead();layout(get('layout','cards'));hotBoards()
 const primary=$('.primary')
 primary.addEventListener('pointermove',e=>{
  if(!motion()||e.pointerType==='touch')return
  const b=primary.getBoundingClientRect()
  primary.style.setProperty('--mx',((e.clientX-b.left)/b.width-.5)*9+'px')
  primary.style.setProperty('--my',((e.clientY-b.top)/b.height-.5)*6+'px')
 })
 primary.onpointerleave=()=>{primary.style.removeProperty('--mx');primary.style.removeProperty('--my')}
}
for(const el of $$('.tile,.hot-board,.archive-entry,.ai .story,.brain-card')){
 el.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||!motion())return
  const box=el.getBoundingClientRect()
  el.style.setProperty('--px',(e.clientX-box.left)+'px');el.style.setProperty('--py',(e.clientY-box.top)+'px')
 })
}
const nav=$('.mast nav'),active=()=>$('.mast a[aria-current]')||$('a',nav)
function underline(a){
 if(!a)return
 $('i',nav).style.transform='translateX('+a.offsetLeft+'px)'
 $('i',nav).style.width=a.offsetWidth+'px'
}
for(const a of $$('nav a', $('.mast'))){
 a.addEventListener('pointerenter',()=>underline(a))
 a.addEventListener('focus',()=>underline(a))
 a.addEventListener('blur',()=>underline(active()))
}
nav.onpointerleave=()=>underline(active())
const hot=$('#hot-topics'),mast=$('.mast'),back=$('.backtop')
let pending=false,lastY=0
function position(){
 pending=false
 const down=scrollY>32
 mast.classList.toggle('docked',down)
 const scrollMax=Math.max(1,root.scrollHeight-root.clientHeight)
 mast.style.setProperty('--read-pos',Math.max(0,Math.min(1,scrollY/scrollMax)).toFixed(4))
 back.hidden=scrollY<innerHeight*.77||(innerWidth<760&&scrollY>lastY)
 lastY=scrollY
 root.classList.toggle('reading',scrollY>innerHeight*.54)
 if(hot){
  followBoards()
  const anchor=$('[data-path="'+(hot.getBoundingClientRect().top<innerHeight*.34?'hot':'edition')+'"]')
  if(anchor!==active()){active()?.removeAttribute('aria-current');anchor.setAttribute('aria-current','location');underline(anchor)}
 }
}
addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(position)}},{passive:true})
new ResizeObserver(()=>underline(active())).observe(nav)
new ResizeObserver(position).observe($('main'))
addEventListener('hashchange',onLink)
addEventListener('storage',()=>{saved=get('collection',[]);syncMarks()})
syncMarks();position();ai()
if(motion()&&news.length&&!location.hash){
 const orb=$('.orb')
 orb.classList.add('intro');setTimeout(()=>orb.classList.remove('intro'),1020)
 const observer=new IntersectionObserver(entries=>{
   let i=0
   for(const e of entries)if(e.isIntersecting){
     observer.unobserve(e.target)
     const card=e.target
     card.style.setProperty('--delay',((i++%4)*47)+'ms')
     card.classList.add('arrive');setTimeout(()=>card.classList.remove('arrive'),760)
   }
 },{rootMargin:'35px'})
 $$('.tile').forEach(tile=>observer.observe(tile))
}
if(location.hash)requestAnimationFrame(onLink)
})()
