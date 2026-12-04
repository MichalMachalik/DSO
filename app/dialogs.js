function answerSchemePicker(item) {
  const selected=item?.schemes||['presence'];
  return '<h3>Schémata odpovědí</h3><p class="small muted">Vyberte významové skupiny odpovědí. Volby se stejnou odpovědí se vzájemně nahrazují.</p><div class="stack scheme-picker">'+
    Object.entries(answerSchemes).map(([key,scheme])=>'<label class="outlined-card card-pad row small"><input type="checkbox" data-answer-scheme="'+key+'" '+(selected.includes(key)?'checked':'')+'><span>'+escapeHtml(scheme[0]+' = '+scheme[2].join(' / '))+'</span></label>').join('')+'</div>';
}
function categoryRadios(selected,exclude='') {
  return '<div class="radio-list" aria-label="Cílová kategorie">'+managedSections().filter(s=>s.key!==exclude).map(s=>'<label class="radio-row"><input type="radio" name="target-category" data-transfer-target value="'+s.key+'" '+(selected===s.key?'checked':'')+'/>'+svg(s.icon||'folderOutline')+'<span>'+escapeHtml(s.title)+'<small class="muted small" style="display:block">'+s.page+'. strana PDF</small></span></label>').join('')+'</div>';
}
function iconPicker(selected='buildingOutline') {
  return '<p class="small bold">Ikona</p><div class="icon-picker">'+['buildingOutline','roomOutline','stairsOutline','yardOutline','lightOutline','meterOutline','imageOutline','checklistOutline','folderOutline','home'].map((name,i)=>'<label aria-label="Ikona '+(i+1)+'"><input type="radio" name="object-icon" value="'+name+'" '+(name===selected?'checked':'')+'/>'+svg(name)+'</label>').join('')+'</div>';
}
function dialogContents() {
  const workspace=workspaceDialog();
  if(workspace)return workspace;
  const documents=documentsDialog();
  if(documents)return documents;
  const platform=platformDialog();
  if(platform)return platform;
  const confirm=(action,text,extra='')=>'<button class="button '+(action==='history-delete-confirm'?'button--danger':'')+'" data-action="'+action+'" '+extra+'>'+text+'</button>';
  if(state.dialog==='activation-scenarios') {
    return modal('Ukázka první aktivace','<p>Vyberte scénář. Vše probíhá s fiktivní instalačkou přímo v náhledu.</p><div class="stack activation-scenarios">'+
      [['first','První spuštění'],['used','Již použitá instalačka'],['offline','Spuštění bez internetu']].map(([key,label])=>
        '<button class="button button--outlined button--wide" data-action="demo-activation" data-key="'+key+'">'+label+'</button>').join('')+'</div>','','shieldOutline','Zavřít');
  }
  if(state.dialog==='notification-preview')return modal('Test upozornění DSO',`
    <article class="notification-preview">
      <button class="notification-body" data-action="notification-open">
        <span class="notification-brand">${svg('notification','icon icon--small')}DSO · Teď</span>
        <strong>Kontroly zítra</strong><span>Ukázkový objekt, Praha</span>
      </button>
      <button class="button button--text" data-action="notification-read">Označit jako přečtené</button>
    </article>`,'','bellOutline','Zavřít');
  if(state.dialog==='meter-without-photo') {
    const descriptions = {
      serial:'Výrobní číslo nemá přiloženou fotografii. Opravdu ho chcete uložit bez fotografie?',
      reading:'Stav / odečet nemá přiloženou fotografii. Opravdu ho chcete uložit bez fotografie?',
      full:'Celé měřidlo nebude mít přehledovou fotografii. Opravdu chcete snímání dokončit bez ní?',
    };
    return modal('Uložit bez fotografie?','<p>'+descriptions[state.meterScan.step]+'</p>',confirm('confirm-meter-step','Ano, uložit bez fotografie'),'','Vrátit se');
  }
  if(state.dialog==='meter-discard')return modal('Zahodit rozpracované snímání?','<p>Neuložené snímky a rozpoznané hodnoty budou odstraněny.</p>',confirm('discard-meter',state.meterScan.logout?'Zahodit a odhlásit':'Zahodit a vrátit se'),'','Pokračovat ve snímání');
  if(state.dialog==='transfer') {
    const item=managedItem(state.movingItem),source=managedSections().find(s=>s.items.some(i=>i.key===item.key));
    return modal('Přesunout objekt','<p class="supporting">'+escapeHtml(item.label)+'\nZ kategorie: '+escapeHtml(source.title)+'\n\nVyberte cílovou kategorii:</p>'+categoryRadios('',source.key)+'<p class="small muted">Objekt se přidá na konec cílové kategorie a převezme její stranu PDF. Rozpracované kontroly a hotové protokoly se nemění.</p><p class="dialog-error" role="alert"></p>',confirm('confirm-transfer','Přesunout','disabled'));
  }
  if(state.dialog==='rename'||state.dialog==='add-item') {
    const item=state.dialog==='rename'?managedItem(state.editingItem):null,source=managedSections().find(s=>s.items.some(i=>i.key===item?.key))||managedSections()[0];
    return modal(item?'Upravit objekt':'Nový objekt',outlinedField('object-name','Název objektu / co se kontroluje',item?.label||'','data-rename-item minlength="2" maxlength="80"')+'<h3>Vyberte kategorii objektu</h3>'+categoryRadios(source?.key)+((!item||item.key.startsWith('custom.'))?answerSchemePicker(item):'')+iconPicker(item?.icon)+'<p class="small muted">Změna platí pouze pro nové kontroly. Existující záznamy se nemění.</p><p class="dialog-error" role="alert"></p>',confirm('confirm-rename','Uložit'),item?.icon||'buildingOutline');
  }
  if(state.dialog==='category-editor') {
    const section=managedSections().find(s=>s.key===state.editingCategory);
    return modal(section?'Upravit kategorii':'Nová kategorie',outlinedField('category-name','Název kategorie',section?.title||'','data-category-name minlength="2" maxlength="60"')+'<p class="small bold">Strana PDF</p><div class="row">'+[1,2].map(page=>'<label class="radio-row"><input type="radio" name="pdf-page" value="'+page+'" '+(page===(section?.page||1)?'checked':'')+'/>'+page+'. strana</label>').join('')+'</div>'+iconPicker(section?.icon||'folderOutline')+'<p class="dialog-error" role="alert"></p>',confirm('confirm-category','Uložit'),'folderOutline');
  }
  if(state.dialog==='remove-template')return modal(state.removing.kind==='category'?'Smazat kategorii?':'Smazat objekt?','<p class="supporting">'+escapeHtml(state.removing.label)+'\n\nPoložka se přesune do koše a přestane se nabízet v nových kontrolách. Rozpracované kontroly a hotové protokoly zůstanou zachované.</p>',confirm('confirm-remove-template','Smazat'),'trashOutline');
  if(state.dialog==='history-delete') {
    const selected=demo.history.filter(i=>state.historySelection.includes(i.id));
    return modal('Smazat '+protocolCountLabel(selected.length)+'?','<p class="supporting">Smažou se právě vybrané protokoly.</p><div class="delete-preview">'+selected.map(i=>'<div class="ellipsis">• '+escapeHtml(i.protocol)+' – '+escapeHtml(i.address)+'</div>').join('')+'</div><p class="small text-danger">Odstraní se také odpovědi, fotografie a PDF tohoto protokolu.</p>',confirm('history-delete-confirm','Smazat natrvalo'),'trashOutline');
  }
  if(state.dialog==='history-date')return modal('Smazat od data',outlinedField('delete-date','Datum včetně',state.historyDeleteFromDate,'data-history-date',{type:'date'})+'<p class="small">V dalším kroku se zobrazí přesný seznam protokolů.</p>',confirm('history-date-confirm','Pokračovat',state.historyDeleteFromDate?'':'disabled'));
  if(state.dialog==='history-house-filter'||state.dialog==='history-date-filter') {
    const house=state.dialog==='history-house-filter',values=house?[...new Set(demo.history.map(i=>i.address))]:[...new Set(demo.history.map(i=>i.iso.slice(0,7)))];
    return modal(house?'Vybrat dům':'Vybrat období','<div class="radio-list">'+['',...values].map(v=>'<label class="radio-row"><input type="radio" name="history-filter" value="'+escapeHtml(v)+'" '+(v===(house?state.historyHouse:state.historyMonth)?'checked':'')+'/>'+escapeHtml(v||(house?'Všechny domy':'Všechna data'))+'</label>').join('')+'</div>',confirm('history-filter-confirm','Použít'));
  }
  if(state.dialog==='finish') {
    const incomplete=incompleteInspectionItems();
    const remaining=incomplete.length-7;
    return modal('Uzavřít neúplnou kontrolu?',
      '<p>'+incompleteCountLabel(incomplete.length)+'. Kontrolu lze uzavřít, ale hotový protokol už nepůjde změnit bez nové revize.</p>'+
      '<ul class="incomplete-items">'+incomplete.slice(0,7).map(item=>'<li>'+escapeHtml(item.label)+'</li>').join('')+'</ul>'+
      (remaining>0?'<p class="small">… a dalších '+remaining+'</p>':''),
      confirm('open-signature','Přesto pokračovat'),'error','Vrátit se ke kontrole');
  }
  if(state.dialog==='discard-signature')return modal('Zahodit neuložený podpis?','<p>Nakreslené tahy ještě nejsou součástí protokolu a budou odstraněny.</p>',confirm('discard-signature','Zahodit podpis'));
  if(state.dialog==='discard-photo')return modal('Zahodit změny fotografie?','<p class="supporting">Neuložené změny popisu a označení se zahodí.</p>',confirm('discard-photo','Zahodit a vrátit se'));
  if(state.dialog==='remove-photo')return modal('Odstranit fotografii?','<p class="supporting">Odstranit fotografii '+escapeHtml(state.removingPhoto)+' z rozpracované kontroly?</p>',confirm('confirm-remove-photo','Odstranit'),'trashOutline');
  if(state.dialog==='inspection-date'||state.dialog==='inspection-time') {
    const date=state.dialog==='inspection-date';
    return modal(date?'Datum kontroly':'Čas kontroly',outlinedField('inspection-datetime',date?'Datum':'Čas',date?state.inspectionDate:state.inspectionTime,'data-inspection-datetime',{type:date?'date':'time'}),confirm('confirm-inspection-datetime','OK'));
  }
  if(state.dialog==='document-menu')return modal('Možnosti protokolu','<button class="button button--outlined" data-action="share">'+svg('share')+'Sdílet PDF</button><button class="button button--outlined" data-action="download">'+svg('download')+'Uložit PDF</button><button class="button button--outlined" data-action="open-pdf-print">'+svg('printOutline')+'Vytisknout</button>','');
  return '';
}
