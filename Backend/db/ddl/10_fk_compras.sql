-- FKs de inv_recepciones_compra hacia el schema compras (Sprint 3, tarea S3.6).
-- ON DELETE RESTRICT impide borrar proveedores u órdenes de compra con recepciones registradas.
-- Se crean validadas (sin NOT VALID) porque inv_recepciones_compra está vacía en Neon.
-- Idempotente y seguro: omite las restricciones con NOTICE si no existen las tablas de compras.

BEGIN;

DO $$
BEGIN
  IF to_regclass('compras.compras_oc') IS NULL THEN
    RAISE NOTICE 'No existe compras.compras_oc en esta BD: se omite fk_recepcion_oc';
  ELSIF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_recepcion_oc'
      AND conrelid = 'inventario.inv_recepciones_compra'::regclass
  ) THEN
    ALTER TABLE inventario.inv_recepciones_compra
      ADD CONSTRAINT fk_recepcion_oc
      FOREIGN KEY (id_oc) REFERENCES compras.compras_oc (id_oc)
      ON DELETE RESTRICT;
  END IF;

  IF to_regclass('compras.compras_proveedor') IS NULL THEN
    RAISE NOTICE 'No existe compras.compras_proveedor en esta BD: se omite fk_recepcion_proveedor';
  ELSIF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_recepcion_proveedor'
      AND conrelid = 'inventario.inv_recepciones_compra'::regclass
  ) THEN
    ALTER TABLE inventario.inv_recepciones_compra
      ADD CONSTRAINT fk_recepcion_proveedor
      FOREIGN KEY (id_proveedor) REFERENCES compras.compras_proveedor (id_proveedor)
      ON DELETE RESTRICT;
  END IF;
END $$;

COMMIT;