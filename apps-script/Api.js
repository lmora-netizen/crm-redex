// Funciones que la página llama con google.script.run. Cada una identifica a
// quien entra por su cuenta de Google y revisa su rol antes de actuar.

function cargarTodo() {
  const usuario = usuarioActual_();
  // Último acceso, sin escribir en cada refresco automático
  if (!usuario.ultimo_acceso || usuario.ultimo_acceso < Utilities.formatDate(new Date(Date.now() - 600000), ZONA, 'yyyy-MM-dd HH:mm:ss')) {
    actualizar_('Usuarios', usuario.id, { ultimo_acceso: ahora_() });
  }
  return {
    usuario,
    clientes: catalogo_('Clientes'),
    localidades: catalogo_('Localidades'),
    tiposVehiculo: catalogo_('TiposVehiculo'),
    reclutadores: catalogo_('Reclutadores'),
    vacantes: vistaVacantes_(),
    asignaciones: vistaAsignaciones_(),
    onboarding: vistaOnboarding_(),
    etapas: vistaEtapas_(),
    prospectos: vistaProspectos_(),
    bajas: vistaBajas_(),
    programas: vistaProgramas_(),
    proximos: vistaProximos_(),
    usuarios: usuario.rol === 'admin' ? vistaUsuarios_() : [],
  };
}

// Las acciones de la página regresan también el tablero completo: así un cambio es un solo
// viaje al servidor en lugar de dos (guardar y luego recargar).
const ACCIONES_ = ['guardarCatalogo', 'borrarCatalogo', 'guardarVacante', 'borrarVacante', 'guardarAsignacion', 'borrarAsignacion',
  'guardarOnboarding', 'guardarProspecto', 'borrarProspecto', 'guardarUsuario', 'borrarUsuario',
  'darDeBaja', 'guardarBaja', 'cerrarBaja', 'reabrirBaja', 'guardarPrograma', 'guardarMeta', 'borrarMeta',
  'guardarProximo', 'borrarProximo'];

function accionYCargar(nombre, args) {
  if (ACCIONES_.indexOf(nombre) < 0) throw new Error('Acción no disponible: ' + nombre);
  const resultado = globalThis[nombre].apply(null, args || []);
  return { resultado, todo: cargarTodo() };
}

// --- Catálogos ---

const CATALOGOS_ = {
  clientes: { tabla: 'Clientes', campos: { nombre: 'Nombre', contacto: 'Contacto', telefono: 'Teléfono' }, uso: ['cliente_id'] },
  localidades: { tabla: 'Localidades', campos: { nombre: 'Nombre', estado: 'Estado' }, uso: ['localidad_id'] },
  'tipos-vehiculo': { tabla: 'TiposVehiculo', campos: { nombre: 'Nombre', descripcion: 'Descripción' }, uso: ['tipo_vehiculo_id'] },
  reclutadores: { tabla: 'Reclutadores', campos: { nombre: 'Nombre', email: 'Correo' }, uso: ['reclutador_id'] },
};

function catalogoDe_(ruta) {
  const c = CATALOGOS_[ruta];
  if (!c) throw new Error('Catálogo no encontrado');
  return c;
}

function guardarCatalogo(ruta, datos, id) {
  return conCandado_(() => {
    usuarioActual_();
    const { tabla, campos } = catalogoDe_(ruta);
    const nombres = Object.keys(campos);
    const registro = {};
    nombres.forEach((c, i) => { registro[c] = texto_(datos[c], campos[c], i === 0); });
    const duplicado = leer_(tabla).find(r => String(r.nombre).toLowerCase() === registro.nombre.toLowerCase() && r.id !== Number(id));
    if (duplicado) throw new Error('Ya existe un registro con ese nombre.');
    if (id) {
      if (!actualizar_(tabla, id_(id), registro)) throw new Error('Registro no encontrado');
      return buscar_(tabla, id);
    }
    return buscar_(tabla, insertar_(tabla, registro));
  });
}

