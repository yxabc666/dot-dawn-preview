/* Small, offline index of the editions present in this publication only. */
'use strict';
window.makeDawnLibrary=function({$, $$, ico, escape:esc, day, news, norm, read, showModal, closeModal, bookmarks, forget}){
 const root=document.documentElement,box=$('#locator'),query=$('.query input',box),deck=$('.results',box)
 const bar=$('.choices',box),counter=$('.result-info',box),back=$('.return-list')
 const all=(window.DotArchive||[]).slice().sort((a,b)=>b.day.localeCompare(a.day))
 const dates=new Set(all.map(n=>n.day))
 const current=news.map(n=>({...n,day}))
 let mode='',scope='',y=0,origin,opened=new Set()
 const valid=n=>n&&/^\d{4}-\d\d-\d\d$/.test(n.day)&&/^(lead|brief-story-\d+)$/.test(n.anchor)&&typeof n.title==='string'
 const key=n=>n.day+'#'+n.anchor
 const localId=n=>n.day===day?news.findIndex(p=>p.anchor===n.anchor):-1
 const dateLabel=d=>d.substring(5).replace('-','月')+'日'
 const place=n=>n.place?.[2]||'其他'
 const regions=[...new Set(news.map(place))]
 const url=n=>n.day+'.html?read=1#'+n.anchor
 const photo=i=>Number.isInteger(i)&&i>=0&&i<18?'<div aria-hidden="true" class="photo art-'+i+(i>=9?' extra':'')+'"><div style="--col:'+i%3+';--row:'+Math.floor((i%9)/3)+'"></div></div>':''
 function updateOpened(){
  for(const el of $$('[data-card]')){
   const on=opened.has(key(current[Number(el.dataset.card)]))
   el.classList.toggle('seen',on)
   if(on&&!$('.seen-mark',el))$('.photo',el).insertAdjacentHTML('beforeend','<span class="seen-mark">'+ico('check')+'已打开</span>')
  }
  for(const el of $$('[data-show]'))el.classList.toggle('seen',opened.has(key(current[Number(el.dataset.show)])))
 }
 try{const a=JSON.parse(sessionStorage.getItem('dot-opened-v2'));if(Array.isArray(a))opened=new Set(a)}catch{}
 updateOpened()
 function visit(i){
  opened.add(key(current[i]))
  try{sessionStorage.setItem('dot-opened-v2',JSON.stringify(Array.from(opened).slice(-240)))}catch{}
  updateOpened()
 }
 function highlighted(str,words){
  if(!words.length)return esc(str)
  const raw=String(str),clean=norm(raw)
  if(clean.length!==raw.length)return esc(raw)
  let ranges=[]
  for(const word of words.slice(0,12)){
   for(let at=clean.indexOf(word);at>=0;at=clean.indexOf(word,at+word.length))ranges.push([at,at+word.length])
  }
  let at=0,output=''
  for(const [i,j] of ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1])){
   if(i<at)continue
   output+=esc(raw.slice(at,i))+'<mark>'+esc(raw.slice(i,j))+'</mark>'
   at=j
  }
  return output+esc(raw.slice(at))
 }
 function choose(items){
  bar.hidden=items.length<2
  bar.innerHTML=items.map(([k,label])=>'<button type="button" data-scope="'+esc(k)+'" aria-pressed="'+(scope===k)+'">'+esc(label)+'</button>').join('')
  const active=$('[aria-pressed=true]',bar)
  if(active)bar.scrollLeft=active.offsetLeft-40
 }
 function render(restore=false){
  const q=norm(query.value),words=q?q.split(/\s+/):[],rows=[]
  const matches=s=>words.every(w=>norm(s).includes(w))
  const hit=s=>highlighted(s,words)
  const row=(hint,title,attrs,opts={})=>{
   const {image='',summary='',remove='',out=false,seen=false}=opts
   const tag=attrs.startsWith('href=')?'a':'button'
   const html='<'+tag+' '+attrs+' class="hit">'+image+'<span><small>'+esc(hint)+(seen?'　已打开':'')+'</small><b>'+hit(title)+'</b>'+(summary?'<span class="snippet">'+hit(summary)+'</span>':'')+'</span>'+ico(out?'upRight':'right')+'</'+tag+'>'
   rows.push(remove?'<div class="bookmark-row">'+html+'<button type="button" class="remove" data-remove="'+esc(remove)+'" title="取消收藏" aria-label="取消收藏 '+esc(title)+'">'+ico('mark')+'</button></div>':html)
  }
  const entry=(n,options={})=>{
   const i=localId(n)
   const attr=i>=0?'data-read="'+i+'"':'href="'+url(n)+'"'
   const desc=mode==='quick'?n.desc:q&&!matches(n.title+n.category)&&matches(n.desc||'')?n.desc:''
   const hint=(mode==='quick'?String(i+1).padStart(2,'0')+'　':mode==='saved'||scope==='week'?dateLabel(n.day)+'　':'')+n.category
   row(hint,n.title,attr,{image:photo(n.art),summary:desc,seen:opened.has(key(n)),...options})
  }
  if(mode==='quick'){
   for(const n of current)if(scope==='*'||place(n)===scope)entry(n)
  }else if(mode==='saved'){
   for(const n of bookmarks().filter(valid)){
    const source=all.find(s=>key(s)===key(n))||current.find(s=>key(s)===key(n))
    if(source&&source.title===n.title)entry(source,{remove:n.id})
    else if(!all.length&&n.day!==day)entry(n,{remove:n.id})
    else rows.push('<div class="bookmark-row"><p>'+esc(n.title)+'<br><small>此收藏不在当前归档</small></p><button type="button" class="remove" data-remove="'+esc(n.id)+'" aria-label="取消收藏">'+ico('mark')+'</button></div>')
   }
  }else if(scope==='week'){
   for(const n of all)if(matches(n.day+n.title+n.category+n.desc+n.source))entry(n)
  }else{
   for(const n of current)if(matches(n.title+n.category+n.desc+n.source))entry(n)
   if(q)for(const el of $$('.hot-title,.google-rows h3')){
    if(!matches(el.textContent))continue
    const board=el.closest('.hot-board'),source=el.closest('a')||$('a',el.closest('article'))
    if(!source)continue
    const hint=board?$('.hot-jumps a[href="#'+board.id+'"]')?.textContent:'Google 美国趋势'
    row(hint+' · 搜索词',el.textContent,'href="'+esc(source.href)+'" target="_blank" rel="noopener noreferrer"',{out:true})
   }
   const searchable=$$('.archive-entry,article[data-category],.brain-section')
   searchable.forEach((el,i)=>{
    if(!matches(el.textContent+($('time',el)?.dateTime||'')))return
    const title=$('.reader-archive-headline,h3,h4,h2',el)?.textContent
    if(title)row(el.matches('a')?$('time',el).textContent:el.dataset.category||'练脑计划',title,el.matches('a')?'href="'+esc(el.getAttribute('href'))+'"':'data-locate="'+i+'"')
   })
  }
  counter.hidden=false
  counter.textContent=mode==='quick'?rows.length+' 篇 · 点标题查看全文与来源':mode==='saved'?rows.length+' 篇 · 仅保存在当前浏览器':q?'找到 '+rows.length+' 条':scope==='week'?dates.size+' 期 · '+rows.length+' 篇':(news.length?'本期要闻':'当前栏目')
  const empty=mode==='saved'?'点文章旁的书签，就可以在这里接着读。':'没有匹配的内容。换个关键词试试。'
  const next=mode==='search'&&scope==='here'&&dates.size>1?'<button class="look-week" data-scope="week">搜索所有 '+dates.size+' 期 '+ico('right')+'</button>':''
  deck.innerHTML=rows.join('')||'<div class="no-results">'+ico(mode==='saved'?'mark':'search')+'<p>'+empty+'</p>'+next+'</div>'
  deck.scrollTop=restore?y:0
 }
 function tab(k,focus=false){
  scope=k
  const items=mode==='quick'?[['*','全部 '+news.length],...regions.map(r=>[r,r+' '+news.filter(n=>place(n)===r).length])]:mode==='search'&&dates.size>1?[['here',news.length?'本期与热搜':'当前栏目'],['week','全部 '+dates.size+' 期']]:[]
  choose(items);render()
  if(focus)$('[aria-pressed=true]',bar)?.focus({preventScroll:true})
 }
 function open(what,filter){
  mode=what;box.dataset.mode=mode;query.value=''
  $('.query',box).hidden=mode!=='search'
  query.placeholder=filter==='week'?'搜索全部刊期的标题、摘要和来源':news.length?'搜索本期新闻、热搜和趋势':'搜索当前栏目'
  $('#locator-title').textContent=mode==='saved'?'我的收藏':mode==='quick'?'本期速读':'搜索'
  tab(filter||(what==='quick'?'*':'here'))
  showModal(box)
  if(mode==='search')query.focus()
  requestAnimationFrame(()=>{const a=$('[aria-pressed=true]',bar);bar.scrollLeft=a?Math.max(0,a.offsetLeft-40):0})
 }
 function beforeRead(fromList,i){
  if(!fromList)return
  y=deck.scrollTop;origin=i
 }
 function restore(){
  // Keep pause active throughout a dialog-to-dialog transition.
  $('#reader').close()
  showModal(box,true)
  render(true)
  const old=$('[data-read="'+origin+'"]',deck)||$('[aria-pressed=true]',bar)||$('.quit',box)
  old.focus({preventScroll:true})
 }
 back.onclick=restore
 box.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.scope!=null){
   if(mode==='search')query.placeholder=b.dataset.scope==='week'?'搜索全部刊期的标题、摘要和来源':news.length?'搜索本期新闻、热搜和趋势':'搜索当前栏目'
   tab(b.dataset.scope,true)
  }
  if(b.dataset.remove){
   const j=$$('.remove',deck).indexOf(b)
   y=deck.scrollTop;forget(b.dataset.remove);render(true)
   const buttons=$$('.remove',deck)
   ;(buttons[Math.min(j,buttons.length-1)]||$('.quit',box)).focus({preventScroll:true})
  }
 })
 query.oninput=()=>render()
 query.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Enter')$('.hit,.look-week',deck)?.click()
  if(e.key==='ArrowDown'){e.preventDefault();$('.hit,.look-week',deck)?.focus()}
 }
 box.addEventListener('keydown',e=>{
  if(e.target.closest('.results')&&['ArrowDown','ArrowUp'].includes(e.key)){
   const a=$$('.results .hit,.results .look-week'),i=a.indexOf(e.target.closest('button,a'))
   const next=a[i+(e.key==='ArrowDown'?1:-1)]
   e.preventDefault();(next||(mode==='search'?query:e.key==='ArrowDown'?a[0]:a.at(-1)))?.focus()
  }
 })
 $('.find').onclick=()=>open('search')
 $('.saved').onclick=()=>open('saved')
 if(news.length){
  $('.quick').onclick=()=>open('quick')
  const region=$('.atlas-index')
  region.hidden=!news.some(n=>n.place?.[2])
  region.onclick=()=>open('quick',news[Number($('.primary').dataset.read)].place[2]||'*')
  document.addEventListener('dot:region',e=>{if(regions.includes(e.detail))open('quick',e.detail)})
 }
 const arch=$('.archive .sectionhead')
 if(arch&&all.length){
  const years=[...new Set(all.map(el=>el.day.slice(0,4)))].reverse()
  const stamp=$('span',arch)
  if(stamp)stamp.textContent=years.join('–')+' 年 · '+stamp.textContent
  const c=document.createElement('button')
  c.className='week-search'
  c.innerHTML=ico('search')+' 搜索 '+all.length+' 篇文章'
  c.onclick=()=>open('search','week')
  arch.append(c)
 }
 for(const el of $$('.archive-entry')){
  const d=$('time',el).dateTime,items=all.filter(n=>n.day===d)
  if(!items.length)continue
  const date=new Date(d+'T12:00:00Z'),week='日一二三四五六'[date.getUTCDay()]
  const time=$('time',el)
  const original=time.textContent
  time.innerHTML='<span>'+d.slice(8)+'</span><small>'+Number(d.slice(5,7))+' 月 · 周'+week+'</small>'
  time.setAttribute('aria-label',original+' 星期'+week)
  time.title=original
  $('b',el).textContent=$('b',el).textContent.replace('正式刊 ↗','原刊归档')
  el.insertAdjacentHTML('afterbegin',photo(items[0].art))
  el.insertAdjacentHTML('beforeend','<span class="archive-count">'+items.length+' 篇'+ico('right')+'</span>')
  el.classList.add('illustrated')
 }
 const preview=document.querySelector('footer span')
 if(preview&&all.length){
  const span=document.createElement('em')
  span.className='preview-note';span.textContent='独立预览'
  preview.append(span)
 }
 return {open,visit,photo,beforeRead,refresh(){if(box.open&&mode==='saved')render()}}
};
