# Especificación: Reporte individual

## Estado

- [x] Requerimiento analizado
- [x] Modelo de datos identificado
- [x] Flujo funcional definido
- [x] Endpoint para obtener predios asociados a un cliente
- [x] Endpoint para generar el reporte Excel
- [x] Integración del consumo en el frontend
- [x] Pantalla `Reporte individual`
- [x] Validaciones y manejo de errores
- [x] Pruebas de backend
- [x] Pruebas de frontend

## 1. Objetivo

Implementar un reporte individual de pagos que permita consultar y descargar un archivo Excel para un cliente y un predio específicos, dentro de un rango de fechas.

El reporte será generado en el backend mediante `ExcelJS` y descargado desde el frontend como un archivo.

## 2. Alcance

El reporte incluirá una sola hoja de cálculo y mostrará información sencilla para facilitar la revisión contable.

Los filtros serán:

- Cliente
- Predio
- Fecha inicial
- Fecha final

El predio se mostrará en el frontend mediante la combinación de manzana y lote, pero el valor enviado al backend será `predio_id`.

## 3. Reglas funcionales

1. El usuario debe seleccionar un cliente.
2. Al seleccionar el cliente, el frontend debe cargar los predios asociados a ese cliente.
3. El usuario debe seleccionar un predio.
4. El usuario debe indicar una fecha inicial y una fecha final.
5. La fecha inicial no puede ser posterior a la fecha final.
6. El reporte debe estar limitado al proyecto activo del usuario autenticado.
7. El reporte debe mostrar siempre la información de la cuota inicial, aunque su fecha esté fuera del rango seleccionado.
8. Las cuotas normales deben filtrarse por `estado = true`.
9. Las cuotas normales deben filtrarse utilizando `fecha_pago`.
10. El rango de fechas será inclusivo: se considerarán pagos realizados desde la fecha inicial hasta la fecha final, incluyendo ambas fechas.
11. El reporte debe corresponder únicamente al cliente y predio seleccionados.
12. Si no existen cuotas pagadas dentro del rango, el endpoint debe responder de forma controlada y el frontend debe informar al usuario.

## 4. Modelo de datos involucrado

Las relaciones principales son:

```text
cliente
  └── cliente_predio
        └── predio
              ├── manzana
              ├── lote
              └── pago
                    ├── cliente_pago
                    └── cuota
```

### Cliente

Tabla/modelo: `cliente`

Campos relevantes:

- `id`
- `dni`
- `nombres`
- `apellidos`
- `celular`
- `proyecto_id`
- `estado`

### Predio

Tabla/modelo: `predio`

Campos relevantes:

- `id`
- `manzana_id`
- `lote_id`
- `proyecto_id`
- `estado`

Relaciones relevantes:

- `manzana.valor`
- `lote.valor`
- `cliente_predio`
- `pago`

### Pago

Tabla/modelo: `pago`

Campos relevantes:

- `id`
- `precio_total`
- `cuota_inicial`
- `fecha_cuota_inicial`
- `saldo`
- `saldo_actual`
- `predio_id`
- `proyecto_id`
- `cliente_pago`
- `cuota`

### Cuota

Tabla/modelo: `cuota`

Campos relevantes:

- `id`
- `id_pago`
- `numero_cuota`
- `monto`
- `fecha_pago`
- `fecha_vencimiento`
- `estado`
- `tipo`

La cuota inicial se identificará preferentemente mediante `tipo = "INICIAL"` cuando exista como registro de `cuota`. También se dispone de la información base de la cuota inicial en `pago.cuota_inicial` y `pago.fecha_cuota_inicial`.

## 5. Endpoint para obtener predios del cliente

### Método y ruta propuesta

```http
GET /api/cliente/:clienteId/predios
```

El endpoint debe:

- Requerir autenticación.
- Validar que el cliente pertenezca al proyecto activo.
- Devolver únicamente predios asociados al cliente.
- Incluir la información necesaria para mostrar manzana y lote.

### Respuesta esperada

```json
{
  "message": "exito",
  "data": [
    {
      "id": 15,
      "manzana": "A",
      "lote": "01",
      "label": "Manzana A - Lote 01"
    }
  ]
}
```

El campo `label` puede construirse en el backend o en el frontend. El valor utilizado para solicitar el reporte será `id`.

## 6. Endpoint para generar el reporte

### Método y ruta propuesta

```http
POST /api/reporte/individual
```

El endpoint debe:

- Requerir autenticación.
- Validar los parámetros recibidos.
- Verificar que el cliente y el predio pertenezcan al proyecto activo.
- Verificar que el predio esté asociado al cliente.
- Obtener el pago correspondiente al predio.
- Obtener la cuota inicial.
- Obtener únicamente las cuotas pagadas dentro del rango indicado.
- Generar el archivo con `ExcelJS`.
- Responder con el contenido binario del archivo.

### Request esperado

```json
{
  "cliente_id": 10,
  "predio_id": 15,
  "fecha_inicio": "2026-01-01",
  "fecha_fin": "2026-03-31"
}
```