function borrarCatalogo(ruta, id) {
  return conCandado_(() => {
    usuarioActual_();
    const { tabla } = catalogoDe_(ruta);
    const n = id_(id);
    const campo = catalogoDe_(ruta).uso[0];
    const enUso = leer_('Vacantes').some(v => v[campo] === n) || (ruta === 'reclutadores' && leer_('Proveedores').some(a => a.reclutador_id === n)) ||
      leer_('Metas').some(m => m[campo] === n) || leer_('ProximosIngresos').some(p => p[campo] === n) || (ruta === 'clientes' && leer_('Programas').some(p => p.cliente_id === n));
    if (enUso) throw new Error('No se puede eliminar: el registro está en uso por vacantes o proveedores.');
    if (!borrar_(tabla, n)) throw new Error('Registro no encontrado');
    if (ruta === 'reclutadores') {
      leer_('Usuarios').filter(u => u.reclutador_id === n).forEach(u => actualizar_('Usuarios', u.id, { reclutador_id: null }));
      leer_('Prospectos').filter(p => p.reclutador_id === n).forEach(p => actualizar_('Prospectos', p.id, { reclutador_id: null }));
    }
    return true;
  });
}

// --- Vacantes ---

const CAMPOS_VACANTE_ = ['cliente_id', 'localidad_id', 'tipo_vehiculo_id', 'reclutador_id', 'esquema', 'cantidad', 'tentativo',
  'cerrados', 'tarifa_min', 'tarifa_max', 'direccion_origen', 'km_diario', 'tipo_ruta', 'horario', 'dias_operacion',
  'fecha_arranque', 'inicio_inmediato', 'fecha_termino', 'notas', 'seguimiento', 'solicitud_usuario', 'usuario_activo',
  'capacitacion_lp', 'capacitacion_conciliacion'];

function leerVacante_(b) {
  const datos = {
    cliente_id: entero_(b.cliente_id, 'Cliente', { min: 1, obligatorio: true }),
    localidad_id: entero_(b.localidad_id, 'Localidad', { min: 1, obligatorio: true }),
    tipo_vehiculo_id: entero_(b.tipo_vehiculo_id, 'Tipo de vehículo', { min: 1, obligatorio: true }),
    reclutador_id: entero_(b.reclutador_id, 'Reclutador', { min: 1 }),
    esquema: texto_(b.esquema, 'Esquema'),
    cantidad: entero_(b.cantidad, 'Objetivo', { min: 1, obligatorio: true }),
    tentativo: entero_(b.tentativo, 'Tentativo de cierre') || 0,
    tarifa_min: decimal_(b.tarifa_min, 'Tarifa mínima'),
    tarifa_max: decimal_(b.tarifa_max, 'Tarifa máxima'),
    direccion_origen: texto_(b.direccion_origen, 'Dirección origen'),
    km_diario: texto_(b.km_diario, 'Km diario'),
    tipo_ruta: texto_(b.tipo_ruta, 'Tipo de ruta'),
    horario: texto_(b.horario, 'Horario'),
    dias_operacion: entero_(b.dias_operacion, 'Días de operación'),
    fecha_arranque: fecha_(b.fecha_arranque, 'Inicio de vigencia'),
    inicio_inmediato: b.inicio_inmediato === true || b.inicio_inmediato === 'on' || String(b.inicio_inmediato) === '1' ? 1 : 0,
    fecha_termino: fecha_(b.fecha_termino, 'Término de vigencia'),
    notas: texto_(b.notas, 'Comentarios'),
    seguimiento: texto_(b.seguimiento, 'Seguimiento'),
    solicitud_usuario: texto_(b.solicitud_usuario, 'Solicitud de usuario'),
    usuario_activo: texto_(b.usuario_activo, 'Usuario activo'),
    capacitacion_lp: texto_(b.capacitacion_lp, 'Capacitación LP'),
    capacitacion_conciliacion: texto_(b.capacitacion_conciliacion, 'Capacitación conciliación'),
  };
  // El alta ahora se captura en cada proveedor; la de la vacante solo se conserva
  FASES_ALTA_.forEach(f => { if (b[f] === undefined) delete datos[f]; });
  const existe = (tabla, valor) => valor === null || buscar_(tabla, valor);
  if (!existe('Clientes', datos.cliente_id) || !existe('Localidades', datos.localidad_id) ||
      !existe('TiposVehiculo', datos.tipo_vehiculo_id) || !existe('Reclutadores', datos.reclutador_id)) {
    throw new Error('Alguno de los registros seleccionados ya no existe.');
  }
  return datos;
}

