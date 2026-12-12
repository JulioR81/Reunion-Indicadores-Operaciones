// Definición de cada tabla que se puede mantener desde la app.
// t: text | textarea | int | num | pct | date | month | bool | select | fk
// req: obligatorio · fijo: no se puede cambiar al editar · lista: se ve en la tabla

const tienda = { k: 'tienda_cod', l: 'Tienda', t: 'fk', ref: 'tiendas', refKey: 'cod', refLabel: (r) => r.cod + ' ' + r.nombre, req: true, lista: true };
const tipoAud = { k: 'tipo_id', l: 'Auditoría', t: 'fk', ref: 'tipos_auditoria', refKey: 'id', refLabel: (r) => r.nombre, req: true, lista: true };
const fechaCorte = { k: 'fecha_corte', l: 'Fecha de corte', t: 'date', req: true, lista: true };
const mes = { k: 'mes', l: 'Mes', t: 'month', req: true, lista: true };

export const GRUPOS = [
  ['Operación', ['ventas_diarias', 'ventas_canal', 'ventas_franja', 'productos_recomendados', 'tickets_anulados', 'food_cost_mensual', 'personal_mensual']],
  ['Auditorías', ['auditoria_informes', 'auditoria_notas', 'auditoria_preguntas', 'auditoria_observaciones', 'plan_acciones', 'reuniones']],
  ['Personas', ['colaboradores_respaldo']],
  ['Maestros', ['tiendas', 'supervisores', 'marcas', 'puestos', 'tipos_auditoria', 'canales', 'franjas_horarias']],
];

