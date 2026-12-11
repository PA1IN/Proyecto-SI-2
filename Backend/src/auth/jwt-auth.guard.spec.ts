import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { firmarJwtHs256 } from './jwt.util.js';
import { ROLES } from './roles.constants.js';
import { RolesGuard } from './roles.guard.js';
import { RrhhService } from './rrhh.service.js';

const SECRETO = 'secreto-compartido-rrhh-1234';

function crearContexto(authorization?: string) {
  const request: Record<string, unknown> = { headers: { authorization } };
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { request, context };
}

describe('JwtAuthGuard y RolesGuard', () => {
  const reflector = {
    getAllAndOverride: () => false,
  } as unknown as Reflector;

  const guard = new JwtAuthGuard(
    { get: () => SECRETO } as unknown as ConfigService,
    reflector,
  );

  it.each([
    ['JEFE_BODEGA', ROLES.JEFE_BODEGA],
    ['Jefe Bodega', ROLES.JEFE_BODEGA],
    ['OPERADOR_BODEGA', ROLES.OPERADOR_BODEGA],
    ['operador-bodega', ROLES.OPERADOR_BODEGA],
    ['CONSULTA_BODEGA', ROLES.CONSULTA_BODEGA],
    ['consulta bodega', ROLES.CONSULTA_BODEGA],
    ['Administrador', ROLES.ADMINISTRADOR],
    ['ADMINISTRADOR', ROLES.ADMINISTRADOR],
  ])('acepta el rol %s de RRHH y lo mapea a %s', (rolEntrada, rolEsperado) => {
    const token = firmarJwtHs256(
      {
        employeeId: 7,
        role: rolEntrada,
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      SECRETO,
    );
    const { request, context } = crearContexto(`Bearer ${token}`);

    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toMatchObject({
      id_empleado: 7,
      rol: rolEsperado,
      rolOriginal: rolEntrada,
    });
  });

  it.each(['Jefe', 'Coordinador', 'Analista', 'Operador', 'CONSULTA'])(
    'rechaza el rol genérico %s de RRHH (no es del módulo)',
    (rol) => {
      const token = firmarJwtHs256(
        { employeeId: 7, role: rol, exp: Math.floor(Date.now() / 1000) + 60 },
        SECRETO,
      );
      expect(() =>
        guard.canActivate(crearContexto(`Bearer ${token}`).context),
      ).toThrow(UnauthorizedException);
    },
  );

  it('con varios roles en el token elige al Administrador', () => {
    const token = firmarJwtHs256(
      {
        employeeId: 7,
        roles: ['JEFE_BODEGA', 'Administrador'],
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      SECRETO,
    );
    const { request, context } = crearContexto(`Bearer ${token}`);

    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toMatchObject({
      rol: ROLES.ADMINISTRADOR,
      rolOriginal: 'Administrador',
    });
  });

  it('rechaza un token firmado con otro secreto o expirado', () => {
    const malo = firmarJwtHs256(
      { employeeId: 1, role: 'Jefe' },
      'otro-secreto',
    );
    expect(() =>
      guard.canActivate(crearContexto(`Bearer ${malo}`).context),
    ).toThrow(UnauthorizedException);

    const expirado = firmarJwtHs256(
      { employeeId: 1, role: 'Jefe', exp: Math.floor(Date.now() / 1000) - 10 },
      SECRETO,
    );
    expect(() =>
      guard.canActivate(crearContexto(`Bearer ${expirado}`).context),
    ).toThrow(UnauthorizedException);
  });

  it('rechaza un token sin exp o con exp que no es número', () => {
    for (const exp of [undefined, '9999999999']) {
      const token = firmarJwtHs256(
        { employeeId: 1, role: ROLES.JEFE_BODEGA, exp },
        SECRETO,
      );
      expect(() =>
        guard.canActivate(crearContexto(`Bearer ${token}`).context),
      ).toThrow(/expiración/);
    }
  });

  it('rechaza un token sin employeeId aunque traiga sub o id_empleado', () => {
    const token = firmarJwtHs256(
      {
        sub: 3,
        id_empleado: 3,
        role: ROLES.JEFE_BODEGA,
        exp: Math.floor(Date.now() / 1000) + 60,
      },
      SECRETO,
    );
    expect(() =>
      guard.canActivate(crearContexto(`Bearer ${token}`).context),
    ).toThrow(/employeeId/);
  });

  it('RolesGuard permite el paso si el rol coincide y lanza 403 si no', async () => {
    const rolesReflector = {
      getAllAndOverride: () => [ROLES.JEFE_BODEGA],
    } as unknown as Reflector;
    const rrhh = { verificarElegibilidad: vi.fn() };
    const rolesGuard = new RolesGuard(
      rolesReflector,
      rrhh as unknown as RrhhService,
    );

    const { request, context } = crearContexto();
    request.method = 'GET';
    request.user = { id_empleado: 1, rol: ROLES.OPERADOR_BODEGA };
    await expect(rolesGuard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );

    request.user = { id_empleado: 1, rol: ROLES.JEFE_BODEGA };
    await expect(rolesGuard.canActivate(context)).resolves.toBe(true);
    // Las lecturas no consultan a RRHH; las escrituras sí, con el empleado y el rol del token.
    expect(rrhh.verificarElegibilidad).not.toHaveBeenCalled();

    request.method = 'POST';
    await expect(rolesGuard.canActivate(context)).resolves.toBe(true);
    expect(rrhh.verificarElegibilidad).toHaveBeenCalledWith(
      1,
      ROLES.JEFE_BODEGA,
    );
  });

  it('RolesGuard deja pasar al Administrador en cualquier endpoint, sin consultar a RRHH', async () => {
    const rolesReflector = {
      getAllAndOverride: () => [ROLES.JEFE_BODEGA],
    } as unknown as Reflector;
    const rrhh = { verificarElegibilidad: vi.fn() };
    const rolesGuard = new RolesGuard(
      rolesReflector,
      rrhh as unknown as RrhhService,
    );

    const { request, context } = crearContexto();
    request.method = 'POST';
    request.user = { id_empleado: 1, rol: ROLES.ADMINISTRADOR };
    await expect(rolesGuard.canActivate(context)).resolves.toBe(true);
    // La API de elegibilidad de RRHH no acepta el rol Administrador.
    expect(rrhh.verificarElegibilidad).not.toHaveBeenCalled();
  });
});
