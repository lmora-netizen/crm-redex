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

// Metas oficiales al 09/12/2026. Por ciudad: [ciudad, tipo de vehículo, meta, ya llevamos].
// Sin tipo de vehículo cuenta cualquiera. Una ciudad con varios nombres en el catálogo se
// escribe como lista (se usa el primero que exista). Los programas que ya existen no se tocan.
const METAS_OFICIALES = [
  // Spot: 20 vehículos en Torreón (STR1), de cualquier tipo
  { nombre: 'Mercado Libre Spot', cliente: 'Mercado Libre', metas: [['STR1', null, 20, 0]] },
  { nombre: 'Mercado Libre SDD', cliente: 'Mercado Libre', meta_total: 71, metas: [
    ['SGD1', 'Small Van', 4, 0], ['SGD1', 'Large Van', 1, 0],
    ['SMT3', 'Small Van', 1, 0], ['SMT3', 'Large Van', 3, 0],
    ['SMT2', 'Large Van', 1, 0], ['SGD3', 'Large Van', 1, 0],
  ] },
  { nombre: 'Estafeta', cliente: 'Estafeta', metas: [
    ['CLM', '', 5, 2], ['MXH', '', 5, 4], ['MXT', '', 1, 2],
  ] },
  { nombre: 'Coppel', cliente: 'Coppel', metas: [
    ['Azcapotzalco', '', 2, 0], ['Iztapalapa', '', 5, 1],
    [['Express Guadalajara', 'Guadalajara'], '', 5, 0], [['Express Villa Hermosa', 'Villahermosa'], '', 1, 1],
  ] },
  { nombre: 'Walmart', cliente: 'Walmart', metas: [
    ['Guadalajara', '', 2, 2], ['Villahermosa', '', 1, 2],
  ] },
];

function cargarMetasOficiales() {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    return cargarMetasOficiales_();
  });
}

function cargarMetasOficiales_() {
  {
    // Busca por nombre (el primero de la lista que exista); si ninguno existe, crea el primero
    const idDe = (tabla, nombres) => {
      const lista = [].concat(nombres), filas = leer_(tabla);
      for (const nombre of lista) {
        const r = filas.find(x => String(x.nombre).toLowerCase() === nombre.toLowerCase() ||
          (tabla === 'TiposVehiculo' && unificado_(x.nombre) === nombre));
        if (r) return r.id;
      }
      return insertar_(tabla, { nombre: lista[0] });
    };
    const existentes = leer_('Programas').map(p => p.nombre);
    const hechos = [];
    METAS_OFICIALES.filter(p => !existentes.includes(p.nombre)).forEach(p => {
      const creado = ahora_();
      const programa = insertar_('Programas', { nombre: p.nombre, cliente_id: idDe('Clientes', p.cliente), meta_total: p.meta_total || 0, creado_en: creado });
      p.metas.forEach(([ciudad, tipo, objetivo, base]) => insertar_('Metas', {
        programa_id: programa, localidad_id: idDe('Localidades', ciudad), tipo_vehiculo_id: tipo ? idDe('TiposVehiculo', tipo) : '',
        objetivo, base, creado_en: creado,
      }));
      hechos.push(p.nombre);
    });
    const resumen = hechos.length ? `Metas cargadas: ${hechos.join(', ')}` : 'Todas las metas ya existían; no se cambió nada.';
    if (hechos.length) registrar_({ nombre: 'Mantenimiento' }, 'meta', {}, resumen);
    Logger.log(resumen);
    return resumen;
  }
}

// Vacantes que pide coordinación. Una vacante igual (cliente, ciudad y tipo) no se duplica.
const VACANTES_NUEVAS = [
  // [cliente, ciudad, tipo de vehículo, unidades, esquema]
  ['Trupper', 'Por definir', '53"', 1, ''],
];

