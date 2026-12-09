// Arma el manual en Word sobre la plantilla de BDB: conserva encabezado, pie,
// fuentes y márgenes, y reemplaza el cuerpo, los estilos de títulos y las listas.
//   node manual/construir-word.js
// Necesita manual/plantilla-bdb.docx y "ligaTablero" en config.local.json
// (ninguno se sube al repositorio).
const path = require('path');
const fs = require('fs');
const JSZip = require('jszip');
const { SaxesParser } = require('saxes');
const { bloques } = require('./contenido');

const PLANTILLA = path.join(__dirname, 'plantilla-bdb.docx');
const SALIDA = path.join(__dirname, 'Manual de usuario CRM Redex.docx');
const LIGA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.local.json'), 'utf8')).ligaTablero;
if (!LIGA) throw new Error('Falta "ligaTablero" en config.local.json');

const ROJO = 'C8190F', CARBON = '262223', TENUE = '6B6362', SUAVE = 'FBECEB', GRIS = 'F5F2F1', BORDE = 'E3DCDA';
const ANCHO = 9640; // carta menos márgenes de la plantilla (1300 + 1300)

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Texto con **negritas** y [[liga]] → runs
function runs(texto, base = {}) {
  const partes = String(texto).split(/(\*\*[^*]+\*\*|\[\[liga\]\])/g).filter(Boolean);
  return partes.map(parte => {
    if (parte === '[[liga]]') {
      return `<w:hyperlink r:id="rIdLiga" w:history="1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/><w:b/></w:rPr><w:t xml:space="preserve">Abrir el CRM Redex</w:t></w:r></w:hyperlink>`;
    }
    const negrita = parte.startsWith('**') && parte.endsWith('**');
    const t = negrita ? parte.slice(2, -2) : parte;
    return run(t, { ...base, b: base.b || negrita });
  }).join('');
}

function run(t, { b, i, color, size } = {}) {
  const rPr = [b ? '<w:b/><w:bCs/>' : '', i ? '<w:i/><w:iCs/>' : '', color ? `<w:color w:val="${color}"/>` : '',
    size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : ''].join('');
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
}

