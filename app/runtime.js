function escapeHtml(value) { return String(value).replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char])); }
const INSPECTION_STORAGE_KEY='dso-public-demo-inspections-v1';
let storedWorkspaceRaw;
let workspaceLoadFailed = false;
let workspaceUnsaved = false;
let workspaceSaveError = '';
const workspaceReadError = 'Uložená data nelze načíst. Původní data nebudou přepsána.';
const workspaceWriteError = 'Změny se nepodařilo uložit do prohlížeče.';
const workspaceConflictError = 'Místní data byla změněna mimo tuto kartu. Původní data nebudou přepsána.';
function inspectionSnapshot() {
  return PreviewModel.copy({
    inspectionSections:state.inspectionSections,answers:state.answers,notes:state.notes,photos:state.photos,
    buildingId:state.buildingId,activeSection:state.activeSection,inspectionProtocol:state.inspectionProtocol,
    inspectionDate:state.inspectionDate,inspectionTime:state.inspectionTime,touched:Date.now(),
    inspectionAddress:state.inspectionAddress||getBuilding(state.buildingId)?.address||demo.draft.address,
    inspectionTechnician:state.inspectionTechnician||demo.technician.name,
    photoLayout:state.photoLayout||[],revisionOf:state.revisionOf||null,
  });
}
function loadInspectionWorkspace() {
  try {
    storedWorkspaceRaw = localStorage.getItem(INSPECTION_STORAGE_KEY);
    if (storedWorkspaceRaw === null) return null;
    const saved=JSON.parse(storedWorkspaceRaw);
    if(saved&&Array.isArray(saved.drafts)&&Array.isArray(saved.history)&&Number.isSafeInteger(saved.nextProtocol)&&saved.nextProtocol>=44)return saved;
  } catch { /* Preserve the unreadable value and report the error. */ }
  workspaceLoadFailed = true;
  workspaceSaveError = workspaceReadError;
  return null;
}
const restore=loadInspectionWorkspace();
state.inspectionProtocol=demo.draft.protocol;
state.inspectionId=null;
state.nextProtocol=restore?.nextProtocol??44;
state.photoSequence=restore?.photoSequence??state.photoSequence;
const savedInspections=new Map(restore?.drafts??[['draft',inspectionSnapshot()]]);
if(restore)demo.history=restore.history;
state.galleryEnabled=restore?.galleryEnabled===true;
state.savedNotifications=PreviewModel.restoreNotifications(restore?.notifications);
state.notifications=PreviewModel.copy(state.savedNotifications);
state.completedBuildings=new Set(Array.isArray(restore?.completedBuildings)
  ? restore.completedBuildings
  : demo.history.map(entry=>entry.inspection?.buildingId).filter(Boolean));
restoreWorkspace(restore);

function workspaceSnapshot() {
  return {
    drafts:[...savedInspections],history:demo.history,nextProtocol:state.nextProtocol,
    photoSequence:state.photoSequence,completedBuildings:[...state.completedBuildings],
    galleryEnabled:state.galleryEnabled,notifications:state.savedNotifications,
    formSections:state.formSections,trash:state.trash,customSequence:state.customSequence,
    buildings:demo.buildings,technicians:demo.technicians,reminderRead:state.reminderRead,
    videos:state.videos,backups:state.backups,galleryCopies:state.galleryCopies,systemSettings:state.systemSettings,revisionCounts:state.revisionCounts,
  };
}
function warnBeforeLeaving(event) {
  event.preventDefault();
  event.returnValue = '';
}

function updateWorkspaceStatus() {
  document.documentElement.toggleAttribute('data-workspace-unsaved', workspaceUnsaved);
  if (workspaceUnsaved) window.addEventListener('beforeunload', warnBeforeLeaving);
  else window.removeEventListener('beforeunload', warnBeforeLeaving);
  const indicator = app.querySelector('.saved-status');
  if (indicator) {
    indicator.innerHTML = workspaceSaveError ? svg('error')+'Neuloženo' : svg('check')+'Uloženo';
    indicator.classList.toggle('text-danger', Boolean(workspaceSaveError));
  }
  const screen = app.querySelector('.screen');
  if (!screen) return;
  let banner = screen.querySelector('.workspace-storage-error');
  if (!workspaceSaveError) {
    banner?.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('div');
    banner.className = 'workspace-storage-error';
    banner.innerHTML = '<p role="alert"></p><button type="button" class="button button--outlined" data-action="retry-workspace-save">Opakovat uložení</button>';
    const topbar = screen.querySelector('.topbar');
    if (topbar) topbar.after(banner);
    else screen.prepend(banner);
  }
  const message = workspaceSaveError + (workspaceUnsaved ? ' Změny zůstávají pouze v této kartě. Nezavírejte ji.' : '');
  const alert = banner.querySelector('[role="alert"]');
  if (alert.textContent !== message) alert.textContent = message;
}

