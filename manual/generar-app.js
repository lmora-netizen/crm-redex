'use strict';

// Lleva el manual al tablero de Apps Script:
//   apps-script/Manual.html     → el contenido, para leerlo dentro del tablero
//   apps-script/ManualWord.html → el Word en base64, para el botón «Descargar en Word»
// ManualWord.html lleva la liga del tablero dentro del Word, así que no se sube a Git.
//   node manual/generar-app.js   (después de node manual/construir-word.js)

const fs = require('fs');
const path = require('path');
const { bloques } = require('./contenido');

const destino = path.join(__dirname, '..', 'apps-script');
const word = path.join(__dirname, 'Manual de usuario CRM Redex.docx');

// </script> dentro del JSON cerraría la etiqueta antes de tiempo
const json = JSON.stringify(bloques).replace(/</g, '\\u003c');
fs.writeFileSync(path.join(destino, 'Manual.html'), `<script>\n// Generado por manual/generar-app.js a partir de manual/contenido.js\nconst MANUAL = ${json};\n</script>\n`);

if (!fs.existsSync(word)) throw new Error('Primero genera el Word: node manual/construir-word.js');
fs.writeFileSync(path.join(destino, 'ManualWord.html'), fs.readFileSync(word).toString('base64'));
console.log(`Manual.html (${bloques.length} bloques) y ManualWord.html generados`);
