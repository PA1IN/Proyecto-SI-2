#!/bin/sh
# Solo para el Postgres local: carga el DDL y el DML del repo en orden (ddl/01..11, dml/01..07).
# En Neon los scripts se ejecutan a mano, con pg_dump antes.
set -e
for f in /db/ddl/*.sql /db/dml/*.sql; do
  echo "Ejecutando $f"
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f "$f"
done
