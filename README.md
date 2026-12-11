# Módulo de Inventario "Lesgo" (Grupo 2)

Módulo de Inventario del mini-ERP de **Sistemas de Información II** (UCN Coquimbo). El negocio es **Lesgo**, un e-commerce de sets de LEGO.

El módulo es dueño del **maestro de productos** (`id_producto`) y del **stock por bodega**. Registra los movimientos de stock para no vender sin stock ni comprar lo que ya existe, y deja trazabilidad de las operaciones.

> **Estado:** los Sprints 3 y 4 se presentan juntos en la entrega final. El módulo tiene login con RRHH, roles, integraciones con e-Commerce, Logística, Compras y Postventa (probadas en local contra Neon el 09-12-2026), historial de movimientos y vistas de KPIs para Power BI.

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

Para la demo integrada con RRHH, Logística y e-Commerce en localhost, ver [GUIA_DEMO_LOCAL.md](GUIA_DEMO_LOCAL.md).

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
- Los demás endpoints piden el JWT de RRHH, validado con `JWT_SECRET`. El front inicia sesión contra RRHH (`POST /rrhh/auth/login`, que el proxy de Vite o nginx envía a su backend en `:3002` o a `RRHH_UPSTREAM`) con el correo y la contraseña de `rrhh.usuario`; para eso `JWT_SECRET` debe ser el mismo de RRHH. Si RRHH no está disponible, `POST /api/v1/auth/dev-token` (desde Swagger) emite tokens de prueba: requiere `AUTH_DEV_TOKENS=true` y un `JWT_SECRET` local de 16 caracteres o más. Nunca activar `AUTH_DEV_TOKENS` con el secreto real de RRHH.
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
- Siempre usa el backend real (ya no hay datos simulados). Pide iniciar sesión con el correo y la contraseña de RRHH.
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
- **Login:** nginx envía `/rrhh/` a `RRHH_UPSTREAM` (por defecto `http://host.docker.internal:3002`).
- Para detener los contenedores: `docker compose --profile app down`.

### 5. Demo conjunta

Cuando se levantan todos los módulos del ERP en un mismo equipo, cada grupo corre su propio compose en redes separadas:

| Módulo | API | Frontend |
| --- | --- | --- |
| RRHH (Docker) | 3002 | 8081 |
| Logística | 3001 | 5173 |
| **Inventario** | **3000** | **5175** |

- **Puerto 5175:** evita chocar con el 5173 de Logística y coincide con el destino configurado en el portal de RRHH (`http://localhost:5175`).
- **Llamadas entre módulos:** desde otros contenedores Docker se llama a nuestra API en `http://host.docker.internal:3000/api/v1` (en Linux agregar `extra_hosts: ['host.docker.internal:host-gateway']`); desde fuera de Docker, a `http://localhost:3000/api/v1`, enviando la API key correspondiente en `Authorization: Bearer <clave>`.
- **Secreto JWT compartido:** RRHH e Inventario deben usar el mismo `JWT_SECRET` acordado, con `AUTH_DEV_TOKENS=false` en `Backend/.env`.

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

Probadas el 09-12-2026 con los módulos en Docker contra Neon:

| Módulo | Qué se integra | Resultado |
| --- | --- | --- |
| RRHH | Login del front y roles del módulo en el JWT | Funciona con Jefe y Operador |
| e-Commerce | Reserva al crear el pedido y liberación | Reservas y liberación registradas en Neon |
| Logística | Recepción de OC y despacho | Recepción registrada; el despacho falla por los empleados de prueba de Logística |
| Compras | Validación de la OC en la recepción | 404 y 409 correctos |
| Postventa | Consulta y recepción de devoluciones | Devoluciones aptas registradas en Neon |

## Pendiente

- **Otros grupos:** que Logística corrija sus FKs a empleados de prueba (despacho y acta de recepción), que e-Commerce reserve después del pago, que RRHH entregue el secreto real del JWT y que Postventa confirme qué estado del reclamo habilita la recepción.
- **Entrega final:** dashboard en Power BI sobre las vistas de KPIs (`ddl/11_vistas_kpi.sql`), transacción end-to-end en Neon, pruebas de integración documentadas e informe final.