const vacantePorId_ = id => vistaVacantes_().find(v => v.id === Number(id));
const nombreVacante_ = v => `${v.cliente} · ${v.localidad} · ${v.tipo_vehiculo}`;

function guardarVacante(b, id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    // Cerrados no se captura: lo suman los proveedores al pasar a Operando
    const datos = leerVacante_(b);
    if (!id) {
      const nuevo = insertar_('Vacantes', Object.assign({}, datos, { cerrados: 0, creado_en: ahora_() }));
      const v = vacantePorId_(nuevo);
      registrar_(usuario, 'vacante_creada', { vacante_id: v.id, reclutador_id: v.reclutador_id }, `Nueva vacante: ${nombreVacante_(v)} (${v.cantidad} u.)`);
      return v;
    }
    const antes = vacantePorId_(id);
    if (!antes) throw new Error('Vacante no encontrada');
    actualizar_('Vacantes', antes.id, datos);
    const v = vacantePorId_(id);
    const cambios = [];
    if (antes.cerrados !== v.cerrados) cambios.push(`cerrados ${antes.cerrados} → ${v.cerrados}`);
    if (antes.cantidad !== v.cantidad) cambios.push(`objetivo ${antes.cantidad} → ${v.cantidad}`);
    if (antes.tentativo !== v.tentativo) cambios.push(`tentativo ${antes.tentativo} → ${v.tentativo}`);
    if (antes.reclutador_id !== v.reclutador_id) cambios.push(`reclutador → ${v.reclutador || 'Todo el equipo'}`);
    if (CAMPOS_VACANTE_.some(c => antes[c] !== v[c])) {
      registrar_(usuario, 'vacante_editada', { vacante_id: v.id, reclutador_id: v.reclutador_id },
        `Vacante ${nombreVacante_(v)} actualizada${cambios.length ? `: ${cambios.join(', ')}` : ''}`);
    }
    return v;
  });
}

function borrarVacante(id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const v = vacantePorId_(id_(id));
    if (!v) throw new Error('Vacante no encontrada');
    const suyas = leer_('Proveedores').filter(a => a.vacante_id === v.id).map(a => a.id);
    borrarDonde_('Etapas', t => suyas.includes(t.asignacion_id));
    borrarDonde_('Onboarding', o => suyas.includes(o.asignacion_id));
    borrarDonde_('Proveedores', a => a.vacante_id === v.id);
    borrar_('Vacantes', v.id);
    registrar_(usuario, 'vacante_eliminada', { vacante_id: v.id, reclutador_id: v.reclutador_id }, `Vacante eliminada: ${nombreVacante_(v)}`);
    return true;
  });
}

// --- Proveedores en etapas de contratación ---

function leerAsignacion_(b) {
  if (!ESTADOS.includes(b.estado)) throw new Error(`Etapa inválida. Usa: ${ESTADOS.join(', ')}`);
  const datos = {
    vacante_id: entero_(b.vacante_id, 'Vacante', { min: 1, obligatorio: true }),
    reclutador_id: entero_(b.reclutador_id, 'Reclutador', { min: 1, obligatorio: true }),
    proveedor: texto_(b.proveedor, 'Proveedor', true),
    unidades: entero_(b.unidades, 'Unidades', { min: 1, obligatorio: true }),
    fecha_disponibilidad: fecha_(b.fecha_disponibilidad, 'Fecha de disponibilidad', true),
    estado: b.estado,
    notas: texto_(b.notas, 'Notas'),
  };
  // Las fases de alta solo cambian si vienen en la petición
  FASES_ALTA_.forEach(f => { if (b[f] !== undefined) datos[f] = texto_(b[f], 'Fase de alta'); });
  if (!buscar_('Vacantes', datos.vacante_id) || !buscar_('Reclutadores', datos.reclutador_id)) {
    throw new Error('Alguno de los registros seleccionados ya no existe.');
  }
  return datos;
}

const asignacionPorId_ = id => {
  const a = buscar_('Proveedores', id);
  return a ? vistaAsignacion_(a, contexto_()) : null;
};

