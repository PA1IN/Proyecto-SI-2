-- Vistas SQL de KPIs para Power BI (Sprint 4, tarea S4.2).
-- Cubren la vista táctica (operación semanal) y estratégica (tendencia mensual) en unidades.
-- Todas las tablas van calificadas con el schema inventario y los meses se calculan en
-- hora de Chile (America/Santiago). Idempotente (CREATE OR REPLACE VIEW).

BEGIN;

-- ============================================================================
-- VISTA TÁCTICA (operación semanal del Jefe de Bodega)
-- ============================================================================

-- 1) Productos activos bajo su stock mínimo por bodega (incluye déficit y marca de quiebre).
CREATE OR REPLACE VIEW inventario.v_kpi_stock_bajo_bodega AS
SELECT
  s.id_producto,
  p.sku,
  p.nombre_set,
  t.nombre_tema,
  s.id_bodega,
  b.nombre_bodega,
  b.ubicacion_fisica,
  s.cantidad_disponible,
  s.cantidad_reservada,
  s.cantidad_minima,
  (s.cantidad_minima - s.cantidad_disponible) AS deficit_unidades,
  (s.cantidad_disponible = 0) AS es_quiebre
FROM inventario.inv_stock_bodega s
JOIN inventario.inv_producto p ON p.id_producto = s.id_producto
JOIN inventario.inv_temas t    ON t.id_tema = p.id_tema
JOIN inventario.inv_bodegas b  ON b.id_bodega = s.id_bodega
WHERE p.activo = true
  AND s.cantidad_disponible < s.cantidad_minima;

-- 2) Quiebres de stock: productos activos con disponible = 0 por bodega.
CREATE OR REPLACE VIEW inventario.v_kpi_quiebres_stock AS
SELECT
  s.id_producto,
  p.sku,
  p.nombre_set,
  t.nombre_tema,
  s.id_bodega,
  b.nombre_bodega,
  s.cantidad_disponible,
  s.cantidad_reservada,
  s.cantidad_minima
FROM inventario.inv_stock_bodega s
JOIN inventario.inv_producto p ON p.id_producto = s.id_producto
JOIN inventario.inv_temas t    ON t.id_tema = p.id_tema
JOIN inventario.inv_bodegas b  ON b.id_bodega = s.id_bodega
WHERE p.activo = true
  AND s.cantidad_disponible = 0;

-- 3) Tiempo de ciclo entre RESERVA y EGRESO del mismo pedido (en horas).
CREATE OR REPLACE VIEW inventario.v_kpi_tiempo_reserva_egreso AS
SELECT
  r.id_pedido,
  r.id_movimiento AS id_movimiento_reserva,
  e.id_movimiento AS id_movimiento_egreso,
  r.fecha_registro AS fecha_reserva,
  e.fecha_registro AS fecha_egreso,
  date_trunc('month', e.fecha_registro AT TIME ZONE 'America/Santiago')::date AS mes,
  ROUND(EXTRACT(EPOCH FROM (e.fecha_registro - r.fecha_registro)) / 3600.0, 2) AS horas_despacho,
  COALESCE(SUM(d.cantidad), 0)::int AS unidades_egresadas
FROM inventario.inv_movimiento r
JOIN inventario.inv_movimiento e
  ON e.id_pedido = r.id_pedido
 AND e.tipo_operacion = 'EGRESO'
 AND e.estado = 'COMPLETADO'
LEFT JOIN inventario.inv_detalles_movimiento d
  ON d.id_movimiento = e.id_movimiento
WHERE r.tipo_operacion = 'RESERVA'
  AND r.estado = 'COMPLETADO'
GROUP BY r.id_pedido, r.id_movimiento, e.id_movimiento, r.fecha_registro, e.fecha_registro;

-- 4) Reservas aún PENDIENTE de despacho y su antigüedad en horas.
CREATE OR REPLACE VIEW inventario.v_kpi_reservas_pendientes AS
SELECT
  m.id_movimiento,
  m.id_pedido,
  m.fecha_registro,
  ROUND(EXTRACT(EPOCH FROM (now() - m.fecha_registro)) / 3600.0, 2) AS horas_pendiente,
  COUNT(d.id_detalle)::int AS cantidad_lineas,
  COALESCE(SUM(d.cantidad), 0)::int AS unidades_reservadas
FROM inventario.inv_movimiento m
LEFT JOIN inventario.inv_detalles_movimiento d ON d.id_movimiento = m.id_movimiento
WHERE m.tipo_operacion = 'RESERVA'
  AND m.estado = 'PENDIENTE'
GROUP BY m.id_movimiento, m.id_pedido, m.fecha_registro;

-- ============================================================================
-- VISTA ESTRATÉGICA (tendencia mensual — 3 KPIs + vista de apoyo mensual)
-- ============================================================================

