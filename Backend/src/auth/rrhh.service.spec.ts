import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from './roles.constants.js';
import { RrhhService } from './rrhh.service.js';

const crearServicio = (url: string) =>
  new RrhhService({
    get: (clave: string) =>
      clave === 'RRHH_API_URL' ? url : 'clave-inventario',
  } as unknown as ConfigService);

const responder = (status: number, body: unknown) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('RrhhService.verificarElegibilidad', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sin RRHH_API_URL no consulta a RRHH', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    await crearServicio('').verificarElegibilidad(25, ROLES.JEFE_BODEGA);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('deja pasar si RRHH responde allowed: true, con la ruta y los headers de su API', async () => {
    const fetch = responder(200, { allowed: true, reason: 'ELIGIBLE' });
    await crearServicio('http://rrhh:3002/').verificarElegibilidad(
      25,
      ROLES.JEFE_BODEGA,
    );
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      'http://rrhh:3002/hr/modules/inventario/employees/25/eligibility?requiredRole=JEFE_BODEGA',
    );
    expect(init?.headers).toEqual({
      'X-Caller-Module': 'inventario',
      'X-Module-API-Key': 'clave-inventario',
    });
  });

  it('responde 403 con el motivo si RRHH no habilita al empleado', async () => {
    responder(200, { allowed: false, reason: 'USER_INACTIVE' });
    const promesa = crearServicio('http://rrhh:3002').verificarElegibilidad(
      26,
      ROLES.OPERADOR_BODEGA,
    );
    await expect(promesa).rejects.toThrow(ForbiddenException);
    await expect(promesa).rejects.toThrow(/inactiva o bloqueada/);
  });

  it.each([
    ['un error HTTP de RRHH', () => responder(401, { message: 'clave' })],
    [
      'RRHH caído',
      () =>
        vi
          .spyOn(globalThis, 'fetch')
          .mockRejectedValue(new TypeError('fetch failed')),
    ],
  ])('responde 503 ante %s', async (_caso, preparar) => {
    preparar();
    await expect(
      crearServicio('http://rrhh:3002').verificarElegibilidad(
        25,
        ROLES.JEFE_BODEGA,
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
