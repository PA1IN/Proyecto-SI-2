# Módulo de Inventario "Lesgo" (Grupo 2)

Módulo de Inventario del mini-ERP de **Sistemas de Información II** (UCN Coquimbo). El negocio es **Lesgo**, un e-commerce de sets de LEGO.

El módulo es dueño del **maestro de productos** (`id_producto`) y del **stock por bodega**. Registra los movimientos de stock para no vender sin stock ni comprar lo que ya existe, y deja trazabilidad de las operaciones.

> **Estado:** entrega final (Sprints 3 y 4) presentada. El módulo tiene inicio de sesión con RRHH, roles, integraciones con e-Commerce, Logística, Compras y Postventa, historial de movimientos y un dashboard de KPIs en Power BI. El 11-12-2026 se probó el flujo completo venta → reserva → despacho → egreso con los 8 módulos del ERP en Docker contra Neon.

## Repositorios del ERP

| Módulo | Repositorio |
| --- | --- |
| **Inventario (este módulo)** | [PA1IN/Proyecto-SI-2](https://github.com/PA1IN/Proyecto-SI-2) (original) · [dazztyn/Inventario-SI2](https://github.com/dazztyn/Inventario-SI2) (fork) |
| RRHH (portal de inicio de sesión) | [Pabluntt/Lesgo-RRHH](https://github.com/Pabluntt/Lesgo-RRHH) |
| e-Commerce / Ventas | [benjatorress/LesGo-ECommerce](https://github.com/benjatorress/LesGo-ECommerce) |
| Logística | [ElMatsiii/ERP-Logistica](https://github.com/ElMatsiii/ERP-Logistica) |
| Postventa | [JOT4JOT4/postventa](https://github.com/JOT4JOT4/postventa) |
| CRM | [BrunoPrun0/compras_SI2](https://github.com/BrunoPrun0/compras_SI2) |
| Compras | [Glaz-08/CRM-SisT2](https://github.com/Glaz-08/CRM-SisT2) |
| Finanzas | [IgnacioCruzR/Modulo-finanzas](https://github.com/IgnacioCruzR/Modulo-finanzas) |

## Stack

| Parte | Tecnología | Carpeta |
| --- | --- | --- |
| Backend | NestJS 12 (ESM), TypeScript 6, TypeORM + `pg`, Swagger | [`Backend/`](Backend/) |
| Frontend | React 19 + Vite + React Router (servido con nginx en Docker) | [`Frontend/`](Frontend/) |
| Base de datos | PostgreSQL 17: Neon (compartida entre grupos) o Docker local | [`Backend/db/`](Backend/db/) |
| Calidad | vitest + supertest, oxlint, prettier | |

## Estructura

```text
Backend/
├─ db/
│  ├─ ddl/        tablas, triggers, cambios del Sprint 3 (03 a 10) y vistas de KPIs (11) (schema inventario)
│  ├─ dml/        temas, bodegas, 120 productos, stock inicial, imágenes, medidas e historial de movimientos (07)
│  ├─ local/      crea el schema, tablas de prueba y carga automática de scripts en el Postgres de Docker
│  └─ test/       validar_ddl.sql (prueba restricciones y triggers, termina en ROLLBACK)
├─ src/
│  ├─ auth/         JWT de RRHH, roles y API key de los módulos que nos llaman
│  ├─ catalogo/     productos y temas
│  ├─ stock/        bodegas y stock por bodega
│  ├─ movimientos/  ingresos, ajustes, historial, reservas, despachos, recepciones y devoluciones
│  ├─ health/       estado del servicio
│  ├─ common/       filtro global de errores
│  ├─ config/       validación de variables de entorno
│  └─ database/     conexión TypeORM (synchronize: false)
├─ test/          pruebas e2e
├─ Dockerfile     imagen de la API (sección 2b)
└─ docker-compose.yml
Frontend/
├─ nginx/         plantilla de configuración nginx (proxy `/api/` hacia la API)
├─ src/           páginas: Panel, Catálogo, FichaProducto, Movimientos, Bodegas y Postventa/Devoluciones
└─ Dockerfile     imagen del frontend (`nginx:1.27-alpine`, puerto 5175)
```

## Requisitos

- Node.js 20 o superior.
- Docker Desktop, para la base de datos local o para levantar el módulo completo con Docker.

## Cómo levantarlo

Para levantar los 8 módulos del ERP juntos, ver [5. ERP completo con el compose central](#5-erp-completo-con-el-compose-central).

### 1. Base de datos local (Docker)

Desde `Backend/`:

```bash
docker compose up -d
```

Al crear el volumen por primera vez, Docker crea la base `si2_local`, el schema `inventario`, las tablas locales de prueba (`postventa` y `compras`) y **ejecuta automáticamente todos los scripts** de `ddl/` (01 a 11) y `dml/` (01 a 07) mediante `db/local/10_cargar_scripts.sh`.

- Para reiniciar y recargar desde cero en local: `docker compose down -v && docker compose up -d` (borra únicamente el volumen de Docker local).
- Si ya tenías un volumen creado antes de este cambio o necesitas ejecutar los scripts manualmente en orden:

```bash
docker exec inventario-postgres psql -U inventario -d si2_local -v ON_ERROR_STOP=1 -f /db/local/00_schema.sql -f /db/local/01_postventa_prueba.sql -f /db/local/02_compras_prueba.sql -f /db/ddl/01_tablas.sql -f /db/ddl/02_triggers.sql -f /db/ddl/03_imagen_producto.sql -f /db/ddl/04_empleado_nullable.sql -f /db/ddl/05_reserva_unica.sql -f /db/ddl/06_medidas_producto.sql -f /db/ddl/07_despacho_varchar.sql -f /db/ddl/08_fk_empleado.sql -f /db/ddl/09_devolucion.sql -f /db/ddl/10_fk_compras.sql -f /db/ddl/11_vistas_kpi.sql -f /db/dml/01_temas.sql -f /db/dml/02_bodegas.sql -f /db/dml/03_productos.sql -f /db/dml/04_stock_inicial.sql -f /db/dml/05_imagenes_productos.sql -f /db/dml/06_medidas_productos.sql -f /db/dml/07_historial_movimientos.sql
```

Opcional: `-f /db/test/validar_ddl.sql` revisa las restricciones y los triggers sin dejar datos. En Neon los scripts se siguen ejecutando a mano con `pg_dump` previo.

### 2. Backend

Desde `Backend/`:

```bash
npm install
cp .env.example .env
npm run start:dev
```

- El `.env.example` ya apunta al Postgres de Docker. Para usar Neon, cambiar las variables `POSTGRES_*` según los comentarios del archivo.
- **El `.env` nunca se sube al repo**, porque contiene las credenciales de Neon y las API keys.
- Los endpoints de integración (reserva, liberación, reservas, despacho y recepción) piden una API key por módulo, configurada en `INTEGRACION_API_KEYS=modulo:clave,modulo:clave`. Una clave se genera con `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`.
- Los demás endpoints piden el JWT de RRHH, validado con `JWT_SECRET`, que debe ser el mismo de RRHH. El inicio de sesión se hace en el portal de RRHH: al entrar a Inventario, el portal redirige al front con el token en `#token=`, y el front lo guarda y lo envía en cada llamada. Si RRHH no está disponible, `POST /api/v1/auth/dev-token` (desde Swagger) emite tokens de prueba: requiere `AUTH_DEV_TOKENS=true` y un `JWT_SECRET` local de 16 caracteres o más. Nunca activar `AUTH_DEV_TOKENS` con el secreto real de RRHH.
- En cada escritura (POST, PATCH y DELETE con JWT) se confirma con RRHH que el empleado del token sigue activo y con el rol (`RRHH_API_URL` y `RRHH_MODULE_API_KEY`). Responde 403 si RRHH no lo habilita y 503 si RRHH no responde. Sin `RRHH_API_URL` no se valida.
- La API queda en `http://localhost:3000/api/v1`.
- Swagger queda en `http://localhost:3000/api/docs`, para probar los endpoints sin el front.

### 2b. Backend con Docker (alternativa)

La imagen trae solo la API. La BD sigue en Neon (o en el Postgres local). El `.env` nunca entra a la imagen: se monta al correr el contenedor, y la app lo lee igual que con `npm run start`. Desde `Backend/` (en PowerShell):

```bash
docker build -t inventario-api .
docker run -d --name inventario-api -p 3000:3000 -v "${PWD}/.env:/app/.env:ro" inventario-api
```

- No usar `--env-file .env`: Docker no quita las comillas, y la contraseña de Neon las necesita porque contiene `#` (sin comillas, el resto se lee como comentario).
- En un servicio de despliegue, las variables se configuran en su panel y el `.env` no hace falta.
- Para usar el Postgres local de `docker-compose.yml` desde el contenedor, `POSTGRES_HOST` debe ser `host.docker.internal` (dentro del contenedor, `localhost` es el propio contenedor).
- El contenedor revisa `GET /api/v1/health` cada 30 segundos; `docker ps` muestra `healthy` cuando responde.

### 3. Frontend

Desde `Frontend/`:

```bash
npm install
npm run dev
```

- Se abre en `http://localhost:5173`. Vite redirige `/api` al backend en el puerto 3000, así que el backend debe estar corriendo.
- Siempre usa el backend real (ya no hay datos simulados). No tiene pantalla de inicio de sesión propia: sin token, redirige al portal de RRHH (`VITE_RRHH_PORTAL_URL`, por defecto `http://localhost:8081`).
- Páginas: panel de stock y alertas, catálogo con imágenes, ficha de producto, movimientos (historial, ingreso y ajuste), bodegas y recibir devoluciones de Postventa (Jefe y Operador). El rol sale del token (`GET /auth/me`) y solo oculta botones; los permisos los aplica el backend.

### 4. Todo con Docker

Desde `Backend/`, el `docker-compose.yml` incluye los servicios `api` y `web` bajo el perfil `app`:

| Caso | Comando | `Backend/.env` |
| --- | --- | --- |
| Solo BD local (como hoy) | `docker compose up -d` | `POSTGRES_HOST=localhost` |
| Todo local (Postgres + API + Frontend) | `docker compose --profile app up -d --build` | `POSTGRES_HOST=postgres` (el nombre del servicio) |
| API y Frontend contra Neon | `docker compose --profile app up -d --build api web` | Variables de Neon y `POSTGRES_SSL=true` |

- **Frontend:** queda disponible en `http://localhost:5175` (nginx sirve el build estático y redirige `/api/` hacia la API; no requiere CORS).
- **API y Swagger:** siguen en `http://localhost:3000/api/v1` y `http://localhost:3000/api/docs`.
- **Inicio de sesión:** por el portal de RRHH, igual que en desarrollo. El proxy `/rrhh/` (`RRHH_UPSTREAM`) quedó del inicio de sesión antiguo y ya no se usa.
- Para detener los contenedores: `docker compose --profile app down`.

### 5. ERP completo con el compose central

Los 8 módulos se levantan juntos con el `compose.yaml` central del ERP (`name: erp-central`), que no está en este repo: lo comparten los grupos. Se clonan los repos de la sección [Repositorios del ERP](#repositorios-del-erp) en una misma carpeta, junto al `compose.yaml`, con estos nombres de carpeta: `Proyecto-SI-2`, `Lesgo-RRHH`, `LesGo-ECommerce`, `ERP-Logistica`, `postventa`, `CRM-SisT2`, `compras_SI2` y `Modulo-finanzas`.

```powershell
cd ERP
docker compose up -d --build   # la primera vez; después basta con: docker compose up -d
docker compose ps              # todos Up o healthy, ninguno Restarting
docker compose stop            # para apagar sin borrar los contenedores
```

| Módulo | Frontend | API |
| --- | --- | --- |
| RRHH (portal de entrada) | http://localhost:8081 | 3008 |
| CRM | http://localhost:5173 | 3000 |
| e-Commerce | http://localhost:8082 | 5000 |
| Finanzas | http://localhost:8083 | 3002 |
| Logística | http://localhost:8084 | 3004 |
| **Inventario** | **http://localhost:8085** | **3006** (Swagger en `/api/docs`) |
| Compras | http://localhost:8086 | 3007 |
| Postventa | http://localhost:5181 | 3005 |

Dentro de la red de Docker, los módulos llaman a nuestra API en `http://inventario-api:3000/api/v1`, con su API key en `Authorization: Bearer <clave>`.

**Configuración necesaria** (los `.env` no están en git y se entregan por un canal privado):

| Archivo | Qué debe tener |
| --- | --- |
| `ERP/.env` | `COMPOSE_BAKE=false` (varios servicios usan un Dockerfile de otra carpeta y el build con Bake falla) y el `JWT_SECRET` común. El compose usa este archivo solo para reemplazar `${...}`; no llega a los contenedores |
| `Proyecto-SI-2/Backend/.env` | Conexión a Neon, `INTEGRACION_API_KEYS` (claves de e-Commerce y Logística) y `RRHH_MODULE_API_KEY` |
| `LesGo-ECommerce/backend/.env` | `INVENTORY_API_TOKEN` (la clave `ecommerce:` de nuestro `INTEGRACION_API_KEYS`; sin ella el backend no arranca), `LOGISTICA_INTEGRATION_API_KEY` y las claves de Stripe |
| `ERP-Logistica/.env` (raíz del repo) | `INVENTARIO_API_URL`, `INVENTARIO_API_KEY` (la clave `logistica:`), `VENTAS_API_URL`, `VENTAS_API_KEY` (igual a `LOGISTICA_INTEGRATION_API_KEY` de e-Commerce) y `VENTAS_SYNC_INTERVALO_MS=30000` |
| `CRM-SisT2/backend/.env` | Copia de su `.env.example` con los datos de Neon. Sin `DB_HOST`, el CRM no queda `healthy` y e-Commerce no arranca |
| `postventa/backend/.env` | Variables `DATABASE_*` de Neon |

**Problemas conocidos:**

- **Logística:** `logistica-web` comparte la red de `logistica-server`; si se recrea uno, hay que recrear los dos en el mismo comando (`docker compose up -d --force-recreate logistica-server logistica-web`), o el 8084 queda vacío. `logistica-web` necesita `VITE_RRHH_PORTAL_URL: http://localhost:8081` en el compose.
- **CRM:** `crm-api` necesita `JWT_SECRET` (el mismo de RRHH) para iniciar sesión de clientes en e-Commerce. Si falta, el log muestra `secretOrPrivateKey must have a value`.
- **Comunas:** Logística descarta, sin dejar registro, los pedidos cuya comuna no está en `logistica.log_comuna`. Para la demo usar La Serena o Coquimbo.
- **Rendimiento:** desactivar Kubernetes en Docker Desktop y dejarle 6 GB de RAM o más.

**Flujo de demo (venta → reserva → despacho → egreso):**

1. **e-Commerce:** comprar un producto con precio en `ecommerce_ventas.ecom_catalogo`, pagando por transferencia y con una comuna que cubra Logística. El pedido queda `Pagada` y se crea una `RESERVA` `PENDIENTE`.
2. **Logística:** tras la sincronización automática (30 s), "Actualizar Datos", picking hasta `CERRADO` y emitir la guía.
3. **Inventario:** la reserva queda `COMPLETADO` y aparece un `EGRESO` con el `id_despacho` de la guía.

## Endpoints

Todos van con el prefijo `/api/v1`. Los dos tipos de credencial van en `Authorization: Bearer <...>`:

- **JWT de RRHH**, para los empleados. El backend toma `employeeId` y `role` del token, y el empleado nunca viene en el body. Acepta los roles del módulo (`JEFE_BODEGA`, `OPERADOR_BODEGA` y `CONSULTA_BODEGA`) y el rol global `Administrador` de RRHH, que tiene acceso total (los mismos permisos que el Jefe). Si el token trae varios roles, gana `Administrador`. El token debe traer `exp`.
- **API key del módulo**, para e-Commerce y Logística (*API key* en la columna Acceso).

En la columna Acceso: **Todos** son los tres roles, **Jefe y Op.** son `JEFE_BODEGA` y `OPERADOR_BODEGA`, y **Jefe** es solo `JEFE_BODEGA`.

| Método | Ruta | Acceso | Qué hace |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Estado del servicio |
| `POST` | `/auth/dev-token` | Público | Token de prueba (respaldo si RRHH no está disponible). Solo con `AUTH_DEV_TOKENS=true` (si no, 403) |
| `GET` | `/auth/me` | Todos | El empleado y el rol del token |
| `GET` | `/productos` | Todos | Lista los productos activos, con su tema |
| `GET` | `/productos/temas` | Todos | Lista los temas |
| `GET` | `/productos/catalogo` | Público | Productos activos con su tema y stock disponible total (para e-Commerce) |
| `GET` | `/productos/:id` | Público | Un producto con su tema y stock disponible total, aunque esté inactivo |
| `POST` | `/productos` | Jefe | Crea un producto |
| `PATCH` | `/productos/:id` | Jefe | Edita un producto |
| `DELETE` | `/productos/:id` | Jefe | Da de baja un producto (`activo = false`) |
| `GET` | `/bodegas` | Público | Lista las bodegas (Logística la usa para elegir la bodega de cada recepción) |
| `POST` | `/bodegas` | Jefe | Crea una bodega |
| `PATCH` | `/bodegas/:id` | Jefe | Edita una bodega |
| `GET` | `/stock` | Todos | Resumen por producto: disponible, reservado y mínimo (sumados entre bodegas), y cuántas bodegas están bajo su mínimo |
| `GET` | `/stock/:idProducto` | Todos | Stock de un producto en cada bodega |
| `GET` | `/movimientos` | Jefe y Op. | Historial: los 100 movimientos más recientes, con su detalle |
| `GET` | `/movimientos/:id` | Jefe y Op. | Un movimiento con su detalle |
| `POST` | `/movimientos/ingreso` | Jefe y Op. | Registra un ingreso de stock |
| `POST` | `/movimientos/ajuste` | Jefe | Registra un ajuste de stock (positivo o negativo; 409 si no alcanza) |
| `GET` | `/devoluciones/:id` | Jefe y Op. | Consulta previa de una devolución registrada en Postventa |
| `POST` | `/movimientos/devolucion` | Jefe y Op. | Registra la recepción de una devolución (apto reingresa a disponible; no apto suma un `AJUSTE` negativo) |
| `POST` | `/movimientos/reserva` | API key | Reserva el stock de un pedido de e-Commerce. Todo o nada (409 si una línea no alcanza) e idempotente por `id_pedido`; un pedido cancelado da 409 |
| `POST` | `/movimientos/liberacion` | API key | Libera la reserva de un pedido cancelado: devuelve el stock a las mismas bodegas y anula la reserva. Idempotente; 409 si ya se despachó |
| `GET` | `/reservas?id_pedido=` | API key | La reserva de un pedido: estado y, por línea, producto, bodega, ubicación y cantidad. Para el picking de Logística; 404 si el pedido no tiene reserva |
| `POST` | `/movimientos/despacho` | API key | Logística confirma una guía: `EGRESO` de lo recolectado y `LIBERACION` de lo que faltó, y la reserva queda `COMPLETADO`. `lineas` trae todos los productos de la reserva (0 si no se recolectó). Idempotente por `id_despacho` |
| `POST` | `/movimientos/recepcion` | API key | Logística recibe una OC: valida la OC en `compras` (existencia, proveedor, estado `EMITIDA`/`CON_PROBLEMAS` y productos) y registra `INGRESO` de lo neto en cada bodega. Idempotente por `id_oc` + `nro_guia_proveedor`; la misma guía con otros datos da 409 |

En despacho y recepción, `id_empleado` va en el body (Logística no usa el JWT de RRHH) y debe existir en `rrhh.empleado`: si no, responde 400.

### Ejemplos de body

Crear producto:

```json
{ "id_tema": 1, "sku": "75192-1", "nombre_set": "Millennium Falcon", "cant_piezas": 7541 }
```

Registrar ingreso:

```json
{ "id_producto": 1, "id_bodega": 1, "cantidad": 10 }
```

El empleado sale del token: un `id_empleado` en el body da 400.

### Validaciones

Los errores responden con el código HTTP real y un formato común:

```json
{ "statusCode": 409, "error": "CONFLICT", "message": "...", "path": "/api/v1/productos", "timestamp": "..." }
```

| Caso | Código |
| --- | --- |
| Campos faltantes, de tipo incorrecto o no permitidos; cantidad 0 o negativa; empleado que no existe en RRHH | 400 |
| Falta el token o la API key, o no es válido (firma, vencimiento, sin `exp` o `employeeId`, rol que no es del módulo) | 401 |
| El rol del token no tiene permiso para el endpoint | 403 |
| Tema, producto, bodega, reserva, devolución u OC inexistente (o producto inactivo) | 404 |
| SKU repetido; stock insuficiente; reserva ya despachada o anulada; devolución ya recibida; guía ya usada con otros datos; proveedor, estado o producto inválido para la OC | 409 |

## Modelo de datos

Todas las tablas van en el schema `inventario`:

| Tabla | Contenido |
| --- | --- |
| `inv_temas` | Temas de LEGO (Star Wars, City, …) |
| `inv_producto` | Maestro de productos. `sku` es el número de set y es único. `url_imagen` guarda solo la URL de la imagen. `peso_unitario_kg`, `largo_cm`, `alto_cm` y `ancho_cm` son de la caja, para Logística; si no se envían al crear, se estiman por cantidad de piezas |
| `inv_bodegas` | Bodegas físicas |
| `inv_stock_bodega` | Stock por producto y bodega: disponible, reservado y mínimo |
| `inv_movimiento` | Cabecera de cada movimiento: tipo, estado, empleado y referencias a otros módulos |
| `inv_detalles_movimiento` | Líneas del movimiento: producto, bodega y cantidad |
| `inv_despachos_operario` | Despachos confirmados por Logística: guía (`id_despacho`) y observaciones del picking |
| `inv_recepciones_compra` | Recepciones de órdenes de compra confirmadas por Logística: OC, proveedor y guía del proveedor |

**Reglas que aplica la BD:**
- **Los movimientos son inmutables.** Un trigger impide modificarlos o borrarlos; solo se puede cambiar el estado de uno `PENDIENTE`. Los errores se corrigen con un nuevo movimiento.
- **Los productos no se borran:** se dan de baja con `activo = false`.

## Pruebas

Desde `Backend/`:

```bash
npm run lint
npm test
npm run test:e2e
npm run build
```

## Integraciones

Probadas con los módulos en Docker contra Neon: Postventa el 09-12-2026 y las demás el 11-12-2026, con los 8 módulos en el compose central.

| Módulo | Qué se integra | Cómo | Resultado |
| --- | --- | --- | --- |
| RRHH | Inicio de sesión, roles del módulo y rol `Administrador` | JWT firmado por RRHH; antes de cada escritura se consulta la elegibilidad del empleado en su API | Funciona con Jefe, Operador y Administrador |
| e-Commerce | Catálogo con stock, reserva tras el pago y liberación | e-Commerce llama a nuestra API con su API key (tarjeta: al llegar el webhook de Stripe; transferencia: al crear el pedido) | Reservas registradas en Neon (por ejemplo, pedidos 52 y 54) |
| Logística | Despacho (picking y guía) | Logística llama a `GET /reservas` y `POST /movimientos/despacho` con su API key | Pedido 256 → guía GD-53763 → `EGRESO` 192 y reserva `COMPLETADO` |
| Compras (vía Logística) | Recepción de una OC | Logística llama a `POST /movimientos/recepcion`; validamos la OC en `compras.compras_oc` | OC 6 → `INGRESO` 178 (6 + 6 unidades, guía `GP-TEST-01`) |
| Postventa | Consulta y recepción de devoluciones | El operador de bodega registra la recepción; leemos la devolución en `postventa.devolucion` | Devoluciones aptas registradas en Neon |

Integridad en la BD: FKs entre schemas hacia `rrhh.empleado` (`ddl/08`) y hacia `compras.compras_oc` y `compras.compras_proveedor` (`ddl/10`).

## Dashboard de KPIs (Power BI)

El dashboard lee las vistas de `db/ddl/11_vistas_kpi.sql` (en unidades, porque el precio es de e-Commerce):

| Página | KPIs |
| --- | --- |
| **Vista táctica** | Alertas bajo mínimo, quiebres de stock, déficit de unidades por bodega, reservas pendientes y su antigüedad, tiempo promedio entre reserva y despacho |
| **Vista estratégica** | Índice de rotación mensual, demanda por tema, tasa de devoluciones y % no aptas, tasa de diferencias de inventario, movimientos por mes |

El historial de meses anteriores viene de `db/dml/07_historial_movimientos.sql` (pedidos desde 900001 y devoluciones desde 990001, para no mezclarse con los datos reales). La rotación es una aproximación: divide por el stock disponible actual, no por el inventario promedio del período.
