'use strict';

// Pruebas del proyecto de Apps Script con la hoja simulada:
//   node apps-script/pruebas/prueba.js
// Necesita apps-script/Migracion.js (node apps-script/exportar-datos.js <correo>)
// y data/crm.db para comparar contra la versión local.

const path = require('node:path');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { crearEntorno } = require('./simulador');

const ADMIN = 'lmora@bdbcompany.com';
const local = new DatabaseSync(path.join(__dirname, '..', '..', 'data', 'crm.db'), { readOnly: true });
const app = crearEntorno({ duenio: ADMIN });
const copia = x => JSON.parse(JSON.stringify(x));
let pruebas = 0;
const prueba = (nombre, fn) => { fn(); pruebas++; console.log(`✓ ${nombre}`); };
const falla = (fn, texto) => assert.throws(fn, e => String(e.message).includes(texto), `debía fallar con «${texto}»`);

// --- Migración y lectura ---

// La hoja ya tenía pestañas propias con nombres parecidos: el CRM no debe tocarlas
const ajena = app.contexto.SpreadsheetApp.getActive().insertSheet('Vacantes');
ajena.appendRow(['Columna propia', 'Otra']);
ajena.appendRow(['dato existente', 123]);

app.comoUsuario(ADMIN);
app.llamar('migrarDatosIniciales');
let todo = copia(app.llamar('cargarTodo'));

prueba('las pestañas que ya existían en la hoja quedan intactas', () => {
  assert.deepEqual(ajena.filas, [['Columna propia', 'Otra'], ['dato existente', 123]]);
  assert.ok(app.hojas.has('CRM · Vacantes') && app.hojas.get('CRM · Vacantes').getLastRow() > 1, 'el CRM usa su propia pestaña');
});

prueba('la migración trae los mismos registros que la versión local', () => {
  assert.equal(todo.vacantes.length, local.prepare('SELECT COUNT(*) n FROM vacantes').get().n);
  assert.equal(todo.asignaciones.length, local.prepare('SELECT COUNT(*) n FROM asignaciones').get().n);
  assert.equal(todo.etapas.length, local.prepare('SELECT COUNT(*) n FROM etapas_asignacion').get().n);
  assert.equal(todo.prospectos.length, 1);
  assert.equal(todo.reclutadores.length, local.prepare('SELECT COUNT(*) n FROM reclutadores').get().n);
  assert.equal(todo.usuario.rol, 'admin');
});

prueba('vacantes cubiertas y por cubrir coinciden con la versión local', () => {
  const cubiertas = todo.vacantes.filter(v => v.cerrados >= v.cantidad).length;
  const localCubiertas = local.prepare('SELECT COUNT(*) n FROM vacantes WHERE cerrados >= cantidad').get().n;
  assert.equal(cubiertas, localCubiertas);
  console.log(`    ${todo.vacantes.length - cubiertas} por cubrir, ${cubiertas} cubiertas`);
});

prueba('cada vacante calcula igual sus proveedores y unidades en proceso', () => {
  const filas = local.prepare(`SELECT v.id, v.cerrados, COUNT(a.id) proveedores,
    COALESCE(SUM(CASE WHEN a.estado <> 'Operando' THEN a.unidades END), 0) en_proceso
    FROM vacantes v LEFT JOIN asignaciones a ON a.vacante_id = v.id GROUP BY v.id`).all();
  for (const f of filas) {
    const v = todo.vacantes.find(x => x.id === f.id);
    assert.deepEqual([v.cerrados, v.proveedores, v.unidades_en_proceso], [f.cerrados, f.proveedores, f.en_proceso], `vacante ${f.id}`);
  }
});

prueba('onboarding muestra los proveedores en Operando con sus datos', () => {
  const n = local.prepare("SELECT COUNT(*) n FROM onboarding o JOIN asignaciones a ON a.id = o.asignacion_id WHERE a.estado = 'Operando'").get().n;
  assert.equal(todo.onboarding.length, n);
  assert.ok(todo.onboarding.every(o => o.proveedor && o.cliente && o.localidad));
});

