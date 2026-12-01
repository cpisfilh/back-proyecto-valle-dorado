# Especificación: Reporte de lotes con pagos

## Estado

- [x] Requerimiento inicial analizado
- [x] Modelo de datos identificado
- [x] Relaciones de clientes, predios, pagos y cuotas revisadas
- [x] Definir filtros del reporte
- [x] Definir tratamiento exacto de cuota inicial y total pagado
- [x] Endpoint para generar el reporte Excel
- [x] Integración del consumo en el frontend
- [x] Pantalla y menú del reporte
- [x] Validaciones y manejo de errores
- [ ] Pruebas de backend
- [ ] Pruebas de frontend

## 1. Objetivo

Implementar un segundo reporte en Excel que muestre una lista de lotes/predios y el resumen de pagos correspondiente a cada uno.

Cada fila del Excel representará un predio identificado por su manzana y lote, mostrando la información de los clientes asociados, sus DNI, la cuota inicial y el total pagado de las cuotas.

El reporte será generado en el backend mediante `ExcelJS` y descargado desde el frontend como un archivo.

## 2. Análisis del modelo de datos

El modelo actual relaciona la información de esta manera:

```text
lote
  └── predio
        ├── manzana
        ├── cliente_predio -> clientes asociados al predio
        └── pago
              ├── cliente_pago -> clientes asociados al plan de pago
              └── cuota -> cuotas del plan de pago
```

### Lote y predio

El modelo `lote` contiene el valor del lote, pero un mismo valor de lote podría existir en diferentes manzanas. Por eso, para evitar filas ambiguas, la unidad recomendada para cada fila será el `predio`, mostrando:

- Manzana
- Lote
- `predio_id` como identificador interno

### Clientes

Los clientes vinculados al plan de pago se obtienen mediante:

```text
pago -> cliente_pago -> cliente
```

Esta relación será la fuente principal para mostrar los clientes y DNI de cada fila, porque es la que identifica a los participantes del plan de pago.

También existe la relación `cliente_predio`, que representa la asociación general entre clientes y predios.

### Pago

Cada predio puede tener un único pago por proyecto debido a la restricción:

```text
@@unique([proyecto_id, predio_id])
```

El pago contiene la información base de la cuota inicial y se relaciona con todas las cuotas del plan.

### Cuota

Las cuotas tienen los campos:

- `monto`
- `fecha_pago`
- `estado`
- `tipo`
- `numero_cuota`

Las cuotas pagadas se identificarán mediante `estado = true`.

## 3. Información propuesta por fila

Cada fila del detalle del Excel podría contener:

| Columna | Fuente propuesta |
|---|---|
| Predio ID | `predio.id` |
| Manzana | `predio.manzana.valor` |
| Lote | `predio.lote.valor` |
| Clientes | `pago.cliente_pago[].cliente.nombres/apellidos` |
| DNI | `pago.cliente_pago[].cliente.dni` |
| Total cuotas iniciales pagadas | Suma de `cuota.monto` con `tipo = "INICIAL"` y `estado = true` |
| Total cuotas mensuales pagadas | Suma de `cuota.monto` con `tipo != "INICIAL"` y `estado = true` dentro del rango |
| Total pagado | Total cuotas iniciales pagadas + total cuotas mensuales pagadas |

Cuando existan varios clientes, sus nombres y DNI deberán mostrarse en una sola celda, separados por saltos de línea o por ` / ` para conservar una fila por predio.

Ejemplo:

```text
Clientes: Juan Pérez / María Pérez
DNI: 12345678 / 87654321
```

## 4. Contenido del Excel

El archivo tendrá una sola hoja, por ejemplo:

```text
Reporte de lotes
```

### Encabezado

El encabezado mantendrá el estilo general del reporte individual y podrá mostrar:

- Título: `REPORTE DE LOTES`
- Proyecto activo
- Fecha de generación
- Filtros aplicados, si el reporte utiliza rango de fechas

### Tabla

La tabla tendrá una fila por predio/lote con los datos resumidos.

Columnas iniciales propuestas:

1. Predio ID
2. Manzana
3. Lote
4. Cliente(s)
5. DNI(s)
6. Total cuotas iniciales pagadas
7. Total cuotas mensuales pagadas
8. Total pagado

Al final de la tabla se podrá incluir:

- Total de predios reportados.
- Total acumulado de cuotas iniciales pagadas.
- Total acumulado de cuotas mensuales pagadas.
- Total acumulado pagado.

## 5. Endpoint propuesto

### Método y ruta

```http
POST /api/reporte/lotes
```

Se propone `POST` para permitir enviar filtros de manera explícita, aunque el reporte finalmente no utilice parámetros.

El endpoint debe:

- Requerir autenticación.
- Trabajar únicamente con `req.user.proyectoId`.
- Consultar predios y sus planes de pago del proyecto activo.
- Obtener los clientes asociados a cada pago.
- Obtener la cuota inicial.
- Sumar las cuotas pagadas según las reglas confirmadas.
- Generar el archivo mediante `ExcelJS`.
- Responder con el archivo binario y headers de descarga.

