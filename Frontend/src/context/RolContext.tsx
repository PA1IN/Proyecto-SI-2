import type { ReactNode } from 'react';
import type { Sesion } from '../tipos';
import { RolContext, type RolContextValue } from './rol-context';

// El rol sale del token (GET /auth/me), nunca de una elección en pantalla.
// Estos permisos solo ocultan botones: quien decide es el backend.
export function RolProvider({ sesion, children }: { sesion: Sesion; children: ReactNode }) {
  const { rol } = sesion;
  // El Administrador del ERP tiene los mismos permisos que el Jefe de bodega.
  const esJefe = rol === 'JEFE_BODEGA' || rol === 'ADMINISTRADOR';
  const value: RolContextValue = {
    rol,
    idEmpleado: sesion.id_empleado,
    esJefe,
    puedeIngresar: esJefe || rol === 'OPERADOR_BODEGA',
    puedeAjustar: esJefe,
    puedeVerHistorial: esJefe || rol === 'OPERADOR_BODEGA',
  };

  return <RolContext.Provider value={value}>{children}</RolContext.Provider>;
}
