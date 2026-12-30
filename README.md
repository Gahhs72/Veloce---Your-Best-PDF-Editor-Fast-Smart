🌟 Panoramica del Progetto
PDF Editor Veloce è una piattaforma professionale per la modifica, annotazione, conversione e automazione di documenti PDF direttamente nel browser. L'architettura è progettata secondo il principio del 100% Client-Side Processing: l'intera elaborazione dei file PDF (inclusi compressione, OCR, filigrane e automazioni) avviene in locale tramite WebAssembly, HTML5 Canvas e librerie native JavaScript, garantendo zero costi server di computazione e la massima privacy per l'utente (nessun documento PDF viene mai trasmesso o archiviato su server remoti).
1. Editor PDF Base (Gratuito per Tutti, Senza Account)
Tutte le funzionalità essenziali per lavorare sui PDF rimangono disponibili gratuitamente, per sempre e senza necessità di registrazione:
Apertura e Rendering PDF:
Rendering vettoriale ad altissima definizione con pdfjs-dist.
Apertura rapida di qualsiasi file PDF locale tramite pulsante o drag-and-drop.
Creazione immediata di un Foglio bianco (formato A4) con orientamento verticale.
Strumenti di Scrittura e Tipografia:
Caselle di testo con supporto per famiglie di font standard PDF (Helvetica, TimesRoman, Courier).
Formattazione grassetto e corsivo, regolazione fine della dimensione del testo (pt) e del colore.
Ridimensionamento dinamico proporzionale con modalità fit-to-box.
Evidenziazione Intelligente (Highlight):
Tre modalità di evidenziazione selezionabili:
Squadrata: rettangolo geometrico perfetto.
Arrotondata: evidenziazione morbida con bordi smussati.
A mano libera: tratto fluido naturale (highlight_stroke) con raddrizzamento automatico dell'angolazione.
Palette colori trasparente ad alta leggibilità e selettore di opacità.
Disegno e Grafica Vettoriale:
Tratto a mano libera con regolazione in tempo reale di spessore del tratto e trasparenza.
Forme geometriche vettoriali native: Rettangolo, Ellisse / Cerchio, Linea retta, Freccia direzionale.
Regolazione colore di contorno, riempimento trasparente e spessore del bordo.
Inserimento Immagini:
Supporto per immagini PNG e JPEG.
Trasparenza/opacità regolabile, rotazione libera a 360° e mantenimento del rapporto di forma.
Firma Digitale:
Modalità tripla di immissione firma:
Disegno a mano libera con mouse, penna o touchscreen.
Digitazione da tastiera con stili calligrafici realistici.
Caricamento file immagine della propria firma autografa.
Oscuramento Dati Sensibili (Redact):
Creazione di blocchi neri opachi permanenti che coprono irreversibilmente dati sensibili o riservati prima del salvataggio.
Gestione Pagine:
Pannello laterale con miniature (thumbnails) renderizzate in tempo reale.
Riordinamento delle pagine tramite frecce di spostamento su/giù.
Rotazione singola o globale a step di 90° (-90°, +90°, 180°).
Duplicazione rapida delle pagine selezionate.
Aggiunta ed eliminazione di pagine con anteprima immediata.
Inserimento automatico dei numeri di pagina personalizzati (posizione, prefisso, formato).
Unione PDF (Gratuita):
Strumento nativo per fondere più file PDF in un unico documento ordinato.
Controlli di Visualizzazione e Navigazione:
Zoom continuo da 50% a 300%, pulsanti rapidi "Adatta alla larghezza" e "Adatta alla pagina".
Navigazione rapida tra le pagine con indicatore di posizione corrente.
Sistema Undo / Redo illimitato con snapshot dello storico delle annotazioni.
Esportazione e Salvataggio:
Fusione vettoriale senza perdita di qualità tramite pdf-lib.
Salvataggio rapido e download immediato nel file system locale.
2. Piano Ultra Light (ultra_light — 1,99 €/mese · Pass 30 giorni · Pass Annuale 22,00 €)
Progettato per professionisti che cercano un ambiente di lavoro personalizzato e strumenti per velocizzare le operazioni quotidiane:
Temi Visivi Esclusivi:
Notte OLED: sfondo nero puro #000000 ad altissimo contrasto per schermi OLED e risparmio energetico.
Seppia Riposante: palette calda e rilassante a basso affaticamento visivo per lunghe sessioni di lavoro.
Blu Ardesia: interfaccia professionale navy/ardesia per ambienti aziendali.
Temi base Chiaro e Scuro sempre disponibili.
Colore d'Accento Personalizzato:
6 preset cromatici (Blu Veloce, Azzurro Cielo, Verde Ottanio, Viola Studio, Carminio, Ambra).
Selettore colore esadecimale (HEX) personalizzato con propagazione immediata su tutta la UI.
Libreria Firme Riutilizzabili:
Salvataggio sicuro fino a 5 firme digitali pronte per l'apposizione rapida con un clic, senza doverle ridisegnare.
Timbri Personalizzati Rapidi:
Generazione di timbri vettoriali circolari o rettangolari (es. APPROVATO, PAGATO, BOZZA, RISERVATO, COPIA CONFORME) con testo, colore e data personalizzabili.
Modelli PDF Personalizzati (Templates):
Salvataggio dei documenti attivi come modelli riutilizzabili sul proprio profilo.
4 modelli integrati preconfigurati: Fattura / Ricevuta Amministrazione, Contratto base Legale, Preventivo Commerciale, Lettera formale Corrispondenza.
Sincronizzazione Cloud delle Preferenze:
Sincronizzazione automatica su database cloud (Supabase) di tema, accento, timbri e firme per ritrovarli su qualsiasi dispositivo effettuando il login.
3. Piano Bright (bright — 3,99 €/mese · Pass 30 giorni · Pass Annuale 44,00 €)
Sblocca tutti i vantaggi di Ultra Light e introduce strumenti avanzati di conversione, compressione ed elaborazione batch:
Filigrana Personalizzata (WatermarkModal.tsx + brightPdfOps.ts):
Filigrana testuale: scelta del testo, colore, dimensione font, opacità regolabile (0-100%), angolazione (-45°, 0°, +45°) e posizionamento flessibile (Centro, Intestazione, Piè di pagina, Griglia ripetuta).
Filigrana grafica/logo: inserimento loghi PNG/JPEG con ridimensionamento scalare e trasparenza.
Fusione vettoriale immediata su singole pagine o sull'intero documento.
Compressione PDF Personalizzabile (CompressPdfModal.tsx):
3 profili di ottimizzazione con calcolo del risparmio in tempo reale:
Leggera: ripulitura di stream, metadati e oggetti orfani con pdf-lib (perdita visiva 0%).
Bilanciata: bilanciamento ottimale tra nitidezza del testo e peso complessivo del file.
Massima: riduzione drastica delle dimensioni per invio via email o upload su portali con limiti rigidi.
Calcolo del peso prima/dopo e percentuale di risparmio stimata.
Conversioni Avanzate (ConvertPdfModal.tsx):
PDF ↔ Immagini: estrazione delle pagine in formato PNG o JPEG ad alta definizione, con download di singole pagine o archivio ZIP complessivo.
Immagini ↔ PDF: conversione e fusione di più immagini in un unico documento PDF con ordinamento delle pagine.
PDF ↔ Testo: estrazione del testo puro strutturato pagina per pagina, con copia negli appunti o salvataggio in formato .txt.
Dividi e Numera Pagine (OrganizePagesModal.tsx):
Divisione del documento per intervalli di pagine personalizzati (es. 1-3, 4-10) o estrazione a pagine singole con download in archivio ZIP.
Estrazione selettiva delle sole pagine di interesse.
Sistema avanzato di numerazione con formati arabi, romani e modelli componibili (es. "Pagina {n} di {total}").
Elaborazione Multipla (Batch) (BatchPdfModal.tsx):
Caricamento di decine di file contemporaneamente.
Applicazione massiva di filigrane, compressione o conversioni su tutti i file in coda con un solo clic.
Generazione client-side di archivio ZIP finale tramite jszip.
4. Piano Luminous (luminous — 5,99 €/mese · Pass 30 giorni · Pass Annuale 66,00 €)
Il piano più avanzato che include tutte le caratteristiche di Ultra Light e Bright, con funzionalità professionali per automazioni, OCR e conformità:
OCR Avanzato nel Browser (OcrPdfModal.tsx + ocrEngine.ts):
Riconoscimento ottico dei caratteri (OCR) 100% in locale nel browser basato su Tesseract.js.
Caricamento asincrono on-demand (zero impatto sui tempi di avvio iniziali dell'editor).
Supporto a 5 lingue europee: Italiano, Inglese, Francese, Spagnolo e Tedesco.
Rilevamento coordinate riga per riga e sovrapposizione di testo vettoriale invisibile ma ricercabile (searchable PDF) sopra le pagine scansionate.
Calcolo indice di confidenza (confidence score) ed esportazione testo in formato TXT.
Confronto tra Due PDF (ComparePdfModal.tsx + pdfCompare.ts):
Confronto visivo e testuale analitico tra due versioni (Versione A vs Versione B).
3 modalità di visualizzazione:
Fianco a fianco (Side by side): navigazione sincronizzata delle due versioni.
Differenze pixel (Pixel Diff): mappa cromatica con evidenziazione dei pixel modificati in magenta/rosso.
Differenze testuali (Text Diff): algoritmo di comparazione LCS riga per riga con conteggio esatto di righe aggiunte, eliminate e identiche.
Esportazione del report di conformità e delle differenze riscontrate.
Rilevamento e Rimozione Pagine Vuote (BlankPagesModal.tsx + blankPageDetector.ts):
Algoritmo a doppia analisi: scansione del contenuto testuale vettoriale combinata con analisi di bianchezza pixel del canvas.
3 livelli di sensibilità configurabili:
Rigorosa: rileva esclusivamente fogli al 100% privi di qualsiasi elemento.
Bilanciata (Consigliata): ignora lievi ombreggiature di scansione o numeri di pagina isolati.
Aggressiva: individua anche fogli con sporcizia di scansione marcata o pochissimo testo.
Anteprima visiva a griglia con badge di stato e rimozione istantanea con generazione del PDF ripulito.
Automazioni e Flusso Multi-Documento (AutomationsModal.tsx + automationRunner.ts):
Creazione di pipeline sequenziali componibili (es. Rimuovi pagine vuote → Applica filigrana di riservatezza → Inserisci numerazione → Comprimi file).
Preset pronti: Preparazione documento legale, Archivio leggero, Bozza protetta.
Esecuzione in serie su più documenti contemporaneamente con monitor di avanzamento e download in archivio compresso ZIP.
5. Store & Sistema Pagamenti Stripe
Vetrina /store Ridisegnata:
Interfaccia Liquid Glass con gerarchia tipografica e navigazione ancorata (Piani, Confronto, Cloud gratuiti, Moduli singoli, Area Personale, FAQ).
Selettore a tre modalità di fatturazione:
Abbonamento Mensile: rinnovo automatico cancellabile in qualunque momento.
Pass 30 giorni: acquisto singolo una tantum senza rinnovo automatico (scadenza a 30 giorni esatti).
Pass Annuale (365 giorni): abbonamento annuale con sconto applicato (-8% su Ultra Light, da 23,88 € a 22,00 €) con badge di risparmio ben visibile.
Tabella comparativa dettagliata a matrice su tutte le funzionalità dei 4 piani.
Finestra modale di conferma interattiva prima del reindirizzamento al checkout Stripe.
Architettura Server Stripe (server.ts + stripeCatalog.ts):
Integrazione con Stripe Checkout Session (modalità subscription e payment).
Webhook Stripe robusto su /api/stripe-webhook con validazione di firma crittografica su buffer raw (express.raw).
Gestione automatica eventi checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.paid.
Integrazione con il Customer Portal di Stripe (/api/create-portal-session) per permettere all'utente di gestire, scaricare fatture o disdire l'abbonamento in autonomia.
Protezione e controllo ruoli: test di pagamento protetti con verifica lato client e autorizzazione server-side.
6. Sistema Account e Cloud Esterni
Supabase Authentication (AccountSection.tsx + AuthContext.tsx):
Supporto per accesso con Email e Password, Magic Link monouso senza password, OAuth Google e Apple.
Ripristino password con invio sicuro di email di reset.
Profilo utente sincronizzato (plan, billing_mode, current_period_end, stripe_customer_id).
Dashboard personale con indicatori di stato, data di rinnovo e accesso rapido alla gestione abbonamento.
Integrazioni Cloud Esterne (100% Gratuite):
Apertura e salvataggio diretto con Google Drive, Microsoft OneDrive e Dropbox.
Condizione imprescindibile: nessun cloud proprietario imposto, nessuna quota server e nessuna politica di scadenza dei file.
7. UX/UI & Design System
Stile Apple Liquid Glass:
Effetti di rifrazione speculare basati su filtri SVG dinamici (feDisplacementMap, feTurbulence) e campionamento live del backdrop.
Micro-interazioni fluide con motion/react.
Top Navigation Bar Unificata:
Design floating a 3 zone (Brand wordmark con icona ombreggiata, Azioni documento centrali, Pillola stato account + Tema + Salva PDF a destra).
Responsive e ottimizzata sia per schermi desktop ad alta risoluzione che per smartphone (390px) senza troncamenti né sovrapposizioni.
Accessibilità & Temi:
Compatibilità piena con WCAG per contrasto colori.
Transizioni di tema istantanee senza ricaricamento della pagina.
8. Sicurezza, SEO & Ottimizzazioni
Sicurezza Client & Server:
Nessuna chiave API o segreto esposto nel codice client.
Verifica autenticazione tramite Bearer JWT verified server-side tramite il client admin di Supabase.
Protezione da attacchi di open-redirect nel flusso di ritorno Stripe tramite resolveSafeAppOrigin.
SEO & Social Cards:
Meta tag OpenGraph e Twitter Cards conformi.
Generazione dinamica e servita di robots.txt e sitemap.xml.
Direttive noindex, nofollow dedicate per la pagina privata dello /store.
Prestazioni Bundle:
Code splitting dinamico e lazy loading di librerie pesanti (tesseract.js, jszip).
Bundle principale ultraleggero per caricamenti istantanei anche su reti mobili lente.
