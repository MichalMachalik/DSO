
const demoVideoUrl='../assets/demo-video.mp4';
const demoVideoSources='<source src="../assets/demo-video.webm" type="video/webm"><source src="'+demoVideoUrl+'" type="video/mp4">';
function videoDocumentationScreen() {
  const buildings=activeBuildings();
  const picked=buildings.find(b=>b.id===state.videoBuildingId)||buildings[0];
  return `<section class="screen" data-screen="video-documentation">${topBar('Video dokumentace',demo.technician.name,{back:true,theme:false})}
    <main class="scroll"><div class="content">
      <section class="outlined-card card-pad stack"><h3>Nové video</h3>
      ${buildings.length?'<label class="select-field">Objekt<select data-video-building>'+buildings.map(b=>'<option value="'+b.id+'" '+(picked?.id===b.id?'selected':'')+'>'+escapeHtml(b.address)+'</option>').join('')+'</select></label><button class="button button--wide" data-action="start-video">'+svg('videoOutline')+'Natočit video</button>':'<p>Nejdřív přidejte aktivní objekt v Nastavení.</p>'}</section>
      <h2 class="admin-title">Uložená videa</h2>
      ${state.videos.length?state.videos.map(video=>`<article class="outlined-card card-pad stack">
        <h3>${escapeHtml(video.address)}</h3><p class="small muted">${escapeHtml(video.date)} · 5 s · Ukázkový záznam</p>
        ${video.note?'<p>'+escapeHtml(video.note)+'</p>':''}
        <video class="demo-video" controls playsinline preload="none" poster="../assets/photos/inside-hallway.webp">${demoVideoSources}</video>
        <div class="row two-columns"><button class="button button--outlined button--small" data-action="download-video" data-key="${video.id}">${svg('downloadOutline')}Uložit</button><button class="button button--outlined button--small" data-action="share-video" data-key="${video.id}">${svg('share')}Sdílet</button></div>
        <button class="button button--text" data-action="delete-video" data-key="${video.id}">${svg('trashOutline')}Odstranit video</button>
      </article>`).join(''):'<p>Zatím zde není žádná video dokumentace.</p>'}
    </div></main></section>`;
}
function videoCaptureScreen() {
  const b=getBuilding(state.videoBuildingId),draft=state.videoDraft;
  return `<section class="screen" data-screen="video-capture">${topBar('Video dokumentace',b.address,{back:true,theme:false})}
    <main class="scroll"><div class="content">
      <p>Video pořídí systémový fotoaparát telefonu. Do PDF ani fotolistu se nevkládá.</p>
      <p class="small muted">Náhled používá pětisekundový ilustrační klip.</p>
      ${draft?`<video class="demo-video" controls playsinline preload="metadata">${demoVideoSources}</video>
        <p class="small muted">Délka: 5 s · Formát: MP4</p>
        ${outlinedField('video-note','Poznámka',draft.note,'data-video-note maxlength="140"',{multiline:true})}
        <p class="small muted">Po uložení bude video dostupné ke stažení nebo sdílení.</p>
        <div class="two-columns"><button class="button button--outlined" data-action="discard-video-open">Zahodit</button><button class="button" data-action="save-video">Uložit</button></div>`:
        '<button class="button button--wide" data-action="capture-video">'+svg('videoOutline')+'Natočit video</button>'}
    </div></main></section>`;
}
function openVideoDocumentation() {
  state.videoBuildingId=getBuilding(state.buildingId)?.active?state.buildingId:activeBuildings()[0]?.id;
  navigate('video-documentation');
}
function leaveVideo(logout=false,discard=false) {
  if(state.videoDraft&&!discard){state.videoLogout=logout;openDialog('discard-video');return;}
  state.videoDraft=null;
  if(logout)logOut();else back(true);
}
function videoName(record) {
  return 'DSO-video-'+record.id.slice(-10)+'.mp4';
}
async function saveDemoVideo(record,share=false) {
  const response=await fetch(demoVideoUrl);
  if(!response.ok)throw new Error('Ukázkový klip se nepodařilo načíst.');
  const file=new File([await response.blob()],videoName(record),{type:'video/mp4'});
  if(share&&navigator.canShare?.({files:[file]})){
    await navigator.share({title:'DSO video',files:[file]});
  } else downloadDemoFile(file,file.name,'video/mp4');
}