function guardarAsignacion(b, id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const datos = leerAsignacion_(b);
    if (!id) {
      const nuevo = insertar_('Proveedores', Object.assign({}, datos, {
        creado_en: dia_(), actualizado_en: ahora_(), fecha_operativo: datos.estado === 'Operando' ? dia_() : null,
        fecha_cierre: cerrada_(datos) ? ahora_() : null,
      }));
      cambiarTramo_(nuevo, datos.estado);
      asegurarOnboarding_(nuevo, datos);
      ajustarCerrados_(datos.vacante_id, aporte_(datos));
      const a = asignacionPorId_(nuevo);
      registrar_(usuario, 'asignacion_creada', { vacante_id: a.vacante_id, asignacion_id: a.id, reclutador_id: a.reclutador_id, nuevo: a.estado },
        `Nuevo proveedor ${a.proveedor} (${a.unidades} u.) en ${a.estado} para ${a.cliente} · ${a.localidad}`);
      return a;
    }
    const antes = asignacionPorId_(id_(id));
    if (!antes) throw new Error('Proveedor no encontrado');
    const pasaAOperando = datos.estado === 'Operando' && antes.estado !== 'Operando';
    const fechaOperativo = datos.estado !== 'Operando' ? null : pasaAOperando ? dia_() : antes.fecha_operativo || dia_();
    const despues = Object.assign({}, antes, datos);
    const fechaCierre = !cerrada_(despues) ? null : cerrada_(antes) ? antes.fecha_cierre || ahora_() : ahora_();
    actualizar_('Proveedores', antes.id, Object.assign({}, datos, { fecha_operativo: fechaOperativo, fecha_cierre: fechaCierre, actualizado_en: ahora_() }));
    if (antes.estado !== datos.estado) cambiarTramo_(antes.id, datos.estado);
    asegurarOnboarding_(antes.id, datos);
    ajustarCerrados_(antes.vacante_id, -aporte_(antes));
    ajustarCerrados_(datos.vacante_id, aporte_(datos));
    const a = asignacionPorId_(antes.id);
    if (!cerrada_(antes) && altaCompleta_(a) && a.estado !== 'Operando') {
      registrar_(usuario, 'alta_completa', { vacante_id: a.vacante_id, asignacion_id: a.id, reclutador_id: a.reclutador_id, ant: antes.estado, nuevo: 'Alta completa' },
        `${a.proveedor} completó su alta: ${a.unidades} u. cerrada${a.unidades > 1 ? 's' : ''} en ${a.cliente} · ${a.localidad}`);
    } else if (antes.estado !== a.estado) {
      const detalle = pasaAOperando ? ` (${a.unidades} u., cerrado en ${diasDesde_(a.creado_en || dia_())} días)` : '';
      registrar_(usuario, 'cambio_estado', { vacante_id: a.vacante_id, asignacion_id: a.id, reclutador_id: a.reclutador_id, ant: antes.estado, nuevo: a.estado },
        `${a.proveedor} pasó de ${antes.estado} a ${a.estado}${detalle}`);
    } else {
      registrar_(usuario, 'asignacion_editada', { vacante_id: a.vacante_id, asignacion_id: a.id, reclutador_id: a.reclutador_id },
        `Se actualizaron los datos de ${a.proveedor}`);
    }
    return a;
  });
}

function borrarAsignacion(id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const a = asignacionPorId_(id_(id));
    if (!a) throw new Error('Proveedor no encontrado');
    borrarDonde_('Etapas', t => t.asignacion_id === a.id);
    borrar_('Onboarding', a.id);
    borrar_('Proveedores', a.id);
    ajustarCerrados_(a.vacante_id, -aporte_(a));
    // Un proveedor en proceso contaba en el tentativo de cierre de su vacante: al quitarlo, baja
    const v = cerrada_(a) ? null : buscar_('Vacantes', a.vacante_id);
    if (v && v.tentativo) actualizar_('Vacantes', v.id, { tentativo: Math.max(0, v.tentativo - a.unidades) });
    registrar_(usuario, 'asignacion_eliminada', { vacante_id: a.vacante_id, asignacion_id: a.id, reclutador_id: a.reclutador_id },
      `Se quitó al proveedor ${a.proveedor} de ${a.cliente} · ${a.localidad}${v && v.tentativo ? ` (tentativo ${v.tentativo} → ${Math.max(0, v.tentativo - a.unidades)})` : ''}`);
    return true;
  });
}

