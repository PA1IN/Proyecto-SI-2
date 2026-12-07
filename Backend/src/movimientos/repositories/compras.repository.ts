import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { OrdenCompraInfo } from '../interfaces/orden-compra.interface.js';

@Injectable()
export class ComprasRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findOrdenCompraPorId(
    idOc: number,
    manager?: EntityManager,
  ): Promise<OrdenCompraInfo | null> {
    const runner = manager ?? this.dataSource;
    const filas = await runner.query<OrdenCompraInfo[]>(
      `SELECT oc.id_oc,
              oc.id_proveedor,
              oc.estado,
              COALESCE(
                array_agg(DISTINCT d.id_producto) FILTER (WHERE d.id_producto IS NOT NULL),
                ARRAY[]::int[]
              ) AS productos
       FROM compras.compras_oc oc
       LEFT JOIN compras.compras_detalle d ON d.id_oc = oc.id_oc
       WHERE oc.id_oc = $1
       GROUP BY oc.id_oc, oc.id_proveedor, oc.estado`,
      [idOc],
    );
    return filas[0] ?? null;
  }
}