export const TABLAS = {
  tiendas: {
    titulo: 'Tiendas', pk: 'cod', orden: ['cod', true], buscar: ['cod', 'nombre'],
    campos: [
      { k: 'cod', l: 'Código', t: 'text', req: true, fijo: true, lista: true, pattern: '^[A-Z]{2}-[0-9]{2}$', ayuda: 'Formato MM-00, p. ej. BT-14. Las dos letras deben ser las de la marca.' },
      { k: 'nombre', l: 'Nombre de la tienda', t: 'text', req: true, lista: true, max: 80 },
      { k: 'marca_cod', l: 'Marca', t: 'fk', ref: 'marcas', refKey: 'codigo', refLabel: (r) => r.nombre, req: true, lista: true },
      { k: 'supervisor_id', l: 'Supervisor', t: 'fk', ref: 'supervisores', refKey: 'id', refLabel: (r) => r.nombre, lista: true },
      { k: 'activo', l: 'Activa', t: 'bool', lista: true, def: true },
    ],
    validar: (o) => (o.cod && o.marca_cod && o.cod.slice(0, 2) !== o.marca_cod ? 'Las dos primeras letras del código deben coincidir con la marca.' : null),
  },
  supervisores: {
    titulo: 'Supervisores', pk: 'id', orden: ['nombre', true], buscar: ['nombre', 'telefono', 'correo'],
    campos: [
      { k: 'nombre', l: 'Nombre', t: 'text', req: true, lista: true, max: 80 },
      { k: 'telefono', l: 'Teléfono', t: 'text', lista: true, pattern: '^[0-9 +()\\-]{6,20}$', ayuda: 'Solo números, espacios, +, ( ) y guiones.' },
      { k: 'correo', l: 'Correo', t: 'email', lista: true },
      { k: 'activo', l: 'Activo', t: 'bool', lista: true, def: true },
    ],
  },
  marcas: {
    titulo: 'Marcas', pk: 'codigo', orden: ['codigo', true], buscar: ['codigo', 'nombre'],
    campos: [
      { k: 'codigo', l: 'Código', t: 'text', req: true, fijo: true, lista: true, pattern: '^[A-Z]{2}$', ayuda: 'Dos letras mayúsculas.' },
      { k: 'nombre', l: 'Nombre', t: 'text', req: true, lista: true },
      { k: 'color', l: 'Color', t: 'color', lista: true },
      { k: 'activo', l: 'Activa', t: 'bool', lista: true, def: true },
    ],
  },
  puestos: {
    titulo: 'Puestos', pk: 'id', orden: ['nivel', true], buscar: ['nombre', 'sigla', 'area'],
    campos: [
      { k: 'nombre', l: 'Puesto', t: 'text', req: true, lista: true, max: 60 },
      { k: 'sigla', l: 'Sigla', t: 'text', lista: true, max: 6, ayuda: 'Ej. GR, GC, AT, AC.' },
      { k: 'area', l: 'Área', t: 'select', opciones: ['Servicio', 'Producción', 'Gerencia', 'Administración'], lista: true },
      { k: 'nivel', l: 'Nivel (1 operativo … 9 jefatura)', t: 'int', req: true, lista: true, min: 1, max: 9, def: 1 },
      { k: 'activo', l: 'Activo', t: 'bool', lista: true, def: true },
    ],
  },
  colaboradores_respaldo: {
    titulo: 'Colaboradores de respaldo (siguiente posición)', pk: 'id', orden: ['tienda_cod', true], buscar: ['tienda_cod', 'nombre', 'observaciones'], porTienda: true,
    campos: [
      tienda,
      { k: 'nombre', l: 'Nombre del colaborador', t: 'text', req: true, lista: true, max: 100, minLen: 3 },
      { k: 'puesto_actual_id', l: 'Puesto actual', t: 'fk', ref: 'puestos', refKey: 'id', refLabel: (r) => r.nombre, req: true, lista: true },
      { k: 'puesto_siguiente_id', l: 'Siguiente posición', t: 'fk', ref: 'puestos', refKey: 'id', refLabel: (r) => r.nombre, req: true, lista: true },
      { k: 'fecha_identificacion', l: 'Fecha en que se identificó', t: 'date', lista: true },
      { k: 'activo', l: 'Vigente', t: 'bool', lista: true, def: true },
      { k: 'observaciones', l: 'Observaciones', t: 'textarea' },
    ],
    validar: (o) => (o.puesto_actual_id && String(o.puesto_actual_id) === String(o.puesto_siguiente_id) ? 'La siguiente posición debe ser distinta del puesto actual.' : null),
  },
  tipos_auditoria: {
    titulo: 'Tipos de auditoría', pk: 'id', orden: ['orden', true], buscar: ['nombre'],
    campos: [
      { k: 'nombre', l: 'Nombre', t: 'text', req: true, lista: true },
      { k: 'orden', l: 'Orden', t: 'int', lista: true, min: 0, def: 0 },
    ],
  },
  canales: {
    titulo: 'Canales de venta', pk: 'id', orden: ['orden', true], buscar: ['nombre'],
    campos: [
      { k: 'nombre', l: 'Canal', t: 'text', req: true, lista: true },
      { k: 'orden', l: 'Orden', t: 'int', lista: true, min: 0, def: 0 },
    ],
  },
  franjas_horarias: {
    titulo: 'Franjas horarias (day part)', pk: 'id', orden: ['orden', true], buscar: ['nombre'],
    campos: [
      { k: 'nombre', l: 'Franja', t: 'text', req: true, lista: true },
      { k: 'hora_inicio', l: 'Desde', t: 'time', lista: true },
      { k: 'hora_fin', l: 'Hasta', t: 'time', lista: true },
      { k: 'orden', l: 'Orden', t: 'int', lista: true, min: 0, def: 0 },
    ],
  },
  ventas_diarias: {
    titulo: 'Venta y clientes por día (Qlik)', pk: 'id', orden: ['fecha_corte', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [
      tienda, fechaCorte,
      { k: 'venta_dia', l: 'Venta día (S/)', t: 'num', req: true, lista: true, min: 0 },
      { k: 'venta_dia_aa', l: 'Venta día AA (S/)', t: 'num', min: 0 },
      { k: 'venta_mes', l: 'Venta mes (S/)', t: 'num', req: true, lista: true, min: 0 },
      { k: 'venta_mes_aa', l: 'Venta mes AA (S/)', t: 'num', min: 0 },
      { k: 'clientes_dia', l: 'Clientes día', t: 'int', req: true, lista: true, min: 0 },
      { k: 'clientes_dia_aa', l: 'Clientes día AA', t: 'int', min: 0 },
      { k: 'clientes_mes', l: 'Clientes mes', t: 'int', req: true, lista: true, min: 0 },
      { k: 'clientes_mes_aa', l: 'Clientes mes AA', t: 'int', min: 0 },
      { k: 'fuente', l: 'Fuente', t: 'text', def: 'Qlik' },
    ],
    validar: (o) => (+o.venta_mes < +o.venta_dia ? 'La venta del mes no puede ser menor que la del día.'
      : +o.clientes_mes < +o.clientes_dia ? 'Los clientes del mes no pueden ser menos que los del día.' : null),
  },
  ventas_canal: {
    titulo: 'Venta por canal', pk: 'id', orden: ['fecha_corte', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [tienda, fechaCorte,
      { k: 'canal_id', l: 'Canal', t: 'fk', ref: 'canales', refKey: 'id', refLabel: (r) => r.nombre, req: true, lista: true },
      { k: 'venta_dia', l: 'Venta día (S/)', t: 'num', req: true, lista: true, min: 0 },
      { k: 'venta_mes', l: 'Venta mes (S/)', t: 'num', req: true, lista: true, min: 0 }],
  },
  ventas_franja: {
    titulo: 'Venta por day part', pk: 'id', orden: ['fecha_corte', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [tienda, fechaCorte,
      { k: 'franja_id', l: 'Franja', t: 'fk', ref: 'franjas_horarias', refKey: 'id', refLabel: (r) => r.nombre, req: true, lista: true },
      { k: 'venta_dia', l: 'Venta día (S/)', t: 'num', req: true, lista: true, min: 0 },
      { k: 'venta_mes', l: 'Venta mes (S/)', t: 'num', req: true, lista: true, min: 0 }],
  },
  productos_recomendados: {
    titulo: 'Productos recomendados', pk: 'id', orden: ['fecha_corte', false], buscar: ['tienda_cod', 'programa'], porTienda: true,
    campos: [tienda, fechaCorte,
      { k: 'programa', l: 'Programa', t: 'select', opciones: ['Elegidos de Oliver', 'Especiales de Lucio', 'Bodega Recomienda', 'Trattoria Recomienda'], req: true, lista: true },
      { k: 'unid_dia', l: 'Unidades día', t: 'int', req: true, lista: true, min: 0 },
      { k: 'unid_mes', l: 'Unidades mes', t: 'int', req: true, lista: true, min: 0 }],
  },
  tickets_anulados: {
    titulo: 'Tickets anulados', pk: 'id', orden: ['fecha_corte', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [tienda, fechaCorte,
      { k: 'anulados_dia', l: 'N.º día', t: 'int', req: true, lista: true, min: 0 },
      { k: 'anulados_dia_soles', l: 'S/ día', t: 'num', req: true, lista: true, min: 0 },
      { k: 'anulados_mes', l: 'N.º mes', t: 'int', req: true, lista: true, min: 0 },
      { k: 'anulados_mes_soles', l: 'S/ mes', t: 'num', req: true, lista: true, min: 0 }],
  },
  food_cost_mensual: {
    titulo: 'Food cost mensual (SAP)', pk: 'id', orden: ['mes', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [tienda, mes,
      { k: 'fc_teorico', l: 'FC teórico %', t: 'pct', lista: true, min: 0, max: 100 },
      { k: 'fc_cortesias', l: 'Cortesías %', t: 'pct', lista: true },
      { k: 'fc_desechos', l: 'Desechos %', t: 'pct', lista: true },
      { k: 'fc_consumibles', l: 'Consumibles %', t: 'pct' },
      { k: 'fc_desarrollo', l: 'Desarrollo %', t: 'pct' },
      { k: 'fc_calidad', l: 'Calidad %', t: 'pct' },
      { k: 'fc_empaques', l: 'Empaques %', t: 'pct' },
      { k: 'fc_dif_inventarios', l: 'Dif. inventarios %', t: 'pct', lista: true },
      { k: 'fuente', l: 'Fuente', t: 'text', def: 'SAP' }],
  },
  personal_mensual: {
    titulo: 'Personal mensual (RRHH)', pk: 'id', orden: ['mes', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [tienda, mes,
      { k: 'plantilla_inicio', l: 'Plantilla al inicio', t: 'int', req: true, lista: true, min: 0 },
      { k: 'ingresos', l: 'Ingresos', t: 'int', req: true, lista: true, min: 0 },
      { k: 'salidas', l: 'Salidas', t: 'int', req: true, lista: true, min: 0 },
      { k: 'plantilla_actual', l: 'Plantilla actual', t: 'int', req: true, lista: true, min: 0 }],
  },
  auditoria_notas: {
    titulo: 'Notas de auditoría TER', pk: 'id', orden: ['mes', false], buscar: ['tienda_cod'], porTienda: true,
    campos: [tienda, tipoAud, mes, { k: 'nota', l: 'Nota (%)', t: 'pct', req: true, lista: true, min: 0, max: 100 },
      { k: 'archivo_url', l: 'Enlace al archivo de auditoría', t: 'enlace', lista: true, ayuda: 'Pega el enlace de SharePoint/OneDrive (https://…) o la ruta de red (W:\\AUDITORIAS\\… o \\\\192.168.1.12\\…).' }],
  },
  auditoria_informes: {
    titulo: 'Informes de auditoría (archivo por tienda y mes)', pk: 'id', orden: ['mes', false], buscar: ['tienda_cod', 'nombre_archivo'], porTienda: true,
    campos: [tienda, mes,
      { k: 'archivo_url', l: 'Enlace al archivo', t: 'enlace', req: true, lista: true, ayuda: 'Enlace de OneDrive/SharePoint (https://…) o ruta de red. Se copia solo a las notas y observaciones de esa tienda y mes.' },
      { k: 'nombre_archivo', l: 'Nombre del archivo', t: 'text', lista: true, max: 200 }],
  },
  auditoria_preguntas: {
    titulo: 'Preguntas penalizadas (informes TER)', pk: 'id', orden: ['mes', false], buscar: ['tienda_cod', 'pregunta', 'area', 'comentario'], porTienda: true,
    campos: [tienda, tipoAud, mes,
      { k: 'area', l: 'Área', t: 'text', lista: true },
      { k: 'pregunta', l: 'Pregunta', t: 'textarea', req: true, lista: true },
      { k: 'conformidad', l: 'Resultado', t: 'select', opciones: ['No Cumple', 'Cumple Parcialmente'], req: true, lista: true },
      { k: 'puntaje', l: 'Puntaje de la pregunta', t: 'num', min: 0 },
      { k: 'puntos_perdidos', l: 'Puntos perdidos', t: 'num', req: true, lista: true, min: 0 },
      { k: 'critico', l: 'Factor crítico', t: 'bool', lista: true, def: false },
      { k: 'comentario', l: 'Comentario del auditor', t: 'textarea' }],
    validar: (o) => (o.puntaje !== null && o.puntaje !== '' && +o.puntos_perdidos > +o.puntaje ? 'Los puntos perdidos no pueden superar el puntaje de la pregunta.' : null),
  },
  auditoria_observaciones: {
    titulo: 'Observaciones del auditor', pk: 'id', orden: ['mes', false], buscar: ['tienda_cod', 'encargado_turno', 'encargado_cocina', 'hallazgos'], porTienda: true,
    campos: [tienda, mes,
      { k: 'encargado_turno', l: 'Encargado de turno', t: 'text', lista: true },
      { k: 'encargado_cocina', l: 'Encargado de cocina', t: 'text', lista: true },
      { k: 'hallazgos', l: 'Hallazgos (uno por línea)', t: 'textarea', lista: true },
      { k: 'entrenamiento', l: 'Entrenamiento (uno por línea)', t: 'textarea' },
      { k: 'tomar_en_cuenta', l: 'Puntos a tomar en cuenta (uno por línea)', t: 'textarea' },
      { k: 'archivo_url', l: 'Enlace al informe del auditor', t: 'enlace', lista: true, ayuda: 'Pega el enlace de SharePoint/OneDrive (https://…) o la ruta de red (W:\\AUDITORIAS\\… o \\\\192.168.1.12\\…).' }],
  },
  plan_acciones: {
    titulo: 'Plan de acción de auditorías', pk: 'id', orden: ['fecha_compromiso', true], buscar: ['tienda_cod', 'hallazgo', 'accion', 'responsable', 'estado'], porTienda: true,
    campos: [tienda, tipoAud,
      { k: 'hallazgo', l: 'Hallazgo / pregunta penalizada', t: 'textarea', req: true, lista: true, minLen: 3 },
      { k: 'accion', l: 'Acción correctiva', t: 'textarea', req: true, lista: true, minLen: 3 },
      { k: 'responsable', l: 'Responsable', t: 'text', req: true, lista: true },
      { k: 'fecha_compromiso', l: 'Fecha compromiso', t: 'date', req: true, lista: true },
      { k: 'estado', l: 'Estado', t: 'select', opciones: ['Pendiente', 'En proceso', 'Cumplido', 'Vencido'], req: true, lista: true, def: 'Pendiente' },
      { k: 'fecha_cierre', l: 'Fecha de cierre', t: 'date', lista: true, ayuda: 'Obligatoria cuando el estado es Cumplido.' }],
    validar: (o) => (o.estado === 'Cumplido' && !o.fecha_cierre ? 'Para marcar Cumplido indica la fecha de cierre.' : null),
  },
  reuniones: {
    titulo: 'Bitácora de reuniones', pk: 'id', orden: ['fecha', false], buscar: ['participantes', 'temas', 'acuerdos'], porTienda: true,
    campos: [
      { k: 'fecha', l: 'Fecha', t: 'date', req: true, lista: true },
      { ...tienda, req: false, l: 'Tienda revisada (vacío = todo Mambrino)' },
      { k: 'participantes', l: 'Participantes', t: 'text', req: true, lista: true },
      { k: 'temas', l: 'Indicadores revisados y comentarios', t: 'textarea', req: true, lista: true },
      { k: 'acuerdos', l: 'Acuerdos y responsables', t: 'textarea', req: true, lista: true },
      { k: 'proxima_fecha', l: 'Próxima reunión', t: 'date', lista: true }],
    validar: (o) => (o.proxima_fecha && o.fecha && o.proxima_fecha < o.fecha ? 'La próxima reunión no puede ser antes de la fecha de la reunión.' : null),
  },
};