// --- Onboarding ---

function guardarOnboarding(id, b) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const n = id_(id);
    const antes = vistaOnboarding_().find(o => o.asignacion_id === n);
    if (!antes) throw new Error('Registro de onboarding no encontrado');
    const datos = { fecha_ingreso: fecha_(b.fecha_ingreso, 'Fecha de ingreso', true) };
    [1, 2].forEach(s => {
      datos[`s${s}_rendimiento`] = entero_(b[`s${s}_rendimiento`], `Rendimiento semana ${s}`, { min: 0, max: 100 });
      datos[`s${s}_calificacion`] = entero_(b[`s${s}_calificacion`], `Evaluación semana ${s}`, { min: 1, max: 5 });
      datos[`s${s}_comentario`] = texto_(b[`s${s}_comentario`], `Comentario semana ${s}`);
    });
    actualizar_('Onboarding', n, datos);
    const o = vistaOnboarding_().find(x => x.asignacion_id === n);
    [1, 2].forEach(s => {
      const cal = `s${s}_calificacion`, ren = `s${s}_rendimiento`;
      if (o[cal] !== null && (antes[cal] !== o[cal] || antes[ren] !== o[ren])) {
        registrar_(usuario, 'evaluacion', { asignacion_id: n, reclutador_id: o.reclutador_id },
          `Evaluación semana ${s} de ${o.proveedor}: ${o[ren] === null ? '—' : o[ren]}% de cumplimiento, ${o[cal]} de 5`);
      }
    });
    return o;
  });
}

// --- Bajas de proveedor ---

function leerBaja_(b) {
  if (!MOTIVOS_BAJA.includes(b.motivo)) throw new Error(`Motivo inválido. Usa: ${MOTIVOS_BAJA.join(', ')}`);
  return {
    motivo: b.motivo,
    detalle: texto_(b.detalle, 'Detalle', b.motivo === 'Otro'),
    fecha_baja: fecha_(b.fecha_baja, 'Fecha de baja', true),
    facturacion_pendiente: decimal_(b.facturacion_pendiente, 'Facturación pendiente') || 0,
  };
}

const bajaPorId_ = id => vistaBajas_().find(b => b.id === Number(id));

// Se da de baja desde Onboarding: guarda una copia de sus datos y libera sus unidades
function darDeBaja(asignacionId, b) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const a = asignacionPorId_(id_(asignacionId));
    if (!a) throw new Error('Proveedor no encontrado');
    if (a.fecha_baja) throw new Error(`${a.proveedor} ya está dado de baja`);
    if (a.estado !== 'Operando') throw new Error('Solo se da de baja a proveedores en Operando');
    const datos = leerBaja_(b);
    const nuevo = insertar_('Bajas', Object.assign({}, datos, {
      asignacion_id: a.id, proveedor: a.proveedor, cliente: a.cliente, localidad: a.localidad,
      tipo_vehiculo: a.tipo_vehiculo, reclutador_id: a.reclutador_id, unidades: a.unidades,
      estatus: 'Pendiente', creado_en: ahora_(),
    }));
    actualizar_('Proveedores', a.id, { fecha_baja: datos.fecha_baja, actualizado_en: ahora_() });
    ajustarCerrados_(a.vacante_id, -aporte_(a));
    registrar_(usuario, 'baja', { vacante_id: a.vacante_id, asignacion_id: a.id, reclutador_id: a.reclutador_id },
      `Baja de ${a.proveedor} (${a.unidades} u.) en ${a.cliente} · ${a.localidad}: ${datos.motivo}`);
    return bajaPorId_(nuevo);
  });
}

function guardarBaja(id, b) {
  return conCandado_(() => {
    usuarioActual_();
    const actual = bajaPorId_(id_(id));
    if (!actual) throw new Error('Baja no encontrada');
    actualizar_('Bajas', actual.id, leerBaja_(b));
    return bajaPorId_(actual.id);
  });
}