prueba('las fechas se leen como texto AAAA-MM-DD', () => {
  assert.ok(todo.vacantes.filter(v => v.fecha_arranque).every(v => /^\d{4}-\d{2}-\d{2}$/.test(v.fecha_arranque)));
});

// --- Acceso ---

prueba('una cuenta que no está en Usuarios no entra', () => {
  app.comoUsuario('alguien@bdbcompany.com');
  falla(() => app.llamar('cargarTodo'), 'SIN_ACCESO:alguien@bdbcompany.com');
});

prueba('un reclutador entra, pero no ve ni gestiona usuarios', () => {
  app.comoUsuario(ADMIN);
  const carla = todo.reclutadores.find(r => r.nombre === 'Carla');
  app.llamar('guardarUsuario', { correo: 'Carla@bdbcompany.com', nombre: 'Carla', rol: 'reclutador', reclutador_id: carla.id }, null);
  app.comoUsuario('carla@bdbcompany.com');
  const suyo = copia(app.llamar('cargarTodo'));
  assert.equal(suyo.usuario.reclutador, 'Carla');
  assert.equal(suyo.usuarios.length, 0);
  falla(() => app.llamar('guardarUsuario', { correo: 'x@bdbcompany.com', nombre: 'X', rol: 'admin' }, null), 'Solo un administrador');
});

prueba('siempre queda al menos un administrador activo', () => {
  app.comoUsuario(ADMIN);
  const yo = copia(app.llamar('cargarTodo')).usuario;
  falla(() => app.llamar('guardarUsuario', { correo: ADMIN, nombre: 'Leslie', rol: 'reclutador', activo: 1 }, yo.id), 'al menos un administrador');
  falla(() => app.llamar('borrarUsuario', yo.id), 'No puedes eliminar tu propio usuario');
});

// --- Etapas, cerrados y onboarding ---

prueba('un proveedor pasa por las etapas y suma a cerrados al llegar a Operando', () => {
  app.comoUsuario(ADMIN);
  const vacante = todo.vacantes.find(v => v.cerrados < v.cantidad);
  const base = { vacante_id: vacante.id, reclutador_id: todo.reclutadores[0].id, proveedor: 'Proveedor Prueba', unidades: 2, fecha_disponibilidad: '2026-11-10' };
  const a = copia(app.llamar('guardarAsignacion', { ...base, estado: 'Contactado' }, null));
  app.llamar('guardarAsignacion', { ...base, estado: 'Seguimiento documentos' }, a.id);
  app.llamar('guardarAsignacion', { ...base, estado: 'Operando' }, a.id);
  const despues = copia(app.llamar('cargarTodo'));
  const v = despues.vacantes.find(x => x.id === vacante.id);
  assert.equal(v.cerrados, vacante.cerrados + 2);
  const tramos = despues.etapas.filter(t => t.asignacion_id === a.id);
  assert.deepEqual(tramos.map(t => t.etapa), ['Contactado', 'Seguimiento documentos', 'Operando']);
  assert.ok(tramos.slice(0, 2).every(t => t.hasta) && !tramos[2].hasta, 'solo el último tramo queda abierto');
  assert.ok(despues.onboarding.some(o => o.asignacion_id === a.id), 'entra a onboarding');
  assert.equal(despues.asignaciones.find(x => x.id === a.id).etapa_desde, tramos[2].desde);

  app.llamar('guardarOnboarding', a.id, { fecha_ingreso: '2026-11-10', s1_rendimiento: 90, s1_calificacion: 4, s1_comentario: 'Bien' });
  const o = copia(app.llamar('cargarTodo')).onboarding.find(x => x.asignacion_id === a.id);
  assert.deepEqual([o.s1_rendimiento, o.s1_calificacion, o.s1_comentario], [90, 4, 'Bien']);

  app.llamar('borrarAsignacion', a.id);
  const final = copia(app.llamar('cargarTodo'));
  assert.equal(final.vacantes.find(x => x.id === vacante.id).cerrados, vacante.cerrados);
  assert.ok(!final.etapas.some(t => t.asignacion_id === a.id) && !final.onboarding.some(x => x.asignacion_id === a.id));
});