function writeWorkspaceSnapshot(snapshot) {
  let current;
  try { current = localStorage.getItem(INSPECTION_STORAGE_KEY); }
  catch { throw new Error(workspaceWriteError); }
  if (workspaceLoadFailed) {
    // A failed initial read cannot authorize replacing any existing data.
    if (storedWorkspaceRaw !== undefined || current !== null) throw new Error(workspaceReadError);
    storedWorkspaceRaw = null;
    workspaceLoadFailed = false;
  }
  if (current !== storedWorkspaceRaw) {
    throw new Error(workspaceConflictError);
  }
  const serialized = JSON.stringify(snapshot);
  try { localStorage.setItem(INSPECTION_STORAGE_KEY, serialized); }
  catch { throw new Error(workspaceWriteError); }
  storedWorkspaceRaw = serialized;
  workspaceUnsaved = false;
  workspaceSaveError = '';
  updateWorkspaceStatus();
}

function saveInspectionWorkspace() {
  try {
    writeWorkspaceSnapshot(workspaceSnapshot());
    return true;
  } catch (error) {
    workspaceUnsaved = true;
    workspaceSaveError = error instanceof Error ? error.message : workspaceWriteError;
    updateWorkspaceStatus();
    return false;
  }
}

function workspaceToast(message) {
  if (!workspaceUnsaved && !workspaceSaveError) toast(message);
}
function stashInspection() {
  if(!state.inspectionId)return;
  savedInspections.set(state.inspectionId,inspectionSnapshot());
  saveInspectionWorkspace();
}
function openInspection(buildingId,id=buildingId) {
  if(!savedInspections.has(id)){requestInspection(buildingId);return;}
  const building=getBuilding(buildingId);
  Object.assign(state,{revisionOf:null,photoLayout:[],inspectionAddress:building?.address||'',inspectionTechnician:demo.technician.name},
    PreviewModel.copy(savedInspections.get(id)));
  state.inspectionId=id;
  state.inspectionOverview=true;
  stashInspection();
  navigate('inspection');
}
function openSignature() {
  state.signatureStrokes=[];
  navigate('signature');
}
function exitSignature(logout=false) {
  if(state.signatureStrokes.length) {
    state.signatureExitLogout=logout;
    openDialog('discard-signature');
  } else if(logout)logOut();
  else back(true);
}
function logOut() {
  stashInspection();
  state.inspectionId=null;
  state.previous=[];state.route='login';state.dialog=null;
  render({reset:true});
}
async function saveProtocolDocument(share=false) {
  const protocol=currentProtocol();
  if(!protocol)return;
  const type=state.historyDocumentType||'complete';
  const {renderProtocolPdf}=await import('./protocol-pdf.js?v=106-preview-5');
  const data=await renderProtocolPdf(protocol,documentPages(protocol,type));
  const filename=protocol.protocol+(type==='photos'?'-fotolist':type==='protocol'?'-protokol':'')+'.pdf';
  const file=new File([data],filename,{type:data.type});
  if(state.dialog)dismissDialog();
  if(share&&navigator.canShare?.({files:[file]})) {
    await navigator.share({title:protocol.protocol,files:[file]});
    return;
  }
  const url=URL.createObjectURL(data);
  const link=document.createElement('a');
  link.href=url;link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function finalizeInspection() {
  if(!state.inspectionId||!state.signatureStrokes.length)return;
  const saved=inspectionSnapshot();
  const building=demo.buildings.find(entry=>entry.id===saved.buildingId);
  const stats=inspectionStats(saved);
  const completedAt=Date.now();
  const entry={id:saved.inspectionProtocol,protocol:saved.inspectionProtocol,address:saved.inspectionAddress,
    technician:saved.inspectionTechnician,date:formatInspectionDate(saved.inspectionDate),iso:saved.inspectionDate,
    buildingId:saved.buildingId,completedAt,revisionOf:saved.revisionOf,
    defects:stats.defects,inspection:saved,signature:PreviewModel.copy(state.signatureStrokes)};
  demo.history.unshift(entry);
  state.completedBuildings.add(building.id);
  if(!saved.revisionOf) {
    building.lastCompletedAt=completedAt;
    building.dueDate=localDate(completedAt+building.intervalDays*86400000);
  }
  state.pdfPageIndex=0;
  savedInspections.delete(state.inspectionId);
  state.inspectionId=null;
  state.signatureStrokes=[];
  state.historyDocument=entry.id;
  state.historyDocumentType='complete';
  state.historyQuery='';state.historyHouse='';state.historyMonth='';
  state.previous=[{route:'dashboard',scrollTop:0},{route:'history',scrollTop:0}];
  state.route='pdf';state.dialog=null;
  saveInspectionWorkspace();
  render({reset:true});
  workspaceToast('Kontrola dokončena');
}
function render({reset=false,anchor,position}={}) {
  const scrollTop=position??(reset?0:app.querySelector('.scroll')?.scrollTop||0);
  setTheme(state.theme);
  state.notificationDirty=PreviewModel.notificationsDirty(state.notifications,state.savedNotifications);
  const screens={login:loginScreen,activation:activationScreen,dashboard:dashboardScreen,work:workScreen,reminders:workScreen,drafts:draftsScreen,history:historyScreen,settings:settingsScreen,notifications:notificationsScreen,categories:categoriesScreen,'photo-settings':photoSettingsScreen,inspection:currentInspectionScreen,signature:signatureScreen,photos:photoListScreen,'photo-edit':photoEditorScreen,'photo-source':photoSourceScreen,gallery:galleryScreen,'meter-scan':meterScanScreen,'meter-camera':meterCameraScreen,license:licenseScreen,pdf:pdfViewerScreen,'photo-sheet':photoSheetEditorScreen,'video-documentation':videoDocumentationScreen,'video-capture':videoCaptureScreen,accounts:accountsScreen,buildings:buildingsScreen,backup:backupScreen,integrity:integrityScreen,device:deviceScreen,print:printScreen};
  app.innerHTML=(screens[state.route]||loginScreen)();
  app.querySelector('.screen').insertAdjacentHTML('beforeend','<div class="system-navigation" aria-hidden="true"></div>');
  const scroller=app.querySelector('.scroll');
  if(scroller)scroller.scrollTop=scrollTop;
  if(anchor&&scroller) {
    let element=app.querySelector(anchor);
    if(element&&getComputedStyle(element).display==='contents')element=element.firstElementChild;
    if(element)scroller.scrollTop=Math.max(0,element.getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop-12);
  }
  if(state.route==='pdf')fitPaperTables();
  updateWorkspaceStatus();
  renderDialog();
}
function toast(message) {
  app.querySelector('.toast')?.remove();
  app.insertAdjacentHTML('beforeend','<div class="toast" role="status">'+escapeHtml(message)+'</div>');
  clearTimeout(toast.timer);
  toast.timer=setTimeout(()=>app.querySelector('.toast')?.remove(),3000);
}
function modal(title,body,actions,icon='',dismissLabel='Zrušit') {
  return '<div class="dialog-backdrop" data-backdrop><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">'+(icon?svg(icon,'icon dialog-icon'):'')+'<h2 id="dialog-title">'+escapeHtml(title)+'</h2><div class="dialog-body">'+body+'</div><div class="dialog-actions"><button class="button button--text" data-action="dismiss-dialog">'+escapeHtml(dismissLabel)+'</button>'+actions+'</div></section></div>';
}
function renderDialog() {
  const wasOpen=!!dialogRoot.firstElementChild;
  if(state.dialog&&!wasOpen)renderDialog.opener=document.activeElement;
  const content=dialogContents();
  dialogRoot.innerHTML=content;
  app.inert=!!content;
  if(content)dialogRoot.querySelector('input:not([readonly]),button')?.focus({preventScroll:true});
  else if(wasOpen&&renderDialog.opener?.isConnected)renderDialog.opener.focus({preventScroll:true});
}
function openDialog(name) { state.dialog=name; renderDialog(); }
function dismissDialog() { state.dialog=null; renderDialog(); }
function navigate(route) {
  if(route===state.route)return;
  state.previous.push({route:state.route,scrollTop:app.querySelector('.scroll')?.scrollTop||0});
  state.route=route;state.dialog=null;render({reset:true});
}
function photoChanged() { return state.photoDraft&&JSON.stringify(state.photoDraft)!==state.photoOriginal; }
function returnFromPhoto() {
  state.photoDraft=null;
  state.photoOriginal=null;
  state.photoDrawing=false;
  const next=state.galleryQueue?.shift();
  if(next) {
    beginPhoto(photoRecord(state.photoItemKey,next,'','album'),false);
    return;
  }
  while(['gallery','photo-source'].includes(state.previous.at(-1)?.route))state.previous.pop();
  back(true);
}
function back(force=false) {
  if(state.route==='signature'&&!force){exitSignature();return;}
  if(state.route==='photo-sheet'&&!force){leaveSheet();return;}
  if(state.route==='video-capture'&&!force){leaveVideo();return;}
  if(state.route==='meter-scan'&&!force){exitMeterScan();return;}
  if(state.route==='activation')state.activation=null;
  if(state.route==='photo-edit'&&!force) {
    if(photoChanged()){openDialog('discard-photo');return;}
    returnFromPhoto();return;
  }
  if(state.route==='inspection'&&!state.inspectionOverview) { state.inspectionOverview=true;render({reset:true});return; }
  const previous=state.previous.pop();
  state.route=previous?.route||(state.route==='dashboard'?'login':'dashboard');
  state.dialog=null;render({position:previous?.scrollTop||0});
}
function protocolCountLabel(count) { return count===1?'1 protokol':count<=4?count+' protokoly':count+' protokolů'; }
function templateChanged(sections,anchor) {
  saveManagedSections(sections);state.categoryVersion++;state.dialog=null;saveInspectionWorkspace();render({anchor});workspaceToast('Šablona upravena pro nové kontroly');
}
function updateNotificationButton() {
  state.notificationDirty=PreviewModel.notificationsDirty(state.notifications,state.savedNotifications);
  const button=app.querySelector('[data-action="save-notifications"]');
  if(button)button.disabled=!state.notificationDirty;
}
function confirmItemEditor() {
  const label=dialogRoot.querySelector('[data-rename-item]').value.trim();
  const target=dialogRoot.querySelector('[data-transfer-target]:checked')?.value;
  const icon=dialogRoot.querySelector('[name="object-icon"]:checked')?.value||'buildingOutline';
  if(label.length<2||label.length>80||!target)throw new Error('Vyplňte název (2–80 znaků) a vyberte kategorii.');
  const schemes=[...dialogRoot.querySelectorAll('[data-answer-scheme]:checked')].map(input=>input.dataset.answerScheme);
  let next;
  let key=state.editingItem;
  if(state.dialog==='add-item') {
    if(managedSections().flatMap(s=>s.items).some(i=>PreviewModel.normalize(i.label)===PreviewModel.normalize(label)))throw new Error('Objekt s tímto názvem už existuje.');
    next=PreviewModel.copy(managedSections());
    const section=next.find(s=>s.key===target);
    key='custom.item_'+state.customSequence++;
    section.items.push({key,label,page:section.page,enabled:true,icon,detail:'Poznámka',fields:schemeFields(schemes),schemes});
  } else {
    next=PreviewModel.renameItem(managedSections(),key,label);
    next=PreviewModel.transferItem(next,key,target);
    const item=next.flatMap(s=>s.items).find(i=>i.key===key);
    item.icon=icon;
    if(item.key.startsWith('custom.')){item.fields=schemeFields(schemes);item.schemes=schemes;}
  }
  templateChanged(next,'[data-managed-item="'+key+'"]');
}
function confirmCategoryEditor() {
  const title=dialogRoot.querySelector('[data-category-name]').value.trim();
  const page=Number(dialogRoot.querySelector('[name="pdf-page"]:checked').value);
  const icon=dialogRoot.querySelector('[name="object-icon"]:checked')?.value||'folderOutline';
  if(title.length<2||title.length>60)throw new Error('Název musí mít 2 až 60 znaků.');
  if(managedSections().some(s=>s.key!==state.editingCategory&&PreviewModel.normalize(s.title)===PreviewModel.normalize(title)))throw new Error('Kategorie s tímto názvem už existuje.');
  const next=PreviewModel.copy(managedSections());
  let section=next.find(s=>s.key===state.editingCategory);
  if(section) {
    if(section.page!==page)section.items.forEach(i=>i.page=page);
    Object.assign(section,{title,page,icon});
  } else {
    section={key:'custom_category_'+state.customSequence++,title,page,icon,enabled:true,items:[]};
    next.push(section);
  }
  templateChanged(next,'[data-category="'+section.key+'"]');
}
function photoRecord(itemKey,file,description='',sourceKind='camera') {
  return {sourceKind,id:'F'+String(state.photoSequence++).padStart(3,'0'),itemKey,src:'../assets/photos/'+file+'.webp',description,marked:false};
}
function beginPhoto(photo,pushRoute=true) {
  state.photoDraft=PreviewModel.copy({...photo,strokes:photo.strokes||[],rotation:photo.rotation||0});
  state.photoOriginal=JSON.stringify(state.photoDraft);
  state.photoDrawing=false;
  if(pushRoute)navigate('photo-edit');
  else {state.dialog=null;render({reset:true});}
}
function demoActivation(scenario,attempt=1) {
  const activation={scenario,attempt,busy:true};
  state.activation=activation;
  if(state.route==='activation')render();
  else navigate('activation');
  setTimeout(()=>{
    if(state.activation!==activation||state.route!=='activation')return;
    if(scenario==='first'||(scenario==='offline'&&attempt>1)) {
      back();
      toast('Ukázková instalačka byla aktivována');
    } else {
      activation.busy=false;
      render();
    }
  },1000);
}
function openMeterScan(key) {
  const item=state.inspectionSections.flatMap(section=>section.items).find(item=>item.key===key&&item.meter);
  if(!item)return;
  const saved={};
  for(const photo of state.photos.filter(photo=>photo.itemKey===key&&meterSteps.some(step=>step.key===photo.meterStep))) {
    saved[photo.meterStep]=photo;
  }
  state.meterScan={item:{...item,label:displayItemLabel(item)},step:'serial',value:state.answers[key+':serial']||'',captured:{},saved};
  navigate('meter-scan');
}
function selectMeterStep(step) {
  const scan=state.meterScan;
  scan.step=step;
  scan.value=state.answers[scan.item.key+':'+step]||'';
  render({reset:true});
}
function captureMeterSample(file,sourceKind='camera') {
  const scan=state.meterScan;
  scan.captured[scan.step]={src:'../assets/photos/'+file+'.webp',file,sourceKind};
  if(scan.step!=='full')scan.value=scan.step==='serial'?'DEMO-AB106':'1842,6';
  back(true);
}
function commitMeterStep() {
  const scan=state.meterScan,step=scan.step,key=scan.item.key;
  if(!meterCanSave(scan))return;
  if(step!=='full'){state.answers[key+':'+step]=scan.value.trim();rememberMeterField(key+':'+step,scan.value.trim());}
  if(scan.captured[step]) {
    const photo=photoRecord(key,scan.captured[step].file,meterSteps.find(entry=>entry.key===step).label,scan.captured[step].sourceKind);
    photo.meterStep=step;
    state.photos=state.photos.filter(entry=>entry.id!==scan.saved[step]?.id);
    state.photos=PreviewModel.savePhoto(state.photos,photo);
    scan.saved[step]=photo;
    if(state.galleryEnabled&&photo.sourceKind==='camera')state.galleryCopies.push(PreviewModel.copy(photo));
    delete scan.captured[step];
  }
  stashInspection();
  state.dialog=null;
  if(step==='full') {
    state.meterScan=null;
    back(true);
    workspaceToast('Měřidlo uloženo');
  } else selectMeterStep(step==='serial'?'reading':'full');
}
function exitMeterScan(logout=false,discard=false) {
  if(!discard&&meterStepChanged(state.meterScan)) {
    state.meterScan.logout=logout;
    openDialog('meter-discard');
    return;
  }
  state.meterScan=null;
  if(logout)logOut();
  else back(true);
}
function useGallery() {
  const allowed=state.galleryForMeter?[meterSample(state.meterScan)]:demoGallery.map(([file])=>file);
  const selected=[...app.querySelectorAll('[name="sample-photo"]:checked')].map(input=>input.value).filter(file=>allowed.includes(file));
  if(!selected.length)return;
  if(state.galleryForMeter) {
    captureMeterSample(selected[0],'album');
    return;
  }
  state.galleryQueue=selected.slice(1);
  beginPhoto(photoRecord(state.photoItemKey,selected[0],'','album'));
}
document.addEventListener('click',async event=>{
  if(!(event.target instanceof Element)||state.actionPending)return;
  if(event.target.matches('[data-backdrop]')){dismissDialog();return;}
  const route=event.target.closest('[data-route]');
  if(route){if(route.dataset.doc){state.historyDocument=route.dataset.doc;state.historyDocumentType=route.dataset.documentType||'complete';state.pdfPageIndex=0;}if(route.dataset.route==='categories')state.templateBuildingId=null;if(route.dataset.route==='work')state.reminderKind='';navigate(route.dataset.route);return;}
  const answer=event.target.closest('[data-answer]');
  if(answer){state.answers[answer.dataset.answer]=answer.dataset.value;stashInspection();render();return;}
  const target=event.target.closest('[data-action]');
  if(!target||target.disabled)return;
  const {action,key}=target.dataset;
  const pending=['login','save-technician','save-password','confirm-template-import','export-backup','prepare-update','confirm-backup-import','download','share','download-video','share-video'].includes(action);
  if(pending){state.actionPending=true;target.disabled=true;}
  try {
    if(await workspaceAction(action,target)||await documentsAction(action,target)||await platformAction(action,target))return;
    if(action==='retry-workspace-save') {
      if (saveInspectionWorkspace()) { render(); toast('Změny byly uloženy.'); }
    }
    else if(action==='theme'){setTheme(state.theme==='dark'?'light':'dark');render();}
    else if(action==='back')back();
    else if(action==='close')toast('Veřejnou ukázku lze zavřít v prohlížeči');
    else if(action==='logout'){
      if(state.route==='signature')exitSignature(true);
      else if(state.route==='photo-sheet')leaveSheet(true);
      else if(state.route==='video-capture')leaveVideo(true);
      else if(state.route==='meter-scan')exitMeterScan(true);
      else logOut();
    }
    else if(action==='activation-scenarios')openDialog(action);
    else if(action==='demo-activation'&&['first','used','offline'].includes(key))demoActivation(key);
    else if(action==='retry-activation'&&!state.activation.busy)demoActivation(state.activation.scenario,state.activation.attempt+1);
    else if(action==='dismiss-dialog')dismissDialog();
    else if(action==='test-notification')openDialog('notification-preview');
    else if(action==='notification-open'){
      state.workQuery='';state.reminderKind='';
      navigate('reminders');
    }
    else if(action==='notification-read'){
      dismissDialog();
      workspaceToast('Označeno jako přečtené');
    }
    else if(action==='share'||action==='download')await saveProtocolDocument(action==='share');
    else if(['password','document-menu'].includes(action)){
      if(action==='document-menu'){state.historyDocument=key;state.historyDocumentType='complete';state.pdfPageIndex=0;}
      openDialog(action);
    }
    else if(action==='clear-search'){state.workQuery='';render();app.querySelector('[data-work-search]').focus();}
    else if(action==='save-notifications'&&state.notificationDirty){
      state.savedNotifications=PreviewModel.copy(state.notifications);
      saveInspectionWorkspace();
      render();
      workspaceToast('Nastavení upozornění uloženo');
    }
    else if(action==='reset-notifications'){
      state.notifications=PreviewModel.defaultNotifications();
      state.savedNotifications=PreviewModel.defaultNotifications();
      saveInspectionWorkspace();
      render();
    }
    else if(action==='open-draft'&&savedInspections.has(key))openInspection(savedInspections.get(key).buildingId,key);
    else if(action==='open-reminder'){const b=demo.buildings.find(b=>b.id===target.dataset.building);state.workQuery=b.street+' '+b.number;navigate('work');}
    else if(action==='move-category')templateChanged(PreviewModel.moveSection(managedSections(),key,Number(target.dataset.direction)),'[data-category="'+key+'"]');
    else if(action==='move-item')templateChanged(PreviewModel.moveItem(managedSections(),key,Number(target.dataset.direction)),'[data-managed-item="'+key+'"]');
    else if(action==='transfer-item'){state.movingItem=key;openDialog('transfer');}
    else if(action==='confirm-transfer')templateChanged(PreviewModel.transferItem(managedSections(),state.movingItem,dialogRoot.querySelector('[data-transfer-target]:checked').value),'[data-managed-item="'+state.movingItem+'"]');
    else if(action==='edit-item'){state.editingItem=key;openDialog('rename');}
    else if(action==='add-item'){state.editingItem=null;openDialog('add-item');}
    else if(action==='confirm-rename')confirmItemEditor();
    else if(action==='add-category'||action==='edit-category'){state.editingCategory=key||null;openDialog('category-editor');}
    else if(action==='confirm-category')confirmCategoryEditor();
    else if(action==='remove-item'||action==='remove-category'){state.removing={key,kind:action==='remove-category'?'category':'item',label:action==='remove-category'?managedSections().find(s=>s.key===key).title:managedItem(key).label};openDialog('remove-template');}
    else if(action==='confirm-remove-template') {
      const next=PreviewModel.copy(managedSections()),r=state.removing;
      let entry;
      if(r.kind==='category'){const index=next.findIndex(s=>s.key===r.key);entry={kind:'category',index,data:next[index]};next.splice(index,1);}
      else {const section=next.find(s=>s.items.some(i=>i.key===r.key));const index=section.items.findIndex(i=>i.key===r.key);entry={kind:'item',category:section.key,index,data:section.items[index]};section.items.splice(index,1);}
      validateManagedSections(next);managedTrash().push(entry);templateChanged(next);
    }
    else if(action==='restore-template') {
      const index=Number(target.dataset.index),entry=managedTrash()[index],next=PreviewModel.copy(managedSections());
      if(entry.kind==='category')next.splice(Math.min(entry.index,next.length),0,PreviewModel.copy(entry.data));
      else {const section=next.find(s=>s.key===entry.category);if(!section)throw new Error('Nejprve obnovte původní kategorii.');section.items.splice(Math.min(entry.index,section.items.length),0,{...PreviewModel.copy(entry.data),page:section.page});}
      validateManagedSections(next);managedTrash().splice(index,1);templateChanged(next);
    }
    else if(action==='open-section'||action==='toggle-section'){state.inspectionOverview=false;state.activeSection=action==='open-section'?key:state.activeSection===key?null:key;render({anchor:'[data-inspection-section="'+key+'"]'});}
    else if(action==='reset-item'){Object.keys(state.answers).filter(k=>k.startsWith(key+':')).forEach(k=>delete state.answers[k]);delete state.notes[key];stashInspection();render();}
    else if(action==='scan-meter')openMeterScan(key);
    else if(action==='meter-step'&&!meterStepChanged(state.meterScan))selectMeterStep(key);
    else if(action==='meter-camera')navigate('meter-camera');
    else if(action==='capture-meter')captureMeterSample(meterSample(state.meterScan));
    else if(action==='meter-gallery'){state.galleryForMeter=true;navigate('gallery');}
    else if(action==='save-meter-step'&&meterCanSave(state.meterScan)){
      if(meterPhoto(state.meterScan))commitMeterStep();
      else openDialog('meter-without-photo');
    }
    else if(action==='confirm-meter-step')commitMeterStep();
    else if(action==='discard-meter')exitMeterScan(state.meterScan.logout,true);
    else if(action==='finish-demo') {
      const incomplete=incompleteInspectionItems();
      if(incomplete.length) {
        const first=state.inspectionSections.find(section=>section.enabled&&section.items.includes(incomplete[0]));
        state.activeSection=first.key;
        render({anchor:'[data-inspection-section="'+first.key+'"]'});
        openDialog('finish');
      } else openSignature();
    }
    else if(action==='open-signature')openSignature();
    else if(action==='clear-signature'){state.signatureStrokes=[];render();}
    else if(action==='discard-signature'){state.signatureStrokes=[];if(state.signatureExitLogout)logOut();else back(true);}
    else if(action==='finalize-inspection')finalizeInspection();
    else if(action==='inspection-date'||action==='inspection-time')openDialog(action);
    else if(action==='confirm-inspection-datetime') {
      const value=dialogRoot.querySelector('[data-inspection-datetime]').value;
      if(!value)throw new Error('Vyberte platnou hodnotu.');
      if(state.dialog==='inspection-date')state.inspectionDate=value;else state.inspectionTime=value;
      state.dialog=null;stashInspection();render();
    }
    else if(action==='all-photos'){state.photoItemKey=null;navigate('photos');}
    else if(action==='add-photo'){state.photoItemKey=key;navigate('photo-source');}
    else if(action==='edit-photo')beginPhoto(state.photos.find(p=>p.id===key));
    else if(action==='new-photo'){
      state.galleryQueue=[];
      beginPhoto(photoRecord(state.photoItemKey,state.photoItemKey.includes('water')?'water-meter':'inside-hallway'));
    }
    else if(action==='open-gallery'){state.galleryForMeter=false;navigate('gallery');}
    else if(action==='use-gallery')useGallery();
    else if(action==='photo-mark'){state.photoDrawing=!state.photoDrawing;render();}
    else if(action==='photo-clear'){state.photoDraft.marked=false;state.photoDraft.strokes=[];render();}
    else if(action==='photo-undo'){state.photoDraft.strokes.pop();render();}
    else if(action==='retake-photo'){
      const photo=state.photoDraft;
      beginPhoto({...photo,description:'',strokes:[],rotation:0,marked:false},false);
    }
    else if(action==='photo-rotate'){rotatePhoto(state.photoDraft);render();}
    else if(action==='cancel-photo'){if(photoChanged())openDialog('discard-photo');else returnFromPhoto();}
    else if(action==='discard-photo')returnFromPhoto();
    else if(action==='save-photo'){
      const isNew=!state.photos.some(photo=>photo.id===state.photoDraft.id);
      state.photos=PreviewModel.savePhoto(state.photos,state.photoDraft);
      if(isNew&&state.galleryEnabled&&state.photoDraft.sourceKind==='camera')state.galleryCopies.push(PreviewModel.copy(state.photoDraft));
      stashInspection();returnFromPhoto();workspaceToast('Fotografie uložena');
    }
    else if(action==='remove-photo'){state.removingPhoto=key;openDialog('remove-photo');}
    else if(action==='confirm-remove-photo'){state.photos=state.photos.filter(p=>p.id!==state.removingPhoto);state.dialog=null;stashInspection();render();}
    else if(action==='history-expand'){state.historyExpanded=state.historyExpanded.includes(key)?state.historyExpanded.filter(id=>id!==key):[...state.historyExpanded,key];render();}
    else if(action==='history-delete-mode'){state.historyDeleteMode=!state.historyDeleteMode;if(!state.historyDeleteMode)state.historySelection=[];render();}
    else if(action==='history-select-visible'){state.historySelection=filteredHistory().map(i=>i.id);render();}
    else if(action==='history-delete-open'&&state.historySelection.length)openDialog('history-delete');
    else if(action==='history-delete-from-date')openDialog('history-date');
    else if(action==='history-date-confirm') {
      state.historySelection=state.historyDeleteFromDate?demo.history.filter(i=>i.iso>=state.historyDeleteFromDate).map(i=>i.id):[];
      if(state.historySelection.length)openDialog('history-delete');else {dismissDialog();toast('Od zvoleného data není žádný protokol');}
    }
    else if(action==='history-delete-confirm'){const ids=new Set(state.historySelection);demo.history=demo.history.filter(i=>!ids.has(i.id));state.historySelection=[];state.historyDeleteMode=false;state.dialog=null;saveInspectionWorkspace();render();workspaceToast('Vybrané ukázkové protokoly odstraněny');}
    else if(action==='history-house-filter'||action==='history-date-filter')openDialog(action);
    else if(action==='history-filter-confirm') {const value=dialogRoot.querySelector('[name="history-filter"]:checked')?.value||'';if(state.dialog==='history-house-filter')state.historyHouse=value;else state.historyMonth=value;state.dialog=null;render();}
  } catch(error) {
    const message=error instanceof Error?error.message:'Změnu nelze provést.';
    const output=dialogRoot.querySelector('.dialog-error');
    if(output)output.textContent=message;else toast(message);
  } finally {
    if(pending){state.actionPending=false;if(target.isConnected)target.disabled=false;}
  }
});
document.addEventListener('change',event=>{
  const t=event.target;
  if(!(t instanceof HTMLInputElement))return;
  if(t.matches('[data-history-select]')){const id=t.dataset.historySelect;state.historySelection=t.checked?[...new Set([...state.historySelection,id])]:state.historySelection.filter(i=>i!==id);render();}
  if(t.matches('[data-notification-toggle]')){
    state.notifications[t.dataset.notificationToggle]=t.checked;
    state.savedNotifications[t.dataset.notificationToggle]=t.checked;
    if(!t.checked){
      if(t.dataset.notificationToggle==='enabled')state.reminderRead={};
      else if(reminderKinds.some(kind=>kind.key===t.dataset.notificationToggle))delete state.reminderRead[t.dataset.notificationToggle];
    }
    saveInspectionWorkspace();
    render();
  }
  if(t.matches('[data-system-pref]')){state.systemSettings[t.dataset.systemPref]=t.checked;saveInspectionWorkspace();}
  if(t.matches('[data-answer-scheme]')&&t.checked){
    const selected=answerSchemes[t.dataset.answerScheme][2];
    for(const input of dialogRoot.querySelectorAll('[data-answer-scheme]:checked'))if(input!==t&&answerSchemes[input.dataset.answerScheme][2].some(option=>selected.includes(option)))input.checked=false;
  }
  if(t.matches('[data-gallery-setting]')){
    state.galleryEnabled=t.checked;
    saveInspectionWorkspace();
  }
  if(t.name==='sample-photo')app.querySelector('[data-action="use-gallery"]').disabled=!app.querySelector('[name="sample-photo"]:checked');
  if(t.matches('[data-transfer-target]')){const button=dialogRoot.querySelector('[data-action="confirm-transfer"]');if(button)button.disabled=false;}
  if(t.matches('[data-category-toggle],[data-item-toggle]')) {
    const next=PreviewModel.copy(managedSections());
    const item=t.dataset.categoryToggle?next.find(s=>s.key===t.dataset.categoryToggle):next.flatMap(s=>s.items).find(i=>i.key===t.dataset.itemToggle);
    item.enabled=t.checked;
    try{templateChanged(next);}catch(error){t.checked=!t.checked;toast(error.message);}
  }
});
document.addEventListener('input',event=>{
  const t=event.target;
  if(!(t instanceof HTMLInputElement)&&!(t instanceof HTMLTextAreaElement))return;
  t.closest('.field')?.classList.toggle('is-empty',!t.value);
  if(t.matches('[data-field]')){
    state.answers[t.dataset.field]=t.value;
    rememberMeterField(t.dataset.field,t.value);
    const [key,field]=t.dataset.field.split(':');
    if(field==='name'){
      const item=state.inspectionSections.flatMap(s=>s.items).find(i=>i.key===key&&i.meter);
      if(item)t.closest('[data-inspection-item]').querySelector('h3').textContent=displayItemLabel(item);
    }
  }
  if(t.matches('[data-note]')){state.notes[t.dataset.note]=t.value;t.closest('.field').parentElement.querySelector('.field-support').textContent=t.value.length+'/140 znaků včetně mezer';}
  if(t.matches('[data-photo-description]'))state.photoDraft.description=t.value;
  if(t.matches('[data-video-note]'))state.videoDraft.note=t.value;
  if(t.matches('[data-meter-value]')){
    const scan=state.meterScan;
    scan.value=t.value;
    const canSave=meterCanSave(scan);
    app.querySelector('[data-action="save-meter-step"]').disabled=!canSave;
    app.querySelector('[data-meter-warning]').hidden=canSave;
    for(const chip of app.querySelectorAll('[data-action="meter-step"]')) {
      chip.disabled=chip.dataset.key!==scan.step&&meterStepChanged(scan);
    }
  }
  if(t.matches('[data-work-search]')){state.workQuery=t.value;app.querySelector('#work-results').innerHTML=workResults();app.querySelector('[data-action="clear-search"]').hidden=!t.value;}
  if(t.matches('[data-history-date]')){state.historyDeleteFromDate=t.value;dialogRoot.querySelector('[data-action="history-date-confirm"]').disabled=!t.value;}
  if(t.matches('[data-notification-input]')){state.notifications[t.dataset.notificationInput]=t.value===''?null:Number(t.value);updateNotificationButton();}
  if(t.matches('[data-action="history-search"]')){state.historyQuery=t.value;const position=t.selectionStart;render();const next=app.querySelector('[data-action="history-search"]');next.focus();next.setSelectionRange(position,position);}
  if(t.matches('[data-field],[data-note]')) {
    stashInspection();
    const stats=inspectionStats(),subtitle=app.querySelector('.topbar__title small');
    if(subtitle)subtitle.textContent=stats.completed+'/'+stats.total+' hotovo · '+stats.defects+' závad · '+state.photos.length+' foto';
    const footer=app.querySelector('.inspection-footer');
    if(footer){const remaining=footer.querySelector('small');remaining.textContent=incompleteCountLabel(stats.total-stats.completed);remaining.hidden=stats.completed===stats.total;footer.querySelector('.progress > span').style.setProperty('--progress',stats.completed/Math.max(1,stats.total)*100+'%');}
    for(const section of state.inspectionSections.filter(s=>s.enabled)) {
      const toggle=app.querySelector('[data-action="toggle-section"][data-key="'+section.key+'"]');
      if(!toggle)continue;
      const items=section.items.filter(i=>i.enabled),done=items.filter(i=>itemComplete(i)).length;
      toggle.querySelector('.status-pill').outerHTML=pill(done+'/'+items.length,done===items.length?'tertiary':'primary',done===items.length?'check':'clock');
    }
  }
});
let drawing=null;
function photoPoint(event,element) { const rect=element.getBoundingClientRect();return [Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100))]; }
document.addEventListener('pointerdown',event=>{
  const pad=event.target.closest?.('[data-signature-pad]');
  if(pad&&event.isPrimary&&event.button===0){
    drawing={id:event.pointerId,canvas:pad,points:[photoPoint(event,pad)],signature:true};
    pad.setPointerCapture(event.pointerId);event.preventDefault();return;
  }
  const canvas=event.target.closest?.('[data-photo-canvas]');
  if(!canvas||!state.photoDrawing||!state.photoDraft)return;
  if(state.photoDraft.strokes.length>=30){toast('Nejvýše 30 tahů v jedné úpravě');return;}
  drawing={id:event.pointerId,canvas,points:[photoPoint(event,canvas)]};
  canvas.setPointerCapture(event.pointerId);
  event.preventDefault();
});
document.addEventListener('pointermove',event=>{
  if(!drawing||drawing.id!==event.pointerId)return;
  if(drawing.points.length<1500)drawing.points.push(photoPoint(event,drawing.canvas));
  drawing.canvas.innerHTML=drawing.signature?signatureMarks([...state.signatureStrokes,drawing.points]):photoMarks({...state.photoDraft,strokes:[...state.photoDraft.strokes,drawing.points]});
});
document.addEventListener('pointerup',event=>{
  if(!drawing||drawing.id!==event.pointerId)return;
  drawing.points.push(photoPoint(event,drawing.canvas));
  if(drawing.signature) {
    if(drawing.points.some(([x,y])=>Math.hypot(x-drawing.points[0][0],y-drawing.points[0][1])>=.5))state.signatureStrokes.push(drawing.points);
  } else state.photoDraft.strokes.push(drawing.points);
  drawing=null;render();
});
document.addEventListener('pointercancel',()=>{if(drawing?.signature)drawing.canvas.innerHTML=signatureMarks(state.signatureStrokes);drawing=null;});
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&state.dialog){event.preventDefault();if(!state.actionPending)dismissDialog();}
  else if(event.key==='Escape'&&state.route==='signature'){event.preventDefault();exitSignature();}
  if(event.key==='Tab'&&state.dialog) {
    const controls=[...dialogRoot.querySelectorAll('button:not(:disabled),input:not(:disabled),select,textarea')].filter(e=>e.offsetParent!==null);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
});
window.addEventListener('storage', event => {
  if ((event.key === INSPECTION_STORAGE_KEY || event.key === null) && event.newValue !== storedWorkspaceRaw) {
    workspaceSaveError = workspaceConflictError;
    updateWorkspaceStatus();
  }
});
render();
setInterval(reminderTick,30000);
window.addEventListener('focus',reminderTick);
