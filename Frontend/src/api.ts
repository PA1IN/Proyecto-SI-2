import type {
  Bodega,
  ConsultaDevolucion,
  Movimiento,
  PayloadBodega,
  PayloadProducto,
  Producto,
  ProductoConStock,
  ResultadoDevolucion,
  Sesion,
  StockBodega,
  StockResumen,
  Tema,
} from './tipos';


const API = '/api/v1';


export const URL_PORTAL_RRHH =
  import.meta.env.VITE_RRHH_PORTAL_URL ?? 'http://localhost:8081';

const CLAVE_TOKEN = 'inventario_token';
export const leerToken = () => localStorage.getItem(CLAVE_TOKEN);
export const guardarToken = (token: string) => localStorage.setItem(CLAVE_TOKEN, token);
export const limpiarToken = () => localStorage.removeItem(CLAVE_TOKEN);

export function capturarTokenDeUrl(): string | null {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  const token = new URLSearchParams(hash).get('token');
  if (!token) return null;
  guardarToken(token);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return token;
}

export const cerrarSesion = () => {
  limpiarToken();
  window.location.href = URL_PORTAL_RRHH;
};

// fetch con el JWT. Si vence durante el uso, limpia el token y recarga para mostrar el enlace a RRHH.
async function llamar(ruta: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = leerToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${API}${ruta}`, { ...init, headers });
  if (res.status === 401 && token) {
    limpiarToken();
    if (ruta !== '/auth/me') window.location.reload();
  }
  return res;
}

async function leerError(res: Response): Promise<Error> {
  const body = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
  const msg = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
  return new Error(msg ?? `Error ${res.status}`);
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const res = await llamar(ruta, init);
  if (!res.ok) throw await leerError(res);
  return (await res.json()) as T;
}

function enviarJson(method: 'POST' | 'PATCH', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

// Empleado y rol del token, ya validados por el backend.
export function fetchSesion(): Promise<Sesion> {
  return pedir<Sesion>('/auth/me');
}

export function fetchProductos(): Promise<Producto[]> {
  return pedir<Producto[]>('/productos');
}

export function fetchStockResumen(): Promise<StockResumen[]> {
  return pedir<StockResumen[]>('/stock');
}

export function fetchTemas(): Promise<Tema[]> {
  return pedir<Tema[]>('/productos/temas');
}

export function fetchBodegas(): Promise<Bodega[]> {
  return pedir<Bodega[]>('/bodegas');
}

export function fetchProducto(idProducto: number): Promise<ProductoConStock> {
  return pedir<ProductoConStock>(`/productos/${idProducto}`);
}

export async function fetchStockProducto(idProducto: number): Promise<StockBodega[]> {
  const res = await llamar(`/stock/${idProducto}`);
  // El backend responde 404 cuando el producto existe pero no tiene filas de stock.
  if (res.status === 404) return [];
  if (!res.ok) throw await leerError(res);
  return (await res.json()) as StockBodega[];
}

export function fetchMovimientos(): Promise<Movimiento[]> {
  return pedir<Movimiento[]>('/movimientos');
}

export function fetchMovimiento(idMovimiento: number): Promise<Movimiento> {
  return pedir<Movimiento>(`/movimientos/${idMovimiento}`);
}

// El backend todavía no entrega producto + stock en una sola respuesta.
// Se cruzan aquí para no repetir la lógica en cada página.
export async function fetchCatalogoConStock(): Promise<ProductoConStock[]> {
  const [productos, stock] = await Promise.all([fetchProductos(), fetchStockResumen()]);
  const porProducto = new Map(stock.map((s) => [s.id_producto, s]));

  return productos.map((p) => {
    const s = porProducto.get(p.id_producto);
    return {
      ...p,
      cantidad_disponible: s?.cantidad_disponible ?? 0,
      cantidad_reservada: s?.cantidad_reservada ?? 0,
      cantidad_minima: s?.cantidad_minima ?? 0,
      bodegas_bajo_minimo: s?.bodegas_bajo_minimo ?? 0,
    };
  });
}

export function crearProducto(payload: PayloadProducto): Promise<Producto> {
  return pedir<Producto>('/productos', enviarJson('POST', payload));
}

export function actualizarProducto(idProducto: number, payload: Partial<PayloadProducto>): Promise<Producto> {
  return pedir<Producto>(`/productos/${idProducto}`, enviarJson('PATCH', payload));
}

export function crearBodega(payload: PayloadBodega): Promise<Bodega> {
  return pedir<Bodega>('/bodegas', enviarJson('POST', payload));
}

export function actualizarBodega(idBodega: number, payload: Partial<PayloadBodega>): Promise<Bodega> {
  return pedir<Bodega>(`/bodegas/${idBodega}`, enviarJson('PATCH', payload));
}

// Sin id_empleado: el backend lo toma del token.
interface PayloadMovimiento {
  id_producto: number;
  id_bodega: number;
  cantidad: number;
}

export function registrarIngreso(payload: PayloadMovimiento): Promise<Movimiento> {
  return pedir<Movimiento>('/movimientos/ingreso', enviarJson('POST', payload));
}

export function registrarAjuste(payload: PayloadMovimiento): Promise<Movimiento> {
  return pedir<Movimiento>('/movimientos/ajuste', enviarJson('POST', payload));
}

// Devoluciones de Postventa: se leen de su schema y se reciben en una bodega (el empleado sale del token).
export function fetchDevolucion(idDevolucion: number): Promise<ConsultaDevolucion> {
  return pedir<ConsultaDevolucion>(`/devoluciones/${idDevolucion}`);
}

export function registrarDevolucion(payload: {
  id_devolucion: number;
  id_bodega: number;
  apto: boolean;
}): Promise<ResultadoDevolucion> {
  return pedir<ResultadoDevolucion>('/movimientos/devolucion', enviarJson('POST', payload));
}