function p(contenido, { estilo, after, before, align, keepNext, num, borde } = {}) {
  const pPr = [
    estilo ? `<w:pStyle w:val="${estilo}"/>` : '',
    keepNext ? '<w:keepNext/>' : '',
    num ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${num}"/></w:numPr>` : '',
    borde ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="${ROJO}"/></w:pBdr>` : '',
    (after !== undefined || before !== undefined) ? `<w:spacing w:before="${before || 0}" w:after="${after ?? 120}"/>` : '',
    align ? `<w:jc w:val="${align}"/>` : '',
  ].join('');
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${contenido}</w:p>`;
}

function celda(contenido, ancho, { fondo, bordeIzq } = {}) {
  const tcPr = [`<w:tcW w:w="${ancho}" w:type="dxa"/>`,
    bordeIzq ? `<w:tcBorders><w:left w:val="single" w:sz="24" w:space="0" w:color="${bordeIzq}"/></w:tcBorders>` : '',
    fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>` : '',
    '<w:vAlign w:val="center"/>'].join('');
  return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${contenido}</w:tc>`;
}

function tabla(encabezados, filas, anchos) {
  const bordes = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="${BORDE}"/>`).join('');
  const fila = (celdas, i) => `<w:tr>${i === -1 ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${celdas.map((c, j) =>
    celda(p(i === -1 ? run(c, { b: true, color: 'FFFFFF' }) : runs(c, { b: j === 0 && anchos.length > 1 }), { after: 0 }),
      anchos[j], { fondo: i === -1 ? ROJO : i % 2 ? GRIS : null })).join('')}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${ANCHO}" w:type="dxa"/><w:tblBorders>${bordes}</w:tblBorders><w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${anchos.map(a => `<w:gridCol w:w="${a}"/>`).join('')}</w:tblGrid>` +
    fila(encabezados, -1) + filas.map(fila).join('') + '</w:tbl>' + p('', { after: 120 });
}

// Recuadro de una sola celda: Tip (gris) o Importante (rosa)
function recuadro(tipo, texto) {
  const [etiqueta, fondo] = tipo === 'tip' ? ['Tip: ', GRIS] : ['Importante: ', SUAVE];
  const contenido = p(run(etiqueta, { b: true, color: ROJO }) + runs(texto), { after: 0 });
  return `<w:tbl><w:tblPr><w:tblW w:w="${ANCHO}" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tblBorders><w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:top w:w="120" w:type="dxa"/><w:left w:w="180" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="180" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid><w:gridCol w:w="${ANCHO}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${celda(contenido, ANCHO, { fondo, bordeIzq: ROJO })}</w:tr></w:tbl>` + p('', { after: 120 });
}

// Listas: 1 = viñetas; cada lista numerada usa su propio id para reiniciar en 1
let siguienteNum = 2;
const listasNumeradas = [];

const cuerpo = bloques.map(([tipo, a, b, c]) => {
  switch (tipo) {
    case 'portada':
      return p('', { after: 600 }) +
        p(run(a.titulo, { b: true, color: ROJO, size: 64 }), { after: 80 }) +
        p(run(a.subtitulo, { b: true, color: CARBON, size: 30 }), { after: 120, borde: true }) +
        p(run(a.nota, { color: TENUE, size: 20 }), { after: 480 });
    case 'h1': return p(run(a), { estilo: 'Heading1' });
    case 'h2': return p(run(a), { estilo: 'Heading2' });
    case 'p': return p(runs(a), { after: 120 });
    case 'vinetas': return a.map(t => p(runs(t), { num: 1, after: 60 })).join('') + p('', { after: 60 });
    case 'pasos': {
      const id = siguienteNum++;
      listasNumeradas.push(id);
      return a.map(t => p(runs(t), { num: id, after: 80 })).join('') + p('', { after: 60 });
    }
    case 'tabla': return tabla(a, b, c);
    case 'tip': case 'importante': return recuadro(tipo, a);
    case 'salto': return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    default: throw new Error(`Bloque desconocido: ${tipo}`);
  }
}).join('');

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="540" w:hanging="270"/></w:pPr><w:rPr><w:color w:val="${ROJO}"/></w:rPr></w:lvl></w:abstractNum>
${listasNumeradas.map(id => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="540" w:hanging="360"/></w:pPr><w:rPr><w:b/><w:color w:val="${ROJO}"/></w:rPr></w:lvl></w:abstractNum>`).join('\n')}
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
${listasNumeradas.map(id => `<w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`).join('\n')}
</w:numbering>`;

// Valida que cada XML esté bien formado antes de guardar
function validar(nombre, xml) {
  const parser = new SaxesParser();
  parser.on('error', e => { throw new Error(`${nombre}: ${e.message}`); });
  parser.write(xml).close();
}

(async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync(PLANTILLA));

  let doc = await zip.file('word/document.xml').async('string');
  const inicio = doc.indexOf('<w:body>') + '<w:body>'.length;
  const sect = doc.indexOf('<w:sectPr>');
  doc = doc.slice(0, inicio) + cuerpo + doc.slice(sect);

  // Estilos: títulos con los colores de BDB y espaciado para lectura cómoda
  let estilos = await zip.file('word/styles.xml').async('string');
  const reemplazarEstilo = (id, xml) => {
    const re = new RegExp(`<w:style w:type="paragraph" w:styleId="${id}">[\\s\\S]*?</w:style>`);
    if (!re.test(estilos)) throw new Error(`no encontré el estilo ${id}`);
    estilos = estilos.replace(re, xml);
  };
  reemplazarEstilo('Heading1', `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="120" w:after="200"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${ROJO}"/></w:pBdr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="${ROJO}"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>`);
  reemplazarEstilo('Heading2', `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="${CARBON}"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>`);
  estilos = estilos.replace('<w:pPrDefault><w:pPr/></w:pPrDefault>', '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>');
  estilos = estilos.replace('<w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>', `<w:color w:val="${CARBON}"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>`);

  let rels = await zip.file('word/_rels/document.xml.rels').async('string');
  rels = rels.replace('</Relationships>', `<Relationship Id="rIdLiga" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${esc(LIGA)}" TargetMode="External"/></Relationships>`);

  let core = await zip.file('docProps/core.xml').async('string');
  core = /<dc:title>/.test(core)
    ? core.replace(/<dc:title>[^<]*<\/dc:title>/, '<dc:title>Manual de usuario · CRM Redex</dc:title>')
    : core.replace('</cp:coreProperties>', '<dc:title>Manual de usuario · CRM Redex</dc:title></cp:coreProperties>');

  for (const [nombre, xml] of [['document.xml', doc], ['styles.xml', estilos], ['numbering.xml', NUMBERING], ['document.xml.rels', rels], ['core.xml', core]]) validar(nombre, xml);

  zip.file('word/document.xml', doc);
  zip.file('word/styles.xml', estilos);
  zip.file('word/numbering.xml', NUMBERING);
  zip.file('word/_rels/document.xml.rels', rels);
  zip.file('docProps/core.xml', core);
  const salida = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(SALIDA, salida);
  const parrafos = (doc.match(/<w:p>/g) || []).length, tablas = (doc.match(/<w:tbl>/g) || []).length;
  console.log(`Manual generado: ${parrafos} párrafos, ${tablas} tablas/recuadros, ${listasNumeradas.length} listas numeradas, ${(salida.length / 1024).toFixed(0)} KB`);
})().catch(e => { console.error(e); process.exit(1); });