// Crea las vacantes de VACANTES_NUEVAS y las metas oficiales que falten (Mercado Libre Spot).
// Se puede ejecutar varias veces sin duplicar nada.
function cargarPendientesCoordinacion() {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    requerirAdmin_(usuario);
    const idDe = (tabla, nombre) => {
      const r = leer_(tabla).find(x => String(x.nombre).trim().toLowerCase() === nombre.toLowerCase());
      return r ? r.id : insertar_(tabla, { nombre });
    };
    const creadas = [];
    VACANTES_NUEVAS.forEach(([cliente, ciudad, tipo, cantidad, esquema]) => {
      const v = { cliente_id: idDe('Clientes', cliente), localidad_id: idDe('Localidades', ciudad), tipo_vehiculo_id: idDe('TiposVehiculo', tipo) };
      if (leer_('Vacantes').some(x => x.cliente_id === v.cliente_id && x.localidad_id === v.localidad_id && x.tipo_vehiculo_id === v.tipo_vehiculo_id)) return;
      insertar_('Vacantes', Object.assign(v, { cantidad, esquema, tentativo: 0, cerrados: 0, inicio_inmediato: 1, creado_en: ahora_() }));
      creadas.push(`${cliente} · ${ciudad} · ${tipo} (${cantidad} u.)`);
    });
    if (creadas.length) registrar_(usuario, 'vacante_creada', {}, `Nueva vacante: ${creadas.join(', ')}`);
    const metas = cargarMetasOficiales_();
    const resumen = `${creadas.length ? `Vacantes creadas: ${creadas.join(', ')}.` : 'Las vacantes ya existían.'} ${metas}`;
    Logger.log(resumen);
    return resumen;
  });
}

// Antes las 4 fases de alta se capturaban en la vacante; ahora van en cada proveedor.
// Copia el alta de cada vacante a sus proveedores activos que no estén en Operando y no
// tengan alta propia. Se puede ejecutar varias veces: lo que ya se pasó no se toca.
function pasarAltaAProveedores() {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    const vacantes = porId_('Vacantes');
    let copiados = 0, cerrados = 0;
    leer_('Proveedores').filter(a => activo_(a) && a.estado !== 'Operando' && !FASES_ALTA_.some(f => a[f])).forEach(a => {
      const v = vacantes.get(a.vacante_id);
      if (!v || !FASES_ALTA_.some(f => v[f])) return;
      const alta = {};
      FASES_ALTA_.forEach(f => { alta[f] = v[f] || ''; });
      if (altaCompleta_(alta)) { alta.fecha_cierre = ahora_(); cerrados++; }
      actualizar_('Proveedores', a.id, alta);
      copiados++;
    });
    const resumen = copiados
      ? `Alta copiada a ${copiados} proveedores; ${cerrados} quedaron cerrados por tener las 4 fases completas.`
      : 'No había alta por copiar.';
    if (copiados) registrar_({ nombre: 'Mantenimiento' }, 'mantenimiento', {}, resumen);
    Logger.log(resumen);
    return resumen;
  });
}

// Corte de metas: fija lo que queda pendiente hoy en un programa. Las ciudades de la lista
// quedan con esas unidades por reclutar; las que no aparecen se marcan como cubiertas. Los
// cierres nuevos se cuentan desde este corte. Ejecutarla otra vez el mismo día no cambia nada.
const CORTE_METAS = {
  programa: 'Mercado Libre SDD',
  fecha: '2026-12-28',
  pendientes: [
    // [ciudad, tipo de vehículo, unidades pendientes]
    ['SGD3', 'Large Van', 1],
    ['SMT3', 'Large Van', 3],
    ['SGD1', 'Small Van', 1],
  ],
  // Próximos ingresos que se agregan con el corte: [cliente, ciudad, tipo de vehículo, unidades]
  proximos: [],
};