function notificationCenterDialog() {
  const settings=state.savedNotifications,now=new Date(),cards=reminderCards(now);
  const time=String(settings.hour).padStart(2,'0')+':'+String(settings.minute).padStart(2,'0');
  return modal('Upozornění DSO',
    '<p class="small muted">Ukázková oznámení · '+(hasDueNotifications()?'Denní připomenutí v ':'Naplánováno na ')+time+' · Stav k '+localDate(now)+' '+localTime(now)+'</p>'+
    (cards.length?cards.map(card=>`<article class="notification-preview" data-reminder-card="${card.key}">
      <button class="notification-body" data-action="open-reminder-group" data-key="${card.key}">
        <span class="notification-brand">${svg('notification','icon icon--small')}DSO · ${time}</span>
        <strong>${card.key==='tomorrow'&&settings.leadDays>1?'Kontroly za '+settings.leadDays+' dní':card.title} · ${card.buildings.length}</strong>
        ${sortedBuildings(card.buildings).slice(0,settings.limit).map(b=>'<span>'+escapeHtml(b.address)+' · '+escapeHtml(buildingDueInfo(b,now).label)+'</span>').join('')}
        ${card.buildings.length>settings.limit?'<span>+ '+(card.buildings.length-settings.limit)+' dalších</span>':''}
      </button>
      <button class="button button--text" data-action="read-reminder-group" data-key="${card.key}">Označit jako přečtené</button>
    </article>`).join(''):'<p>Žádná nepřečtená upozornění.</p>'),
    '', 'bellOutline','Zavřít');
}
function hasDueNotifications() {
  const current=new Date(),settings=state.savedNotifications;
  return current.getHours()*60+current.getMinutes()>=settings.hour*60+settings.minute;
}
function reminderTick() {
  const when=reminderDay()+'|'+localTime()+'|'+hasDueNotifications();
  if(when===state.reminderRefresh)return;
  state.reminderRefresh=when;
  if(['dashboard','work','reminders','notifications','buildings'].includes(state.route)&&!state.dialog&&!document.activeElement?.matches('input,textarea,select'))render();
  else if(state.dialog==='notification-center')renderDialog();
}