### Request definido

El reporte utilizará un rango obligatorio de fechas:

```json
{
  "fecha_inicio": "2026-01-01",
  "fecha_fin": "2026-03-31"
}
```

## 6. Consulta propuesta

La consulta deberá limitarse al proyecto activo y obtener:

```text
predio
  ├── manzana
  ├── lote
  ├── cliente_predio
  │     └── cliente
  └── pago
        ├── cliente_pago
        │     └── cliente
        └── cuota
```

Se recomienda utilizar `pago.cliente_pago` para los clientes que aparezcan en el reporte, porque esa relación corresponde directamente al plan de pagos del predio.

Sólo se incluirán predios que tengan un plan de pago registrado. Los predios sin pago asociado quedarán fuera del reporte.

## 7. Consumo desde el frontend

El frontend deberá:

1. Mostrar una nueva opción de menú.
2. Presentar la pantalla del reporte.
3. Solicitar la generación del Excel.
4. Recibir la respuesta como `blob`.
5. Descargar el archivo usando `file-saver`.
6. Mostrar estados de carga y errores.

La pantalla incluirá:

- Fecha inicial.
- Fecha final.
- Botón `Generar reporte`.

## 8. Preguntas funcionales pendientes

### 8.1 Alcance de los lotes

Se mostrarán únicamente los predios que tengan un plan de pago registrado.

### 8.2 Rango de fechas

El reporte tendrá dos inputs obligatorios:

- `fecha_inicio`
- `fecha_fin`

Las cuotas normales se filtrarán por `fecha_pago`, con rango inclusivo.

### 8.3 Cuotas iniciales pagadas y total

No se mostrará la cuota inicial pactada almacenada en `pago.cuota_inicial`.

Se mostrarán por separado:

- `Total cuotas iniciales pagadas`: suma de todas las cuotas `tipo = "INICIAL"` con `estado = true`.
- `Total cuotas mensuales pagadas`: suma de cuotas no iniciales pagadas dentro del rango.
- `Total pagado`: suma de los dos valores anteriores.

### 8.4 Estado de la cuota inicial

La cuota inicial se obtendrá preferentemente del registro `cuota` con `tipo = "INICIAL"`. Si no existe, se utilizarán `pago.cuota_inicial` y `pago.fecha_cuota_inicial` como respaldo.

### 8.5 Clientes y DNI

Se mantendrá una sola fila por predio. Los clientes y DNI se mostrarán en una sola celda con el formato:

```text
Juan Perez - 87654321 / Cecilia de Perez - 87655555
```

### 8.6 Nombre del menú

El nombre será:

```text
Reporte general
```

Ruta propuesta:

```text
/dashboard/reporte-general
```

## 9. Consideraciones técnicas

- El filtro por proyecto debe utilizar `req.user.proyectoId` y nunca un `proyecto_id` recibido desde el frontend.
- Los valores `Decimal` de Prisma deben convertirse correctamente antes de escribirlos en Excel.
- Los valores de clientes múltiples deben conservarse legibles dentro de una sola celda.
- Las celdas con múltiples clientes deberán tener ajuste de texto (`wrapText`) para facilitar la lectura.
- El reporte debe utilizar los headers de Excel definidos para la descarga.
- Se debe evitar duplicar un predio si la consulta incluye varias relaciones de clientes o cuotas.
- La suma de cuotas debe realizarse agrupando por pago/predio.
- La definición de “total pagado” debe quedar confirmada antes de implementar la consulta.

## 10. Checklist de implementación

### Backend

- [x] Definir filtros y reglas de suma.
- [x] Crear servicio del reporte de lotes.
- [x] Crear controlador.
- [x] Crear ruta.
- [x] Implementar consulta de predios, pagos, clientes y cuotas.
- [x] Implementar agrupación por predio.
- [x] Implementar suma de cuotas.
- [x] Implementar generación del Excel.
- [x] Configurar headers de descarga.
- [x] Implementar validaciones y caso sin resultados.

### Frontend

- [x] Crear request para el reporte.
- [x] Crear pantalla del reporte.
- [x] Agregar opción al menú.
- [x] Implementar filtros, si corresponden.
- [x] Implementar descarga del archivo.
- [x] Implementar estados de carga y errores.

### Validación

- [ ] Verificar que cada predio aparezca una sola vez.
- [ ] Verificar predios con uno y varios clientes.
- [ ] Verificar que los DNI correspondan a los clientes del pago.
- [ ] Verificar el cálculo de cuotas pagadas.
- [ ] Verificar el tratamiento de la cuota inicial.
- [ ] Verificar el alcance del rango de fechas, si aplica.
- [ ] Verificar el aislamiento por proyecto.
- [ ] Verificar que el Excel descargado pueda abrirse correctamente.
