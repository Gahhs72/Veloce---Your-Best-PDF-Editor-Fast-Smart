# ⚡ PDF Editor Veloce

GO TO: https://velocepdf.ai.studio

WARNING: VELOCE IS STILL IN DEVELOP STATUS, ALL THE PAYMENTS ARE CURRENTY DISABLED FOR TESTING THE CHECKOUT WITH THIRD-PART PARTNERS, ONCE ALL THE PAYMENTS ARE Available A NEW VERSION WILL RELEASE

**PDF Editor Veloce** is a browser-based platform for editing, annotating, converting, and automating PDF documents without installing desktop software.

The entire processing pipeline—including compression, OCR, watermarking, and batch automations—runs **100% locally in the browser (Client-Side)** via WebAssembly, HTML5 Canvas, and native JavaScript libraries. No PDF document is ever uploaded to or stored on remote servers, ensuring zero server-side compute costs and maximum user privacy.

---

## ✨ Core Features

### 🆓 Base PDF Editor (Free Forever, No Account Required)
All essential tools for working with PDFs are available free of charge, forever, with zero sign-up friction:
* **Rendering & Creation:** Instant drag-and-drop file loading with HD vector rendering (`pdfjs-dist`) and one-click blank A4 sheet creation.
* **Text & Typography:** Text boxes supporting standard PDF font families (*Helvetica, TimesRoman, Courier*), bold/italic formatting, custom font sizes (pt), colors, and proportional `fit-to-box` resizing.
* **Smart Highlighting & Vector Drawing:** Square, rounded, or freehand highlighter (with automatic angle straightening), freehand drawing, native vector shapes (rectangle, ellipse/circle, line, directional arrow), and PNG/JPEG image insertion with 360° rotation.
* **Digital Signatures:** Three input modes—freehand drawing (mouse, stylus, or touch), typed calligraphic signatures, or uploading an existing signature image.
* **Sensitive Data Redaction:** Permanent, irreversible black-out blocks to sanitize confidential information before exporting.
* **Page Management & Merging:** Real-time thumbnail sidebar, drag/arrow reordering, ±90° and 180° rotation, page duplication, deletion, custom page numbering, and native multi-PDF merging.
* **Navigation & Export:** Continuous zoom (50%–300%), unlimited `Undo / Redo` history snapshots, and lossless vector export powered by `pdf-lib`.

---

## 💎 Plans & Advanced Capabilities

| Feature | 🆓 Free | ⚡ Ultra Light (`€1.99/mo`) | ☀️ Bright (`€3.99/mo`) | ✨ Luminous (`€5.99/mo`) |
| :--- | :---: | :---: | :---: | :---: |
| **Full editor, signatures, redaction, PDF merging** | ✅ | ✅ | ✅ | ✅ |
| **External Cloud integrations (Google Drive, OneDrive, Dropbox)** | ✅ | ✅ | ✅ | ✅ |
| **Exclusive themes (OLED Night, Sepia, Slate Blue) & HEX accents** | ❌ | ✅ | ✅ | ✅ |
| **Reusable signature library (up to 5) & custom vector stamps** | ❌ | ✅ | ✅ | ✅ |
| **Custom PDF templates + 4 built-in business presets** | ❌ | ✅ | ✅ | ✅ |
| **Cloud preference sync across devices (Supabase)** | ❌ | ✅ | ✅ | ✅ |
| **Custom watermarks (text/logo) & Compression (3 profiles)** | ❌ | ❌ | ✅ | ✅ |
| **Conversions (PDF ↔ Images / Text) & Page splitting** | ❌ | ❌ | ✅ | ✅ |
| **Multi-file Batch processing with ZIP archive export** | ❌ | ❌ | ✅ | ✅ |
| **In-browser local OCR (5 languages, searchable PDFs)** | ❌ | ❌ | ❌ | ✅ |
| **PDF Comparison (Side-by-side, Pixel Diff, Text Diff)** | ❌ | ❌ | ❌ | ✅ |
| **Blank page detection/removal & Sequential Automations** | ❌ | ❌ | ❌ | ✅ |

> **Flexible Billing Options:** Alongside monthly subscriptions, every tier supports a one-time **30-Day Pass** (no auto-renewal) and a discounted **Annual Pass** (`€22`, `€44`, `€66`).

<details>
<summary><b>🔍 Explore Technical Details of Advanced Modules</b></summary>
<br>