function backupPassword() { return app.querySelector('#backup-password')?.value||''; }
const backupFormat='dso-demo-backup';
async function sha256(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
function bytes64(bytes) {
  let result='';
  for(const byte of new Uint8Array(bytes))result+=String.fromCharCode(byte);
  return btoa(result);
}
function from64(text) { return Uint8Array.from(atob(text),char=>char.charCodeAt(0)); }
async function backupKey(password,salt) {
  const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:100000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function exportDemoBackup(update=false) {
  const password=backupPassword(),repeat=app.querySelector('#backup-repeat')?.value;
  if(password.length<8||password!==repeat)throw new Error('Zadejte stejné ukázkové heslo (nejméně 8 znaků).');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const snapshot=new TextEncoder().encode(JSON.stringify(workspaceSnapshot()));
  const key=await backupKey(password,salt);
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,snapshot);
  const verification=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,encrypted);
  if(await sha256(snapshot)!==await sha256(verification))throw new Error('Zálohu se nepodařilo ověřit.');
  const envelope=JSON.stringify({format:backupFormat,version:1,salt:bytes64(salt),iv:bytes64(iv),data:bytes64(encrypted)});
  const name=(update?'DSO-demo-pred-aktualizaci-':'DSO-demo-zaloha-')+localDate()+'.json';
  state.backups.push({name,date:localDate()+' '+localTime(),size:envelope.length,digest:await sha256(new TextEncoder().encode(envelope))});
  if (!saveInspectionWorkspace()) {
    state.backups.pop();
    render();
    return;
  }
  downloadDemoFile(envelope,name);
  render();
  workspaceToast(update?'Ukázková záloha před aktualizací ověřena':'Ukázková záloha vytvořena a ověřena');
}
async function restoreDemoBackup() {
  const file=dialogRoot.querySelector('[data-backup-file]').files[0],password=inputValue('backup-import-password');
  if(!file||file.size>5*1024*1024)throw new Error('Vyberte soubor ukázkové zálohy do 5 MB.');
  const text=await file.text(),digest=await sha256(new TextEncoder().encode(text));
  if(!state.backups.some(b=>b.digest===digest))throw new Error('Vyberte ověřenou zálohu vytvořenou v tomto náhledu.');
  const record=JSON.parse(text);
  if(record.format!==backupFormat||record.version!==1)throw new Error('Neplatný formát zálohy.');
  let data;
  try{
    const key=await backupKey(password,from64(record.salt));
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(record.iv)},key,from64(record.data));
    data=JSON.parse(new TextDecoder().decode(clear));
  } catch { throw new Error('Heslo nesouhlasí nebo je záloha poškozená.'); }
  if(!Array.isArray(data.drafts)||!Array.isArray(data.history)||!Number.isSafeInteger(data.nextProtocol))throw new Error('Neplatná data ukázkové zálohy.');
  // Restore only a file previously created and hash-verified in this browser.
  data.backups=state.backups;
  writeWorkspaceSnapshot(data);
  location.reload();
}
function runDemoIntegrity() {
  const inspections=[...savedInspections.values(),...demo.history.map(e=>e.inspection).filter(Boolean)];
  const photos=inspections.flatMap(i=>i.photos||[]);
  const errors=[];
  for(const inspection of inspections){
    if(new Set((inspection.photos||[]).map(p=>p.id)).size!==(inspection.photos||[]).length)errors.push('Duplicitní fotografie');
    if(!Array.isArray(inspection.inspectionSections))errors.push('Chybí šablona kontroly');
  }
  if(photos.some(p=>photoSource(p)!==p.src))errors.push('Neplatná fotografie');
  state.integrityResult={healthy:!errors.length,inspections:inspections.length,photos:photos.length,documents:demo.history.length,errors};
  render();
}
function platformDialog() {
  if(state.dialog==='notification-center')return notificationCenterDialog();
  if(state.dialog==='discard-video')return modal('Zahodit neuložené video?','<p>Pořízené video a jeho poznámka nebudou uloženy.</p>',confirmButton('discard-video',state.videoLogout?'Zahodit a odhlásit':'Zahodit a vrátit se'),'','Pokračovat');
  if(state.dialog==='delete-video')return modal('Odstranit video?','<p>Ukázkové video bude odstraněno z místního seznamu.</p>',confirmButton('confirm-delete-video','Odstranit'),'trashOutline');
  if(state.dialog==='dictation')return modal('Hlasová poznámka','<p>Ukázka rozpoznání řeči</p>'+outlinedField('voice-note','Rozpoznaný text','Při kontrole zjištěna závada na vybavení.','maxlength="140"',{multiline:true})+'<p class="small muted">Tento text lze upravit před vložením do poznámky.</p>',confirmButton('insert-dictation','Použít text'),'mic');
  if(state.dialog==='backup-import')return modal('Importovat a sloučit data','<p>Vyberte zašifrovanou ukázkovou zálohu vytvořenou v tomto prohlížeči. Obnova nahradí ukázková data uloženým stavem.</p>'+demoPinField('backup-import-password','Ukázkové heslo zálohy','demo1234')+'<input type="file" accept=".json,application/json" aria-label="Soubor zálohy" data-backup-file>'+demoDialogError,confirmButton('confirm-backup-import','Obnovit zálohu'),'backupOutline');
  if(state.dialog==='license-demo-import')return modal('Načíst podepsanou licenci','<p>Ukázka načtení fiktivní firemní licence DSO pro jeden telefon.</p><section class="info-card"><h3>Ukázková správa objektů</h3><p>Všechny ukázkové moduly</p></section>',confirmButton('confirm-demo-license','Načíst ukázkovou licenci'),'shieldOutline');
  if(state.dialog==='android-notification-settings'){
    const prefs=state.systemSettings;
    return modal('Zvuk, vibrace a priorita v Androidu',
      '<p class="small muted">Ukázka nastavení systémového kanálu DSO · Kontroly</p>'+
      [['sound','Zvuk'],['vibration','Vibrace'],['highPriority','Vysoká priorita']].map(([key,label])=>'<label class="setting-row"><span>'+label+'</span><input type="checkbox" class="switch" data-system-pref="'+key+'" '+(prefs[key]?'checked':'')+'></label>').join(''),
      '', 'bellOutline','Hotovo');
  }
  if(state.dialog==='android-print-settings')return modal('Systémové nastavení tisku','<p>Ukázka výběru tiskárny</p><div class="outlined-card card-pad stack"><strong>Uložit jako PDF</strong><p class="small">A4 · Automatická orientace podle dokumentu</p></div>','','printOutline','Hotovo');
  return '';
}
async function platformAction(action,target) {
  const {key}=target.dataset;
  switch(action){
    case 'video':openVideoDocumentation();break;
    case 'start-video':{
      const selected=app.querySelector('[data-video-building]')?.value;
      if(!getBuilding(selected)?.active)throw new Error('Vyberte aktivní objekt.');
      state.videoBuildingId=selected;
      state.videoDraft=null;navigate('video-capture');break;
    }
    case 'capture-video':state.videoDraft={note:''};render();break;
    case 'save-video':{
      const building=getBuilding(state.videoBuildingId);
      const video={id:crypto.randomUUID(),buildingId:building.id,address:building.address,note:state.videoDraft.note,date:localDate()+' '+localTime()};
      state.videos.unshift(video);saveInspectionWorkspace();leaveVideo(false,true);workspaceToast('Ukázkové video uloženo');break;
    }
    case 'discard-video-open':state.videoLogout=false;openDialog('discard-video');break;
    case 'discard-video':leaveVideo(state.videoLogout,true);break;
    case 'delete-video':state.removingVideo=key;openDialog('delete-video');break;
    case 'confirm-delete-video':state.videos=state.videos.filter(v=>v.id!==state.removingVideo);saveInspectionWorkspace();state.dialog=null;render();break;
    case 'download-video':case 'share-video':{
      const record=state.videos.find(v=>v.id===key);
      if(!record)return true;
      await saveDemoVideo(record,action==='share-video');break;
    }
    case 'notification-center':openDialog('notification-center');break;
    case 'read-reminder-group':markReminderRead(key);renderDialog();break;
    case 'open-reminder-group':state.reminderKind=key;state.workQuery='';navigate('reminders');break;
    case 'dictation':state.dictationKey=key;openDialog('dictation');break;
    case 'insert-dictation':state.notes[state.dictationKey]=inputValue('voice-note').slice(0,140);stashInspection();state.dialog=null;render();break;
    case 'export-backup':await exportDemoBackup(false);break;
    case 'prepare-update':await exportDemoBackup(true);break;
    case 'import-backup':openDialog('backup-import');break;
    case 'confirm-backup-import':await restoreDemoBackup();break;
    case 'run-integrity':runDemoIntegrity();break;
    case 'run-diagnostics':state.diagnosticsRun=true;render();toast('Kontrola ukázkového profilu dokončena');break;
    case 'license-request':downloadDemoFile(JSON.stringify({format:'dso-preview-license-request',installation:DEMO_INSTALLATION_ID,company:'Ukázková správa objektů'},null,2),'DSO-UKAZKA-licencni-zadost.json');toast('Ukázková licenční žádost vytvořena');break;
    case 'license-import':openDialog('license-demo-import');break;
    case 'confirm-demo-license':dismissDialog();toast('Ukázková licence načtena');break;
    case 'android-settings':openDialog(state.route==='print'?'android-print-settings':'android-notification-settings');break;
    default:return false;
  }
  return true;
}
