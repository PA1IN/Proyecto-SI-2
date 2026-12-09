import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RolModulo } from './roles.constants.js';

const MOTIVOS: Record<string, string> = {
  EMPLOYEE_NOT_FOUND: 'el empleado no existe',
  EMPLOYEE_INACTIVE: 'el empleado está inactivo',
  NO_USER_ACCOUNT: 'el empleado no tiene cuenta del ERP',
  USER_INACTIVE: 'la cuenta está inactiva o bloqueada',
  ROLE_NOT_ASSIGNED: 'no tiene el rol asignado',
};

// Consulta a RRHH si el empleado del token sigue activo y con el rol, antes de cada escritura.
// Cubre lo que la firma del JWT no ve: cuentas bloqueadas o roles quitados durante las 8 horas del token.
// API de RRHH: docs/APIS_MODULOS.md de su repo (GET /hr/modules/inventario/employees/:id/eligibility).
@Injectable()
export class RrhhService {
  private readonly logger = new Logger(RrhhService.name);
  private readonly url: string;
  private readonly clave: string;

  constructor(config: ConfigService) {
    this.url = config.get<string>('RRHH_API_URL', '').replace(/\/+$/, '');
    this.clave = config.get<string>('RRHH_MODULE_API_KEY', '');
  }

  async verificarElegibilidad(
    idEmpleado: number,
    rol: RolModulo,
  ): Promise<void> {
    // shortcut: sin RRHH_API_URL no se valida (tests y desarrollo sin RRHH); en la demo debe estar configurada.
    if (!this.url) return;

    let respuesta: { allowed?: unknown; reason?: unknown } | null;
    try {
      const res = await fetch(
        `${this.url}/hr/modules/inventario/employees/${idEmpleado}/eligibility?requiredRole=${encodeURIComponent(rol)}`,
        {
          headers: {
            'X-Caller-Module': 'inventario',
            'X-Module-API-Key': this.clave,
          },
          signal: AbortSignal.timeout(3000),
        },
      );
      if (!res.ok) throw new Error(`RRHH respondió ${res.status}`);
      respuesta = (await res.json()) as typeof respuesta;
    } catch (error) {
      this.logger.warn(
        `No se pudo validar al empleado ${idEmpleado} con RRHH: ${(error as Error).message}`,
      );
      // Se rechaza la escritura: sin RRHH no se puede confirmar que el empleado siga habilitado.
      throw new ServiceUnavailableException(
        'No se pudo validar el empleado con RRHH. Intenta de nuevo en unos minutos.',
      );
    }

    if (respuesta?.allowed !== true) {
      const motivo =
        MOTIVOS[String(respuesta?.reason)] ??
        String(respuesta?.reason ?? 'sin motivo');
      throw new ForbiddenException(
        `RRHH no habilita al empleado ${idEmpleado} como ${rol}: ${motivo}`,
      );
    }
  }
}
