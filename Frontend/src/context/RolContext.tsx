import type { ReactNode } from 'react';
import type { Sesion } from '../tipos';
import { RolContext, type RolContextValue } from './rol-context';

// El rol sale del token (GET /auth/me), nunca de una elección en pantalla.
// Estos permisos solo ocultan botones: quien decide es el backend.
export function RolProvider({ sesion, children }: { sesion: Sesion; children: ReactNode }) {
  const { rol } = sesion;
  const value: RolContextValue = {
    rol,
    idEmpleado: sesion.id_empleado,
    esJefe: rol === 'JEFE_BODEGA',
    puedeIngresar: rol === 'JEFE_BODEGA' || rol === 'OPERADOR_BODEGA',
    puedeAjustar: rol === 'JEFE_BODEGA',
    puedeVerHistorial: rol === 'JEFE_BODEGA' || rol === 'OPERADOR_BODEGA',
  };

  return <RolContext.Provider value={value}>{children}</RolContext.Provider>;
}