prueba('una etapa inválida se rechaza', () => {
  const v = todo.vacantes[0];
  falla(() => app.llamar('guardarAsignacion', { vacante_id: v.id, reclutador_id: 1, proveedor: 'X', unidades: 1, fecha_disponibilidad: '2026-11-10', estado: 'Inventada' }, null), 'Etapa inválida');
});

// --- Vacantes y catálogos ---

prueba('se crea, edita y borra una vacante', () => {
  const base = { cliente_id: todo.clientes[0].id, localidad_id: todo.localidades[0].id, tipo_vehiculo_id: todo.tiposVehiculo[0].id, cantidad: 3, fecha_arranque: '2026-11-20', inicio_inmediato: '' };
  const v = copia(app.llamar('guardarVacante', base, null));
  assert.equal(v.cantidad, 3);
  const e = copia(app.llamar('guardarVacante', { ...base, cantidad: 5, inicio_inmediato: 'on' }, v.id));
  assert.deepEqual([e.cantidad, e.inicio_inmediato], [5, 1]);
  app.llamar('borrarVacante', v.id);
  assert.ok(!copia(app.llamar('cargarTodo')).vacantes.some(x => x.id === v.id));
});

prueba('Cerrados no se captura: una vacante nueva nunca nace cubierta', () => {
  const base = { cliente_id: todo.clientes[0].id, localidad_id: todo.localidades[0].id, tipo_vehiculo_id: todo.tiposVehiculo[0].id, cantidad: 2, cerrados: 2 };
  const v = copia(app.llamar('guardarVacante', base, null));
  assert.equal(v.cerrados, 0, 'se ignora Cerrados al crear');
  const e = copia(app.llamar('guardarVacante', { ...base, cerrados: 9 }, v.id));
  assert.equal(e.cerrados, 0, 'se ignora Cerrados al editar');
  const o = copia(app.llamar('cargarTodo')).vacantes.find(x => x.id === v.id);
  assert.ok(o.cerrados < o.cantidad, 'no pasa a Onboarding');
  app.llamar('borrarVacante', v.id);
});

prueba('los catálogos no aceptan nombres repetidos ni borrar algo en uso', () => {
  const cliente = todo.clientes[0];
  falla(() => app.llamar('guardarCatalogo', 'clientes', { nombre: cliente.nombre.toUpperCase() }, null), 'Ya existe');
  falla(() => app.llamar('borrarCatalogo', 'clientes', cliente.id), 'en uso');
  const nuevo = copia(app.llamar('guardarCatalogo', 'localidades', { nombre: 'Ciudad Prueba' }, null));
  app.llamar('borrarCatalogo', 'localidades', nuevo.id);
});

prueba('los prospectos sin vacante se crean y se borran', () => {
  const p = copia(app.llamar('guardarProspecto', { proveedor: 'Prospecto Prueba', unidades: 2, referencia: 'SMT9' }, null));
  assert.equal(p.unidades, 2);
  app.llamar('borrarProspecto', p.id);
});

// --- Bajas de proveedor ---

