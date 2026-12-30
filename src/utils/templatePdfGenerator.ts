import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { BuiltInTemplateKind } from '../lib/ultraLightFeatures';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

export async function generateBuiltInTemplatePdf(
  kind: BuiltInTemplateKind
): Promise<{ bytes: Uint8Array; filename: string }> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([A4_WIDTH, A4_HEIGHT]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const dark = rgb(0.08, 0.11, 0.18);
  const muted = rgb(0.38, 0.44, 0.52);
  const border = rgb(0.82, 0.86, 0.91);
  const accent = rgb(0.0, 0.4, 0.88);
  const softFill = rgb(0.95, 0.97, 1);

  const today = new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  if (kind === 'invoice') {
    page.drawRectangle({ x: 42, y: 746, width: 511, height: 56, color: softFill, borderColor: border, borderWidth: 1 });
    page.drawText('FATTURA / RICEVUTA', { x: 60, y: 774, size: 18, font: bold, color: dark });
    page.drawText(`Numero: ______ / ${new Date().getFullYear()}`, { x: 60, y: 756, size: 10, font, color: muted });
    page.drawText(`Data: ${today}`, { x: 448, y: 766, size: 10.5, font: bold, color: accent });

    page.drawRectangle({ x: 42, y: 632, width: 246, height: 96, borderColor: border, borderWidth: 1 });
    page.drawText('MITTENTE', { x: 54, y: 708, size: 9, font: bold, color: accent });
    page.drawText('Ragione sociale / Nome', { x: 54, y: 688, size: 10, font, color: muted });
    page.drawText('Indirizzo e CAP', { x: 54, y: 670, size: 10, font, color: muted });
    page.drawText('P.IVA / Codice Fiscale', { x: 54, y: 652, size: 10, font, color: muted });

    page.drawRectangle({ x: 307, y: 632, width: 246, height: 96, borderColor: border, borderWidth: 1 });
    page.drawText('DESTINATARIO', { x: 319, y: 708, size: 9, font: bold, color: accent });
    page.drawText('Cliente / Azienda', { x: 319, y: 688, size: 10, font, color: muted });
    page.drawText('Indirizzo e CAP', { x: 319, y: 670, size: 10, font, color: muted });
    page.drawText('P.IVA / Codice Fiscale', { x: 319, y: 652, size: 10, font, color: muted });

    // Table header
    let y = 582;
    page.drawRectangle({ x: 42, y: y - 8, width: 511, height: 26, color: softFill, borderColor: border, borderWidth: 1 });
    page.drawText('Descrizione', { x: 54, y, size: 10, font: bold, color: dark });
    page.drawText('Q.ta', { x: 334, y, size: 10, font: bold, color: dark });
    page.drawText('Prezzo unit.', { x: 392, y, size: 10, font: bold, color: dark });
    page.drawText('Totale', { x: 486, y, size: 10, font: bold, color: dark });

    for (let i = 0; i < 6; i++) {
      y -= 34;
      page.drawLine({ start: { x: 42, y: y - 8 }, end: { x: 553, y: y - 8 }, thickness: 0.7, color: border });
      page.drawText(`Voce ${i + 1}`, { x: 54, y, size: 10, font, color: muted });
      page.drawText('1', { x: 340, y, size: 10, font, color: muted });
      page.drawText('€ 0,00', { x: 396, y, size: 10, font, color: muted });
      page.drawText('€ 0,00', { x: 486, y, size: 10, font, color: muted });
    }

    page.drawRectangle({ x: 342, y: 248, width: 211, height: 96, color: softFill, borderColor: border, borderWidth: 1 });
    page.drawText('Imponibile:', { x: 356, y: 318, size: 10.5, font, color: dark });
    page.drawText('€ 0,00', { x: 486, y: 318, size: 10.5, font, color: dark });
    page.drawText('IVA (22%):', { x: 356, y: 294, size: 10.5, font, color: dark });
    page.drawText('€ 0,00', { x: 486, y: 294, size: 10.5, font, color: dark });
    page.drawLine({ start: { x: 356, y: 280 }, end: { x: 539, y: 280 }, thickness: 0.8, color: accent });
    page.drawText('TOTALE:', { x: 356, y: 260, size: 12, font: bold, color: accent });
    page.drawText('€ 0,00', { x: 482, y: 260, size: 12, font: bold, color: dark });

    page.drawText('Modalita di pagamento: Bonifico bancario · IBAN: ____________________________', {
      x: 42,
      y: 165,
      size: 9.5,
      font: italic,
      color: muted,
    });
    page.drawText('Documento creato con PDF Editor Veloce', { x: 42, y: 42, size: 8.5, font, color: muted });
    return { bytes: await doc.save(), filename: 'Modello_Fattura_Ricevuta.pdf' };
  }

  if (kind === 'contract') {
    page.drawText('CONTRATTO / ACCORDO BASE', { x: 48, y: 774, size: 19, font: bold, color: dark });
    page.drawLine({ start: { x: 48, y: 758 }, end: { x: 547, y: 758 }, thickness: 1.5, color: accent });
    page.drawText(`Luogo e data: ________________________, ${today}`, { x: 48, y: 730, size: 10.5, font, color: muted });

    const sections = [
      { title: '1. Parti contraenti', body: 'Tra: ________________________________________ (di seguito "Prima Parte")\ne: __________________________________________ (di seguito "Seconda Parte").' },
      { title: '2. Oggetto dell’accordo', body: 'Il presente accordo disciplina la fornitura di servizi/beni descritti di seguito:\n_________________________________________________________________________\n_________________________________________________________________________' },
      { title: '3. Durata e decorrenza', body: 'L’accordo entra in vigore in data ____________ e resta valido fino al ____________.' },
      { title: '4. Corrispettivo e pagamenti', body: 'Le parti concordano un corrispettivo pari a € ______________ da saldarsi entro\n____ giorni dalla ricezione della relativa documentazione fiscale.' },
      { title: '5. Riservatezza e trattamento dati', body: 'Entrambe le parti si impegnano a mantenere riservate le informazioni scambiate\nnell’ambito della collaborazione.' },
    ];

    let y = 688;
    for (const sec of sections) {
      page.drawText(sec.title, { x: 48, y, size: 11.5, font: bold, color: accent });
      y -= 20;
      for (const line of sec.body.split('\n')) {
        page.drawText(line, { x: 48, y, size: 10, font, color: dark });
        y -= 17;
      }
      y -= 14;
    }

    page.drawText('Letto, confermato e sottoscritto:', { x: 48, y: 245, size: 10.5, font: italic, color: muted });
    page.drawRectangle({ x: 48, y: 122, width: 222, height: 100, borderColor: border, borderWidth: 1 });
    page.drawText('Firma Prima Parte', { x: 64, y: 202, size: 9.5, font: bold, color: muted });
    page.drawLine({ start: { x: 64, y: 146 }, end: { x: 252, y: 146 }, thickness: 0.8, color: border });

    page.drawRectangle({ x: 325, y: 122, width: 222, height: 100, borderColor: border, borderWidth: 1 });
    page.drawText('Firma Seconda Parte', { x: 341, y: 202, size: 9.5, font: bold, color: muted });
    page.drawLine({ start: { x: 341, y: 146 }, end: { x: 529, y: 146 }, thickness: 0.8, color: border });

    page.drawText('Documento creato con PDF Editor Veloce', { x: 48, y: 42, size: 8.5, font, color: muted });
    return { bytes: await doc.save(), filename: 'Modello_Contratto_Base.pdf' };
  }

  if (kind === 'quote') {
    page.drawRectangle({ x: 42, y: 742, width: 511, height: 60, color: softFill, borderColor: border, borderWidth: 1 });
    page.drawText('PREVENTIVO PROFESSIONALE', { x: 58, y: 774, size: 18, font: bold, color: dark });
    page.drawText(`Validita: 30 giorni · Data: ${today}`, { x: 58, y: 754, size: 10, font, color: muted });

    page.drawText('Preparato per:', { x: 46, y: 704, size: 9.5, font: bold, color: accent });
    page.drawText('Nome Cliente / Azienda  ·  Email: _______________________', { x: 46, y: 684, size: 10.5, font, color: dark });
    page.drawText('Oggetto: _____________________________________________________', { x: 46, y: 656, size: 10.5, font, color: dark });

    let y = 602;
    page.drawRectangle({ x: 42, y: y - 8, width: 511, height: 26, color: softFill, borderColor: border, borderWidth: 1 });
    page.drawText('Attivita / Servizio', { x: 54, y, size: 10, font: bold, color: dark });
    page.drawText('Tempi stimati', { x: 340, y, size: 10, font: bold, color: dark });
    page.drawText('Importo', { x: 478, y, size: 10, font: bold, color: dark });

    for (let i = 0; i < 5; i++) {
      y -= 38;
      page.drawLine({ start: { x: 42, y: y - 10 }, end: { x: 553, y: y - 10 }, thickness: 0.7, color: border });
      page.drawText(`Fase ${i + 1}: descrizione attivita`, { x: 54, y, size: 10, font, color: muted });
      page.drawText('___ gg', { x: 346, y, size: 10, font, color: muted });
      page.drawText('€ 0,00', { x: 478, y, size: 10, font, color: muted });
    }

    page.drawRectangle({ x: 342, y: 310, width: 211, height: 52, color: softFill, borderColor: accent, borderWidth: 1 });
    page.drawText('TOTALE STIMATO:', { x: 356, y: 332, size: 11, font: bold, color: accent });
    page.drawText('€ 0,00', { x: 478, y: 332, size: 12, font: bold, color: dark });

    page.drawText('Note e condizioni commerciali:', { x: 46, y: 260, size: 10.5, font: bold, color: dark });
    page.drawText('• Importi da intendersi IVA esclusa ove applicabile.', { x: 46, y: 238, size: 9.5, font, color: muted });
    page.drawText('• Per accettazione, firmare o apporre timbro nello spazio sottostante.', { x: 46, y: 220, size: 9.5, font, color: muted });

    page.drawRectangle({ x: 46, y: 106, width: 240, height: 92, borderColor: border, borderWidth: 1 });
    page.drawText('Firma per accettazione', { x: 60, y: 180, size: 9, font: bold, color: muted });

    page.drawText('Documento creato con PDF Editor Veloce', { x: 46, y: 42, size: 8.5, font, color: muted });
    return { bytes: await doc.save(), filename: 'Modello_Preventivo.pdf' };
  }

  // Formal letter
  page.drawText('Nome e Cognome / Azienda', { x: 52, y: 780, size: 12, font: bold, color: dark });
  page.drawText('Indirizzo, CAP Citta · Email · Telefono', { x: 52, y: 762, size: 9.5, font, color: muted });
  page.drawLine({ start: { x: 52, y: 744 }, end: { x: 543, y: 744 }, thickness: 1, color: accent });

  page.drawText('Spett.le', { x: 340, y: 706, size: 10, font: bold, color: dark });
  page.drawText('Nome Destinatario / Ufficio', { x: 340, y: 690, size: 10, font, color: muted });
  page.drawText('Indirizzo e CAP', { x: 340, y: 674, size: 10, font, color: muted });

  page.drawText(`Data: ${today}`, { x: 52, y: 632, size: 10, font, color: muted });
  page.drawText('Oggetto: ____________________________________________________', {
    x: 52,
    y: 598,
    size: 11,
    font: bold,
    color: dark,
  });

  const bodyLines = [
    'Gentile ________________________,',
    '',
    'con la presente desidero comunicarLe quanto segue:',
    '',
    '______________________________________________________________________',
    '______________________________________________________________________',
    '______________________________________________________________________',
    '______________________________________________________________________',
    '______________________________________________________________________',
    '',
    'Resto a completa disposizione per eventuali chiarimenti o aggiornamenti.',
    '',
    'Cordiali saluti,',
  ];
  let y = 550;
  for (const line of bodyLines) {
    if (line.length > 0) {
      page.drawText(line, { x: 52, y, size: 10.5, font, color: dark });
    }
    y -= 24;
  }

  page.drawLine({ start: { x: 52, y: 170 }, end: { x: 250, y: 170 }, thickness: 0.8, color: border });
  page.drawText('Firma', { x: 52, y: 154, size: 9, font: italic, color: muted });
  page.drawText('Documento creato con PDF Editor Veloce', { x: 52, y: 42, size: 8.5, font, color: muted });

  return { bytes: await doc.save(), filename: 'Modello_Lettera_Formale.pdf' };
}