// Cerrada = ya se liquidó o se retuvo el pago
function cerrarBaja(id, b) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const actual = bajaPorId_(id_(id));
    if (!actual) throw new Error('Baja no encontrada');
    if (!RESOLUCIONES_BAJA.includes(b.resolucion)) throw new Error(`Indica cómo se cerró: ${RESOLUCIONES_BAJA.join(' o ')}`);
    actualizar_('Bajas', actual.id, {
      estatus: 'Cerrado', resolucion: b.resolucion, nota_cierre: texto_(b.nota_cierre, 'Nota'),
      facturacion_pendiente: decimal_(b.facturacion_pendiente, 'Facturación pendiente') ?? actual.facturacion_pendiente,
      cerrado_en: ahora_(),
    });
    registrar_(usuario, 'baja_cerrada', { asignacion_id: actual.asignacion_id, reclutador_id: actual.reclutador_id },
      `Baja de ${actual.proveedor} cerrada: ${b.resolucion}`);
    return bajaPorId_(actual.id);
  });
}

function reabrirBaja(id) {
  return conCandado_(() => {
    usuarioActual_();
    const actual = bajaPorId_(id_(id));
    if (!actual) throw new Error('Baja no encontrada');
    actualizar_('Bajas', actual.id, { estatus: 'Pendiente', resolucion: null, cerrado_en: null });
    return bajaPorId_(actual.id);
  });
}

// --- Metas oficiales (solo administradores) ---

const programaPorId_ = id => vistaProgramas_().find(p => p.id === Number(id));

function guardarPrograma(b, id) {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    const datos = {
      nombre: texto_(b.nombre, 'Nombre', true),
      cliente_id: entero_(b.cliente_id, 'Cliente', { min: 1, obligatorio: true }),
      meta_total: entero_(b.meta_total, 'Meta total', { min: 0 }) || 0,
    };
    if (!buscar_('Clientes', datos.cliente_id)) throw new Error('Alguno de los registros seleccionados ya no existe.');
    if (id) {
      if (!actualizar_('Programas', id_(id), datos)) throw new Error('Programa no encontrado');
      return programaPorId_(id);
    }
    return programaPorId_(insertar_('Programas', Object.assign({}, datos, { creado_en: ahora_() })));
  });
}

// Una meta cuenta cierres desde que se crea: editarla no reinicia ese conteo
function guardarMeta(b, id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    requerirAdmin_(usuario);
    const datos = {
      programa_id: entero_(b.programa_id, 'Programa', { min: 1, obligatorio: true }),
      localidad_id: entero_(b.localidad_id, 'Ciudad', { min: 1, obligatorio: true }),
      tipo_vehiculo_id: entero_(b.tipo_vehiculo_id, 'Tipo de vehículo', { min: 1 }) || '',
      objetivo: entero_(b.objetivo, 'Meta de unidades', { min: 1, obligatorio: true }),
      base: entero_(b.base, 'Unidades que ya llevamos', { min: 0 }) || 0,
    };
    if (!buscar_('Programas', datos.programa_id) || !buscar_('Localidades', datos.localidad_id) ||
      (datos.tipo_vehiculo_id && !buscar_('TiposVehiculo', datos.tipo_vehiculo_id))) {
      throw new Error('Alguno de los registros seleccionados ya no existe.');
    }
    const repetida = leer_('Metas').find(m => m.programa_id === datos.programa_id && m.localidad_id === datos.localidad_id &&
      (m.tipo_vehiculo_id || '') === datos.tipo_vehiculo_id && m.id !== Number(id));
    if (repetida) throw new Error('Ya existe una meta para esa ciudad y tipo de vehículo; edítala en lugar de crear otra.');
    if (id) {
      if (!actualizar_('Metas', id_(id), datos)) throw new Error('Meta no encontrada');
    } else {
      insertar_('Metas', Object.assign({}, datos, { creado_en: ahora_() }));
    }
    const p = programaPorId_(datos.programa_id);
    registrar_(usuario, 'meta', {}, `Meta de ${p.nombre} actualizada: ${p.pendientes} unidades pendientes de ${p.meta_total}`);
    return p;
  });
}

function borrarMeta(id) {
  return conCandado_(() => {
    requerirAdmin_(usuarioActual_());
    if (!borrar_('Metas', id_(id))) throw new Error('Meta no encontrada');
    return true;
  });
}

// --- Resumen del día (solo administradores) ---

