
const buildingFeatures = {
  has_boiler_room:'Kotelna', has_pavlace:'Pavlače', has_attic:'Půda',
  has_cellars:'Sklepy', has_elevator:'Výtah', has_yard:'Dvůr',
  has_yard_buildings:'Stavby na dvoře (garáže, NB)', has_greenery:'Zeleň',
};
const itemFeatures = {
  'inside.boiler_contact':'has_boiler_room', 'exterior.pavlace':'has_pavlace',
  'common.attic':'has_attic', 'common.cellars':'has_cellars', 'common.elevator':'has_elevator',
  'yard.condition':'has_yard', 'yard.technical':'has_yard', 'yard.greenery':'has_greenery',
  'yard.buildings':'has_yard_buildings', 'lighting.cellar_a':'has_cellars', 'lighting.cellar_b':'has_cellars',
};
const meterKeys = ['water','electricity'].flatMap(kind=>Array.from({length:4},(_,i)=>'meters.'+kind+'_'+(i+1)));
const meterLabel = key => (key.includes('water')?'Vodoměr':'Elektroměr')+' č. '+key.split('_').at(-1);

function localDate(time=new Date()) {
  const date=new Date(time);
  return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
function localTime(time=new Date()) {
  const date=new Date(time);
  return String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0');
}
function addDays(day,days) {
  const date=new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
function dayDistance(from,to) {
  return Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);
}
function reminderDay(now=new Date(),settings=state.savedNotifications) {
  const day=localDate(now);
  const minute=now.getHours()*60+now.getMinutes();
  return minute<settings.rolloverHour*60+settings.rolloverMinute?addDays(day,-1):day;
}
function defaultBuildingFeatures(enabled=true) {
  return Object.fromEntries(Object.keys(buildingFeatures).map(key=>[key,enabled]));
}
function defaultMeters(enabled=true) {
  return Object.fromEntries(meterKeys.map(key=>[key,{enabled,name:'',serial:''}]));
}
function buildingAddress(building) {
  return [building.street+' '+building.number,[building.postalCode,building.city].filter(Boolean).join(', ')]
    .filter(Boolean).join(', ');
}
function activeBuildings() { return demo.buildings.filter(building=>building.active!==false); }
function getBuilding(id) { return demo.buildings.find(building=>building.id===id); }
function getTechnician(id) { return demo.technicians.find(technician=>technician.id===id); }
function activeTechnicians() { return demo.technicians.filter(technician=>technician.active!==false); }
function buildingDueInfo(building,now=new Date()) {
  if(!building.dueDate)return {label:'Nový záznam',tone:'primary',days:null,kind:null};
  const days=dayDistance(reminderDay(now),building.dueDate);
  if(days<0)return {label:(-days)+(-days===1?' den':' dní')+' po termínu',tone:'error',days,kind:'overdue'};
  if(days===0)return {label:'Kontrola dnes',tone:'tertiary',days,kind:'today'};
  if(days===1)return {label:'Kontrola zítra',tone:'primary',days,kind:'tomorrow'};
  return {label:'Kontrola za '+days+' dní',tone:'primary',days,kind:'tomorrow'};
}
const reminderKinds = [
  {key:'overdue',title:'Prošlé kontroly',tone:'error'},
  {key:'today',title:'Kontroly dnes',tone:'tertiary'},
  {key:'tomorrow',title:'Kontroly zítra',tone:'primary'},
];
function reminderBuildings(kind='',now=new Date()) {
  const n=state.savedNotifications;
  if(!n.enabled)return [];
  return activeBuildings().filter(building=>{
    const due=buildingDueInfo(building,now);
    return due.kind&&(!kind||due.kind===kind)&&n[due.kind]&&(due.days<=0||due.days===n.leadDays);
  });
}
function reminderFingerprint(kind,now=new Date()) {
  return reminderBuildings(kind,now).map(b=>b.id+'@'+b.dueDate+'@'+b.address).sort().join('|');
}
function reminderCards(now=new Date()) {
  const n=state.savedNotifications,day=reminderDay(now);
  return reminderKinds.flatMap(kind=>{
    const buildings=reminderBuildings(kind.key,now);
    if(!buildings.length)return [];
    const fingerprint=reminderFingerprint(kind.key,now);
    const read=state.reminderRead[kind.key];
    const repeatAfter=kind.key==='overdue'?n.repeatDays:1;
    if(read?.fingerprint===fingerprint&&(!n.repeatRead||dayDistance(read.day,day)<repeatAfter))return [];
    return [{...kind,buildings,fingerprint,day}];
  });
}
function markReminderRead(kind) {
  state.reminderRead[kind]={fingerprint:reminderFingerprint(kind),day:reminderDay()};
  saveInspectionWorkspace();
}
function sortedBuildings(buildings) {
  return [...buildings].sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||a.address.localeCompare(b.address,'cs'));
}
function restoreBuildingData(saved) {
  const today=reminderDay();
  const seeds=demo.buildings.map((b,i)=>({
    ...b,active:true,city:b.address.split(', ').at(-1),postalCode:'',
    intervalDays:30,features:defaultBuildingFeatures(),meters:defaultMeters(),
    dueDate:addDays(today,state.completedBuildings.has(b.id)?30:[0,1,-2][i]),
    contactName:'',contactPhone:'',accessNote:'',internalNote:'',customSections:[],customTrash:[],
  }));
  if(!Array.isArray(saved)||!saved.length)return seeds;
  return saved.filter(b=>b&&typeof b.id==='string'&&/^[a-z0-9-]+$/.test(b.id)&&typeof b.street==='string'&&typeof b.number==='string').map(b=>{
    const building={...b,active:b.active!==false,intervalDays:Number.isInteger(b.intervalDays)&&b.intervalDays>=1&&b.intervalDays<=3650?b.intervalDays:30,
      features:{...defaultBuildingFeatures(),...b.features},meters:{...defaultMeters(),...b.meters},
      customSections:restoreSections(b.customSections,[]),customTrash:Array.isArray(b.customTrash)?b.customTrash:[],
    };
    building.address=buildingAddress(building);
    return building;
  });
}
function restoreSections(value,fallback) {
  try { return validateImportedSections(value); } catch { return PreviewModel.copy(fallback); }
}
function validKey(value) {
  return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(value)&&!['constructor','prototype'].includes(value);
}
function templateText(value,limit) {
  if(typeof value!=='string'||value.length>limit||!value.trim())throw new Error('Neplatný text šablony.');
  return value;
}
function validateImportedSections(sections) {
  if(!Array.isArray(sections)||sections.length>70)throw new Error('Neplatný seznam kategorií.');
  const clean=sections.map(section=>{
    if(!section||!validKey(section.key)||![1,2].includes(section.page)||!Array.isArray(section.items)||section.items.length>80)throw new Error('Neplatná kategorie.');
    return {key:section.key,title:templateText(section.title,120),page:section.page,enabled:section.enabled!==false,
      icon:Object.hasOwn(icons,section.icon)?section.icon:'folderOutline',
      items:section.items.map(item=>{
        if(!item||!validKey(item.key)||![1,2].includes(item.page)||!Array.isArray(item.fields)||item.fields.length>25)throw new Error('Neplatný objekt.');
        const fields=item.fields.map(field=>{
          if(!field||!validKey(field.key)||!['text','date','choice'].includes(field.type))throw new Error('Neplatné pole.');
          const result={key:field.key,label:templateText(field.label,120),type:field.type};
          if(field.type==='choice'){
            if(!Array.isArray(field.options)||!field.options.length||field.options.length>20)throw new Error('Neplatné možnosti odpovědi.');
            result.options=field.options.map(option=>templateText(option,120));
          }
          return result;
        });
        if(new Set(fields.map(field=>field.key)).size!==fields.length)throw new Error('Duplicitní pole.');
        return {key:item.key,label:templateText(item.label,160),page:item.page,enabled:item.enabled!==false,
          icon:Object.hasOwn(icons,item.icon)?item.icon:'buildingOutline',
          fields,meter:meterKeys.includes(item.key)&&item.meter===true,
          detail:typeof item.detail==='string'?item.detail.slice(0,120):'Poznámka',
          help:typeof item.help==='string'?item.help.slice(0,240):'',
          schemes:Array.isArray(item.schemes)?item.schemes.filter(key=>Object.hasOwn(answerSchemes,key)):undefined,
        };
      }),
    };
  });
  return PreviewModel.validate(clean);
}
function restoreWorkspace(saved) {
  state.formSections=restoreSections(saved?.formSections,state.formSections);
  state.trash=Array.isArray(saved?.trash)?saved.trash:[];
  state.customSequence=Number.isSafeInteger(saved?.customSequence)&&saved.customSequence>0?saved.customSequence:1;
  demo.buildings=restoreBuildingData(saved?.buildings);
  demo.technicians=Array.isArray(saved?.technicians)&&saved.technicians.some(t=>t?.active!==false)
    ? saved.technicians : [{id:'tech-demo',name:'Ukázkový technik',role:'Technik',active:true,pinHash:null}];
  demo.technician=activeTechnicians()[0];
  seedArchivedInspections();
  state.templateBuildingId=null;
  state.reminderRead=saved?.reminderRead&&typeof saved.reminderRead==='object'?saved.reminderRead:{};
  state.reminderKind='';
  state.videos=Array.isArray(saved?.videos)?saved.videos:[];
  state.backups=Array.isArray(saved?.backups)?saved.backups:[];
  state.galleryCopies=Array.isArray(saved?.galleryCopies)?saved.galleryCopies:[];
  state.revisionCounts=saved?.revisionCounts&&typeof saved.revisionCounts==='object'?saved.revisionCounts:{};
  state.systemSettings={sound:true,vibration:true,highPriority:false,...saved?.systemSettings};
}
function managedSections() { return state.templateBuildingId?getBuilding(state.templateBuildingId).customSections:state.formSections; }
function managedTrash() { return state.templateBuildingId?getBuilding(state.templateBuildingId).customTrash:state.trash; }
function validateManagedSections(sections) {
  PreviewModel.validate(sections);
  if(state.templateBuildingId)PreviewModel.validate([...state.formSections,...sections]);
  else for(const building of demo.buildings)PreviewModel.validate([...sections,...building.customSections]);
}
function saveManagedSections(sections) {
  validateManagedSections(sections);
  if(state.templateBuildingId)getBuilding(state.templateBuildingId).customSections=sections;
  else state.formSections=sections;
}
function sectionsForBuilding(building) {
  const sections=PreviewModel.copy([...state.formSections,...building.customSections]);
  const counts=Object.fromEntries(['water','electricity'].map(kind=>[kind,meterKeys.filter(key=>key.includes(kind)&&building.meters[key]?.enabled).length]));
  for(const section of sections) {
    section.items=section.items.filter(item=>{
      if(item.meter)return building.meters[item.key]?.enabled!==false;
      const feature=itemFeatures[item.key];
      return !feature||building.features[feature]!==false;
    });
    for(const item of section.items.filter(item=>item.meter)) {
      const kind=item.key.includes('water')?'water':'electricity';
      if(counts[kind]<=1)item.fields=item.fields.filter(field=>field.key!=='name');
    }
  }
  return sections.filter(section=>section.items.some(item=>item.enabled));
}
function displayItemLabel(item,answers=state.answers) {
  const name=item.meter&&item.fields.some(field=>field.key==='name')?answers[item.key+':name']?.trim():'';
  return name?item.label.split(' – ')[0]+' – '+name:item.label;
}
function rememberMeterField(answerKey,value) {
  const [key,field]=answerKey.split(':');
  const meter=getBuilding(state.buildingId)?.meters[key];
  if(meter&&['name','serial'].includes(field)&&(field!=='serial'||value.trim()))meter[field]=value;
}
function seedArchivedInspections() {
  for(const entry of demo.history) {
    if(entry.inspection)continue;
    const b=demo.buildings.find(building=>building.address===entry.address);
    if(!b)continue;
    const answers={'outside.house_number:state':'Ano','outside.orientation_number:state':'Ano',
      'exterior.entrance_doors:functionality':'Funkční','exterior.entrance_doors:defect':'Ne',
      'inside.cleaning_record:present':'Ano','inside.cleaning_record:last_date':entry.iso,
      'meters.water_1:name':'Společné prostory','meters.water_1:serial':'DEMO-'+entry.id+'01','meters.water_1:reading':'1842,6'};
    const photos=[{id:'F001',itemKey:'exterior.entrance_doors',src:'../assets/photos/entrance-door.webp',description:'Ukázková fotodokumentace',marked:true}];
    entry.inspection={inspectionSections:PreviewModel.createSections(),answers,notes:{},photos,photoLayout:['F001'],buildingId:b.id,
      inspectionAddress:entry.address,inspectionDate:entry.iso,inspectionTime:'14:26',inspectionTechnician:'Ukázkový technik',inspectionProtocol:entry.protocol};
  }
}
function previousInspection(building) {
  return demo.history.filter(entry=>entry.inspection?.buildingId===building.id||entry.buildingId===building.id||entry.address===building.address)
    .sort((a,b)=>(b.completedAt||Date.parse(b.iso))-(a.completedAt||Date.parse(a.iso)))[0];
}
function beginInspection(buildingId,copyPrevious=false) {
  const building=getBuilding(buildingId);
  if(!building||!building.active)return;
  const existing=[...savedInspections].find(([,draft])=>draft.buildingId===buildingId&&!draft.revisionOf);
  if(existing){openInspection(buildingId,existing[0]);return;}
  const previous=previousInspection(building);
  const inspectionSections=sectionsForBuilding(building);
  const items=inspectionSections.filter(s=>s.enabled).flatMap(s=>s.items.filter(i=>i.enabled));
  const answers={},notes={};
  for(const item of items) {
    if(copyPrevious&&previous?.inspection) {
      for(const field of item.fields) {
        if(field.key==='reading'&&item.meter||item.key==='inside.cleaning_record'&&field.key==='last_date')continue;
        const value=previous.inspection.answers[item.key+':'+field.key];
        if(value!=null&&(!field.options||field.options.includes(value)))answers[item.key+':'+field.key]=value;
      }
      if(previous.inspection.notes[item.key])notes[item.key]=previous.inspection.notes[item.key];
    }
    if(item.meter)for(const field of ['name','serial']){
      const value=building.meters[item.key]?.[field]||previous?.inspection?.answers[item.key+':'+field];
      if(value)answers[item.key+':'+field]=value;
    }
  }
  const id='inspection-'+state.nextProtocol;
  const now=new Date();
  Object.assign(state,{inspectionSections,answers,notes,photos:[],photoLayout:[],buildingId,activeSection:null,revisionOf:null,
    inspectionAddress:building.address,inspectionTechnician:demo.technician.name,inspectionDate:localDate(now),inspectionTime:localTime(now),
    inspectionProtocol:'DSO-'+now.getFullYear()+'-'+String(state.nextProtocol++).padStart(4,'0'),inspectionId:id,inspectionOverview:true});
  stashInspection();
  navigate('inspection');
}
function requestInspection(buildingId) {
  const building=getBuilding(buildingId);
  if(!building)return;
  const existing=[...savedInspections].find(([,draft])=>draft.buildingId===buildingId&&!draft.revisionOf);
  if(existing){openInspection(buildingId,existing[0]);return;}
  const previous=previousInspection(building);
  if(previous){state.copyOffer={buildingId,entryId:previous.id};openDialog('copy-inspection');}
  else beginInspection(buildingId);
}
function createRevision(id) {
  const entry=demo.history.find(item=>item.id===id),building=getBuilding(entry?.inspection?.buildingId||entry?.buildingId)||demo.buildings.find(b=>b.address===entry?.address);
  if(!entry||!building)throw new Error('Objekt nebo protokol nebyl nalezen.');
  const previous=entry.inspection||{inspectionSections:sectionsForBuilding(building),answers:{},notes:{},photos:[]};
  const rootId=entry.revisionOf||entry.id;
  const existing=[...savedInspections].find(([,d])=>d.revisionOf===rootId);
  if(existing){openInspection(building.id,existing[0]);return;}
  const revisionId='revision-'+state.nextProtocol++;
  const revisions=demo.history.filter(item=>item.revisionOf===rootId).map(item=>Number(item.protocol.match(/-R(\d+)$/)?.[1])||0);
  const revisionCount=Math.max(0,Number(state.revisionCounts[rootId])||0,...revisions)+1;
  state.revisionCounts[rootId]=revisionCount;
  Object.assign(state,PreviewModel.copy(previous),{inspectionId:revisionId,buildingId:building.id,
    inspectionAddress:entry.address,revisionOf:rootId,inspectionProtocol:entry.protocol.replace(/-R\d+$/,'')+'-R'+revisionCount,
    inspectionOverview:true,activeSection:null});
  state.photoLayout=PreviewModel.copy(previous.photoLayout||[]);
  state.dialog=null;
  stashInspection();
  navigate('inspection');
}
const answerSchemes={
  presence:['Přítomnost','Stav',['Ano','Ne']],
  defects:['Závady','Závady',['Ano','Ne']],
  functionality:['Funkčnost','Funkčnost',['Funkční','Nefunkční']],
  absent:['Samostatná volba','Stav',['Není']],
  undamaged:['Poškození','Stav',['Nepoškozené','Poškozené']],
  condition:['Stav','Stav',['Nové','Zachovalé','Poškozené']],
  maintenance:['Údržba','Stav',['Udržované','Neudržované','Odložený odpad']],
  window:['Okna','Stav',['Dobrá','Nepoškozená','Poškozená']],
  pavlace:['Pavlače','Stav',['Dobré','Nepoškozené','Poškozené']],
  cleanliness:['Čistota','Stav',['Čisté','Odložený odpad']],
  mat:['Rohožka','Stav',['Není','Funkční','Poškozená']],
  mailbox:['Schránky','Stav',['Nové','Funkční','Poškozené']],
  preserved:['Stav','Stav',['Zachovalé','Poškozené']],
  yard:['Stav dvora','Stav',['Čistý','Neudržovaný','Odložený odpad']],
  technical:['Technický stav','Stav',['Zachovalý','Poškozený']],
  greenery:['Zeleň','Stav',['Udržovaná','Neudržovaná']],
  switch:['Vypínače','Stav',['Funkční','Poškozené']],
  lights:['Světla','Stav',['Všechna funkční','Některá světla nesvítí','Nefunkční komplet']],
  covers:['Kryty světel','Stav',['Jsou','Nejsou']],
  cellar:['Sklepní světla','Stav',['Funkční','Nefunkční komplet','Některá světla nesvítí']],
  distribution:['Rozvaděče','Stav',['Funkční','Uzavřené','Otevřené']],
  general:['Obecný stav','Stav',['V pořádku','Závada']],
};
function schemeFields(schemes) {
  return schemes.map(key=>{const s=answerSchemes[key];return {key:key==='defects'?'defect':key==='presence'?'state':'scheme_'+key,label:s[1],type:'choice',options:s[2]};});
}
function downloadDemoFile(data,name,type='application/json') {
  const file=data instanceof Blob?data:new Blob([data],{type});
  const url=URL.createObjectURL(file),link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportTemplate() {
  downloadDemoFile(JSON.stringify({format:'dso-preview-template',version:1,sections:managedSections()},null,2),'DSO-ukazkova-sablona.json');
  toast('Šablona exportována');
}
async function selectDemoFile(file) {
  if(!file||file.size>1024*1024)throw new Error('Vyberte soubor ukázky do 1 MB.');
  return JSON.parse(await file.text());
}
async function importTemplate(file) {
  const data=await selectDemoFile(file);
  if(data.format!=='dso-preview-template'||data.version!==1)throw new Error('Vyberte šablonu vytvořenou tímto náhledem.');
  const sections=validateImportedSections(data.sections);
  saveManagedSections(sections);
  managedTrash().splice(0);
  const max=sections.flatMap(s=>[s.key,...s.items.map(i=>i.key)]).reduce((result,key)=>Math.max(result,Number(key.match(/custom(?:_category_|\.item_)(\d+)$/)?.[1])||0),0);
  state.customSequence=Math.max(state.customSequence,max+1);
  saveInspectionWorkspace();
  dismissDialog();
  render({reset:true});
  workspaceToast('Šablona importována · nové kontroly');
}


function demoPinField(id,label,value='') {
  return outlinedField(id,label,value,'maxlength="64" autocomplete="off" aria-description="Použijte pouze zkušební heslo náhledu."',{type:'password'});
}
const demoPinHint='<p class="small muted">Ukázkové účty jsou uloženy jen v tomto prohlížeči. Použijte výhradně zkušební heslo.</p>';
async function pinDigest(pin,salt) {
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},material,256);
  return Array.from(new Uint8Array(bits),byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function setDemoPin(account,pin) {
  const salt=crypto.randomUUID();
  account.pinHash={salt,digest:await pinDigest(pin,salt)};
}
async function verifyDemoPin(account,pin) {
  if(!account?.pinHash)return pin==='1234';
  return await pinDigest(pin,account.pinHash.salt)===account.pinHash.digest;
}
function selectedTechnician(){ return getTechnician(state.editTechnicianId); }
function inputValue(id){ return document.getElementById(id)?.value.trim()||''; }
const demoDialogError='<p class="dialog-error" role="alert"></p>';
function confirmButton(action,label,extra='') {
  return '<button class="button" data-action="'+action+'" '+extra+'>'+escapeHtml(label)+'</button>';
}
async function saveTechnician() {
  const original=selectedTechnician();
  const name=inputValue('technician-name'),pin=inputValue('technician-pass'),repeat=inputValue('technician-pass-repeat');
  if(name.length<2||name.length>80||demo.technicians.some(t=>t!==original&&t.active&&PreviewModel.normalize(t.name)===PreviewModel.normalize(name)))throw new Error('Zadejte jedinečné jméno technika.');
  if(pin!==repeat||(!original||pin)&&pin.length<4)throw new Error('Zkušební heslo musí mít alespoň 4 znaky a obě hodnoty se musí shodovat.');
  const account=original||{id:'tech-'+crypto.randomUUID(),role:'Technik',active:true,pinHash:null};
  if(pin)await setDemoPin(account,pin);
  account.name=name;
  if(!original)demo.technicians.push(account);
  saveInspectionWorkspace();state.dialog=null;render();workspaceToast('Účet byl uložen');
}
async function changeDemoPassword() {
  const old=inputValue('current-password'),pin=inputValue('new-password'),repeat=inputValue('repeat-password');
  if(!await verifyDemoPin(demo.technician,old))throw new Error('Současné zkušební heslo nesouhlasí.');
  if(pin.length<4||pin!==repeat)throw new Error('Zadejte stejné nové zkušební heslo (nejméně 4 znaky).');
  await setDemoPin(demo.technician,pin);
  saveInspectionWorkspace();dismissDialog();workspaceToast('Heslo bylo změněno');
}
async function signInDemo() {
  const account=getTechnician(state.signInId)||activeTechnicians()[0];
  if(!account?.active||!await verifyDemoPin(account,inputValue('demo-password')))throw new Error('Nesprávné zkušební heslo.');
  demo.technician=account;
  saveInspectionWorkspace();
  state.dialog=null;state.previous=[];state.route='dashboard';render({reset:true});
}
function blankBuilding() {
  return {street:'',number:'',city:'',postalCode:'',intervalDays:30,active:true,features:defaultBuildingFeatures(false),
    meters:defaultMeters(false),dueDate:null,contactName:'',contactPhone:'',accessNote:'',internalNote:'',customSections:[],customTrash:[]};
}
function meterSeriesEditor(building,kind) {
  const keys=meterKeys.filter(key=>key.includes(kind));
  const label=kind==='water'?'Vodoměry':'Elektroměry';
  const count=keys.filter(key=>building.meters[key].enabled).length;
  return `<section class="stack meter-series" data-meter-series="${kind}" data-meter-count="${count}">
    <div class="outlined-card list-row">
      <span class="flex-1 bold">${label}</span>
      <button class="icon-button" data-action="meter-count" data-kind="${kind}" data-direction="-1" aria-label="Odebrat ${label.toLowerCase()}" ${!count?'disabled':''}>−</button>
      <strong data-meter-count-label>${count}</strong>
      <button class="icon-button" data-action="meter-count" data-kind="${kind}" data-direction="1" aria-label="Přidat ${label.toLowerCase()}" ${count===4?'disabled':''}>+</button>
    </div>
    ${keys.map((key,index)=>`<div class="meter-config stack" data-meter-index="${index+1}" ${index>=count?'hidden':''}>
      <div data-meter-name ${count<=1?'hidden':''}>${outlinedField('meter-name-'+key,meterLabel(key)+' – název',building.meters[key].name,'maxlength="60"')}</div>
      ${outlinedField('meter-serial-'+key,meterLabel(key)+' – výrobní číslo',building.meters[key].serial,'maxlength="40" autocapitalize="characters"')}
    </div>`).join('')}
  </section>`;
}
function stepMeterCount(kind,direction) {
  const series=dialogRoot.querySelector('[data-meter-series="'+kind+'"]');
  const count=Math.max(0,Math.min(4,Number(series.dataset.meterCount)+direction));
  series.dataset.meterCount=count;
  series.querySelector('[data-meter-count-label]').textContent=count;
  series.querySelector('[data-direction="-1"]').disabled=count===0;
  series.querySelector('[data-direction="1"]').disabled=count===4;
  for(const row of series.querySelectorAll('[data-meter-index]')){
    row.hidden=Number(row.dataset.meterIndex)>count;
    row.querySelector('[data-meter-name]').hidden=count<=1;
  }
}
function buildingEditorDialog() {
  const b=getBuilding(state.editBuildingId)||blankBuilding();
  const field=(id,label,value,attrs='',multiline=false)=>outlinedField('building-'+id,label,value,attrs,{multiline});
  return modal(b.id?'Upravit dům':'Nový dům',`
    <p class="small muted">Použijte výhradně fiktivní údaje.</p>
    ${field('street','Ulice',b.street,'maxlength="100"')}
    ${field('number','Číslo',b.number,'maxlength="20"')}
    ${field('city','Město',b.city,'maxlength="80"')}
    ${field('postal','PSČ',b.postalCode,'maxlength="12"')}
    ${outlinedField('building-interval','Interval kontroly ve dnech',b.intervalDays,'min="1" max="3650" inputmode="numeric"',{type:'number'})}
    <hr class="divider"><h3>Citlivé údaje — Technik je nevidí</h3>
    ${field('contact','Kontakt',b.contactName||'','maxlength="80"')}
    ${field('phone','Telefon',b.contactPhone||'','maxlength="30"')}
    ${field('access','Přístup / klíče',b.accessNote||'','maxlength="200"',true)}
    ${field('internal','Interní poznámka',b.internalNote||'','maxlength="200"',true)}
    <hr class="divider"><h3>Vybavení domu</h3>
    ${Object.entries(buildingFeatures).map(([key,label])=>'<label class="setting-row"><span>'+label+'</span><input class="switch" type="checkbox" data-building-feature="'+key+'" '+(b.features[key]?'checked':'')+'></label>').join('')}
    <hr class="divider"><h3>Měřidla objektu</h3>
    <p class="small muted">Výrobní čísla se předvyplní v nové kontrole. Odečty se nikdy nepřenášejí.</p>
    ${meterSeriesEditor(b,'water')}<hr class="divider">${meterSeriesEditor(b,'electricity')}
    ${demoDialogError}
  `,confirmButton('confirm-building','Uložit'),'buildingOutline');
}
function saveBuilding() {
  const original=getBuilding(state.editBuildingId);
  const street=inputValue('building-street'),number=inputValue('building-number'),city=inputValue('building-city'),postalCode=inputValue('building-postal');
  const intervalDays=Number(inputValue('building-interval'));
  if(!street||!number||!city||street.length>100||number.length>20||city.length>80)throw new Error('Vyplňte ulici, číslo domu a město.');
  if(!Number.isInteger(intervalDays)||intervalDays<1||intervalDays>3650)throw new Error('Interval musí být celé číslo 1 až 3650 dní.');
  const b=original||{...blankBuilding(),id:'house-'+crypto.randomUUID()};
  Object.assign(b,{street,number,city,postalCode,intervalDays,contactName:inputValue('building-contact'),contactPhone:inputValue('building-phone'),accessNote:inputValue('building-access'),internalNote:inputValue('building-internal')});
  for(const input of dialogRoot.querySelectorAll('[data-building-feature]'))b.features[input.dataset.buildingFeature]=input.checked;
  for(const kind of ['water','electricity']){
    const count=Number(dialogRoot.querySelector('[data-meter-series="'+kind+'"]').dataset.meterCount);
    meterKeys.filter(key=>key.includes(kind)).forEach((key,index)=>{
      b.meters[key]={enabled:index<count,name:inputValue('meter-name-'+key),serial:inputValue('meter-serial-'+key)};
    });
  }
  b.address=buildingAddress(b);
  if(original&&b.lastCompletedAt)b.dueDate=localDate(b.lastCompletedAt+intervalDays*86400000);
  if(!original)demo.buildings.push(b);
  state.dialog=null;saveInspectionWorkspace();render();workspaceToast('Dům byl uložen');
}
function workspaceDialog() {
  if(state.dialog==='login'){
    const account=getTechnician(state.signInId)||activeTechnicians()[0];
    return modal(account.name,demoPinHint+demoPinField('demo-password','Heslo',account.pinHash?'':'1234')+demoDialogError,confirmButton('login','Přihlásit','data-testid="login-button"'),'badge');
  }
  if(state.dialog==='add-technician'||state.dialog==='edit-technician'){
    const account=selectedTechnician();
    return modal(account?'Upravit technika':'Nový technik',
      demoPinHint+outlinedField('technician-name','Jméno technika',account?.name||'','maxlength="80"')+
      demoPinField('technician-pass',account?'Nové heslo (nepovinné)':'Heslo')+demoPinField('technician-pass-repeat','Heslo znovu')+
      '<p class="small">Odstraněním se účet skryje z aktivního seznamu. Hotové protokoly zůstanou zachované.</p>'+demoDialogError,confirmButton('save-technician','Uložit'));
  }
  if(state.dialog==='password')return modal('Změnit heslo',demoPinHint+demoPinField('current-password','Současné heslo',demo.technician.pinHash?'':'1234')+demoPinField('new-password','Nové heslo')+demoPinField('repeat-password','Nové heslo znovu')+demoDialogError,confirmButton('save-password','Uložit nové heslo'),'password');
  if(state.dialog==='building-editor')return buildingEditorDialog();
  if(state.dialog==='remove-building'||state.dialog==='remove-technician'){
    const house=state.dialog==='remove-building',entry=house?getBuilding(state.editBuildingId):selectedTechnician();
    return modal(house?'Odstranit dům?':'Odstranit technika?','<p>'+escapeHtml(house?entry.address:entry.name)+' bude skryt z aktivního seznamu. Hotové protokoly zůstanou v historii.</p>'+demoDialogError,confirmButton(house?'confirm-remove-building':'confirm-remove-technician','Odstranit'),'trashOutline');
  }
  if(state.dialog==='copy-inspection'){
    const entry=demo.history.find(i=>i.id===state.copyOffer.entryId),building=getBuilding(state.copyOffer.buildingId);
    return modal('Použít údaje z minulé kontroly?',
      '<p class="bold">'+escapeHtml(building.address)+'</p><p>Zdroj: '+escapeHtml(entry.protocol)+' · '+escapeHtml(entry.date)+'</p><hr class="divider"><p>Převezmou se vyplněné údaje a poznámky. Výrobní čísla a názvy měřidel zůstávají upravitelné.</p><p>• Fotografie se nepřevezmou<br>• Stavy a odečty měřidel se nepřevezmou<br>• Datum posledního úklidu se nepřevezme</p>',
      confirmButton('start-blank','Začít prázdnou')+confirmButton('start-copy','Převzít údaje'),'copy');
  }
  if(state.dialog==='revision')return modal('Vytvořit opravu jako novou revizi?','<p>Původní protokol zůstane v historii. Vznikne samostatná rozpracovaná revize s novým podpisem.</p>',confirmButton('confirm-revision','Vytvořit revizi'),'penOutline');
  if(state.dialog==='template-import')return modal('Import šablony','<p>Vyberte ukázkovou šablonu exportovanou z tohoto náhledu. Změna se použije pro nové kontroly.</p><input aria-label="Soubor šablony" type="file" accept=".json,application/json" data-template-file>'+demoDialogError,confirmButton('confirm-template-import','Importovat'));
  return '';
}
async function workspaceAction(action,target) {
  const {key}=target.dataset;
  switch(action) {
    case 'open-login': state.signInId=key;openDialog('login');break;
    case 'login': await signInDemo();break;
    case 'add-technician':case 'edit-technician':state.editTechnicianId=key||null;openDialog(action);break;
    case 'save-technician':await saveTechnician();break;
    case 'save-password':await changeDemoPassword();break;
    case 'remove-technician':state.editTechnicianId=key;openDialog(action);break;
    case 'confirm-remove-technician': {
      const account=selectedTechnician();
      if(account===demo.technician||activeTechnicians().length===1)throw new Error('Právě používaný účet nelze odstranit.');
      account.active=false;saveInspectionWorkspace();state.dialog=null;render();break;
    }
    case 'restore-technician':getTechnician(key).active=true;saveInspectionWorkspace();render();break;
    case 'building-editor':state.editBuildingId=key||null;openDialog(action);break;
    case 'confirm-building':saveBuilding();break;
    case 'meter-count':stepMeterCount(target.dataset.kind,Number(target.dataset.direction));break;
    case 'remove-building':state.editBuildingId=key;openDialog(action);break;
    case 'confirm-remove-building':getBuilding(state.editBuildingId).active=false;saveInspectionWorkspace();state.dialog=null;render();break;
    case 'restore-building':getBuilding(key).active=true;saveInspectionWorkspace();render();break;
    case 'building-categories':state.templateBuildingId=key;navigate('categories');break;
    case 'start-inspection':requestInspection(target.dataset.building);break;
    case 'start-copy':case 'start-blank':beginInspection(state.copyOffer.buildingId,action==='start-copy');break;
    case 'revision':state.revisionEntryId=key;openDialog(action);break;
    case 'confirm-revision':createRevision(state.revisionEntryId);break;
    case 'template-export':exportTemplate();break;
    case 'template-import':openDialog(action);break;
    case 'confirm-template-import':await importTemplate(dialogRoot.querySelector('[data-template-file]').files[0]);break;
    default:return false;
  }
  return true;
}