prueba('dar de baja libera las unidades y saca al proveedor de Onboarding', () => {
  const t = copia(app.llamar('cargarTodo'));
  const o = t.onboarding[0];
  const a = t.asignaciones.find(x => x.id === o.asignacion_id);
  const vAntes = t.vacantes.find(v => v.id === a.vacante_id);
  falla(() => app.llamar('darDeBaja', o.asignacion_id, { motivo: 'Otro', fecha_baja: '2026-12-07' }), 'Detalle es obligatorio');
  falla(() => app.llamar('darDeBaja', o.asignacion_id, { motivo: 'Inventado', fecha_baja: '2026-12-07' }), 'Motivo inválido');
  const b = copia(app.llamar('darDeBaja', o.asignacion_id, { motivo: 'Bajo rendimiento', detalle: '60% de cumplimiento', fecha_baja: '2026-12-07', facturacion_pendiente: '12500.50' }));
  assert.deepEqual([b.estatus, b.proveedor, b.localidad, b.tipo_vehiculo, b.facturacion_pendiente], ['Pendiente', a.proveedor, a.localidad, a.tipo_vehiculo, 12500.5]);
  const despues = copia(app.llamar('cargarTodo'));
  assert.equal(despues.vacantes.find(v => v.id === a.vacante_id).cerrados, vAntes.cerrados - a.unidades);
  assert.ok(!despues.onboarding.some(x => x.asignacion_id === a.id), 'sale de onboarding');
  assert.ok(!despues.asignaciones.some(x => x.id === a.id), 'sale de etapas de contratación');
  assert.equal(despues.bajas.length, 1);
  falla(() => app.llamar('darDeBaja', o.asignacion_id, { motivo: 'Bajo rendimiento', fecha_baja: '2026-12-07' }), 'ya está dado de baja');

  falla(() => app.llamar('cerrarBaja', b.id, {}), 'Indica cómo se cerró');
  const cerrada = copia(app.llamar('cerrarBaja', b.id, { resolucion: 'Pago retenido', nota_cierre: 'Se retuvo la última quincena', facturacion_pendiente: '0' }));
  assert.deepEqual([cerrada.estatus, cerrada.resolucion, cerrada.facturacion_pendiente], ['Cerrado', 'Pago retenido', 0]);
  const reabierta = copia(app.llamar('reabrirBaja', b.id));
  assert.deepEqual([reabierta.estatus, reabierta.resolucion], ['Pendiente', null]);
  const editada = copia(app.llamar('guardarBaja', b.id, { motivo: 'Incumplimiento operativo', fecha_baja: '2026-12-06', facturacion_pendiente: 800 }));
  assert.deepEqual([editada.motivo, editada.fecha_baja, editada.facturacion_pendiente], ['Incumplimiento operativo', '2026-12-06', 800]);
});

prueba('una pestaña creada antes recibe sola la columna de baja', () => {
  const otra = crearEntorno({ duenio: ADMIN });
  const vieja = otra.contexto.SpreadsheetApp.getActive().insertSheet('CRM · Proveedores');
  vieja.appendRow(['id', 'vacante_id', 'reclutador_id', 'proveedor', 'unidades', 'fecha_disponibilidad', 'estado', 'notas', 'actualizado_en', 'creado_en', 'fecha_operativo']);
  otra.llamar('cargarTodo');
  assert.equal(vieja.filas[0][11], 'fecha_baja');
});

prueba('los tipos de vehículo duplicados se unifican sin perder vacantes', () => {
  const antes = copia(app.llamar('cargarTodo'));
  app.comoUsuario('carla@bdbcompany.com');
  falla(() => app.llamar('unificarTiposVehiculo'), 'Solo un administrador');
  app.comoUsuario(ADMIN);
  app.llamar('unificarTiposVehiculo');
  const despues = copia(app.llamar('cargarTodo'));
  const nombres = despues.tiposVehiculo.map(t => t.nombre);
  assert.ok(nombres.includes('Large Van') && nombres.includes('Small Van'));
  assert.ok(!nombres.some(n => ['LARGE VAN', 'LV', 'SV'].includes(n)));
  assert.equal(despues.vacantes.length, antes.vacantes.length);
  assert.ok(despues.vacantes.every(v => v.tipo_vehiculo));
  assert.equal(app.llamar('unificarTiposVehiculo'), 'No había tipos de vehículo duplicados.');
});

