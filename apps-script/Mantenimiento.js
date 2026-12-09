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