* **Client-Side OCR (`ocrEngine.ts`):** Powered by `Tesseract.js` loaded asynchronously on demand (zero impact on initial bundle load). Supports Italian, English, French, Spanish, and German, overlaying an invisible, searchable vector text layer onto scanned pages along with confidence score metrics.
* **Document Comparison (`pdfCompare.ts`):** Visual comparison via magenta/red pixel-difference heatmaps and line-by-line textual comparison using an LCS (*Longest Common Subsequence*) algorithm with exportable compliance reports.
* **Blank Page Detection (`blankPageDetector.ts`):** Dual-pass analysis combining vector text extraction and canvas pixel whiteness evaluation across 3 sensitivity levels (*Strict, Balanced, Aggressive*).
* **Workflow Automations (`automationRunner.ts`):** Composable sequential pipelines (e.g., *Remove blank pages → Apply confidential watermark → Number pages → Compress*) executable across multiple files with `.zip` export (`jszip`).
* **Smart Compression (`brightPdfOps.ts`):** Three optimization profiles (*Light* lossless stream/metadata cleanup via `pdf-lib`, *Balanced*, and *Maximum*) with real-time file size savings calculation.
</details>

---

## 🏗️ Architecture, UI & Security

* **Liquid Glass Design System:** Apple Liquid Glass-inspired interface featuring dynamic SVG refraction filters (`feDisplacementMap`, `feTurbulence`), smooth micro-interactions via `motion/react`, a responsive 3-zone floating top bar (optimized down to `390px` mobile viewports), and full WCAG contrast compliance.
* **Authentication & External Cloud:** Email/Password, passwordless Magic Links, and Google/Apple OAuth powered by **Supabase**. Direct, free integration with **Google Drive, Microsoft OneDrive, and Dropbox**—no proprietary cloud lock-in, storage quotas, or file expiration limits.
* **Payments & Billing:** **Stripe Checkout** integration (subscriptions and one-time passes), raw-buffer cryptographic webhook signature verification (`express.raw`), and a self-service **Stripe Customer Portal** for invoices and subscription management.
* **Security & Performance:** Zero secrets exposed client-side, server-side Bearer JWT verification via Supabase Admin, open-redirect protection (`resolveSafeAppOrigin`), dynamic code-splitting for heavy dependencies (`tesseract.js`, `jszip`), and automated `sitemap.xml` / `robots.txt` generation.

---

## 📋 Changelog
# ⚡ PDF Editor Veloce