-- 5) Rotación mensual de inventario (aproximación: unidades egresadas / stock disponible actual).
CREATE OR REPLACE VIEW inventario.v_kpi_rotacion_mensual AS
WITH stock_actual AS (
  SELECT COALESCE(SUM(cantidad_disponible), 0)::numeric AS stock_total_disponible
  FROM inventario.inv_stock_bodega
),
egresos_mes AS (
  SELECT
    date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date AS mes,
    COUNT(DISTINCT m.id_movimiento)::int AS cantidad_egresos,
    COALESCE(SUM(d.cantidad), 0)::int AS unidades_egresadas
  FROM inventario.inv_movimiento m
  JOIN inventario.inv_detalles_movimiento d ON d.id_movimiento = m.id_movimiento
  WHERE m.tipo_operacion = 'EGRESO'
    AND m.estado = 'COMPLETADO'
  GROUP BY date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date
)
SELECT
  e.mes,
  e.cantidad_egresos,
  e.unidades_egresadas,
  s.stock_total_disponible::int AS stock_disponible_actual,
  ROUND(e.unidades_egresadas::numeric / NULLIF(s.stock_total_disponible, 0), 4) AS indice_rotacion
FROM egresos_mes e
CROSS JOIN stock_actual s
ORDER BY e.mes;

-- 6) Tasa mensual de devoluciones (DEVOLUCION / EGRESO) y % de devoluciones no aptas.
CREATE OR REPLACE VIEW inventario.v_kpi_tasa_devoluciones AS
WITH base_mensual AS (
  SELECT
    date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date AS mes,
    COALESCE(SUM(d.cantidad) FILTER (WHERE m.tipo_operacion = 'EGRESO'), 0)::int AS unidades_egresadas,
    COALESCE(SUM(d.cantidad) FILTER (WHERE m.tipo_operacion = 'DEVOLUCION'), 0)::int AS unidades_devueltas,
    COALESCE(SUM(ABS(d.cantidad)) FILTER (
      WHERE m.tipo_operacion = 'AJUSTE' AND m.id_devolucion IS NOT NULL AND d.cantidad < 0
    ), 0)::int AS unidades_no_aptas
  FROM inventario.inv_movimiento m
  JOIN inventario.inv_detalles_movimiento d ON d.id_movimiento = m.id_movimiento
  WHERE m.estado = 'COMPLETADO'
  GROUP BY date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date
)
SELECT
  mes,
  unidades_egresadas,
  unidades_devueltas,
  unidades_no_aptas,
  COALESCE(ROUND((unidades_devueltas::numeric / NULLIF(unidades_egresadas, 0)) * 100, 2), 0) AS tasa_devolucion_pct,
  COALESCE(ROUND((unidades_no_aptas::numeric / NULLIF(unidades_devueltas, 0)) * 100, 2), 0) AS pct_no_aptas
FROM base_mensual
ORDER BY mes;

-- 7) Diferencias de inventario por mes (ajustes negativos propios vs unidades ingresadas).
--    Excluye ajustes con id_devolucion NOT NULL para no contar dos veces las devoluciones no aptas.
CREATE OR REPLACE VIEW inventario.v_kpi_diferencias_inventario AS
WITH base_mensual AS (
  SELECT
    date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date AS mes,
    COALESCE(SUM(d.cantidad) FILTER (WHERE m.tipo_operacion = 'INGRESO'), 0)::int AS unidades_ingresadas,
    COALESCE(SUM(ABS(d.cantidad)) FILTER (
      WHERE m.tipo_operacion = 'AJUSTE' AND d.cantidad < 0 AND m.id_devolucion IS NULL
    ), 0)::int AS unidades_ajuste_negativo,
    COALESCE(SUM(d.cantidad) FILTER (
      WHERE m.tipo_operacion = 'AJUSTE' AND d.cantidad > 0
    ), 0)::int AS unidades_ajuste_positivo
  FROM inventario.inv_movimiento m
  JOIN inventario.inv_detalles_movimiento d ON d.id_movimiento = m.id_movimiento
  WHERE m.estado = 'COMPLETADO'
  GROUP BY date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date
)
SELECT
  mes,
  unidades_ingresadas,
  unidades_ajuste_negativo,
  unidades_ajuste_positivo,
  COALESCE(ROUND((unidades_ajuste_negativo::numeric / NULLIF(unidades_ingresadas, 0)) * 100, 2), 0) AS tasa_diferencias_pct
FROM base_mensual
ORDER BY mes;

-- 8) Resumen mensual de movimientos por tipo, estado, bodega y tema (para gráficos y filtros en Power BI).
CREATE OR REPLACE VIEW inventario.v_kpi_movimientos_mensuales AS
SELECT
  date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date AS mes,
  m.tipo_operacion,
  m.estado,
  b.id_bodega,
  b.nombre_bodega,
  t.id_tema,
  t.nombre_tema,
  COUNT(DISTINCT m.id_movimiento)::int AS cantidad_movimientos,
  COALESCE(SUM(ABS(d.cantidad)), 0)::int AS unidades_movidas
FROM inventario.inv_movimiento m
JOIN inventario.inv_detalles_movimiento d ON d.id_movimiento = m.id_movimiento
JOIN inventario.inv_bodegas b             ON b.id_bodega = d.id_bodega
JOIN inventario.inv_producto p            ON p.id_producto = d.id_producto
JOIN inventario.inv_temas t               ON t.id_tema = p.id_tema
GROUP BY
  date_trunc('month', m.fecha_registro AT TIME ZONE 'America/Santiago')::date,
  m.tipo_operacion,
  m.estado,
  b.id_bodega,
  b.nombre_bodega,
  t.id_tema,
  t.nombre_tema;

COMMIT;