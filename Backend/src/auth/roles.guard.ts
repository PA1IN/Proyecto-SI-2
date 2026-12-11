import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './auth.decorators.js';
import { RolModulo, ROLES, UsuarioAutenticado } from './roles.constants.js';
import { RrhhService } from './rrhh.service.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rrhh: RrhhService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rolesRequeridos = this.reflector.getAllAndOverride<RolModulo[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!rolesRequeridos || rolesRequeridos.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as UsuarioAutenticado | undefined;
    // El Administrador del ERP pasa cualquier @Roles.
    // shortcut: la API de elegibilidad de RRHH solo acepta roles del módulo, así que sus escrituras no se
    // revalidan con RRHH (se confía en la firma del token, 8 horas); validar cuando RRHH lo soporte.
    if (user?.rol === ROLES.ADMINISTRADOR) return true;
    if (!user || !rolesRequeridos.includes(user.rol)) {
      throw new ForbiddenException(
        `Se requiere uno de los siguientes roles: ${rolesRequeridos.join(', ')}`,
      );
    }

    // Las escrituras se confirman con RRHH; las lecturas se resuelven solo con el token.
    if (request.method !== 'GET') {
      await this.rrhh.verificarElegibilidad(user.id_empleado, user.rol);
    }
    return true;
  }
}
