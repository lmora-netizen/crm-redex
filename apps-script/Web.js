// Aplicación web: sirve la página e incluye sus partes (estilos, código e imágenes).
// Los datos viven en las pestañas «CRM · …» de la hoja ligada al proyecto.

function doGet() {
  const plantilla = HtmlService.createTemplateFromFile('Index');
  return plantilla.evaluate()
    .setTitle('CRM Redex · BDB Logística')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function include(nombre) {
  return HtmlService.createHtmlOutputFromFile(nombre).getContent();
}

// El manual en Word (base64), para el botón «Descargar en Word». ManualWord.html
// se genera con `npm run manual` y no se sube a Git.
function descargarManualWord() {
  usuarioActual_();
  try {
    return HtmlService.createHtmlOutputFromFile('ManualWord').getContent().trim();
  } catch (err) {
    throw new Error('El manual en Word no está cargado en el proyecto. Pide a un administrador que lo suba.');
  }
}