![Client-Side](https://shields.io)
![Stack](https://shields.io)
![Payments](https://shields.io)
![Auth](https://shields.io)

**PDF Editor Veloce** is a browser-based platform for editing, annotating, converting, and automating PDF documents without installing desktop software.

The entire processing pipeline—including compression, OCR, watermarking, and batch automations—runs **100% locally in the browser (Client-Side)** via WebAssembly, HTML5 Canvas, and native JavaScript libraries. No PDF document is ever uploaded to or stored on remote servers, ensuring zero server-side compute costs and maximum user privacy.

---

## ✨ Core Features

### 🆓 Base PDF Editor (Free Forever, No Account Required)
All essential tools for working with PDFs are available free of charge, forever, with zero sign-up friction:
* **Rendering & Creation:** Instant drag-and-drop file loading with HD vector rendering (`pdfjs-dist`) and one-click blank A4 sheet creation.
* **Text & Typography:** Text boxes supporting standard PDF font families (*Helvetica, TimesRoman, Courier*), bold/italic formatting, custom font sizes (pt), colors, and proportional `fit-to-box` resizing.
* **Smart Highlighting & Vector Drawing:** Square, rounded, or freehand highlighter (with automatic angle straightening), freehand drawing, native vector shapes (rectangle, ellipse/circle, line, directional arrow), and PNG/JPEG image insertion with 360° rotation.
* **Digital Signatures:** Three input modes—freehand drawing (mouse, stylus, or touch), typed calligraphic signatures, or uploading an existing signature image.
* **Sensitive Data Redaction:** Permanent, irreversible black-out blocks to sanitize confidential information before exporting.
* **Page Management & Merging:** Real-time thumbnail sidebar, drag/arrow reordering, ±90° and 180° rotation, page duplication, deletion, custom page numbering, and native multi-PDF merging.
* **Navigation & Export:** Continuous zoom (50%–300%), unlimited `Undo / Redo` history snapshots, and lossless vector export powered by `pdf-lib`.

---

## 💎 Plans & Advanced Capabilities

| Feature | 🆓 Free | ⚡ Ultra Light (`€1.99/mo`) | ☀️ Bright (`€3.99/mo`) | ✨ Luminous (`€5.99/mo`) |
| :--- | :---: | :---: | :---: | :---: |
| **Full editor, signatures, redaction, PDF merging** | ✅ | ✅ | ✅ | ✅ |
| **External Cloud integrations (Google Drive, OneDrive, Dropbox)** | ✅ | ✅ | ✅ | ✅ |
| **Exclusive themes (OLED Night, Sepia, Slate Blue) & HEX accents** | ❌ | ✅ | ✅ | ✅ |
| **Reusable signature library (up to 5) & custom vector stamps** | ❌ | ✅ | ✅ | ✅ |
| **Custom PDF templates + 4 built-in business presets** | ❌ | ✅ | ✅ | ✅ |
| **Cloud preference sync across devices (Supabase)** | ❌ | ✅ | ✅ | ✅ |
| **Custom watermarks (text/logo) & Compression (3 profiles)** | ❌ | ❌ | ✅ | ✅ |
| **Conversions (PDF ↔ Images / Text) & Page splitting** | ❌ | ❌ | ✅ | ✅ |
| **Multi-file Batch processing with ZIP archive export** | ❌ | ❌ | ✅ | ✅ |
| **In-browser local OCR (5 languages, searchable PDFs)** | ❌ | ❌ | ❌ | ✅ |
| **PDF Comparison (Side-by-side, Pixel Diff, Text Diff)** | ❌ | ❌ | ❌ | ✅ |
| **Blank page detection/removal & Sequential Automations** | ❌ | ❌ | ❌ | ✅ |

> **Flexible Billing Options:** Alongside monthly subscriptions, every tier supports a one-time **30-Day Pass** (no auto-renewal) and a discounted **Annual Pass** (`€22`, `€44`, `€66`).

<details>
<summary><b>🔍 Explore Technical Details of Advanced Modules</b></summary>
<br>

* **Client-Side OCR (`ocrEngine.ts`):** Powered by `Tesseract.js` loaded asynchronously on demand (zero impact on initial bundle load). Supports Italian, English, French, Spanish, and German, overlaying an invisible, searchable vector text layer onto scanned pages along with confidence score metrics.
* **Document Comparison (`pdfCompare.ts`):** Visual comparison via magenta/red pixel-difference heatmaps and line-by-line textual comparison using an LCS (*Longest Common Subsequence*) algorithm with exportable compliance reports.
* **Blank Page Detection (`blankPageDetector.ts`):** Dual-pass analysis combining vector text extraction and canvas pixel whiteness evaluation across 3 sensitivity levels (*Strict, Balanced, Aggressive*).
* **Workflow Automations (`automationRunner.ts`):** Composable sequential pipelines (e.g., *Remove blank pages → Apply confidential watermark → Number pages → Compress*) executable across multiple files with `.zip` export (`jszip`).
* **Smart Compression (`brightPdfOps.ts`):** Three optimization profiles (*Light* lossless stream/metadata cleanup via `pdf-lib`, *Balanced*, and *Maximum*) with real-time file size savings calculation.
</details>

---

## 🏗️ Architecture, UI & Security

* **Liquid Glass Design System:** Apple Liquid Glass-inspired interface featuring dynamic SVG refraction filters (`feDisplacementMap`, `feTurbulence`), smooth micro-interactions via `motion/react`, a responsive 3-zone floating top bar (optimized down to `390px` mobile viewports), and full WCAG contrast compliance.
* **Authentication & External Cloud:** Email/Password, passwordless Magic Links, and Google/Apple OAuth powered by **Supabase**. Direct, free integration with **Google Drive, Microsoft OneDrive, and Dropbox**—no proprietary cloud lock-in, storage quotas, or file expiration limits.
* **Payments & Billing:** **Stripe Checkout** integration (subscriptions and one-time passes), raw-buffer cryptographic webhook signature verification (`express.raw`), and a self-service **Stripe Customer Portal** for invoices and subscription management.
* **Security & Performance:** Zero secrets exposed client-side, server-side Bearer JWT verification via Supabase Admin, open-redirect protection (`resolveSafeAppOrigin`), dynamic code-splitting for heavy dependencies (`tesseract.js`, `jszip`), and automated `sitemap.xml` / `robots.txt` generation.

---

## 📋 Changelog
Available in Repo releases 


