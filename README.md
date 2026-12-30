# ⚡ PDF Editor Veloce

![Client-Side](https://shields.io)
![Stack](https://shields.io)
![Stripe](https://shields.io)
![Auth](https://shields.io)

**PDF Editor Veloce** è una piattaforma web per modificare, annotare, convertire e automatizzare documenti PDF direttamente nel browser.

L'intera elaborazione dei file (compressione, OCR, filigrane e automazioni) avviene **100% in locale (Client-Side)** tramite WebAssembly, HTML5 Canvas e librerie native JavaScript. Nessun documento viene mai caricato o archiviato su server remoti: zero costi di computazione backend e massima riservatezza per l'utente.

---

## ✨ Funzionalità Principali

### 🆓 Editor Base (Gratuito per sempre, senza account)
Tutte le operazioni essenziali sono accessibili immediatamente senza registrazione:
* **Rendering & Creazione:** Apertura istantanea tramite drag-and-drop con rendering vettoriale HD (`pdfjs-dist`) e creazione di fogli bianchi A4.
* **Testo & Tipografia:** Caselle di testo con font PDF standard (*Helvetica, TimesRoman, Courier*), formattazione grassetto/corsivo, colori e adattamento automatico (`fit-to-box`).
* **Evidenziazione & Disegno Vettoriale:** Evidenziatore squadrato, arrotondato o a mano libera (con raddrizzamento automatico), tratto libero, forme geometriche (rettangoli, ellissi, linee, frecce) e inserimento immagini (PNG/JPEG) con rotazione a 360°.
* **Firma Digitale:** Disegno a mano libera (mouse/touch), firma calligrafica da tastiera o caricamento immagine.
* **Oscuramento (Redact):** Copertura permanente e irreversibile di dati sensibili prima dell'esportazione.
* **Gestione Pagine & Unione:** Miniature in tempo reale, riordino, rotazione (±90°, 180°), duplicazione, eliminazione, numerazione automatica e fusione multi-file.
* **Navigazione & Export:** Zoom continuo (50%–300%), cronologia `Undo / Redo` illimitata ed esportazione vettoriale senza perdita di qualità tramite `pdf-lib`.

---

## 💎 Piani e Funzionalità Avanzate

| Funzionalità | 🆓 Free | ⚡ Ultra Light (`1,99€/mese`) | ☀️ Bright (`3,99€/mese`) | ✨ Luminous (`5,99€/mese`) |
| :--- | :---: | :---: | :---: | :---: |
| **Editor completo, firme, redazione, unione PDF** | ✅ | ✅ | ✅ | ✅ |
| **Cloud esterni (Google Drive, OneDrive, Dropbox)** | ✅ | ✅ | ✅ | ✅ |
| **Temi esclusivi (Notte OLED, Seppia, Blu Ardesia) & Accenti HEX** | ❌ | ✅ | ✅ | ✅ |
| **Libreria fino a 5 firme salvate & Timbri vettoriali** | ❌ | ✅ | ✅ | ✅ |
| **Modelli PDF personalizzati + 4 template pronti** | ❌ | ✅ | ✅ | ✅ |
| **Sincronizzazione cloud preferenze (Supabase)** | ❌ | ✅ | ✅ | ✅ |
| **Filigrane personalizzate (testo o logo) & Compressione (3 profili)** | ❌ | ❌ | ✅ | ✅ |
| **Conversioni (PDF ↔ Immagini / Testo) & Divisione pagine** | ❌ | ❌ | ✅ | ✅ |
| **Elaborazione multipla (Batch) con export ZIP** | ❌ | ❌ | ✅ | ✅ |
| **OCR locale nel browser (5 lingue, PDF ricercabili)** | ❌ | ❌ | ❌ | ✅ |
| **Confronto tra due PDF (Side-by-side, Pixel Diff, Text Diff)** | ❌ | ❌ | ❌ | ✅ |
| **Rilevamento/rimozione pagine vuote & Automazioni (Pipeline)** | ❌ | ❌ | ❌ | ✅ |

> **Opzioni di fatturazione flessibili:** Oltre all'abbonamento mensile, ogni piano supporta il **Pass 30 giorni** (acquisto singolo senza rinnovo automatico) e il **Pass Annuale** scontato (`22 €`, `44 €`, `66 €`).

<details>
<summary><b>🔍 Esplora i dettagli tecnici dei moduli avanzati</b></summary>
<br>

* **OCR Client-Side (`ocrEngine.ts`):** Basato su `Tesseract.js` caricato on-demand (zero impatto sul bundle iniziale). Supporta Italiano, Inglese, Francese, Spagnolo e Tedesco, generando un livello di testo vettoriale invisibile ma selezionabile sopra le scansioni, con calcolo del *confidence score*.
* **Confronto Documenti (`pdfCompare.ts`):** Analisi visiva tramite mappa cromatica delle differenze pixel e confronto testuale riga per riga basato su algoritmo LCS (*Longest Common Subsequence*) con report esportabile.
* **Rilevamento Pagine Vuote (`blankPageDetector.ts`):** Doppia analisi (contenuto vettoriale + bianchezza pixel del canvas) con 3 livelli di sensibilità (*Rigorosa, Bilanciata, Aggressiva*).
* **Automazioni (`automationRunner.ts`):** Pipeline sequenziali eseguibili in serie su più file (es. *Rimuovi pagine vuote → Applica filigrana → Numera → Comprimi*) con download finale in archivio `.zip` (`jszip`).
* **Compressione (`brightPdfOps.ts`):** 3 livelli (*Leggera* lossless con pulizia oggetti orfani, *Bilanciata*, *Massima*) con anteprima in tempo reale del peso risparmiato.
</details>

---

## 🏗️ Architettura, UI & Sicurezza

* **Design System Liquid Glass:** Interfaccia ispirata ad Apple Liquid Glass con filtri SVG dinamici (`feDisplacementMap`, `feTurbulence`), micro-interazioni con `motion/react`, barra di navigazione floating responsive (ottimizzata fino a `390px`) e pieno supporto WCAG.
* **Autenticazione & Cloud:** Login tramite Email/Password, Magic Link, Google e Apple OAuth via **Supabase**. Integrazione diretta e gratuita con **Google Drive, OneDrive e Dropbox** senza limiti di archiviazione proprietari.
* **Pagamenti & Fatturazione:** Checkout **Stripe** (abbonamenti e pagamenti una tantum), gestione webhook sicura con verifica della firma crittografica su raw buffer (`express.raw`) e **Stripe Customer Portal** integrato per fatture e disdette autonome.
* **Sicurezza & Performance:** Nessun segreto esposto lato client, verifica JWT lato server tramite Supabase Admin, protezione open-redirect (`resolveSafeAppOrigin`), code-splitting dinamico delle librerie pesanti e generazione automatica di `sitemap.xml` e `robots.txt`.

---

## 📋 Changelog

### `[Unreleased / Latest]` — Store, Piani Avanzati & Architettura Liquid Glass
* **✨ Nuove Funzionalità**
  * Introdotti i piani **Ultra Light**, **Bright** e **Luminous** con strumenti avanzati 100% client-side: OCR multilingua, confronto PDF (Pixel & Text Diff), rilevamento pagine vuote, pipeline di automazione ed elaborazione batch.
  * Aggiunte integrazioni cloud dirette con Google Drive, Microsoft OneDrive e Dropbox.
  * Lanciata la nuova vetrina `/store` con tabella comparativa, selettore fatturazione (Mensile, Pass 30gg, Pass Annuale) e modale di conferma.
* **🎨 UI / UX**
  * Ridisegnata l'interfaccia in stile **Liquid Glass** con barra superiore floating a 3 zone e supporto mobile fino a `390px`.
  * Aggiunti temi esclusivi (*Notte OLED*, *Seppia Riposante*, *Blu Ardesia*) e selettore colore d'accento HEX sincronizzato su cloud.
* **🔒 Sicurezza & Backend**
  * Implementati webhook Stripe con validazione firma crittografica, Customer Portal e protezione open-redirect sui flussi di checkout.
  * Ottimizzato il caricamento iniziale tramite lazy-loading di `tesseract.js` e `jszip`.