function aplicarCorteMetas() {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    const programa = leer_('Programas').find(p => p.nombre === CORTE_METAS.programa);
    if (!programa) throw new Error(`No existe el programa «${CORTE_METAS.programa}».`);
    const idDe = (tabla, nombre) => {
      const r = leer_(tabla).find(x => String(x.nombre).toLowerCase() === nombre.toLowerCase() ||
        (tabla === 'TiposVehiculo' && unificado_(x.nombre) === nombre));
      return r ? r.id : insertar_(tabla, { nombre });
    };
    const lista = CORTE_METAS.pendientes.map(([ciudad, tipo, n]) => ({ localidad_id: idDe('Localidades', ciudad), tipo_vehiculo_id: idDe('TiposVehiculo', tipo), n }));
    const metas = leer_('Metas').filter(m => m.programa_id === programa.id);
    const marca = `Corte del ${CORTE_METAS.fecha} de ${CORTE_METAS.programa}`;
    if (leer_('Bitacora').some(b => b.tipo === 'meta' && String(b.descripcion).startsWith(marca))) {
      Logger.log('Este corte ya estaba aplicado; no se cambió nada.');
      return 'Ya estaba aplicado';
    }
    const creado = ahora_();
    const usadas = new Set();
    lista.forEach(p => {
      const m = metas.find(x => x.localidad_id === p.localidad_id && (x.tipo_vehiculo_id || '') === p.tipo_vehiculo_id);
      if (m) { actualizar_('Metas', m.id, { objetivo: p.n, base: 0, creado_en: creado }); usadas.add(m.id); }
      else insertar_('Metas', { programa_id: programa.id, localidad_id: p.localidad_id, tipo_vehiculo_id: p.tipo_vehiculo_id, objetivo: p.n, base: 0, creado_en: creado });
    });
    // Lo que no está en la lista ya se cubrió
    metas.filter(m => !usadas.has(m.id)).forEach(m => actualizar_('Metas', m.id, { base: m.objetivo || 0, creado_en: creado }));
    const pendientes = lista.reduce((t, p) => t + p.n, 0);
    const resumen = `${marca}: ${pendientes} unidades pendientes en ${lista.length} ciudades; ${metas.length - usadas.size} marcadas como cubiertas.`;
    const proximos = (CORTE_METAS.proximos || []).map(([cliente, ciudad, tipo, unidades]) => insertar_('ProximosIngresos', {
      cliente_id: idDe('Clientes', cliente), localidad_id: idDe('Localidades', ciudad), tipo_vehiculo_id: idDe('TiposVehiculo', tipo),
      unidades, creado_en: creado,
    })).length;
    registrar_({ nombre: 'Mantenimiento' }, 'meta', {}, resumen + (proximos ? ` ${proximos} próximo${proximos > 1 ? 's' : ''} ingreso${proximos > 1 ? 's' : ''} agregado${proximos > 1 ? 's' : ''}.` : ''));
    Logger.log(resumen);
    return resumen;
  });
}

// Cambios sueltos a las metas de varios clientes. Cada fila deja la meta de esa ciudad con
// el objetivo y lo cubierto indicados, y crea la ciudad o el tipo si faltan en el catálogo.
// Para otro ajuste, cambia la fecha y la lista.
const AJUSTE_METAS = {
  fecha: '2026-12-29',
  metas: [
    // [programa, ciudad (o nombres posibles; se crea el primero), tipo de vehículo, objetivo, cubiertas]
    ['Walmart', 'Mérida', '3.5 TON', 1, 1],
    ['Coppel', 'Monterrey', '', 1, 1],
    ['Coppel', ['Gómez Palacio', 'Gómez Palacios'], '', 2, 2],
    ['Mercado Libre Spot', 'STR1', '', 2, 2],
  ],
};

function aplicarAjusteMetas() {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    const marca = `Ajuste de metas del ${AJUSTE_METAS.fecha}`;
    if (leer_('Bitacora').some(b => b.tipo === 'meta' && String(b.descripcion).startsWith(marca))) {
      Logger.log('Este ajuste ya estaba aplicado; no se cambió nada.');
      return 'Ya estaba aplicado';
    }
    const programas = {};
    AJUSTE_METAS.metas.forEach(([nombre]) => {
      programas[nombre] = leer_('Programas').find(p => p.nombre === nombre);
      if (!programas[nombre]) throw new Error(`No existe el programa «${nombre}».`);
    });
    // Compara sin acentos ni mayúsculas para no duplicar una ciudad ya capturada
    const simple = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const idDe = (tabla, nombres) => {
      const lista = [].concat(nombres);
      const r = leer_(tabla).find(x => lista.some(n => simple(n) === simple(x.nombre)));
      return r ? r.id : insertar_(tabla, { nombre: lista[0] });
    };
    const creado = ahora_();
    const hechos = AJUSTE_METAS.metas.map(([nombre, ciudad, tipo, objetivo, base]) => {
      const programa_id = programas[nombre].id, localidad_id = idDe('Localidades', ciudad);
      const tipo_vehiculo_id = tipo ? idDe('TiposVehiculo', tipo) : '';
      const m = leer_('Metas').find(x => x.programa_id === programa_id && x.localidad_id === localidad_id && (x.tipo_vehiculo_id || '') === tipo_vehiculo_id);
      if (m) actualizar_('Metas', m.id, { objetivo, base, creado_en: creado });
      else insertar_('Metas', { programa_id, localidad_id, tipo_vehiculo_id, objetivo, base, creado_en: creado });
      return `${nombre} ${[].concat(ciudad)[0]} ${base} de ${objetivo}`;
    });
    const resumen = `${marca}: ${hechos.join(', ')}.`;
    registrar_({ nombre: 'Mantenimiento' }, 'meta', {}, resumen);
    Logger.log(resumen);
    return resumen;
  });
}