prueba('metas oficiales: cuentan cierres de cualquier reclutador y solo del cliente', () => {
  assert.match(app.llamar('cargarMetasOficiales'), /Metas cargadas: Mercado Libre Spot, Mercado Libre SDD, Estafeta, Coppel, Walmart/);
  assert.match(app.llamar('cargarMetasOficiales'), /ya existían/);
  let t = copia(app.llamar('cargarTodo'));
  const resumen = n => { const x = copia(app.llamar('cargarTodo')).programas.find(q => q.nombre === n); return [x.meta_total, x.cubiertos, x.pendientes]; };
  assert.deepEqual(resumen('Estafeta'), [11, 7, 4], 'MXT lleva 2 de 1: el excedente no cuenta en el total');
  assert.deepEqual(resumen('Coppel'), [13, 2, 11]);
  assert.deepEqual(resumen('Walmart'), [3, 3, 0]);
  assert.deepEqual(resumen('Mercado Libre Spot'), [20, 0, 20]);
  let p = t.programas.find(q => q.nombre === 'Mercado Libre SDD');
  assert.deepEqual([p.meta_total, p.pendientes, p.cubiertos, p.metas.length], [71, 11, 60, 6]);

  const id = (lista, nombre) => lista.find(x => x.nombre === nombre).id;
  const ml = id(t.clientes, 'Mercado Libre'), otro = t.clientes.find(c => c.nombre !== 'Mercado Libre').id;
  const smt3 = id(t.localidades, 'SMT3'), sv = id(t.tiposVehiculo, 'Small Van');
  const [antonio, mayte] = ['Antonio', 'Mayte'].map(n => id(t.reclutadores, n));
  const vacante = (cliente_id, reclutador_id) => copia(app.llamar('guardarVacante', { cliente_id, localidad_id: smt3, tipo_vehiculo_id: sv, reclutador_id, cantidad: 3 }, null));
  const operando = (v, reclutador_id, nombre) => copia(app.llamar('guardarAsignacion',
    { vacante_id: v.id, reclutador_id, proveedor: nombre, unidades: 1, fecha_disponibilidad: '2026-12-09', estado: 'Operando' }, null));

  // La vacante propia de Antonio (3 u.) no infla la meta
  const vAntonio = vacante(ml, antonio);
  t = copia(app.llamar('cargarTodo'));
  assert.equal(t.programas.find(q => q.nombre === 'Mercado Libre SDD').pendientes, 11, 'crear vacantes no cambia la meta');

  const cierre = operando(vAntonio, antonio, 'Cierre Antonio');
  p = copia(app.llamar('cargarTodo')).programas.find(q => q.nombre === 'Mercado Libre SDD');
  assert.deepEqual([p.pendientes, p.cubiertos, p.metas.find(m => m.localidad === 'SMT3' && m.tipo_vehiculo === 'Small Van').pendiente], [10, 61, 0]);

  // Un segundo cierre en una meta ya cubierta no la pasa de su objetivo
  operando(vacante(ml, mayte), mayte, 'Cierre Mayte');
  assert.equal(copia(app.llamar('cargarTodo')).programas.find(q => q.nombre === 'Mercado Libre SDD').cubiertos, 61);

  // Otro cliente en la misma ciudad y vehículo no cuenta para Mercado Libre
  operando(vacante(otro, mayte), mayte, 'Cierre otro cliente');
  assert.equal(copia(app.llamar('cargarTodo')).programas.find(q => q.nombre === 'Mercado Libre SDD').pendientes, 10);

  // Si el proveedor se da de baja, la unidad vuelve a pendiente... salvo que otro la cubra
  app.llamar('darDeBaja', cierre.id, { motivo: 'Renuncia del proveedor', fecha_baja: '2026-12-09' });
  assert.equal(copia(app.llamar('cargarTodo')).programas.find(q => q.nombre === 'Mercado Libre SDD').pendientes, 10, 'el cierre de Mayte sigue cubriendo SMT3 Small Van');

  // Estafeta no fija tipo de vehículo: cuenta cualquiera
  const estafeta = id(t.clientes, 'Estafeta'), clm = id(t.localidades, 'CLM');
  const vClm = copia(app.llamar('guardarVacante', { cliente_id: estafeta, localidad_id: clm, tipo_vehiculo_id: sv, reclutador_id: antonio, cantidad: 1 }, null));
  operando(vClm, antonio, 'Cierre Estafeta');
  assert.deepEqual(resumen('Estafeta'), [11, 8, 3]);

  app.comoUsuario('carla@bdbcompany.com');
  falla(() => app.llamar('guardarMeta', { programa_id: p.id, localidad_id: smt3, tipo_vehiculo_id: sv, objetivo: 9 }, null), 'Solo un administrador');
  app.comoUsuario(ADMIN);
  falla(() => app.llamar('guardarMeta', { programa_id: p.id, localidad_id: smt3, tipo_vehiculo_id: sv, objetivo: 2 }, null), 'Ya existe una meta');
});

