(()=>{
'use strict'
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s))
const root=document.documentElement,day=root.dataset.day
const motion=()=>root.dataset.dawnMotion==='live'
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ico=k=>'<svg class="ico" aria-hidden="true"><use href="#i-'+k+'"/></svg>'
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('dot-orbit-v2-'+key))??fallback}catch{return fallback}}
const store=(k,v)=>{try{localStorage.setItem('dot-orbit-v2-'+k,JSON.stringify(v));return true}catch{return false}}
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
let current=0,reading=0,prevFocus=null,timer
const toast=t=>{const el=$('.toast');(dialog.open?dialog:document.body).append(el);el.textContent=t;el.classList.add('on');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('on'),2000)}
const run=(el,frames,duration)=>motion()&&el?.animate&&el.animate(frames,{duration,easing:'cubic-bezier(.2,.72,.24,1)'})
const idFor=i=>day+'#'+news[i]?.anchor
let saved=get('collection',[])
if(!Array.isArray(saved))saved=[]
saved=saved.filter(n=>n&&typeof n.id==='string')
const library=window.makeDawnLibrary({$, $$, ico, escape, day, news, norm, read, showModal, closeModal, bookmarks:()=>saved,forget(id){
 saved=saved.filter(n=>n.id!==id);store('collection',saved);syncMarks()
}})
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
function showModal(el,returning=false){
 if(!returning&&!dialog.open&&!finder.open)prevFocus=document.activeElement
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
const paper=$('.paper',dialog),progress=$('.page-progress',dialog),sizeButton=$('.type-size',dialog)
const copyLink=$('.copy-link',dialog)
function paperPosition(){
 const max=paper.scrollHeight-paper.clientHeight
 progress.style.transform='scaleX('+(max>1?Math.max(0,Math.min(1,paper.scrollTop/max)):1)+')'
 progress.hidden=max<=1
}
paper.addEventListener('scroll',paperPosition,{passive:true})
new ResizeObserver(paperPosition).observe($('.article',paper))
function setSize(large) {
 dialog.classList.toggle('large-text',large)
 sizeButton.setAttribute('aria-pressed',String(large))
 sizeButton.title=large?'恢复标准字号':'放大正文'
 sizeButton.setAttribute('aria-label',sizeButton.title)
}
setSize(get('large',false)===true)
sizeButton.onclick=()=>{
 const next=!dialog.classList.contains('large-text')
 const pct=paper.scrollTop/Math.max(1,paper.scrollHeight-paper.clientHeight)
 setSize(next);store('large',next)
 paper.scrollTop=pct*(paper.scrollHeight-paper.clientHeight)
}
copyLink.hidden=!/^https?:$/.test(location.protocol)
copyLink.onclick=async()=>{
 const target=new URL(day+'.html?read=1#'+news[reading].anchor,location.href).href
 try{await navigator.clipboard.writeText(target);toast('本文链接已复制')}
 catch{
   const area=document.createElement('textarea')
   area.value=target;area.style.cssText='position:absolute;top:0;left:0;opacity:0'
   dialog.append(area);area.select()
   let ok=false
   try{ok=document.execCommand('copy')}catch{}
   area.remove();copyLink.focus()
   if(ok)toast('本文链接已复制')
   else window.prompt('长按下方链接复制',target)
 }
}
function read(i,origin,dir=1){
 if(!news.length)return
 reading=(i+news.length)%news.length
 const n=news[reading],article=$('.article',dialog)
 const wasOpen=dialog.open
 $('time',dialog).textContent=day.replaceAll('-','.')
 $('[data-save]',dialog).dataset.save=reading
 const cover='<div class="article-head"><div class="article-banner">'+library.photo(n.art)+'<small>主题插画</small></div>'
 article.innerHTML=cover+'<div class="sub">'+escape(n.category)+'</div><h2 id="reader-title">'+escape(n.title)+'</h2></div>'+n.body
 const next=news[(reading+1)%news.length]
 const nextButton=$('[data-flip="1"]',dialog)
 $('.peek-title',nextButton).textContent=next.title
 nextButton.title='下一篇 · '+next.title
 $('[data-flip="-1"]',dialog).title='上一篇 · '+news[(reading+news.length-1)%news.length].title
 library.visit(reading)
 if(!wasOpen){
  $('.return-list',dialog).hidden=!finder.open
  library.beforeRead(finder.open,reading)
 }
  groupWords($('#reader-title'))
 const sources=$('.sources',article)
 if(sources){
  const caption=document.createElement('h3');caption.textContent='原文与来源';sources.before(caption)
  for(const a of $$('a',sources))a.insertAdjacentHTML('beforeend',ico('upRight'))
 }
 $('output',dialog).textContent=(reading+1)+' / '+news.length
 paper.scrollTop=0;requestAnimationFrame(paperPosition)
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
  const pair=(runs[runs.length-1]||'')+segment
  if(/^(外交关系|人工智能|美国政府|全国铁路|经济增长|联合国|市场监管|新能源|人工智能法|草案|数据局|首次审议|亿千瓦|万亿元|亿元|连续增长|股票市场)$/.test(pair)&&runs.length)runs[runs.length-1]=pair
  else if(runs.length&&/^[，。、：；？！）”%]$/.test(segment))runs[runs.length-1]+=segment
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
 if(phrases&&innerWidth>760&&!(innerHeight<=540&&innerWidth<=1100))h.innerHTML=phrases.slice(1).map(a=>'<span>'+escape(a)+'</span>').join('')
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
  showText(copy,news[current],current)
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
function updatePeek(b){
 const peek=$('.peek')
 if(!b||!b.matches(':hover,:focus-visible')||b.dataset.show==current||!matchMedia('(hover:hover) and (min-width:761px)').matches){peek.hidden=true;return}
 const idx=b.dataset.show!=null?+b.dataset.show:(current+Number(b.dataset.turn)+news.length)%news.length
 const n=news[idx],pager=$('.pager')
 peek.innerHTML=library.photo(n.art)+'<span><small>'+String(idx+1).padStart(2,'0')+'　'+escape(n.category)+'</small><b>'+escape(n.title)+'</b></span>'
 peek.hidden=false
 const dx=b.offsetLeft+b.offsetWidth/2-peek.offsetWidth/2
 peek.style.left=Math.min(Math.max(0,dx),pager.offsetWidth-peek.offsetWidth+70)+'px'
}
function setupSlider(){
 const hero=$('.hero-copy'),copy=$('.lead-text')
 const clear=()=>{copy.style.removeProperty('transform');copy.style.removeProperty('opacity')}
 let start=null
 hero.addEventListener('touchstart',e=>{
  start=e.touches.length===1&&!e.target.closest('button,a,input')?e.touches[0]:null
 },{passive:true})
 hero.addEventListener('touchmove',e=>{
  if(!start||!e.touches[0])return
  const x=e.touches[0].clientX-start.clientX,y=e.touches[0].clientY-start.clientY
  if(e.touches.length!==1||Math.abs(y)>Math.max(15,Math.abs(x)*.72)){start=null;clear();return}
  if(Math.abs(x)<10||!motion())return
  copy.style.transform='translateX('+Math.min(42,Math.max(-42,x*.27))+'px)'
  copy.style.opacity=1-Math.min(.43,Math.abs(x)/420)
 },{passive:true})
 function done(e){
  clear()
  if(start&&e.type==='touchend'&&e.changedTouches[0]){
   const x=e.changedTouches[0].clientX-start.clientX,y=e.changedTouches[0].clientY-start.clientY
   if(Math.abs(x)>54&&Math.abs(y)<Math.abs(x)*.46)feature(current+(x>0?-1:1))
  }
  start=null
 }
 for(const name of ['touchend','touchcancel'])hero.addEventListener(name,done,{passive:true})
 for(const b of $$('.pager button')){
  for(const k of ['pointerenter','focus'])b.addEventListener(k,()=>updatePeek(b))
  for(const k of ['pointerleave','blur'])b.addEventListener(k,()=>updatePeek(null))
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
 if(!target){if(!a)focusBoard(null);return}
 if(a.startsWith('hot-')&&target.classList.contains('hot-board')){
   if(target.hidden){$('#hot-reset').click()}
   focusBoard(target)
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
 if(a==='hot-platforms'||a==='hot-topics'||a==='hot-curated'||a==='page-top')focusBoard(null)
 if(target.classList.contains('tile')||a==='lead'){
  const idx=news.findIndex(n=>n.anchor===a)
  if(idx>=0&&new URLSearchParams(location.search).get('read')==='1'){
   const page=new URL(location.href)
   page.searchParams.delete('read')
   try{history.replaceState(history.state,'',page)}catch{}
   read(idx);return
  }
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
  const i=opts.indexOf(e.target)
  // Home/End address the first/last source. The overview button is also reachable with Tab and Left.
  const first=strip.matches('.hot-jumps')?Math.max(0,opts.findIndex(n=>n.matches('a'))):0
  const j=e.key==='Home'?first:e.key==='End'?opts.length-1:i+(e.key==='ArrowLeft'?-1:1)
  e.preventDefault();opts[(j+opts.length)%opts.length].focus()
 })
}
let focusBoard=()=>{}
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
 // Select exactly one board for long-form reading. No empty grid cells next to it.
 const bar=$('.hot-jumps'),list=$('.hot-list')
 const all=document.createElement('button')
 all.type='button';all.className='all-boards';all.setAttribute('aria-pressed','true')
 all.innerHTML=ico('grid')+'全部'
 bar.prepend(all)
 let singled=null
 function resetHash(){
  if(!location.hash.startsWith('#hot-')||!singled)return
  try{history.replaceState(null,'',location.pathname+location.search+'#hot-platforms')}catch{}
 }
 function exit(){
  const prev=singled
  resetHash();focusBoard(null)
  if(prev){
   const y=prev.getBoundingClientRect().top+scrollY-$('.mast').offsetHeight-bar.offsetHeight-22
   window.scrollTo({top:y,behavior:'instant'})
   const toggle=$('summary',prev)
   ;(toggle&&!toggle.closest('[hidden]')?toggle:$('h3',prev))?.focus({preventScroll:true})
  }
 }
 all.onclick=()=>{exit();all.focus({preventScroll:true})}
 focusBoard=target=>{
  const q=!!input.value.trim()
  singled=target
  all.setAttribute('aria-pressed',String(!target))
  list.classList.toggle('single',!!target)
  for(const {b,tab,more} of boards){
   const chosen=target===b
   b.classList.toggle('focus-board',chosen)
   if(tab){
    if(chosen)tab.setAttribute('aria-current','location')
    else tab.removeAttribute('aria-current')
   }
   if(more&&!more.hidden)more.open=!!chosen||q
  }
  for(const message of $$('.in-search',list))message.remove()
  if(!target){bar.scrollLeft=0;return}
  if(q&&target.dataset.boardStatus==='verified'){
   const message=document.createElement('div'),txt=document.createElement('span'),clear=document.createElement('button')
   message.className='in-search'
   txt.textContent='筛选 · '+input.value.trim()
   clear.type='button';clear.textContent='查看完整榜单'
   clear.onclick=()=>{
    input.value='';filter();focusBoard(target)
    if(location.hash!=='#'+target.id)location.hash=target.id
    else onLink()
    $('h3',target).focus({preventScroll:true})
   }
   message.append(txt,clear);$('header',target).append(message)
  }
  const selected=$('a[aria-current]',bar)
  if(selected){
   const mid=selected.offsetLeft+.5*selected.offsetWidth
   bar.scrollTo({left:mid-.5*(bar.clientWidth+all.offsetWidth),behavior:'instant'})
  }
 }
 const intro=$('.hot-intro')
 function disclosure(el,title){
  if(!el)return
  const d=document.createElement('details')
  d.className='explain'
  const s=document.createElement('summary')
  s.textContent=title
  el.before(d);d.append(s,el)
 }
 if(intro)disclosure(intro,'榜单来源与收录说明')
 const rss=$('.google-section')
 if(rss){
  const info=$$('.google-section>p')
  if(info.length>1)disclosure(info[1],'读取时间与数据来源')
  const a=document.createElement('a');a.href='#google-us';a.textContent='国际趋势'
  $('.reader-shortcuts')?.append(a)
  for(const row of $$('.google-rows li')){
   const count=Number(row.dataset.rssOrder)
   if(count>0)row.style.setProperty('--rss-id','"'+String(count).padStart(2,'0')+'"')
   const timestamp=$('time',row)
   if(timestamp?.dateTime){
    const stamp=timestamp.dateTime
    timestamp.title=timestamp.textContent
    timestamp.setAttribute('aria-label',timestamp.textContent)
    if(/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(stamp)&&stamp.endsWith('+08:00'))timestamp.textContent=stamp.slice(5,10).replace('-','月')+'日 '+stamp.slice(11,16)+' 北京时间'
   }
  }
 }
 const head=$('#hot-heading'),total=$('.hot .sectionhead>span')
 if(head&&total&&head.textContent.includes('已核验榜单')){
  head.title=head.textContent
  head.innerHTML=ico('sound')+'热搜'
  total.textContent=total.textContent.replace('个榜单','个已核验榜单')
 }
 for(const a of $$('.reader-pick a')){
  const i=news.findIndex(n=>n.anchor===a.hash.slice(1))
  if(i>=0){
   const el=a.closest('li')
   el.insertAdjacentHTML('afterbegin',library.photo(news[i].art))
   a.title=news[i].title
   a.setAttribute('aria-label','查看依据，'+news[i].title)
  }
 }
 for(const b of boards){
  const code=b.b.id.substring(4)
  b.b.style.setProperty('--accent',({baidu:'#628eff',weibo:'#ff7758',bilibili:'#ff8fb0',douyin:'#55e1e5',zhihu:'#55acff',heybox:'#b090ff',toutiao:'#fc7466','qq-news':'#7aa4ff',youtube:'#ff685c'})[code]||'#a9bfd3')
  if(!b.rows.length&&b.tab){b.tab.title='查看缺榜说明';b.tab.classList.add('absent')}
  if(!b.more)continue
  const summary=$('summary',b.more)
  summary.addEventListener('click',e=>{
   if(e.ctrlKey||e.metaKey)return
   e.preventDefault()
   if(singled===b.b){exit();return}
   if(location.hash==='#'+b.b.id)onLink()
   else location.hash=b.b.id
   if(e.detail===0)requestAnimationFrame(()=>$('h3',b.b)?.focus({preventScroll:true}))
  })
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&singled&&!dialog.open&&!finder.open&&!e.target.matches('input')){e.preventDefault();exit()}
 })
 function filter(){
  if(singled){resetHash();focusBoard(null)}
  const q=norm(input.value);let count=0
  list.classList.toggle('filtered',!!q)
  all.innerHTML=ico('grid')+(q?'结果':'全部')
  for(const {b,rows,tab,more,empty} of boards){
   let n=0
   for(const [row,text] of rows){row.hidden=!!q&&!text.includes(q);if(!row.hidden)n++}
   if(empty&&rows.length)empty.hidden=!q||n>0
   if(more){
    if(q){
     more.hidden=!$('.hot-rows li:not([hidden])',more);more.open=!more.hidden
    }else{
     more.hidden=false
     more.open=false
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
  more.ontoggle=()=>sum.textContent=more.open?'返回全部榜单':copy
 }
}
// Unified local search, quick read and bookmarks live in library.js.
document.addEventListener('click',e=>{
 const card=e.target.closest('.tile')
 const b=e.target.closest('button,a')||(card&&$('[data-read]',card))
 if(!b)return
 const d=b.dataset
 if(b.matches('.reader-pick a')&&b.hash&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){
  const idx=news.findIndex(n=>n.anchor===b.hash.slice(1))
  if(idx!==-1){e.preventDefault();read(idx,b);return}
 }
 if(d.save!=null){save(Number(d.save));return}
 if(d.read!=null)read(Number(d.read),card||b)
 if(d.turn){feature(current+Number(d.turn));updatePeek(b)}
 if(d.show!=null){feature(Number(d.show));updatePeek(null)}
 if(d.flip)read(reading+Number(d.flip),null,Number(d.flip))
 if(d.layout){layout(d.layout,true);store('layout',d.layout)}
 if(d.locate!=null){
  closeModal(finder);$('#ai-clear')?.click()
  const row=$$('.archive-entry,article[data-category],.brain-section')[+d.locate]
  row.scrollIntoView({block:'center'});run(row,[{outline:'2px solid #ff8855'},{outline:'2px solid transparent'}],1700)
 }
 if(b.matches('.hot-jumps a,[data-path=hot]')&&b.hash===location.hash){e.preventDefault();onLink()}
})
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing)return
 if(dialog.open){
  if(['ArrowLeft','ArrowRight'].includes(e.key)){const d=e.key==='ArrowRight'?1:-1;e.preventDefault();read(reading+d,null,d)}
  return
 }
 if(finder.open)return
 if(e.target.matches('input,textarea,select'))return
 if((e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey))||e.key==='/'){e.preventDefault();library.open('search');return}
 if(news.length&&scrollY<200&&e.target.closest('.hero,body')&&!e.target.closest('.orb,.hot-jumps,nav')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();feature(current+(e.key==='ArrowRight'?1:-1))
 }
})
// A short topic menu also serves as the entry point to the full search.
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
   t.setAttribute('aria-pressed',String(c===which));t.textContent=c
   const count=found.filter(r=>c==='全部'||r.dataset.section===c).length
   const badge=document.createElement('span')
   badge.textContent=count
   t.append(badge)
   t.setAttribute('aria-label',c+'，'+count+' 条')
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
 setupSlider()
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
let pending=false,lastY=0,topTimeout
function position(){
 pending=false
 const down=scrollY>32
 mast.classList.toggle('docked',down)
 const scrollMax=Math.max(1,root.scrollHeight-root.clientHeight)
 mast.style.setProperty('--read-pos',Math.max(0,Math.min(1,scrollY/scrollMax)).toFixed(4))
 back.hidden=scrollY<innerHeight*.77||(innerWidth<760&&scrollY>lastY)
 clearTimeout(topTimeout)
 if(innerWidth<760&&!back.hidden)topTimeout=setTimeout(()=>{if(!back.matches(':focus-visible,:hover'))back.hidden=true},1900)
 lastY=scrollY
 root.classList.toggle('reading',scrollY>innerHeight*.54)
 if(hot){
  const anchor=$('[data-path="'+(hot.getBoundingClientRect().top<innerHeight*.34?'hot':'edition')+'"]')
  if(anchor!==active()){active()?.removeAttribute('aria-current');anchor.setAttribute('aria-current','location');underline(anchor)}
 }
}
addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(position)}},{passive:true})
new ResizeObserver(()=>underline(active())).observe(nav)
new ResizeObserver(position).observe($('main'))
addEventListener('hashchange',onLink)
addEventListener('storage',e=>{if(e.key==='dot-orbit-v2-collection'||e.key===null){
 const data=get('collection',[])
 saved=Array.isArray(data)?data.filter(n=>n&&typeof n.id==='string'):[]
 syncMarks();library.refresh()
}})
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
