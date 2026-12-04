# DSO · Digitální správa objektů

**Offline-first property inspections · evidence integrity · reproducible reports**

[![Open the DSO inspection preview](readme-assets/open-preview.svg)](https://michalmachalik.github.io/DSO/)

[Interactive preview](https://michalmachalik.github.io/DSO/) · [Engineering overview](#architecture) · [Verification](#verification-and-delivery) · [Local development](#local) · [Česky](#cesky)

DSO is a commissioned native Android application for field inspections of buildings. A technician records equipment condition, meter readings and photographic evidence, signs the inspection on the device and produces PDF documentation. Once activated, the core inspection workflow operates offline.

This repository is the **public, interactive implementation of the V106 workflow**, using fictional buildings, technicians and inspection records. It is not the native Android source tree or the production activation service. The browser preview implements meaningful domain behavior and generates downloadable documents; it does not merely display screenshots.

## Overview

| Capability | Design objective |
| :--- | :--- |
| Field inspection | Complete structured inspections without requiring a network connection for everyday work. |
| Evidence capture | Associate photographs, captions, annotations and meter readings with the relevant inspection. |
| Historical consistency | Preserve the checklist and recorded values that belonged to a particular inspection. |
| Corrections | Create a separately signed revision instead of silently rewriting an earlier report. |
| Repeat visits | Carry forward appropriate equipment identity while requiring new observations. |
| Document generation | Produce PDF reports and photo sheets from the inspection data. |
| Recovery | Demonstrate encrypted export, verification and restore of local inspection data. |

## Architecture

### Product context

The native application separates local inspection data from installation activation. The diagrams describe responsibilities and data flows, not a claim that the private implementation follows a particular framework or package structure.

~~~mermaid
flowchart LR
    T["Technician / administrator"] --> A["Android application<br/>Kotlin · Compose"]
    A --> W["Inspection workflow"]
    W --> R[("Room / SQLite<br/>Inspection records and relationships")]
    W --> V["App-private storage<br/>Photos and PDF documents"]
    R -. "Metadata and hashes" .-> V
    W --> P["PDF generation<br/>Android PDF APIs · PDFBox"]
    P --> V
    A --> B["Encrypted local backup"]
    A -->|"First activation · HTTPS"| C["Cloudflare Worker"]
    C --> D[("D1 · Activation records")]
~~~

Routine inspection records remain on the device. Activation has a different purpose and lifecycle from inspection persistence. In particular, the ability to activate an installation is not evidence that a specific report is complete or authentic.

### Public preview architecture

The browser implementation is deliberately isolated from customer data and production services. It retains the inspection, document and revision workflows while substituting local demonstrations for hardware- and server-dependent capabilities.

~~~mermaid
flowchart TD
    G["GitHub Pages"] --> S["Static application shell"]
    S --> U["Screens · dialogs · workspace"]
    U --> M["Template and inspection model"]
    M --> L[("Browser-local state<br/>Drafts · history · preferences")]
    U --> F["Document composition"]
    M --> F
    F --> P["PDF renderer<br/>pdf-lib · fontkit"]
    P --> O["Downloadable PDF"]
    L --> B["Backup / restore<br/>Web Crypto"]
    S --> C["Service worker"]
    U --> X["Local activation, camera,<br/>OCR and notification demonstrations"]
~~~

| Component | Responsibility |
| :--- | :--- |
| [app/model.js](app/model.js) | Checklist identity, category ordering, item transfers, capacity and field validation. |
| [app/workspace.js](app/workspace.js) | Inspection workspace and persistence-oriented interactions. |
| [app/core.js](app/core.js), [app/runtime.js](app/runtime.js) | Shared runtime, navigation, application state and behavior. |
| [app/screens.js](app/screens.js), [app/dialogs.js](app/dialogs.js), [app/features.js](app/features.js) | Interaction surfaces and feature workflows. |
| [app/admin.js](app/admin.js) | Demonstration administration and template-related interactions. |
| [app/documents.js](app/documents.js) | Document view, photo ordering and composition. |
| [app/protocol-pdf.js](app/protocol-pdf.js) | Actual PDF rendering, including text layout, signatures and photographs. |
| [app/platform.js](app/platform.js) | Simulated platform functions, local backup and integrity checks. |
| [sw.js](sw.js) | Service worker for the published browser preview. |

## Domain model and invariants

A property, an inspection, a checklist template and a signed report are distinct concepts. Treating them as interchangeable mutable form data would make historical inspections unreliable.

### Inspection lifecycle

~~~mermaid
flowchart LR
    T["Current checklist"] --> D["New draft<br/>Template snapshot"]
    D --> E["Record observations<br/>and evidence"]
    E --> F["Review and sign"]
    F --> H["Archived report"]
    H -->|"Correction"| R["New revision draft"]
    R --> S["Review and sign revision"]
    S --> J["Separate revised report"]
    H -->|"Repeat visit"| N["New inspection<br/>Retained identity, new observations"]
~~~

The following behaviors are part of the preview's domain contract:

| Invariant | Observable consequence |
| :--- | :--- |
| Historical snapshot | Editing the current template does not change the template already associated with an existing inspection. |
| Stable item identity | Reordering or transferring an item preserves its identity and configured fields. |
| Capacity validation | A template operation that violates the document capacity is rejected rather than partially applied. |
| Separate revision | A correction has its own report identity and signature; the earlier report remains available. |
| Fresh observations | A repeat visit may retain meter names and serial numbers but must collect new readings and photographs. |
| Explicit incomplete inspection | Finalization requires the technician to acknowledge missing information where applicable; missing values are not invented. |
| Independent evidence captions | Editing one photograph's caption does not silently change other photographs. |

The approved demonstration template contains **9 categories and 54 inspection items**. Its identity, ordering, page capacity and snapshot behavior are covered by [model regressions](tests/model.test.mjs).

### Document model

Reports are generated from recorded inspection data. The document layer composes protocol pages and photographic documentation, rather than taking a screenshot of the current form. The photo sheet accommodates four A6 cards on one A4 page; orientation, ordering and annotations are represented in the composition workflow.

An on-screen handwritten signature is captured evidence of the signing interaction. It is not presented here as a qualified electronic signature, a trusted timestamp or a cryptographically authenticated identity. Historical preservation is an application-level property; it should not be confused with tamper-proof storage.

[Document composition](app/documents.js) · [PDF implementation](app/protocol-pdf.js)

## Reproduce the revision invariant

This is a deliberately small, inspectable acceptance scenario. It demonstrates why the revision model matters more than a generic list of features.

1. Open the [live preview](https://michalmachalik.github.io/DSO/), choose the demo technician and open **Historie**.
2. Locate report **DSO-2026-0042**. Select **Vytvořit opravu jako novou revizi**, then confirm **Vytvořit revizi**.
3. In **Měřidla**, change the water reading from **1842,6** to **987,6**. Finish the inspection, acknowledge incomplete fields if required and sign the revision.
4. Open page two of **DSO-2026-0042-R1**, then reopen page two of the original report.

| Document | Water reading |
| :--- | ---: |
| Original · DSO-2026-0042 | 1842,6 |
| Revision · DSO-2026-0042-R1 | 987,6 |

The earlier measurement must remain unchanged. The revision is a separate document, not a replacement of historical evidence.

The scenario is executable in [e2e/preview.spec.mjs](e2e/preview.spec.mjs) under the signed-revision regression. A repeat-visit regression separately checks that identity can be retained without carrying forward stale observations.

## Persistence, recovery and trust boundaries

### Native product profile

| Layer | V106 implementation documented for the native product |
| :--- | :--- |
| Application | Kotlin 2.3.21, Jetpack Compose BOM 2026.06.01, Material 3 |
| Local records | Room 2.8.4 / SQLite; DataStore preferences |
| Evidence | CameraX 1.6.1; bundled ML Kit, Tesseract and PaddleOCR components |
| PDF | Android PDF APIs and PDFBox |
| Build | Java 17, AGP 9.2.1, Gradle 9.4.1, Android NDK |
| Android compatibility | Minimum API 26; compile and target API 37 |
| Activation | Cloudflare Worker, D1, HTTPS, JavaScript and Wrangler |
| Version identifier | V106 · 1.11.0-auto-activation |

The native app uses private storage for evidence and PDF files. Database metadata and hashes associate those files with inspection records. The version profile describes the native product as documented, not the dependencies of the static preview.

### Browser backup contract

The preview implements password-based encryption using Web Crypto:

- PBKDF2 with SHA-256, 100,000 iterations and a randomly generated salt derives an AES-256-GCM key.
- Each export uses a fresh random IV, encrypts a workspace snapshot and verifies a decryption round trip.
- The versioned backup envelope records the salt, IV and ciphertext. SHA-256 identifies the exported file.
- Restore accepts a recognized backup created in that browser, authenticates/decrypts it and checks basic data structure before replacing local state.

[Backup implementation](app/platform.js)

These are demonstration-format details, not a security certification or a claim that the browser's local storage is encrypted at rest. The preview does not accept arbitrary production backup files. Clearing browser data or switching browsers may remove access to locally saved demo records and backup metadata.

**Use fictional data only.** Browser-local accounts and activation demonstrations do not provide the production security boundary. Do not enter real customer records, credentials, signatures or installation secrets.

## Verification and delivery

The public test suite is intended to make domain behavior reviewable, not simply demonstrate that a page loads.

| Verification layer | Coverage |
| :--- | :--- |
| [Model tests](tests/model.test.mjs) | Template identity, ordering, capacity rejection, search, photo captions and notification settings. |
| [UI contracts](tests/ui-contract.test.mjs) | Runtime resources, script parsing, visual contracts and absence of remote data endpoints in checked runtime scripts. |
| [Browser regressions](e2e/preview.spec.mjs) | Signed revisions, incomplete inspections, repeat visits, PDF download, photo-sheet composition, administration, local activation demonstration and backup restore. |
| [CI](.github/workflows/ui-preview.yml) | Node.js 22 model tests and Chromium Playwright regression suite. |
| [Pages delivery](.github/workflows/pages.yml) | Model verification, explicit static packaging and deployment. |

The public browser tests do not establish native Android acceptance. Native JUnit, AndroidX instrumentation and Compose UI tests belong to the separate Android project; hardware-dependent OCR, camera and upgrade behavior require device-level verification.

### Repository layout

~~~text
.
├── index.html / app.js / styles.css  # Public entry
├── app/
│   ├── model.js                     # Checklist and domain rules
│   ├── workspace.js / runtime.js    # Inspection interactions
│   ├── core.js / screens.js         # Shared runtime and screens
│   ├── documents.js                 # Document composition
│   ├── protocol-pdf.js              # PDF rendering
│   ├── platform.js                  # Local platform demonstrations
│   └── vendor/                      # Bundled preview libraries
├── assets/                          # Local visual and media assets
├── sw.js / manifest.webmanifest     # Browser runtime resources
├── tests/                           # Model and contract regressions
├── e2e/                             # Playwright scenarios
├── scripts/                         # Local server and packaging
├── .github/workflows/                # Verification and Pages delivery
└── readme-assets/                   # Documentation-only graphics
~~~

## Evolution strategy

The following versions are migration candidates. Verify release availability and toolchain compatibility before adoption; the targets do not describe the currently deployed application.

| Component | Recorded target |
| :--- | :--- |
| Kotlin | [2.5.0](https://github.com/JetBrains/kotlin/releases/tag/v2.5.0) |
| Android build toolchain | [AGP 9.5.3](https://developer.android.com/build/releases/agp-9-5-0-release-notes) · [Gradle 9.9.3](https://docs.gradle.org/9.9.3/release-notes.html) |
| Compose UI / Material 3 | [1.13.1](https://developer.android.com/jetpack/androidx/releases/compose-ui) · [1.5.0](https://developer.android.com/jetpack/androidx/releases/compose-material3) |
| Room / CameraX | [3.0.3](https://developer.android.com/jetpack/androidx/releases/room3) · [1.7.0](https://developer.android.com/jetpack/androidx/releases/camera) |

Upgrade the Kotlin/AGP/Gradle toolchain as a compatible unit. A database migration is acceptable only after verifying that existing drafts, signed reports and associated evidence remain readable. A camera/OCR change requires an offline device test; a browser demonstration cannot substitute for it.

The objective is compatibility with retained evidence, not merely a newer dependency version.

<a name="local"></a>

## Local development

Requirements: Node.js 22+, a modern browser and, for browser automation, Playwright Chromium.

~~~sh
node scripts/serve-demo.mjs 4174
~~~

Open [http://127.0.0.1:4174/](http://127.0.0.1:4174/). In a second terminal:

~~~sh
node --test tests/*.test.mjs

npm install --no-save --package-lock=false @playwright/test@1.55.0
npx playwright install chromium
PREVIEW_URL=http://127.0.0.1:4174/ npx playwright test e2e/preview.spec.mjs --workers=1 --reporter=line

node scripts/build-preview.mjs
~~~

The example environment-variable assignment uses a POSIX shell; set PREVIEW_URL using the equivalent syntax in other shells. The packaging script requires an absent or empty _site directory. It copies the public runtime and license, not development scripts, tests or repository metadata.

[Server script](scripts/serve-demo.mjs) · [Build script](scripts/build-preview.mjs) · [CI configuration](.github/workflows/ui-preview.yml)

---

<a name="cesky"></a>

## Česky

DSO je zakázková Android aplikace pro technické kontroly budov. Technik po aktivaci pracuje offline, zaznamenává stav vybavení, odečty měřidel, fotografie a podpis a vytváří PDF dokumentaci. Záznamy kontrol zůstávají v telefonu. Veřejný repozitář zpřístupňuje funkční prohlížečový náhled postupu z V106 s fiktivními daty; neobsahuje nativní aplikaci ani produkční aktivační službu.

### Architektonické principy

| Oblast | Technické řešení |
| :--- | :--- |
| Lokální zdroj pravdy | Room/SQLite v nativním produktu; lokální stav prohlížeče v náhledu. |
| Historie | Rozpracovaná kontrola má vlastní kopii šablony. Úprava aktuálního formuláře nemění dříve zaznamenaná data. |
| Revize | Oprava má nové číslo a podpis, původní protokol zůstává čitelný. |
| Opakovaná návštěva | Přenášejí se vhodné identifikační údaje měřidla, nikoli starý odečet a fotografie. |
| Dokumentace | PDF se generuje z dat, nikoli ze snímku obrazovky. Fotolist podporuje čtyři A6 karty na A4. |
| Záloha | Prohlížečový formát používá PBKDF2/SHA-256 a AES-256-GCM s ověřením exportu a následné obnovy. |
| Aktivace | Nativní aktivační služba používá Cloudflare Worker a D1. Veřejný náhled ji simuluje lokálně. |

### Ověřitelný scénář

1. [Otevřete DSO](https://michalmachalik.github.io/DSO/) a zvolte demo technika.
2. V historii vyberte DSO-2026-0042 a vytvořte opravu jako novou revizi.
3. U vodoměru změňte hodnotu **1842,6 na 987,6**, dokončete kontrolu a podepište ji.
4. Na druhé straně revize DSO-2026-0042-R1 najdete nový odečet. Původní protokol stále obsahuje 1842,6.

[Regresní scénář](e2e/preview.spec.mjs) · [Datový model](app/model.js) · [Generátor PDF](app/protocol-pdf.js)

### Kvalita a modernizace

Testy ověřují 9 kategorií a 54 položek schválené šablony, identitu položek při přesunu, odmítnutí neplatných operací, podepsané revize, opakované kontroly, skutečné PDF a šifrovanou zálohu. Prohlížečové testy nenahrazují nativní zkoušky na telefonu.

Cílové verze technologií uvádí [roadmap](#evolution-strategy). Při modernizaci musí zůstat zachovány rozpracované kontroly, podepsaná historie i související fotografie. Změny rozpoznávání měřidel vyžadují ověření offline na skutečném zařízení. [Místní spuštění a testování](#local).

Náhled není produkční úložiště dokumentů, kvalifikovaná podpisová služba ani bezpečnostní certifikace. Používejte výhradně smyšlené údaje. Lokální záloha náhledu je odlišná od nativní zálohy aplikace.

## License / Licence

All rights reserved. The public preview is provided for evaluation under [LICENSE](LICENSE). Third-party fonts, icons and bundled libraries remain subject to their own terms: [assets](assets/) · [libraries](app/vendor/).

Všechna práva vyhrazena. Veřejný náhled je určen k vyzkoušení v rozsahu licence. Zveřejnění náhledu neznamená zveřejnění nativního zdrojového kódu.

---

**DSO · Digitální správa objektů** · [Live inspection preview](https://michalmachalik.github.io/DSO/)