prueba('el resumen del día atribuye cada movimiento a su reclutador y marca los cierres de meta', () => {
  const hoy = app.contexto.Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd');
  const r = copia(app.llamar('resumenDelDia', hoy));
  assert.equal(r.fecha, hoy);
  const cierre = r.eventos.find(e => e.descripcion.includes('Cierre Antonio') && e.nuevo === 'Operando');
  assert.ok(cierre, 'aparece el cierre de Antonio');
  assert.equal(cierre.meta, 'Mercado Libre SDD');
  assert.ok(r.eventos.every(e => e.reclutador_id && e.tipo !== 'meta'), 'sin movimientos de mantenimiento ni de metas');
  const otro = r.eventos.find(e => e.descripcion.includes('Cierre otro cliente') && e.nuevo === 'Operando');
  assert.equal(otro.meta, null, 'otro cliente no cuenta para metas');
  assert.equal(copia(app.llamar('resumenDelDia', '2020-01-01')).eventos.length, 0);
  app.comoUsuario('carla@bdbcompany.com');
  falla(() => app.llamar('resumenDelDia', hoy), 'Solo un administrador');
  app.comoUsuario(ADMIN);
});

prueba('una unidad se cierra cuando su proveedor completa las 4 fases de alta', () => {
  let t = copia(app.llamar('cargarTodo'));
  const ml = t.clientes.find(c => c.nombre === 'Mercado Libre').id;
  const sgd1 = t.localidades.find(l => l.nombre === 'SGD1').id, sv = t.tiposVehiculo.find(x => x.nombre === 'Small Van').id;
  const rec = t.reclutadores[0].id;
  const v = copia(app.llamar('guardarVacante', { cliente_id: ml, localidad_id: sgd1, tipo_vehiculo_id: sv, reclutador_id: rec, cantidad: 3 }, null));
  const base = { vacante_id: v.id, reclutador_id: rec, unidades: 1, fecha_disponibilidad: '2026-12-10', estado: 'Firma de contrato' };
  const uno = copia(app.llamar('guardarAsignacion', Object.assign({ proveedor: 'Alta Uno' }, base), null));
  copia(app.llamar('guardarAsignacion', Object.assign({ proveedor: 'Alta Dos' }, base), null));
  const vista = () => copia(app.llamar('cargarTodo')).vacantes.find(x => x.id === v.id);
  const pendienteSgd1 = () => copia(app.llamar('cargarTodo')).programas.find(p => p.nombre === 'Mercado Libre SDD')
    .metas.find(m => m.localidad === 'SGD1' && m.tipo_vehiculo === 'Small Van').pendiente;
  assert.deepEqual([vista().cerrados, vista().unidades_en_proceso], [0, 2]);
  const antesMeta = pendienteSgd1();

  // Tres fases no bastan; con la cuarta la unidad se cierra sin esperar a Operando
  const alta = { solicitud_usuario: 'Completado', usuario_activo: 'Completado', capacitacion_lp: 'Completado', capacitacion_conciliacion: 'Pendiente' };
  app.llamar('guardarAsignacion', Object.assign({}, uno, alta), uno.id);
  assert.equal(vista().cerrados, 0);
  app.llamar('guardarAsignacion', Object.assign({}, uno, alta, { capacitacion_conciliacion: 'Completado' }), uno.id);
  assert.deepEqual([vista().cerrados, vista().unidades_en_proceso], [1, 1], 'cierra 1 de 3 y la vacante sigue abierta');
  assert.equal(pendienteSgd1(), Math.max(0, antesMeta - 1), 'cuenta para la meta de SGD1');

  // Cambiar solo la etapa (como al arrastrar en el pipeline) conserva el alta
  app.llamar('guardarAsignacion', Object.assign({}, base, { proveedor: 'Alta Uno', estado: 'Operando' }), uno.id);
  const guardado = copia(app.llamar('cargarTodo')).asignaciones.find(a => a.id === uno.id);
  assert.equal(guardado.capacitacion_conciliacion, 'Completado');
  assert.equal(vista().cerrados, 1, 'al pasar a Operando no se cuenta dos veces');

  const hoy = app.contexto.Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd');
  const ev = copia(app.llamar('resumenDelDia', hoy)).eventos.find(e => e.tipo === 'alta_completa' && e.descripcion.includes('Alta Uno'));
  assert.equal(ev.meta, 'Mercado Libre SDD');

  // El alta que estaba en la vacante pasa a sus proveedores en proceso
  app.llamar('guardarVacante', Object.assign({}, v, { solicitud_usuario: 'Completado', usuario_activo: 'Completado', capacitacion_lp: 'Completado', capacitacion_conciliacion: 'Completado' }), v.id);
  assert.match(app.llamar('pasarAltaAProveedores'), /Alta copiada a \d+ proveedores/);
  assert.deepEqual([vista().cerrados, vista().unidades_en_proceso], [2, 0]);
  assert.match(app.llamar('pasarAltaAProveedores'), /No había alta por copiar/);
});

