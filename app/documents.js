
function photoSource(photo) {
  const path=String(photo?.src||'');
  return /^\.\.\/assets\/photos\/(?:items\/)?[a-z0-9-]+\.webp$/.test(path)?path:'../assets/photos/inside-hallway.webp';
}
function photoRotation(photo) {
  return [0,90,180,270].includes(photo.rotation)?photo.rotation:0;
}
function allPhotoStrokes(photo) {
  const stored=Array.isArray(photo.strokes)?photo.strokes:[];
  if(!photo.marked)return stored;
  const mark=Array.from({length:65},(_,i)=>{
    const angle=i*Math.PI*2/64;
    return [63+15*Math.cos(angle),47+15*Math.sin(angle)];
  });
  return [mark,...stored];
}
function rotatePhoto(photo) {
  photo.rotation=(photoRotation(photo)+90)%360;
  photo.strokes=allPhotoStrokes(photo).map(stroke=>stroke.map(([x,y])=>[100-y,x]));
  photo.marked=false;
}
function photoFrame(photo,alt='Ilustrační fotografie',editor=false) {
  const angle=photoRotation(photo),quarter=angle%180!==0;
  // All bundled demo photograph assets use the same 4:3 aspect ratio.
  const ratio=quarter?0.75:4/3, width=quarter?4/3*100:100, height=quarter?75:100;
  return `<div class="photo-frame" style="--frame-ratio:${ratio};--image-width:${width}%;--image-height:${height}%">
    <img src="${escapeHtml(photoSource(photo))}" alt="${escapeHtml(alt)}" style="transform:translate(-50%,-50%) rotate(${angle}deg)">
    <svg ${editor?'data-photo-canvas':''} class="photo-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Označení fotografie">${photoMarks(photo)}</svg>
  </div>`;
}
async function renderPhotoCanvas(photo) {
  const image=new Image();
  image.src=new URL(photoSource(photo),location.href).href;
  await image.decode();
  const angle=photoRotation(photo),quarter=angle%180!==0;
  const scale=Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight));
  const width=Math.round(image.naturalWidth*scale),height=Math.round(image.naturalHeight*scale);
  const canvas=document.createElement('canvas');
  canvas.width=quarter?height:width;
  canvas.height=quarter?width:height;
  const ctx=canvas.getContext('2d');
  ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle*Math.PI/180);
  ctx.drawImage(image,-width/2,-height/2,width,height);ctx.restore();
  ctx.strokeStyle='#ff3b30';ctx.lineWidth=Math.max(3,Math.min(canvas.width,canvas.height)*.012);
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const stroke of allPhotoStrokes(photo)){
    if(!stroke.length)continue;
    ctx.beginPath();
    for(let i=0;i<stroke.length;i++){
      const [x,y]=stroke[i],px=x/100*canvas.width,py=y/100*canvas.height;
      if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.stroke();
  }
  return canvas;
}
function orderedPhotos(inspection) {
  const photos=inspection?.photos||[],ordered=[];
  for(const id of inspection?.photoLayout||[]){
    const photo=photos.find(p=>p.id===id);
    if(photo&&!ordered.includes(photo))ordered.push(photo);
  }
  for(const photo of photos)if(!ordered.includes(photo))ordered.push(photo);
  return ordered;
}
function documentPages(entry,type='complete') {
  const inspection=entry.inspection;
  const pages=[];
  if(type!=='photos'){
    for(const number of [1,2]){
      const groups=(inspection?.inspectionSections||[]).filter(section=>section.enabled).map(section=>({title:section.title,
        rows:section.items.filter(item=>item.enabled&&item.page===number).map(item=>{
          const fields=item.fields.map(f=>[f.label,inspection.answers[item.key+':'+f.key]]).filter(([,value])=>value);
          return {label:displayItemLabel(item,inspection.answers),value:fields.map(([label,value])=>label+': '+value).join(' · ')||'Nevyplněno',
            note:inspection.notes[item.key]||'',photos:(inspection.photos||[]).filter(p=>p.itemKey===item.key).map(p=>p.id)};
        }),
      })).filter(section=>section.rows.length);
      pages.push({kind:'protocol',number,groups,signature:number===2?entry.signature:undefined});
    }
  }
  if(type!=='protocol'){
    const photos=orderedPhotos(inspection);
    const count=Math.max(1,Math.ceil(photos.length/4));
    for(let i=0;i<count;i++)pages.push({kind:'photos',number:i+1,count,photos:photos.slice(i*4,i*4+4)});
  }
  return pages;
}
function documentMeta(entry) {
  return {company:'UKÁZKOVÁ SPRÁVA OBJEKTŮ',address:entry.address,protocol:entry.protocol,date:entry.date,
    time:entry.inspection?.inspectionTime||'',technician:entry.technician||entry.inspection?.inspectionTechnician||'Ukázkový technik'};
}
function paperProtocol(entry,page) {
  const meta=documentMeta(entry);
  return `<article class="pdf-page paper-protocol" aria-label="Protokol · část ${page.number}">
    <div class="paper-header">
      <div class="paper-brand"><span class="paper-company-logo" aria-hidden="true"></span><span>${meta.company}</span></div>
      <div><strong>Záznam z místního šetření ze dne:</strong> <span>${escapeHtml(meta.date)} ${escapeHtml(meta.time)}</span><small>adresa objektu: ${escapeHtml(meta.address)}</small></div>
      <div class="paper-id">Číslo: ${escapeHtml(meta.protocol)} · část ${page.number}/2<small>Technik: ${escapeHtml(meta.technician)}</small></div>
    </div>
    <div class="paper-table">
    ${page.groups.map(group=>'<div class="paper-section">'+escapeHtml(group.title.toUpperCase())+'</div>'+group.rows.map(row=>
      '<div class="paper-row"><span>'+escapeHtml(row.label)+'</span><span>'+escapeHtml(row.value)+'</span><span>'+escapeHtml([row.note,row.photos.length?'Foto: '+row.photos.join(', '):''].filter(Boolean).join(' · '))+'</span></div>').join('')).join('')}
    </div>
    <div class="paper-footer"><span>Jméno technika: ${escapeHtml(meta.technician)}</span>
      ${page.signature?.length?'<div class="paper-sign"><span>Podpis technika:</span><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Podpis technika">'+signatureMarks(page.signature)+'</svg></div>':''}
      <span>${escapeHtml(meta.protocol)} · strana ${page.number}</span>
    </div>
  </article>`;
}
function photoItemLabel(inspection,photo) {
  return inspection?.inspectionSections?.flatMap(s=>s.items).find(item=>item.key===photo.itemKey)?.label||'Fotodokumentace';
}
function paperPhotos(entry,page) {
  const meta=documentMeta(entry);
  return `<article class="pdf-page paper-photolist" aria-label="Fotolist ${page.number}">
    ${!page.photos.length?'<div class="paper-empty"><h3>FOTODOKUMENTACE</h3><p>K protokolu '+escapeHtml(meta.protocol)+' nebyly pořízeny žádné fotografie.</p></div>':
    Array.from({length:4},(_,index)=>{
      const photo=page.photos[index];
      if(!photo)return '<div class="a6-slot empty-slot"></div>';
      return `<figure class="a6-slot protocol-photo"><div class="a6-card"><div class="paper-photo-space">${photoFrame(photo,'Ilustrační fotografie '+photo.id)}</div>
        <figcaption><strong>${escapeHtml(photo.id)} · ${escapeHtml(meta.protocol)}</strong><p>Objekt: ${escapeHtml(meta.address)}</p><p>Položka: ${escapeHtml(photoItemLabel(entry.inspection,photo))}</p><p>Popis: ${escapeHtml(photo.description||'Bez popisu')}</p><p>${escapeHtml(meta.date)} · ${escapeHtml(meta.technician)}</p></figcaption>
      </div></figure>`;
    }).join('')}
    <span class="photo-paper-footer">${escapeHtml(meta.protocol)} · fotodokumentace · list ${page.number}/${page.count}</span>
  </article>`;
}
function fitPaperTables() {
  for(const [selector,property] of [['.paper-table','--row-scale'],['.paper-photolist figcaption','--caption-scale']]){
    for(const element of app.querySelectorAll('.paper-holder:not([hidden]) '+selector)){
      element.style.setProperty(property,1);
      let scale=1;
      for(let attempt=0;attempt<6&&element.clientHeight>0&&element.scrollHeight>element.clientHeight+1;attempt++){
        scale*=Math.max(.55,(element.clientHeight/element.scrollHeight)*.98);
        element.style.setProperty(property,scale);
      }
    }
  }
}
function pdfViewerScreen() {
  const entry=currentProtocol();
  if(!entry)return historyScreen();
  const pages=documentPages(entry,state.historyDocumentType||'complete');
  const index=Math.max(0,Math.min(state.pdfPageIndex||0,pages.length-1));
  state.pdfPageIndex=index;
  return `<section class="screen pdf-viewer" data-screen="pdf">${topBar('Náhled PDF','Strana '+(index+1)+' z '+pages.length,{back:true})}
    <main class="scroll pdf-scroll">
      ${pages.map((page,i)=>'<div class="paper-holder" '+(i===index?'':'hidden')+'>'+(page.kind==='protocol'?paperProtocol(entry,page):paperPhotos(entry,page))+'</div>').join('')}
    </main>
    <footer class="pdf-controls">
      <div class="row row--between"><button class="pdf-nav-button" data-action="pdf-prev" aria-label="Předchozí strana" ${index===0?'disabled':''}>${svg('back')}</button><strong>Strana ${index+1} z ${pages.length}</strong><button class="pdf-nav-button" data-action="pdf-next" aria-label="Další strana" ${index===pages.length-1?'disabled':''}>${svg('arrow')}</button></div>
      <div class="pdf-actions"><button class="button button--outlined" data-action="download">${svg('downloadOutline')}Uložit</button><button class="button" data-action="print-pdf">${svg('printOutline')}Tisk</button><button class="button button--outlined" data-action="share">${svg('share')}Sdílet</button></div>
    </footer></section>`;
}
function openPhotoSheet() {
  state.sheetOrder=orderedPhotos(state).map(p=>p.id);
  state.sheetOriginal=JSON.stringify(state.sheetOrder);
  state.sheetPage=0;
  navigate('photo-sheet');
}
function photoSheetEditorScreen() {
  const count=Math.max(1,Math.ceil(state.sheetOrder.length/4));
  const index=state.sheetPage;
  return `<section class="screen" data-screen="photo-sheet">
    ${topBar('Upravit fotodokumentaci','Rozložení čtyř polí A6',{back:true,theme:false})}
    <main class="scroll"><div class="content sheet-editor">
      <p>Klepněte na jednu ze čtyř A6 pozic a v galerii vyberte fotografii, kterou na ni chcete umístit.</p>
      <div class="row row--between"><button class="button button--small" data-action="sheet-prev" ${index===0?'disabled':''}>Předchozí</button><strong>A4 ${index+1} / ${count}</strong><button class="button button--small" data-action="sheet-next" ${index===count-1?'disabled':''}>Další</button></div>
      <div class="sheet-grid">${Array.from({length:4},(_,i)=>{
        const slot=index*4+i,photo=state.photos.find(p=>p.id===state.sheetOrder[slot]);
        return `<button class="sheet-slot" aria-label="A6 pozice ${i+1}${photo?', '+photo.id:''}" data-action="sheet-select" data-index="${slot}" ${photo?'':'disabled'}>${photo?'<div class="sheet-photo-space">'+photoFrame(photo)+'</div><strong>'+escapeHtml(photo.id)+'</strong>':'Prázdná A6'}</button>`;
      }).join('')}</div>
    </div></main><footer class="sheet-footer"><button class="button button--wide" data-action="sheet-save">Uložit rozložení fotolistu</button></footer></section>`;
}
function sheetChanged() { return JSON.stringify(state.sheetOrder)!==state.sheetOriginal; }
function leaveSheet(logout=false,discard=false) {
  if(!discard&&sheetChanged()){
    state.sheetLogout=logout;openDialog('discard-sheet');return;
  }
  state.sheetOrder=null;
  if(logout)logOut();else back(true);
}
function documentsDialog() {
  if(state.dialog==='select-sheet-photo')return modal('Vyberte fotografii pro tuto A6 pozici',
    '<div class="sheet-picker">'+state.photos.map(photo=>'<button class="sheet-option" data-action="sheet-choose" data-key="'+photo.id+'"><div class="sheet-photo-space">'+photoFrame(photo)+'</div><strong>'+escapeHtml(photo.id)+'</strong></button>').join('')+'</div>','','imageOutline');
  if(state.dialog==='discard-sheet')return modal('Zahodit změnu rozložení?','<p>Neuložené pořadí fotografií ve fotodokumentaci bude odstraněno.</p>',confirmButton('discard-sheet',state.sheetLogout?'Zahodit a odhlásit':'Zahodit'),'','Pokračovat v úpravě');
  if(state.dialog==='print-pdf')return modal('Tisk','<p>Protokol má dvě A4 strany na šířku, fotolist čtyři A6 pozice na A4 na výšku.</p><p class="small muted">V ukázce lze stáhnout dokument pro tisk nebo otevřít tisk prohlížeče.</p>',
    confirmButton('download','Uložit PDF')+confirmButton('browser-print','Otevřít tisk'),'printOutline');
  return '';
}
async function documentsAction(action,target) {
  switch(action){
    case 'pdf-prev':case 'pdf-next':state.pdfPageIndex=Math.max(0,state.pdfPageIndex+(action==='pdf-next'?1:-1));render({reset:true});break;
    case 'print-pdf':openDialog('print-pdf');break;
    case 'open-pdf-print':navigate('pdf');openDialog('print-pdf');break;
    case 'browser-print':dismissDialog();window.print();break;
    case 'open-photo-sheet':openPhotoSheet();break;
    case 'sheet-prev':case 'sheet-next':state.sheetPage+=action==='sheet-next'?1:-1;render();break;
    case 'sheet-select':state.selectedSheetSlot=Number(target.dataset.index);openDialog('select-sheet-photo');break;
    case 'sheet-choose':{
      const first=state.selectedSheetSlot,second=state.sheetOrder.indexOf(target.dataset.key);
      if(first>=0&&first<state.sheetOrder.length&&second>=0){
        [state.sheetOrder[first],state.sheetOrder[second]]=[state.sheetOrder[second],state.sheetOrder[first]];
      }
      state.dialog=null;render();break;
    }
    case 'sheet-save':state.photoLayout=[...state.sheetOrder];stashInspection();leaveSheet(false,true);workspaceToast('Rozložení fotolistu uloženo');break;
    case 'discard-sheet':leaveSheet(state.sheetLogout,true);break;
    default:return false;
  }
  return true;
}