### Validaciones

- `cliente_id` obligatorio y numérico.
- `predio_id` obligatorio y numérico.
- `fecha_inicio` obligatoria y válida.
- `fecha_fin` obligatoria y válida.
- `fecha_inicio <= fecha_fin`.
- Cliente existente dentro del proyecto activo.
- Predio existente dentro del proyecto activo.
- Relación válida entre cliente y predio.
- Pago existente para el predio.

## 7. Contenido del Excel

El archivo tendrá una sola hoja, por ejemplo:

```text
Reporte individual
```

### Resumen

El resumen mostrará:

- Cliente
- DNI
- Predio
- Manzana
- Lote
- Detalle de cuotas iniciales pagadas
- Total cuotas iniciales pagadas
- Rango consultado

### Detalle de pagos

El detalle mostrará únicamente cuotas pagadas dentro del rango de fechas:

| Columna | Fuente |
|---|---|
| N° cuota | `cuota.numero_cuota` |
| Tipo | `cuota.tipo` |
| Monto pagado | `cuota.monto` |
| Fecha de pago | `cuota.fecha_pago` |

Las cuotas iniciales pagadas se mostrarán en un detalle propio y se incluirá su total acumulado. No se utilizará `pago.cuota_inicial` para calcular pagos realizados. Las cuotas iniciales no se incluirán nuevamente en el detalle normal de cuotas.

Se podrá incluir al final del detalle un total de pagos de cuotas para facilitar la revisión contable.

## 8. Consumo desde el frontend

El frontend deberá implementar una función de request que envíe los filtros y solicite la respuesta como `blob`.

Ejemplo conceptual:

```js
const response = await axiosInstance.post(
  "/reporte/individual",
  {
    cliente_id,
    predio_id,
    fecha_inicio,
    fecha_fin,
  },
  {
    responseType: "blob",
  }
);
```

Después deberá:

1. Crear un `Blob` o `File` usando `response.data`.
2. Definir un nombre para el archivo.
3. Descargarlo utilizando `file-saver` o un enlace temporal.
4. Manejar respuestas de error del backend.

El frontend también deberá:

- Cargar clientes usando el endpoint existente `GET /api/cliente`.
- Permitir buscar clientes por DNI o nombre mediante `react-select`.
- Cargar predios al cambiar el cliente usando `GET /api/cliente/:clienteId/predios`.
- Limpiar el predio seleccionado cuando cambie el cliente.
- Validar que todos los filtros estén completos antes de solicitar el archivo.
- Mostrar un indicador de carga durante la generación y descarga.

## 9. Menú y pantalla

Se agregará una nueva opción de navegación:

```text
Reporte individual
```

Ruta propuesta:

```text
/dashboard/reporte-individual
```

La pantalla tendrá:

- Select de cliente.
- Select de predio.
- Input de fecha inicial.
- Input de fecha final.
- Botón para generar y descargar el reporte.

## 10. Consideraciones técnicas

- El backend debe usar el `proyectoId` proveniente de `req.user.proyectoId`; no debe confiar en un `proyecto_id` enviado por el frontend.
- La consulta debe evitar devolver información de otros proyectos.
- `ExcelJS` debe agregarse como dependencia del backend.
- La respuesta del endpoint debe utilizar un content type de Excel y un header de descarga.
- Se debe considerar la serialización correcta de valores `Decimal` de Prisma a números o texto antes de escribirlos en el Excel.
- Las fechas deben manejarse de forma consistente para evitar desplazamientos por zona horaria.

## 11. Checklist de implementación

La prueba manual de aceptación fue realizada correctamente en el flujo completo: selección de cliente, selección de predio, rango de fechas, generación y apertura del Excel. La validación documentada es manual; no se agregaron pruebas automatizadas.

### Backend

- [x] Instalar `exceljs`.
- [x] Crear servicio de reportes.
- [x] Crear controlador de reportes.
- [x] Crear rutas de reportes.
- [x] Crear endpoint de predios por cliente.
- [x] Implementar validaciones.
- [x] Implementar consulta de cliente, predio, pago y cuotas.
- [x] Implementar generación del Excel.
- [x] Configurar headers de descarga.
- [x] Manejar el caso sin resultados.

### Frontend

- [x] Crear request para predios por cliente.
- [x] Crear request para descargar el reporte como `blob`.
- [x] Crear página `Reporte individual`.
- [x] Agregar la ruta al menú.
- [x] Implementar selects e inputs de fecha.
- [x] Implementar descarga del archivo.
- [x] Implementar estados de carga y errores.

### Validación

- [x] Verificar que un cliente no pueda consultar un predio no asociado.
- [x] Verificar que se respete el proyecto activo.
- [x] Verificar que sólo se incluyan cuotas pagadas.
- [x] Verificar que el rango de fechas sea inclusivo.
- Verificar que todas las cuotas iniciales pagadas aparezcan en su detalle y total.
- [x] Verificar que el archivo descargado pueda abrirse correctamente en Excel.
