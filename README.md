# Indicadores de Gestión – Mambrino

Aplicación web del tablero de indicadores por restaurante (venta, clientes, TKP, auditorías TER, plan de acción y bitácora de reuniones), con base de datos en **Supabase** y publicada en **Render** como sitio estático.

## Qué hace
- **Tablero**: venta y clientes del día anterior y del mes vs año anterior, TKP, notas de auditoría con objetivo 85 %, comparativo por tienda/marca/supervisor, observaciones del auditor y plan de acción abierto.
- **Mantenimiento**: agregar, modificar y eliminar registros de 18 tablas, con validación de campos, confirmación antes de eliminar, búsqueda, filtro por tienda, orden y descarga en CSV.
- **Importar**: carga de JSON/CSV (preguntas penalizadas, notas TER por mes, ventas de Qlik y cualquier otra tabla), con revisión previa de cada fila.
- **Usuarios** (administrador): aprobar accesos y asignar rol.
- **Historial** (administrador): quién creó, cambió o eliminó cada registro.

## Roles
| Rol | Ver | Agregar / modificar | Eliminar |
|---|---|---|---|
| Lector | ✓ | | |
| Editor | ✓ | ✓ | solo sus propias acciones del plan y reuniones |
| Administrador | ✓ | ✓ | ✓ (y gestiona usuarios) |

El primer usuario que se registra queda como administrador. Los siguientes quedan inactivos hasta que un administrador los aprueba en **Usuarios**. Las reglas se aplican en la base de datos (Row Level Security), no solo en la pantalla.

## Base de datos (Supabase, proyecto `indicadores-mambrino`)
- **Maestros**: `marcas`, `supervisores`, `tiendas` (→ marca, → supervisor), `tipos_auditoria`, `canales`, `franjas_horarias`.
- **Operación**: `ventas_diarias`, `ventas_canal` (→ canal), `ventas_franja` (→ franja), `productos_recomendados`, `tickets_anulados` — por tienda y fecha de corte.
- **Mensual**: `food_cost_mensual`, `personal_mensual` — por tienda y mes.
- **Auditorías**: `auditoria_notas` (→ tipo), `auditoria_preguntas` (→ tipo), `auditoria_observaciones`, `plan_acciones` (→ tipo, → pregunta penalizada), `reuniones`.
- **Control**: `perfiles` (rol de cada usuario), `historial_cambios` (registro automático de cada alta, cambio o baja).
- **Vista** `v_resumen_tienda`: el último dato de cada indicador por tienda, que alimenta el tablero.

Cada tabla tiene llaves únicas (p. ej. una sola nota por tienda, tipo y mes), validaciones de rango y coherencia, y fechas de creación y modificación.

## Estructura
```
public/
  index.html      pantalla
  css/app.css     estilos
  js/config.js    URL y clave pública de Supabase, meta de auditoría
  js/tablas.js    definición de campos de cada tabla (agregar una tabla = agregar aquí)
  js/app.js       lógica
render.yaml       configuración de Render
```

## Despliegue en Render
Sitio estático: carpeta de publicación `public`, sin build. Cada `git push` a `main` vuelve a desplegar.

En Supabase → Authentication → URL Configuration, poner la URL de Render como **Site URL** para que los correos de confirmación y de cambio de contraseña lleven a la app.