// Lo que registró cada reclutador en el CRM un día: proveedores nuevos, cambios de etapa,
// cierres, bajas, vacantes y prospectos. Sale de la bitácora; cada movimiento se atribuye
// al reclutador dueño del proveedor o la vacante, aunque lo haya capturado otra persona.
function resumenDelDia(fecha) {
  requerirAdmin_(usuarioActual_());
  const dia = fecha_(fecha, 'Fecha', true);
  const ctx = contexto_();
  const proveedores = porId_('Proveedores');
  const programas = vistaProgramas_();
  // Meta oficial a la que cuenta un cierre (cliente + ciudad + vehículo)
  const metaDe = v => {
    const p = v && programas.find(q => q.cliente_id === v.cliente_id &&
      q.metas.some(m => m.localidad_id === v.localidad_id && (!m.tipo_vehiculo_id || m.tipo_vehiculo_id === v.tipo_vehiculo_id)));
    return p ? p.nombre : null;
  };
  const eventos = leer_('Bitacora')
    .filter(b => String(b.fecha).slice(0, 10) === dia && b.reclutador_id && b.tipo !== 'meta' && b.tipo !== 'mantenimiento')
    .map(b => {
      // Un id borrado puede reutilizarse: el proveedor solo se liga si sigue en la misma vacante
      const previo = b.asignacion_id ? proveedores.get(b.asignacion_id) : null;
      const a = previo && (!b.vacante_id || previo.vacante_id === b.vacante_id) ? previo : null;
      const v = ctx.vacantes.get(b.vacante_id || (a && a.vacante_id));
      return {
        id: b.id, hora: String(b.fecha).slice(11, 16), tipo: b.tipo, usuario: b.usuario, reclutador_id: b.reclutador_id,
        descripcion: b.descripcion, ant: b.estado_anterior, nuevo: b.estado_nuevo,
        asignacion_id: b.asignacion_id, proveedor: a ? a.proveedor : null, unidades: a ? a.unidades : 0,
        cliente: v ? nombreDe_(ctx.clientes, v.cliente_id) : null, localidad: v ? nombreDe_(ctx.localidades, v.localidad_id) : null,
        tipo_vehiculo: v ? nombreDe_(ctx.tipos, v.tipo_vehiculo_id) : null,
        meta: b.estado_nuevo === 'Operando' || b.estado_nuevo === 'Alta completa' ? metaDe(v) : null,
      };
    })
    .sort((x, y) => x.hora.localeCompare(y.hora) || x.id - y.id);
  return { fecha: dia, eventos };
}

// --- Próximos ingresos ---

function guardarProximo(b, id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const datos = {
      cliente_id: entero_(b.cliente_id, 'Cliente', { min: 1, obligatorio: true }),
      localidad_id: entero_(b.localidad_id, 'Ciudad', { min: 1, obligatorio: true }),
      tipo_vehiculo_id: entero_(b.tipo_vehiculo_id, 'Tipo de vehículo', { min: 1, obligatorio: true }),
      unidades: entero_(b.unidades, 'Unidades', { min: 1, obligatorio: true }),
      fecha_estimada: fecha_(b.fecha_estimada, 'Fecha estimada'),
      proveedor: texto_(b.proveedor, 'Proveedor'),
      notas: texto_(b.notas, 'Notas'),
    };
    if (!buscar_('Clientes', datos.cliente_id) || !buscar_('Localidades', datos.localidad_id) || !buscar_('TiposVehiculo', datos.tipo_vehiculo_id)) {
      throw new Error('Alguno de los registros seleccionados ya no existe.');
    }
    if (id) {
      if (!actualizar_('ProximosIngresos', id_(id), datos)) throw new Error('Próximo ingreso no encontrado');
      return vistaProximos_().find(p => p.id === Number(id));
    }
    const nuevo = insertar_('ProximosIngresos', Object.assign({}, datos, { creado_en: ahora_() }));
    const p = vistaProximos_().find(x => x.id === nuevo);
    registrar_(usuario, 'proximo', {}, `Próximo ingreso: ${p.unidades} u. ${p.tipo_vehiculo} en ${p.cliente} · ${p.localidad}`);
    return p;
  });
}

