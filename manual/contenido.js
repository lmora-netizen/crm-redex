// Contenido del manual de usuario del CRM Redex. De aquí salen el Word
// (construir-word.js) y la vista del manual dentro del tablero (generar-app.js).
// Cada bloque: ['h1'|'h2'|'p'|'pasos'|'vinetas'|'tabla'|'tip'|'importante'|'salto'|'portada', ...]
// En el texto, **así** se escribe en negritas y [[liga]] marca la liga del tablero.

module.exports.bloques = [
  ['portada', {
    titulo: 'Manual de usuario',
    subtitulo: 'CRM Redex · Tablero de capacidad y contratación de proveedores',
    nota: 'Versión diciembre 2026 · Para reclutadores y administradores',
  }],
  ['h2', 'En este manual'],
  ['tabla', ['Sección', 'Lo que aprenderás'], [
    ['1. Antes de empezar', 'Qué es el tablero, cómo entrar y cómo se ve.'],
    ['2. El camino de una vacante', 'El proceso completo en 4 pasos.'],
    ['3. Tablero', 'Crear y revisar vacantes.'],
    ['4. Etapas de contratación', 'Registrar proveedores y moverlos de etapa.'],
    ['5. Onboarding', 'Evaluar las dos primeras semanas.'],
    ['6. Bajas de proveedor', 'Registrar y cerrar una baja.'],
    ['7. Indicadores', 'Leer las gráficas generales.'],
    ['8. Catálogos y Usuarios', 'Listas base y accesos del equipo.'],
    ['9. Problemas frecuentes', 'Qué hacer cuando algo no sale como esperas.'],
    ['10. Glosario', 'Las palabras clave del tablero.'],
  ], [3000, 6640]],
  ['salto'],

  // --- 1 ---
  ['h1', '1. Antes de empezar'],
  ['h2', '¿Qué es el CRM Redex?'],
  ['p', 'Es el tablero donde el equipo de reclutamiento registra las **vacantes** de cada cliente, da seguimiento a los **proveedores** que las cubren y evalúa sus **dos primeras semanas** de operación. Todo queda en un solo lugar y se actualiza para todos al mismo tiempo.'],
  ['h2', 'Lo que necesitas'],
  ['vinetas', [
    'Tu cuenta de Google **@bdbcompany.com**.',
    'Que un administrador te haya dado de alta en la sección **Usuarios**.',
    'La liga del tablero: [[liga]]',
  ]],
  ['h2', 'Cómo entrar'],
  ['pasos', [
    'Abre la liga del tablero en tu navegador (Chrome recomendado).',
    'Si Google te lo pide, entra con tu cuenta **@bdbcompany.com**.',
    'Listo: el tablero abre directo. No hay contraseña adicional.',
  ]],
  ['tip', 'Guarda la liga en tus favoritos para tenerla siempre a la mano.'],
  ['importante', 'Si ves la pantalla **«Sin acceso»**, tu correo aún no está dado de alta. Pide a un administrador que te agregue en **Usuarios**.'],
  ['h2', 'Conoce la pantalla'],
  ['p', 'Arriba encontrarás la barra roja con las pestañas. Cada pestaña es una sección del tablero:'],
  ['tabla', ['Pestaña', 'Para qué sirve'], [
    ['Indicadores', 'Gráficas generales: avance por cliente, tipo de unidad, reclutador y ciudades.'],
    ['Tablero', 'Vacantes por cubrir, agrupadas por reclutador y ciudad.'],
    ['Etapas de contratación', 'Proveedores en proceso, de Contactado a Operando.'],
    ['Onboarding', 'Vacantes ya cubiertas y evaluación de las dos primeras semanas.'],
    ['Bajas de proveedor', 'Proveedores que salieron y lo que falta por cerrar con ellos.'],
    ['Catálogos', 'Listas base: clientes, ciudades, tipos de vehículo y reclutadores.'],
    ['Usuarios', 'Accesos del equipo (solo administradores).'],
  ], [3000, 6640]],
  ['tip', 'El tablero se actualiza solo cada 30 segundos. Si alguien del equipo hizo un cambio, lo verás sin recargar la página.'],
  ['salto'],

  // --- 2 ---
  ['h1', '2. El camino de una vacante'],
  ['p', 'Todo el tablero sigue este recorrido. Si lo entiendes, entiendes el sistema:'],
  ['tabla', ['Paso', 'Dónde', 'Qué pasa'], [
    ['1. Se crea la vacante', 'Tablero', 'Se registra cliente, ciudad, tipo de vehículo y cuántas unidades se necesitan (Objetivo).'],
    ['2. Se registran proveedores', 'Etapas de contratación', 'Cada proveedor avanza: Contactado → Seguimiento documentos → Firma de contrato → Operando.'],
    ['3. Se cubre la vacante', 'Onboarding', 'Cuando los proveedores en Operando completan el Objetivo, la vacante pasa sola a Onboarding.'],
    ['4. Se evalúa o se da de baja', 'Onboarding / Bajas', 'Se califican sus dos primeras semanas. Si no funciona, se da de baja y la vacante se reabre.'],
  ], [2700, 2300, 4640]],
  ['importante', 'Las unidades **Cerradas** se cuentan solas: suben cuando un proveedor llega a **Operando**. Nunca se capturan a mano. Por eso una vacante solo pasa a Onboarding cuando tiene proveedores reales.'],
  ['salto'],

  // --- 3 ---
  ['h1', '3. Tablero: crear y revisar vacantes'],
  ['h2', 'Crear una vacante'],
  ['pasos', [
    'Entra a la pestaña **Tablero** y pulsa **+ Nueva vacante**.',
    'Llena lo básico: **Reclutador asignado**, **Ciudad**, **Cliente**, **Tipo de vehículo** y **Objetivo** (unidades que se necesitan).',
    'Si los tienes, agrega **tarifas**, **vigencia** (inicio y término) y **comentarios**.',
    'Pulsa **Guardar**. La vacante aparece en el Tablero bajo el nombre de su reclutador.',
  ]],
  ['tip', 'Elige el tipo de vehículo de la lista. No crees uno nuevo si ya existe con otro nombre (por ejemplo «LV» y «Large Van» son lo mismo).'],
  ['h2', 'Leer una vacante'],
  ['tabla', ['Dato', 'Qué significa'], [
    ['Objetivo', 'Unidades que pide el cliente.'],
    ['Tentativo', 'Unidades que se espera cerrar pronto.'],
    ['Cerrados', 'Unidades con proveedor en Operando (se calcula solo).'],
    ['Efectividad', 'Cerrados ÷ Objetivo. Verde = completa, ámbar = a la mitad, rojo = poco avance.'],
    ['Vigencia', 'Inicio y término del servicio; el chip avisa si ya arrancó o cuántos días faltan.'],
    ['Alta (4 puntos)', 'Solicitud de usuario, usuario activo, capacitación LP y capacitación de conciliación. Verde = completado.'],
  ], [2600, 7040]],
  ['h2', 'Ver el detalle y editar'],
  ['vinetas', [
    'Haz clic en cualquier vacante para ver su dirección, operación, comentarios y proveedores.',
    'Desde el detalle puedes **Editar vacante** o **+ Asignar proveedor**.',
    'Usa los filtros de arriba (Reclutador, Cliente, Ciudad, Esquema) y cambia entre **Por reclutador** y **Lista**.',
  ]],
  ['salto'],

  // --- 4 ---
  ['h1', '4. Etapas de contratación'],
  ['p', 'Aquí vive cada proveedor desde el primer contacto hasta que empieza a operar. Arriba verás las **4 etapas** con cuántos proveedores hay en cada una y cuánto tardan en promedio.'],
  ['tabla', ['Etapa', 'Cuándo usarla'], [
    ['1. Contactado', 'Primer contacto con el proveedor.'],
    ['2. Seguimiento documentos', 'Está entregando sus documentos.'],
    ['3. Firma de contrato', 'Contrato enviado o en firma.'],
    ['4. Operando', 'Ya opera: suma a Cerrados y entra a Onboarding.'],
  ], [3200, 6440]],
  ['h2', 'Registrar un proveedor'],
  ['pasos', [
    'Pulsa **+ Asignar proveedor** (o hazlo desde el detalle de una vacante en el Tablero).',
    'Elige la **Vacante**, escribe el nombre o razón social del **Proveedor**, las **unidades** y la **fecha de disponibilidad**.',
    'Deja la etapa en **Contactado** y guarda.',
  ]],
  ['h2', 'Moverlo de etapa'],
  ['vinetas', [
    '**Arrastra** la tarjeta a la columna de la nueva etapa, o',
    'usa el **selector** que está abajo de cada tarjeta.',
  ]],
  ['tip', 'Cada cambio de etapa queda registrado con fecha y hora. Así el tablero mide cuántos días tarda cada etapa y cuánto falta para que el proveedor opere. Muévelo el mismo día que avanza.'],
  ['h2', 'Prospectos sin vacante'],
  ['p', 'Si te reportan un proveedor para una vacante que todavía no existe en el tablero, regístralo en **Prospectos sin vacante** (debajo de las instrucciones). Cuando exista la vacante, pulsa **Asignar a vacante** y pasará a las etapas con sus datos.'],
  ['salto'],

  // --- 5 ---
  ['h1', '5. Onboarding: las dos primeras semanas'],
  ['h2', 'Vacantes cubiertas'],
  ['p', 'Arriba aparecen las vacantes que ya completaron su objetivo, con sus proveedores. Si alguna se creó por error, el botón **Borrar** la elimina (pide confirmación y no se puede deshacer).'],
  ['h2', 'Evaluar a un proveedor'],
  ['pasos', [
    'Revisa su **Fecha de ingreso**: de ahí se calculan la semana 1 y la semana 2.',
    'Al terminar cada semana, captura su **Rendimiento** (% de cumplimiento) y su **Evaluación** (1 a 5 estrellas).',
    'Agrega un comentario breve de lo más importante.',
  ]],
  ['tip', 'Los cambios se guardan solos al salir de cada campo; no hay botón de guardar.'],
  ['tabla', ['Chip', 'Significa'], [
    ['Próxima', 'La semana todavía no empieza.'],
    ['En curso', 'La semana está corriendo.'],
    ['Por evaluar', 'Ya terminó y falta capturar la evaluación.'],
    ['Evaluada', 'Ya tiene calificación.'],
  ], [3000, 6640]],
  ['salto'],

  // --- 6 ---
  ['h1', '6. Bajas de proveedor'],
  ['h2', 'Dar de baja a un proveedor'],
  ['pasos', [
    'En **Onboarding**, busca al proveedor y pulsa el botón rojo **Dar de baja**.',
    'Elige el **motivo**: Bajo rendimiento, Incumplimiento operativo, Documentación / legal, Renuncia del proveedor u Otro.',
    'Captura la **fecha de baja**, la **facturación pendiente** en pesos y el **detalle** de qué la detonó (obligatorio si el motivo es «Otro»).',
    'Guarda. El proveedor pasa a **Bajas de proveedor** como **Pendiente**.',
  ]],
  ['importante', 'Al dar de baja, las unidades del proveedor se **liberan** en su vacante. Si la vacante deja de estar cubierta, regresa al **Tablero** para buscar reemplazo.'],
  ['h2', 'Cerrar una baja'],
  ['tabla', ['Estatus', 'Significa'], [
    ['Pendiente', 'Falta algo por cerrar con el proveedor.'],
    ['Cerrado · Liquidado', 'Ya se le pagó lo pendiente.'],
    ['Cerrado · Pago retenido', 'Se retuvo el pago.'],
  ], [3200, 6440]],
  ['pasos', [
    'En la tarjeta de la baja pulsa **Cerrar**.',
    'Elige **Liquidado** o **Pago retenido**, ajusta la facturación final y agrega una nota.',
    'Si te equivocaste, usa **Reabrir** o el lápiz para editar.',
  ]],
  ['tip', 'Haz clic en una barra de «Por motivo» o «Por zona» para ver solo esas bajas. Para quitar el filtro, pulsa el chip con «×».'],
  ['salto'],

  // --- 7 ---
  ['h1', '7. Indicadores'],
  ['p', 'Es la vista general para saber cómo vamos. No se edita nada aquí.'],
  ['vinetas', [
    '**Avance por cliente, tipo de unidad y reclutador**: la barra gris es el objetivo y la roja lo cerrado.',
    '**Proveedores por etapa**: cuántos hay en cada etapa de contratación.',
    '**Ciudades por cliente y tipo de unidad**: cada celda muestra «cerradas / objetivo». Más oscuro = más cubierto.',
  ]],
  ['tip', 'Pasa el cursor sobre una barra o una celda para ver el detalle exacto.'],

  // --- 8 ---
  ['h1', '8. Catálogos y Usuarios'],
  ['h2', 'Catálogos'],
  ['p', 'Son las listas que alimentan los formularios: **Clientes**, **Localidades**, **Tipos de vehículo** y **Reclutadores**. Usa **+ Agregar** para dar de alta uno nuevo y el lápiz para corregirlo.'],
  ['importante', 'No se puede eliminar algo que está en uso (por ejemplo, un cliente con vacantes). Antes de crear un registro nuevo, revisa que no exista ya con otro nombre.'],
  ['h2', 'Usuarios (solo administradores)'],
  ['pasos', [
    'Entra a **Usuarios** y pulsa **+ Nuevo usuario**.',
    'Escribe su **nombre** y su **correo de Google** @bdbcompany.com.',
    'Elige el **rol** (Reclutador o Administrador) y su **reclutador vinculado**.',
    'Comparte con la persona la liga del tablero.',
  ]],
  ['salto'],

  // --- 9 ---
  ['h1', '9. Problemas frecuentes'],
  ['tabla', ['Si pasa esto…', 'Haz esto'], [
    ['Veo «Sin acceso».', 'Pide a un administrador que agregue tu correo en Usuarios y que esté Activo.'],
    ['Creé una vacante y no la veo en el Tablero.', 'Revisa los filtros de arriba. Si ya tiene proveedores en Operando que completan el objetivo, está en Onboarding.'],
    ['Una vacante pasó a Onboarding sin proveedores.', 'Se creó mal. Bórrala con el botón Borrar en Vacantes cubiertas y vuelve a crearla.'],
    ['No aparece un cambio que hizo mi compañero.', 'Espera unos segundos (se actualiza cada 30 s) o recarga la página con Ctrl + F5.'],
    ['Me equivoqué de etapa.', 'Regresa la tarjeta a la etapa correcta; el tiempo se ajusta desde ese momento.'],
    ['Registré mal una baja.', 'En Bajas de proveedor, usa el lápiz para editarla o Reabrir si ya la cerraste.'],
    ['Me sale un mensaje de error al guardar.', 'Lee el mensaje en rojo del formulario: indica qué campo falta o está mal.'],
  ], [3800, 5840]],

  // --- 10 ---
  ['h1', '10. Glosario'],
  ['tabla', ['Palabra', 'Significado'], [
    ['Vacante', 'Necesidad de un cliente: cuántas unidades de qué tipo y en qué ciudad.'],
    ['Objetivo', 'Unidades que se deben cubrir en la vacante.'],
    ['Cerrados', 'Unidades con proveedor ya operando. Se calcula solo.'],
    ['Efectividad', 'Porcentaje de cerrados sobre el objetivo.'],
    ['Etapa', 'Momento del proveedor en su contratación.'],
    ['Prospecto sin vacante', 'Proveedor reportado para una vacante que aún no existe.'],
    ['Onboarding', 'Seguimiento de las dos primeras semanas de un proveedor que ya opera.'],
    ['Baja', 'Salida de un proveedor; queda pendiente hasta liquidar o retener su pago.'],
  ], [3000, 6640]],
  ['p', ''],
  ['p', '¿Dudas o algo no funciona como dice este manual? Escribe a la coordinación de Redex.'],
];
