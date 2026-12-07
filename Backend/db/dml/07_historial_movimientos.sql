-- Historial de movimientos para KPIs y Power BI (Sprint 4, tarea S4.1).
-- Genera 143 movimientos deterministas entre octubre y diciembre de 2026 cubriendo los 6 tipos
-- (INGRESO, RESERVA, EGRESO, LIBERACION, AJUSTE, DEVOLUCION) con stock siempre coherente
-- e incluyendo 3 quiebres de stock en diciembre.
-- Usa rangos altos (id_pedido >= 900001, id_devolucion >= 990001) para no colisionar con
-- e-Commerce ni Postventa. Idempotente: si ya existen pedidos >= 900000, se omite.
-- En Neon es permanente por el trigger de inmutabilidad: probar primero en local y respaldar con pg_dump.

BEGIN;

DO $$
DECLARE
  v_empleados    int[];
  v_emp          int;
  v_pedido       int;
  v_prod         int;
  v_bod          int;
  v_cant         int;
  v_cant_egreso  int;
  v_mov          int;
  v_fecha        timestamptz;
  v_fecha_fin    timestamptz;
  v_fecha_egreso timestamptz;
  i              int;
BEGIN
  IF EXISTS (SELECT 1 FROM inventario.inv_movimiento WHERE id_pedido >= 900000) THEN
    RAISE NOTICE 'El historial de movimientos (S4.1) ya fue cargado: se omite';
    RETURN;
  END IF;

  -- En Neon usa empleados reales de rrhh.empleado para cumplir fk_movimiento_empleado;
  -- en Docker local (sin schema rrhh) usa IDs 1..5.
  IF to_regclass('rrhh.empleado') IS NOT NULL THEN
    EXECUTE 'SELECT array_agg(id_empleado ORDER BY id_empleado) FROM rrhh.empleado'
      INTO v_empleados;
  END IF;
  IF v_empleados IS NULL OR array_length(v_empleados, 1) IS NULL THEN
    v_empleados := ARRAY[1, 2, 3, 4, 5];
  END IF;

  -- 1) 20 INGRESO de reposición (octubre a diciembre)
  FOR i IN 1..20 LOOP
    v_emp   := v_empleados[1 + ((i - 1) % array_length(v_empleados, 1))];
    v_prod  := 1 + ((i * 5) % 120);
    v_bod   := 1 + ((i - 1) % 10);
    v_cant  := 8 + (i % 15);
    v_fecha := timestamptz '2026-10-02 10:00:00-03' + ((i - 1) * 3) * interval '1 day';

    INSERT INTO inventario.inv_movimiento (id_empleado, fecha_registro, tipo_operacion, estado)
      VALUES (v_emp, v_fecha, 'INGRESO', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    INSERT INTO inventario.inv_stock_bodega (id_producto, id_bodega, cantidad_disponible, cantidad_minima)
      VALUES (v_prod, v_bod, v_cant, 5)
      ON CONFLICT (id_producto, id_bodega)
      DO UPDATE SET cantidad_disponible = inventario.inv_stock_bodega.cantidad_disponible + EXCLUDED.cantidad_disponible;
  END LOOP;

  -- 2) 35 ciclos RESERVA (COMPLETADO) -> EGRESO (COMPLETADO) = 70 movimientos
  --    id_pedido 900001..900035; tiempo entre reserva y egreso entre 2 y 35 horas.
  FOR i IN 1..35 LOOP
    v_emp       := v_empleados[1 + (i % array_length(v_empleados, 1))];
    v_cant      := 1 + (i % 4);
    v_fecha     := timestamptz '2026-10-03 09:00:00-03' + ((i - 1) * 44) * interval '1 hour';
    v_fecha_fin := v_fecha + (2 + (i * 5) % 34) * interval '1 hour';

    SELECT s.id_producto, s.id_bodega
      INTO v_prod, v_bod
      FROM inventario.inv_stock_bodega s
      JOIN inventario.inv_producto p ON p.id_producto = s.id_producto AND p.activo
      WHERE s.cantidad_disponible >= v_cant
      ORDER BY (s.id_producto * 13 + s.id_bodega * 7 + i * 11) % 97, s.id_producto, s.id_bodega
      LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (NULL, 900000 + i, v_fecha, 'RESERVA', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (v_emp, 900000 + i, v_fecha_fin, 'EGRESO', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    UPDATE inventario.inv_stock_bodega
      SET cantidad_disponible = cantidad_disponible - v_cant
      WHERE id_producto = v_prod AND id_bodega = v_bod;
  END LOOP;

  -- 3) 8 ciclos RESERVA (ANULADO) -> LIBERACION (COMPLETADO) = 16 movimientos
  --    id_pedido 900036..900043; efecto neto en stock = 0.
  FOR i IN 1..8 LOOP
    v_cant      := 1 + (i % 3);
    v_fecha     := timestamptz '2026-10-08 11:00:00-03' + ((i - 1) * 8) * interval '1 day';
    v_fecha_fin := v_fecha + (1 + (i % 6)) * interval '1 hour';

    SELECT s.id_producto, s.id_bodega
      INTO v_prod, v_bod
      FROM inventario.inv_stock_bodega s
      JOIN inventario.inv_producto p ON p.id_producto = s.id_producto AND p.activo
      WHERE s.cantidad_disponible >= v_cant
      ORDER BY (s.id_producto * 17 + s.id_bodega * 5 + i * 19) % 89, s.id_producto, s.id_bodega
      LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (NULL, 900035 + i, v_fecha, 'RESERVA', 'ANULADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (NULL, 900035 + i, v_fecha_fin, 'LIBERACION', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);
  END LOOP;

  -- 4) 6 RESERVA PENDIENTE recientes (id_pedido 900044..900049) para KPI táctico de pendientes
  FOR i IN 1..6 LOOP
    v_cant  := 1 + (i % 3);
    v_fecha := timestamptz '2026-12-03 10:00:00-03' + ((i - 1) * 12) * interval '1 hour';

    SELECT s.id_producto, s.id_bodega
      INTO v_prod, v_bod
      FROM inventario.inv_stock_bodega s
      JOIN inventario.inv_producto p ON p.id_producto = s.id_producto AND p.activo
      WHERE s.cantidad_disponible >= v_cant
      ORDER BY (s.id_producto * 23 + s.id_bodega * 3 + i * 7) % 83, s.id_producto, s.id_bodega
      LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (NULL, 900043 + i, v_fecha, 'RESERVA', 'PENDIENTE')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    UPDATE inventario.inv_stock_bodega
      SET cantidad_disponible = cantidad_disponible - v_cant,
          cantidad_reservada  = cantidad_reservada + v_cant
      WHERE id_producto = v_prod AND id_bodega = v_bod;
  END LOOP;

  -- 5) 10 DEVOLUCION (id_devolucion 990001..990010): 7 aptas y 3 no aptas (con AJUSTE negativo) = 13 movimientos.
  --    Se toman pedidos repartidos entre octubre, noviembre y diciembre (900008..900035),
  --    calzando producto, bodega y cantidad <= a la del EGRESO de su mismo pedido.
  FOR i IN 1..10 LOOP
    v_emp    := v_empleados[1 + ((i + 1) % array_length(v_empleados, 1))];
    v_pedido := 900000 + i * 3 + 5;

    SELECT d.id_producto, d.id_bodega, d.cantidad, m.fecha_registro
      INTO v_prod, v_bod, v_cant_egreso, v_fecha_egreso
      FROM inventario.inv_movimiento m
      JOIN inventario.inv_detalles_movimiento d ON d.id_movimiento = m.id_movimiento
      WHERE m.id_pedido = v_pedido
        AND m.tipo_operacion = 'EGRESO'
      ORDER BY d.id_detalle
      LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    v_cant  := LEAST(v_cant_egreso, 1 + (i % 2));
    v_fecha := LEAST(v_fecha_egreso + interval '4 days', timestamptz '2026-12-06 18:00:00-03');

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, id_devolucion, fecha_registro, tipo_operacion, estado)
      VALUES (v_emp, v_pedido, 990000 + i, v_fecha, 'DEVOLUCION', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    IF i IN (2, 6, 9) THEN
      -- Producto recibido no apto (1 por mes): se registra AJUSTE negativo con el mismo id_devolucion (neto = 0)
      INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, id_devolucion, fecha_registro, tipo_operacion, estado)
        VALUES (v_emp, v_pedido, 990000 + i, v_fecha + interval '10 minutes', 'AJUSTE', 'COMPLETADO')
        RETURNING id_movimiento INTO v_mov;

      INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
        VALUES (v_mov, v_prod, v_bod, -v_cant);
    ELSE
      INSERT INTO inventario.inv_stock_bodega (id_producto, id_bodega, cantidad_disponible, cantidad_minima)
        VALUES (v_prod, v_bod, v_cant, 5)
        ON CONFLICT (id_producto, id_bodega)
        DO UPDATE SET cantidad_disponible = inventario.inv_stock_bodega.cantidad_disponible + EXCLUDED.cantidad_disponible;
    END IF;
  END LOOP;

  -- 6) 12 AJUSTE de inventario (8 negativos por merma/diferencia y 4 positivos por conteo)
  FOR i IN 1..12 LOOP
    v_emp   := v_empleados[1 + ((i + 2) % array_length(v_empleados, 1))];
    v_cant  := 1 + (i % 3);
    v_fecha := timestamptz '2026-10-10 17:00:00-03' + ((i - 1) * 5) * interval '1 day';

    IF i <= 8 THEN
      SELECT s.id_producto, s.id_bodega
        INTO v_prod, v_bod
        FROM inventario.inv_stock_bodega s
        JOIN inventario.inv_producto p ON p.id_producto = s.id_producto AND p.activo
        WHERE s.cantidad_disponible >= v_cant
        ORDER BY (s.id_producto * 19 + s.id_bodega * 11 + i * 5) % 79, s.id_producto, s.id_bodega
        LIMIT 1;

      CONTINUE WHEN NOT FOUND;

      INSERT INTO inventario.inv_movimiento (id_empleado, fecha_registro, tipo_operacion, estado)
        VALUES (v_emp, v_fecha, 'AJUSTE', 'COMPLETADO')
        RETURNING id_movimiento INTO v_mov;

      INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
        VALUES (v_mov, v_prod, v_bod, -v_cant);

      UPDATE inventario.inv_stock_bodega
        SET cantidad_disponible = cantidad_disponible - v_cant
        WHERE id_producto = v_prod AND id_bodega = v_bod;
    ELSE
      SELECT s.id_producto, s.id_bodega
        INTO v_prod, v_bod
        FROM inventario.inv_stock_bodega s
        JOIN inventario.inv_producto p ON p.id_producto = s.id_producto AND p.activo
        ORDER BY (s.id_producto * 29 + s.id_bodega * 13 + i * 3) % 73, s.id_producto, s.id_bodega
        LIMIT 1;

      CONTINUE WHEN NOT FOUND;

      INSERT INTO inventario.inv_movimiento (id_empleado, fecha_registro, tipo_operacion, estado)
        VALUES (v_emp, v_fecha, 'AJUSTE', 'COMPLETADO')
        RETURNING id_movimiento INTO v_mov;

      INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
        VALUES (v_mov, v_prod, v_bod, v_cant);

      UPDATE inventario.inv_stock_bodega
        SET cantidad_disponible = cantidad_disponible + v_cant
        WHERE id_producto = v_prod AND id_bodega = v_bod;
    END IF;
  END LOOP;

  -- 7) 3 ciclos RESERVA -> EGRESO en diciembre (id_pedido 900050..900052) = 6 movimientos.
  --    Consumen todo el disponible de 3 combinaciones con stock bajo para generar quiebres (disponible = 0).
  FOR i IN 1..3 LOOP
    v_emp       := v_empleados[1 + (i % array_length(v_empleados, 1))];
    v_fecha     := timestamptz '2026-12-02 11:00:00-03' + ((i - 1) * 24) * interval '1 hour';
    v_fecha_fin := v_fecha + (3 + i * 2) * interval '1 hour';

    SELECT s.id_producto, s.id_bodega, s.cantidad_disponible
      INTO v_prod, v_bod, v_cant
      FROM inventario.inv_stock_bodega s
      JOIN inventario.inv_producto p ON p.id_producto = s.id_producto AND p.activo
      WHERE s.cantidad_disponible BETWEEN 1 AND 5
      ORDER BY s.cantidad_disponible ASC, s.id_producto ASC, s.id_bodega ASC
      LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (NULL, 900049 + i, v_fecha, 'RESERVA', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    INSERT INTO inventario.inv_movimiento (id_empleado, id_pedido, fecha_registro, tipo_operacion, estado)
      VALUES (v_emp, 900049 + i, v_fecha_fin, 'EGRESO', 'COMPLETADO')
      RETURNING id_movimiento INTO v_mov;

    INSERT INTO inventario.inv_detalles_movimiento (id_movimiento, id_producto, id_bodega, cantidad)
      VALUES (v_mov, v_prod, v_bod, v_cant);

    UPDATE inventario.inv_stock_bodega
      SET cantidad_disponible = 0
      WHERE id_producto = v_prod AND id_bodega = v_bod;
  END LOOP;

  RAISE NOTICE 'Historial de movimientos (S4.1) cargado correctamente';
END;
$$;

COMMIT;