
function accountsScreen() {
  const active=activeTechnicians(),inactive=demo.technicians.filter(t=>!t.active);
  const row=t=>`<article class="outlined-card list-row">${svg('badge')}<div class="flex-1"><h3>${escapeHtml(t.name)}</h3><p class="supporting">Aktivní účet</p></div>
    <button class="icon-button" data-action="edit-technician" data-key="${t.id}" aria-label="Upravit technika">${svg('penOutline')}</button>
    <button class="icon-button text-danger" data-action="remove-technician" data-key="${t.id}" aria-label="Odstranit technika" ${t===demo.technician?'disabled':''}>${svg('trashOutline')}</button></article>`;
  return mainShell({title:'Aktivní účty',active:'settings',classes:'content--tight',content:`
    <button class="button button--wide" data-action="add-technician">${svg('addPerson')}Přidat technika</button>
    ${active.map(row).join('')}
    ${inactive.length?'<h3>Neaktivní účty</h3>'+inactive.map(t=>'<article class="outlined-card list-row"><span class="flex-1">'+escapeHtml(t.name)+'</span><button class="button button--text" data-action="restore-technician" data-key="'+t.id+'">Obnovit</button></article>').join(''):''}`});
}
function buildingsScreen() {
  const row=b=>`<article class="outlined-card card-pad stack">
    <div class="row">${svg('buildingOutline')}<div class="flex-1"><h3>${escapeHtml(b.address)}</h3><p class="supporting">Interval ${b.intervalDays} dní · ${buildingDueInfo(b).label}</p></div>
    <button class="icon-button" data-action="building-editor" data-key="${b.id}" aria-label="Upravit dům">${svg('penOutline')}</button>
    <button class="icon-button text-danger" data-action="remove-building" data-key="${b.id}" aria-label="Odstranit dům">${svg('trashOutline')}</button></div>
    <button class="button button--text" data-action="building-categories" data-key="${b.id}">${svg('checklistOutline')}Vlastní kategorie a objekty</button></article>`;
  const inactive=demo.buildings.filter(b=>!b.active);
  return mainShell({title:'Domy',active:'settings',classes:'content--tight',content:`
    <button class="button button--wide" data-action="building-editor">${svg('addTask')}Přidat dům</button>
    ${activeBuildings().map(row).join('')}
    ${inactive.length?'<h3>Odstraněné domy</h3>'+inactive.map(b=>'<article class="outlined-card list-row"><span class="flex-1">'+escapeHtml(b.address)+'</span><button class="button button--text" data-action="restore-building" data-key="'+b.id+'">Obnovit</button></article>').join(''):''}`});
}
function backupScreen() {
  return mainShell({title:'Export a import',active:'settings',content:`
    <div><h2 class="admin-title">Export a import dat</h2><p>Šifrovaný soubor obsahuje ukázkové účty, kontroly, fotografie a nastavení. Vše probíhá v tomto prohlížeči.</p></div>
    ${demoPinHint}
    ${demoPinField('backup-password','Heslo zálohy (min. 8 znaků)','demo1234')}
    ${demoPinField('backup-repeat','Heslo znovu pro export','demo1234')}
    <button class="button" data-action="export-backup">${svg('uploadOutline')}Exportovat data</button>
    <section class="info-card"><h3>Bezpečnost před aktualizací</h3><p>Vytvoří a ověří lokální ukázkovou zálohu a uloží kontrolní otisk dat.</p><button class="button" data-action="prepare-update">Připravit bezpečný update</button></section>
    <button class="button button--outlined" data-action="import-backup">${svg('downloadOutline')}Importovat a sloučit data</button>
    <hr class="divider"><h3>Poslední zálohy</h3>
    ${state.backups.slice(-8).reverse().map(b=>'<article class="outlined-card list-row">'+svg('backupOutline')+'<div class="flex-1"><strong>'+escapeHtml(b.name)+'</strong><p class="small">'+escapeHtml(b.date)+' · '+Math.ceil(b.size/1024)+' kB · ověřeno: ano</p></div></article>').join('')||'<p class="supporting">Žádné ukázkové zálohy.</p>'}`});
}
function integrityScreen() {
  const result=state.integrityResult;
  return mainShell({title:'Kontrola dat',active:'settings',content:`<div><h2 class="admin-title">Kontrola integrity</h2><p>V Androidu ověřuje SQLite, originály fotografií a PDF. Zde lze ověřit kontrolní záznamy a přílohy ukázky.</p></div>
    <button class="button button--wide" data-action="run-integrity">${svg('checklistOutline')}Spustit kontrolu</button>
    ${result?'<section class="info-card"><h3>'+(result.healthy?'Ukázková data jsou v pořádku':'Nalezen problém')+'</h3><p>'+result.inspections+' kontrol · '+result.photos+' fotografií · '+result.documents+' protokolů</p>'+result.errors.map(error=>'<p>'+escapeHtml(error)+'</p>').join('')+'</section>':''}`});
}
function deviceScreen() {
  return mainShell({title:'Telefon',active:'settings',content:`<div><h2 class="admin-title">Telefon a instalační profil</h2><p>Ukázkové ověření konfigurace prohlížeče.</p></div>
    <section class="outlined-card card-pad stack"><h3>${state.diagnosticsRun?'Ukázková diagnostika dokončena':'Diagnostika telefonu'}</h3>
    ${state.diagnosticsRun?'<p>✓ Ukládání v prohlížeči</p><p>✓ Ukázkové dokumenty a fotografie</p><p>✓ '+(navigator.onLine?'Síť je dostupná':'Prohlížeč je offline')+'</p>':''}
    <button class="button" data-action="run-diagnostics">${svg('history')}Spustit znovu</button></section>
    <section class="outlined-card card-pad stack"><h3>Stav instalace</h3><p>✓ Přihlášení technika</p><p>✓ Technik</p><p>○ Fotoaparát · ukázka</p><p>${state.backups.length?'✓':'○'} Lokální ukázková záloha</p></section>`});
}
function printScreen() {
  return mainShell({title:'Tisk',active:'settings',content:'<h2 style="font-size:22px;line-height:28px">Nativní tisk Android</h2><section class="outlined-card card-pad stack">'+svg('printOutline')+'<p>Digitální Správa Objektů používá systémový tisk Androidu. Tiskárnu připojte v telefonu; aplikace pak nabídne stejné tiskárny jako ostatní aplikace.</p><p class="small">Protokol se otevře na A4 na šířku, fotodokumentace na A4 na výšku a kompletní PDF zachová orientaci jednotlivých stran.</p><button class="button button--wide" data-action="android-settings">Otevřít systémové nastavení tisku</button></section>'});
}

function licenseScreen() {
  return mainShell({title:'Firemní licence',active:'settings',content:`
    <div><h2 class="admin-title">Firemní licence DSO</h2><p>Identitu firmy lze změnit pouze podepsaným balíčkem vytvořeným interním nástrojem Aardvarkland.</p></div>
    <section class="info-card">
      <h3>Aktivní licence · 1 telefon</h3><p>Ukázková správa objektů</p><p>ID: DSO-DEMO-001</p><p>Moduly: backup, inspections, meters, pdf, photos, video</p>
    </section>
    <div><p class="bold">ID této instalace</p><p>${DEMO_INSTALLATION_ID}</p></div>
    <button class="button button--outlined button--wide" data-action="license-request">${svg('uploadOutline')}Vytvořit licenční žádost</button>
    <button class="button button--wide" data-action="license-import">${svg('shieldOutline')}Načíst podepsanou licenci</button>
  `});
}