// Se quita cuando la unidad ya ingresó o ya no va a ingresar
function borrarProximo(id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const p = vistaProximos_().find(x => x.id === Number(id));
    if (!p || !borrar_('ProximosIngresos', p.id)) throw new Error('Próximo ingreso no encontrado');
    registrar_(usuario, 'proximo', {}, `Próximo ingreso retirado: ${p.unidades} u. ${p.tipo_vehiculo} en ${p.cliente} · ${p.localidad}`);
    return true;
  });
}

// --- Prospectos sin vacante ---

function leerProspecto_(b) {
  return {
    proveedor: texto_(b.proveedor, 'Proveedor', true),
    unidades: entero_(b.unidades, 'Unidades', { min: 1 }) || 1,
    referencia: texto_(b.referencia, 'Vacante reportada'),
    tipo_vehiculo: texto_(b.tipo_vehiculo, 'Tipo de vehículo'),
    reclutador_id: entero_(b.reclutador_id, 'Reclutador', { min: 1 }),
    notas: texto_(b.notas, 'Notas'),
  };
}

function guardarProspecto(b, id) {
  return conCandado_(() => {
    const usuario = usuarioActual_();
    const datos = leerProspecto_(b);
    if (id) {
      if (!actualizar_('Prospectos', id_(id), datos)) throw new Error('Prospecto no encontrado');
      return vistaProspectos_().find(p => p.id === Number(id));
    }
    const nuevo = insertar_('Prospectos', Object.assign({}, datos, { creado_en: ahora_() }));
    const p = vistaProspectos_().find(x => x.id === nuevo);
    registrar_(usuario, 'prospecto_creado', { reclutador_id: p.reclutador_id },
      `Prospecto sin vacante: ${p.proveedor} (${p.unidades} u.)${p.referencia ? ` para ${p.referencia}` : ''}`);
    return p;
  });
}

function borrarProspecto(id) {
  return conCandado_(() => {
    usuarioActual_();
    if (!borrar_('Prospectos', id_(id))) throw new Error('Prospecto no encontrado');
    return true;
  });
}

// --- Usuarios (solo administradores) ---

function leerUsuario_(b) {
  const correo = String(b.correo || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new Error('Escribe un correo válido');
  if (!ROLES[b.rol]) throw new Error('Rol inválido');
  return {
    correo,
    nombre: texto_(b.nombre, 'Nombre', true),
    rol: b.rol,
    reclutador_id: entero_(b.reclutador_id, 'Reclutador', { min: 1 }),
    activo: String(b.activo) === '0' ? 0 : 1,
  };
}

const adminsActivos_ = () => leer_('Usuarios').filter(u => u.rol === 'admin' && u.activo).length;

function guardarUsuario(b, id) {
  return conCandado_(() => {
    const yo = usuarioActual_();
    requerirAdmin_(yo);
    const datos = leerUsuario_(b);
    const duplicado = leer_('Usuarios').find(u => String(u.correo).toLowerCase() === datos.correo && u.id !== Number(id));
    if (duplicado) throw new Error('Ese correo ya tiene acceso.');
    if (!id) return vistaUsuario_(buscar_('Usuarios', insertar_('Usuarios', datos)));
    const actual = buscar_('Usuarios', id_(id));
    if (!actual) throw new Error('Usuario no encontrado');
    const dejaDeSerAdmin = actual.rol === 'admin' && actual.activo && (datos.rol !== 'admin' || !datos.activo);
    if (dejaDeSerAdmin && adminsActivos_() <= 1) throw new Error('Debe quedar al menos un administrador activo');
    if (actual.id === yo.id && !datos.activo) throw new Error('No puedes desactivar tu propio usuario');
    actualizar_('Usuarios', actual.id, datos);
    return vistaUsuario_(buscar_('Usuarios', actual.id));
  });
}

function borrarUsuario(id) {
  return conCandado_(() => {
    const yo = usuarioActual_();
    requerirAdmin_(yo);
    const actual = buscar_('Usuarios', id_(id));
    if (!actual) throw new Error('Usuario no encontrado');
    if (actual.id === yo.id) throw new Error('No puedes eliminar tu propio usuario');
    if (actual.rol === 'admin' && actual.activo && adminsActivos_() <= 1) throw new Error('Debe quedar al menos un administrador activo');
    borrar_('Usuarios', actual.id);
    return true;
  });
}