prueba('el corte de metas fija lo pendiente y da por cubierto lo que no aparece', () => {
  assert.match(app.llamar('aplicarCorteMetas'), /5 unidades pendientes en 3 ciudades; 3 marcadas como cubiertas/);
  const p = copia(app.llamar('cargarTodo')).programas.find(q => q.nombre === 'Mercado Libre SDD');
  assert.deepEqual([p.meta_total, p.cubiertos + p.pendientes, p.pendiente_inicial], [71, 71, 5]);
  const fila = (ciudad, tipo) => p.metas.find(m => m.localidad === ciudad && m.tipo_vehiculo === tipo);
  assert.deepEqual([fila('SGD3', 'Large Van'), fila('SMT3', 'Large Van'), fila('SGD1', 'Small Van')].map(m => [m.objetivo, m.base]), [[1, 0], [3, 0], [1, 0]]);
  assert.deepEqual([fila('SGD1', 'Large Van').pendiente, fila('SMT2', 'Large Van').pendiente, fila('SMT3', 'Small Van').pendiente], [0, 0, 0]);
  assert.equal(app.llamar('aplicarCorteMetas'), 'Ya estaba aplicado');

  // Próximos ingresos: se agregan, se ordenan por fecha y se quitan
  const t = copia(app.llamar('cargarTodo'));
  assert.equal(t.proximos.length, 0, 'este corte no agrega próximos ingresos');
  app.llamar('guardarProximo', { cliente_id: t.clientes[0].id, localidad_id: t.localidades[0].id, tipo_vehiculo_id: t.tiposVehiculo[0].id, unidades: 1 }, null);
  const nuevo = copia(app.llamar('guardarProximo', { cliente_id: t.clientes[0].id, localidad_id: t.localidades[0].id, tipo_vehiculo_id: t.tiposVehiculo[0].id, unidades: 2, fecha_estimada: '2026-12-20' }, null));
  const prox = copia(app.llamar('cargarTodo')).proximos;
  assert.equal(prox[0].id, nuevo.id, 'los que tienen fecha van primero');
  app.llamar('borrarProximo', nuevo.id);
  assert.equal(copia(app.llamar('cargarTodo')).proximos.length, 1);
  falla(() => app.llamar('guardarProximo', { cliente_id: t.clientes[0].id, unidades: 1 }, null), 'Ciudad es obligatorio');
});

