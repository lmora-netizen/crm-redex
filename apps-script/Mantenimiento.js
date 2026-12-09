// Tareas de mantenimiento que un administrador ejecuta desde el editor.
// Se pueden repetir sin efecto: si ya no hay nada que corregir, no cambian nada.

// Nombre unificado de cada tipo de vehículo, según cómo se haya escrito
const TIPOS_UNIFICADOS = {
  'large van': 'Large Van',
  'lv': 'Large Van',
  'small van': 'Small Van',
  'sv': 'Small Van',
};

const unificado_ = nombre => TIPOS_UNIFICADOS[String(nombre || '').trim().toLowerCase()] || null;

// Junta los tipos de vehículo escritos de varias formas (LARGE VAN, LV…) en uno solo
// y pasa al nombre unificado las vacantes, prospectos y bajas que los usaban.
function unificarTiposVehiculo() {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    const cambios = [];
    const grupos = {};
    leer_('TiposVehiculo').forEach(t => {
      const nombre = unificado_(t.nombre);
      if (nombre) (grupos[nombre] = grupos[nombre] || []).push(t);
    });

    Object.keys(grupos).forEach(nombre => {
      const tipos = grupos[nombre].sort((a, b) => a.id - b.id);
      // Se conserva el que ya tiene el nombre correcto o, si no, el más antiguo
      const queda = tipos.find(t => t.nombre === nombre) || tipos[0];
      if (queda.nombre !== nombre) {
        actualizar_('TiposVehiculo', queda.id, { nombre });
        cambios.push(`«${queda.nombre}» → «${nombre}»`);
      }
      tipos.filter(t => t.id !== queda.id).forEach(t => {
        const vacantes = leer_('Vacantes').filter(v => v.tipo_vehiculo_id === t.id);
        vacantes.forEach(v => actualizar_('Vacantes', v.id, { tipo_vehiculo_id: queda.id }));
        leer_('Metas').filter(m => m.tipo_vehiculo_id === t.id).forEach(m => actualizar_('Metas', m.id, { tipo_vehiculo_id: queda.id }));
        borrar_('TiposVehiculo', t.id);
        cambios.push(`«${t.nombre}» unido a «${nombre}» (${vacantes.length} vacantes)`);
      });
    });

    // Prospectos y bajas guardan el tipo como texto
    ['Prospectos', 'Bajas'].forEach(tabla => {
      leer_(tabla).forEach(r => {
        const nombre = unificado_(r.tipo_vehiculo);
        if (nombre && r.tipo_vehiculo !== nombre) actualizar_(tabla, r.id, { tipo_vehiculo: nombre });
      });
    });

    const resumen = cambios.length ? cambios.join('; ') : 'No había tipos de vehículo duplicados.';
    if (cambios.length) registrar_({ nombre: 'Mantenimiento' }, 'mantenimiento', {}, `Tipos de vehículo unificados: ${resumen}`);
    Logger.log(resumen);
    return resumen;
  });
}

// Meta oficial de Mercado Libre SDD (09/12/2026): 71 unidades, de las que faltan 11.
// Crea el programa y sus metas por ciudad y tipo de vehículo; si ya existe, no hace nada.
const METAS_ML_SDD = {
  nombre: 'Mercado Libre SDD',
  cliente: 'Mercado Libre',
  meta_total: 71,
  metas: [
    // [ciudad, tipo de vehículo, unidades por reclutar]
    ['SGD1', 'Small Van', 4],
    ['SGD1', 'Large Van', 1],
    ['SMT3', 'Small Van', 1],
    ['SMT3', 'Large Van', 3],
    ['SMT2', 'Large Van', 1],
    ['SGD3', 'Large Van', 1],
  ],
};

function crearMetasMercadoLibreSDD() {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    if (leer_('Programas').some(p => p.nombre === METAS_ML_SDD.nombre)) {
      Logger.log(`Ya existe «${METAS_ML_SDD.nombre}»; no se cambió nada.`);
      return 'Ya existía';
    }
    // Busca por nombre; si no existe la ciudad, el cliente o el tipo, lo crea en el catálogo
    const idDe = (tabla, nombre) => {
      const r = leer_(tabla).find(x => String(x.nombre).toLowerCase() === nombre.toLowerCase() ||
        (tabla === 'TiposVehiculo' && unificado_(x.nombre) === nombre));
      return r ? r.id : insertar_(tabla, { nombre });
    };
    const creado = ahora_();
    const programa = insertar_('Programas', {
      nombre: METAS_ML_SDD.nombre, cliente_id: idDe('Clientes', METAS_ML_SDD.cliente), meta_total: METAS_ML_SDD.meta_total, creado_en: creado,
    });
    METAS_ML_SDD.metas.forEach(([ciudad, tipo, objetivo]) => insertar_('Metas', {
      programa_id: programa, localidad_id: idDe('Localidades', ciudad), tipo_vehiculo_id: idDe('TiposVehiculo', tipo), objetivo, creado_en: creado,
    }));
    const pendientes = METAS_ML_SDD.metas.reduce((t, m) => t + m[2], 0);
    registrar_({ nombre: 'Mantenimiento' }, 'meta', {}, `Meta ${METAS_ML_SDD.nombre}: ${METAS_ML_SDD.meta_total} unidades, ${pendientes} pendientes`);
    Logger.log(`Listo: ${METAS_ML_SDD.nombre} con meta de ${METAS_ML_SDD.meta_total} y ${pendientes} unidades pendientes en ${METAS_ML_SDD.metas.length} metas.`);
    return 'Creado';
  });
}
