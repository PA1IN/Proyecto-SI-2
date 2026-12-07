-- Solo para el Postgres local; nunca ejecutar en Neon.
-- Tablas de prueba del schema compras (mismos tipos y nulabilidad que en Neon)
-- para probar las FKs y la validación de OC en POST /movimientos/recepcion sin tocar la BD compartida.

BEGIN;

CREATE SCHEMA IF NOT EXISTS compras;

CREATE TABLE IF NOT EXISTS compras.compras_proveedor (
  id_proveedor  integer           PRIMARY KEY,
  rut_nit       character varying NOT NULL,
  razon_social  character varying NOT NULL,
  email         character varying,
  telefono      character varying,
  direccion     character varying,
  estado        character varying NOT NULL
);

CREATE TABLE IF NOT EXISTS compras.compras_oc (
  id_oc                   integer                     PRIMARY KEY,
  id_proveedor            integer                     NOT NULL REFERENCES compras.compras_proveedor (id_proveedor),
  id_empleado             integer                     NOT NULL,
  fecha_emision           timestamp without time zone,
  fecha_entrega_esperada  date,
  subtotal                numeric                     NOT NULL,
  impuesto                numeric                     NOT NULL,
  total                   numeric                     NOT NULL,
  estado                  character varying           NOT NULL,
  folio                   character varying,
  fecha_creacion          timestamp without time zone NOT NULL,
  fecha_recepcion_real    date,
  motivo_cancelacion      character varying
);

CREATE TABLE IF NOT EXISTS compras.compras_detalle (
  id_detalle       integer PRIMARY KEY,
  id_oc            integer NOT NULL REFERENCES compras.compras_oc (id_oc),
  id_sc_detalle    integer NOT NULL,
  id_producto      integer NOT NULL,
  cantidad         integer NOT NULL,
  precio_unitario  numeric NOT NULL,
  subtotal_linea   numeric
);

INSERT INTO compras.compras_proveedor (id_proveedor, rut_nit, razon_social, email, telefono, direccion, estado) VALUES
  (1, '76.111.222-3', 'Distribuidora LEGO Chile SpA', 'ventas@legochile.cl', '+56 2 2111 2222', 'Av. Providencia 1200, Santiago', 'ACTIVO'),
  (2, '76.333.444-5', 'Importadora Bloques Ltda.', 'contacto@bloques.cl', '+56 2 2333 4444', 'Av. Apoquindo 4500, Santiago', 'ACTIVO')
ON CONFLICT (id_proveedor) DO NOTHING;

-- Casos de prueba:
-- OC 1: EMITIDA (proveedor 1) -> válida
-- OC 2: CON_PROBLEMAS (proveedor 2) -> válida
-- OC 3: BORRADOR -> rechazada (409)
-- OC 4: COMPLETADA -> rechazada (409)
-- OC 5: CANCELADA -> rechazada (409)
INSERT INTO compras.compras_oc (
  id_oc, id_proveedor, id_empleado, fecha_emision, fecha_entrega_esperada,
  subtotal, impuesto, total, estado, folio, fecha_creacion, fecha_recepcion_real, motivo_cancelacion
) VALUES
  (1, 1, 1, '2026-11-20 10:00:00', '2026-11-28', 500000, 95000, 595000, 'EMITIDA', 'OC-2026-0001', '2026-11-20 09:30:00', NULL, NULL),
  (2, 2, 1, '2026-11-21 11:00:00', '2026-11-29', 300000, 57000, 357000, 'CON_PROBLEMAS', 'OC-2026-0002', '2026-11-21 10:15:00', NULL, NULL),
  (3, 1, 1, NULL, '2026-12-05', 100000, 19000, 119000, 'BORRADOR', 'OC-2026-0003', '2026-11-22 12:00:00', NULL, NULL),
  (4, 1, 1, '2026-11-10 09:00:00', '2026-11-15', 200000, 38000, 238000, 'COMPLETADA', 'OC-2026-0004', '2026-11-10 08:45:00', '2026-11-15', NULL),
  (5, 1, 1, '2026-11-12 14:00:00', '2026-11-20', 150000, 28500, 178500, 'CANCELADA', 'OC-2026-0005', '2026-11-12 13:30:00', NULL, 'Cancelada por el proveedor')
ON CONFLICT (id_oc) DO NOTHING;

-- Productos incluidos por OC:
-- OC 1: productos 1 y 2 (enviar producto 3 contra OC 1 debe dar 409)
-- OC 2: producto 3
-- OC 3, 4 y 5: producto 1
INSERT INTO compras.compras_detalle (id_detalle, id_oc, id_sc_detalle, id_producto, cantidad, precio_unitario, subtotal_linea) VALUES
  (1, 1, 1, 1, 20, 15000, 300000),
  (2, 1, 2, 2, 10, 20000, 200000),
  (3, 2, 3, 3, 15, 20000, 300000),
  (4, 3, 4, 1, 5, 20000, 100000),
  (5, 4, 5, 1, 10, 20000, 200000),
  (6, 5, 6, 1, 5, 30000, 150000)
ON CONFLICT (id_detalle) DO NOTHING;

COMMIT;