prueba('quitar a un proveedor en proceso baja el tentativo de su vacante', () => {
  const t = copia(app.llamar('cargarTodo'));
  const v = copia(app.llamar('guardarVacante', { cliente_id: t.clientes[0].id, localidad_id: t.localidades[0].id, tipo_vehiculo_id: t.tiposVehiculo[0].id,
    reclutador_id: t.reclutadores[0].id, cantidad: 3, tentativo: 3 }, null));
  const base = { vacante_id: v.id, reclutador_id: t.reclutadores[0].id, fecha_disponibilidad: '2026-12-14' };
  const enProceso = copia(app.llamar('guardarAsignacion', Object.assign({ proveedor: 'Tentativo A', unidades: 2, estado: 'Contactado' }, base), null));
  const operando = copia(app.llamar('guardarAsignacion', Object.assign({ proveedor: 'Tentativo B', unidades: 1, estado: 'Operando' }, base), null));
  const tentativo = () => copia(app.llamar('cargarTodo')).vacantes.find(x => x.id === v.id).tentativo;
  app.llamar('borrarAsignacion', enProceso.id);
  assert.equal(tentativo(), 1, 'baja las 2 unidades del proveedor en proceso');
  app.llamar('borrarAsignacion', operando.id);
  assert.equal(tentativo(), 1, 'un proveedor ya cerrado no estaba en el tentativo');

  // Una acción con recarga regresa el resultado y el tablero en un solo viaje
  const r = copia(app.llamar('accionYCargar', 'guardarVacante', [Object.assign({}, v, { tentativo: 0 }), v.id]));
  assert.equal(r.resultado.id, v.id);
  assert.equal(r.todo.vacantes.find(x => x.id === v.id).tentativo, 0);
  falla(() => app.llamar('accionYCargar', 'aplicarCorteMetas', []), 'Acción no disponible');
});

prueba('cargarPendientesCoordinacion crea la vacante de Trupper una sola vez', () => {
  assert.match(app.llamar('cargarPendientesCoordinacion'), /Vacantes creadas: Trupper · Por definir · 53" \(1 u\.\)/);
  assert.match(app.llamar('cargarPendientesCoordinacion'), /Las vacantes ya existían/);
  const t = copia(app.llamar('cargarTodo'));
  const v = t.vacantes.filter(x => x.cliente === 'Trupper');
  assert.deepEqual(v.map(x => [x.localidad, x.tipo_vehiculo, x.cantidad]), [['Por definir', '53"', 1]]);
  const spot = t.programas.find(p => p.nombre === 'Mercado Libre Spot');
  assert.deepEqual([spot.meta_total, spot.metas[0].localidad, spot.metas[0].tipo_vehiculo], [20, 'STR1', 'Cualquiera']);
});

prueba('el ajuste de metas crea las ciudades que faltan y deja Spot en 2 de 2', () => {
  const antes = copia(app.llamar('cargarTodo'));
  assert.match(app.llamar('aplicarAjusteMetas'), /Walmart Mérida 1 de 1, Coppel Monterrey 1 de 1, Coppel Gómez Palacio 2 de 2, Mercado Libre Spot STR1 2 de 2/);
  assert.equal(app.llamar('aplicarAjusteMetas'), 'Ya estaba aplicado');
  const t = copia(app.llamar('cargarTodo'));
  const de = (lista, n) => lista.programas.find(p => p.nombre === n);
  const fila = (n, ciudad) => { const m = de(t, n).metas.find(x => x.localidad === ciudad); return [m.tipo_vehiculo, m.objetivo, m.cubiertas, m.pendiente]; };
  assert.deepEqual(fila('Walmart', 'Mérida'), ['3.5 TON', 1, 1, 0]);
  assert.deepEqual(fila('Coppel', 'Monterrey'), ['Cualquiera', 1, 1, 0]);
  assert.deepEqual(fila('Coppel', 'Gómez Palacio'), ['Cualquiera', 2, 2, 0]);
  const spot = de(t, 'Mercado Libre Spot');
  assert.deepEqual([spot.meta_total, spot.cubiertos, spot.pendientes, spot.metas.length], [2, 2, 0, 1]);
  assert.equal(de(t, 'Coppel').pendientes, de(antes, 'Coppel').pendientes, 'lo demás de Coppel no cambia');
  assert.equal(t.localidades.filter(l => l.nombre === 'Monterrey').length, 1);
  assert.equal(t.tiposVehiculo.filter(x => x.nombre === '3.5 TON').length, 1);
});

prueba('la migración no se repite sobre una hoja con datos', () => {
  falla(() => app.llamar('migrarDatosIniciales'), 'ya tiene datos');
});

console.log(`\n${pruebas} pruebas en verde`);
