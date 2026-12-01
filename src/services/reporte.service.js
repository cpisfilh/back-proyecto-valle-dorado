import ExcelJS from "exceljs";
import prisma from "../orm/prismaClient.js";

function parseDateOnly(value, name) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${name} debe tener el formato YYYY-MM-DD.`);
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`${name} no es una fecha válida.`);
  }

  return date;
}

function nextDay(date) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + 1);
  return result;
}

function excelDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

async function getProjectName(proyectoId) {
  const proyecto = await prisma.proyecto.findUnique({
    where: { id: proyectoId },
    select: { nombre: true },
  });

  if (!proyecto) {
    throw new Error("Proyecto no encontrado.");
  }

  return proyecto.nombre;
}

async function generateIndividualReport(req, data) {
  const proyectoId = req.user.proyectoId;
  const projectName = await getProjectName(proyectoId);
  const clienteId = Number(data.cliente_id);
  const predioId = Number(data.predio_id);
  const fechaInicio = parseDateOnly(data.fecha_inicio, "fecha_inicio");
  const fechaFin = parseDateOnly(data.fecha_fin, "fecha_fin");

  if (!Number.isInteger(clienteId) || clienteId <= 0) {
    throw new Error("cliente_id debe ser un entero positivo.");
  }
  if (!Number.isInteger(predioId) || predioId <= 0) {
    throw new Error("predio_id debe ser un entero positivo.");
  }
  if (fechaInicio > fechaFin) {
    throw new Error("fecha_inicio no puede ser posterior a fecha_fin.");
  }

  const cliente = await prisma.cliente.findFirst({
    where: { id: clienteId, proyecto_id: proyectoId },
    select: {
      dni: true,
      nombres: true,
      apellidos: true,
      cliente_predio: {
        where: { predio_id: predioId },
        select: { predio_id: true },
      },
    },
  });

  if (!cliente) throw new Error("Cliente no encontrado.");
  if (cliente.cliente_predio.length === 0) {
    throw new Error("El predio no está asociado al cliente.");
  }

  const pago = await prisma.pago.findFirst({
    where: {
      proyecto_id: proyectoId,
      predio_id: predioId,
      cliente_pago: { some: { cliente_id: clienteId } },
    },
    include: {
      predio: {
        include: {
          manzana: { select: { valor: true } },
          lote: { select: { valor: true } },
        },
      },
      cuota: {
        where: {
          OR: [
            { tipo: "INICIAL" },
            {
              estado: true,
              fecha_pago: { gte: fechaInicio, lt: nextDay(fechaFin) },
            },
          ],
        },
        orderBy: { numero_cuota: "asc" },
      },
    },
  });

  if (!pago) throw new Error("No se encontró un plan de pagos para el predio seleccionado.");

  const cuotasInicialesPagadas = pago.cuota.filter(
    (cuota) => cuota.tipo === "INICIAL" && cuota.estado === true,
  );
  const cuotasPagadas = pago.cuota.filter(
    (cuota) => cuota.tipo !== "INICIAL" && cuota.estado === true,
  );

  if (cuotasInicialesPagadas.length === 0 && cuotasPagadas.length === 0) {
    throw new Error("No existen cuotas pagadas para el reporte.");
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema Valle Dorado";
  const sheet = workbook.addWorksheet("Reporte individual");
  sheet.columns = [
    { key: "concepto", width: 26 },
    { key: "valor", width: 28 },
    { key: "numero", width: 14 },
    { key: "tipo", width: 18 },
    { key: "monto", width: 18 },
    { key: "fecha", width: 18 },
  ];

  const blue = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
  const lightBlue = { type: "pattern", pattern: "solid", fgColor: { argb: "FF5B9BD5" } };
  const whiteBold = { bold: true, color: { argb: "FFFFFFFF" } };

  sheet.mergeCells("A1:F1");
  sheet.getCell("A1").value = `REPORTE INDIVIDUAL - ${projectName}`;
  sheet.getCell("A1").font = { ...whiteBold, size: 14 };
  sheet.getCell("A1").alignment = { horizontal: "center" };
  sheet.getCell("A1").fill = blue;

  sheet.addRow([]);
  sheet.mergeCells("A3:F3");
  sheet.getCell("A3").value = "DATOS DEL CLIENTE";
  sheet.getCell("A3").font = whiteBold;
  sheet.getCell("A3").fill = lightBlue;
  sheet.addRows([
    ["DNI", cliente.dni],
    ["Cliente", `${cliente.nombres} ${cliente.apellidos}`.trim()],
    ["Manzana", pago.predio.manzana.valor],
    ["Lote", pago.predio.lote.valor],
    ["Rango de fechas", `${data.fecha_inicio} al ${data.fecha_fin}`],
  ]);

  sheet.addRow([]);
  const initialSection = sheet.addRow(["PAGOS DE CUOTAS INICIALES"]);
  sheet.mergeCells(`A${initialSection.number}:F${initialSection.number}`);
  initialSection.font = whiteBold;
  initialSection.fill = lightBlue;
  const initialHeader = sheet.addRow(["Concepto", "Monto pagado", "Fecha de pago"]);
  initialHeader.font = whiteBold;
  initialHeader.fill = blue;

  for (const cuota of cuotasInicialesPagadas) {
    const row = sheet.addRow([
      "Cuota inicial",
      Number(cuota.monto),
      excelDate(cuota.fecha_pago),
    ]);
    row.getCell(2).numFmt = '"S/" #,##0.00';
    row.getCell(3).numFmt = "dd/mm/yyyy";
  }

  const totalInicial = sheet.addRow([
    "",
    "TOTAL INICIAL PAGADO",
    cuotasInicialesPagadas.reduce((sum, cuota) => sum + Number(cuota.monto), 0),
  ]);
  totalInicial.font = { bold: true };
  totalInicial.getCell(3).numFmt = '"S/" #,##0.00';

  sheet.addRow([]);
  const section = sheet.addRow(["PAGOS DE CUOTAS"]);
  sheet.mergeCells(`A${section.number}:F${section.number}`);
  section.font = whiteBold;
  section.fill = lightBlue;
  const header = sheet.addRow(["N° cuota", "Tipo", "Monto pagado", "Fecha de pago"]);
  header.font = whiteBold;
  header.fill = blue;

  for (const cuota of cuotasPagadas) {
    const row = sheet.addRow([cuota.numero_cuota ?? "", cuota.tipo ?? "MENSUAL", Number(cuota.monto), excelDate(cuota.fecha_pago)]);
    row.getCell(3).numFmt = '"S/" #,##0.00';
    row.getCell(4).numFmt = "dd/mm/yyyy";
  }

  const total = sheet.addRow(["", "TOTAL MENSUAL PAGADO", cuotasPagadas.reduce((sum, cuota) => sum + Number(cuota.monto), 0)]);
  total.font = { bold: true };
  total.getCell(3).numFmt = '"S/" #,##0.00';

  const totalGeneral = sheet.addRow([
    "",
    "TOTAL PAGADO",
    cuotasInicialesPagadas.reduce((sum, cuota) => sum + Number(cuota.monto), 0) +
      cuotasPagadas.reduce((sum, cuota) => sum + Number(cuota.monto), 0),
  ]);
  totalGeneral.font = { bold: true };
  totalGeneral.getCell(3).numFmt = '"S/" #,##0.00';

  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFD9E2F3" } },
        left: { style: "thin", color: { argb: "FFD9E2F3" } },
        bottom: { style: "thin", color: { argb: "FFD9E2F3" } },
        right: { style: "thin", color: { argb: "FFD9E2F3" } },
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const dni = cliente.dni.replace(/[^a-zA-Z0-9_-]/g, "") || "cliente";
  return {
    buffer,
    filename: `reporte-individual-${dni}-${data.fecha_inicio}-${data.fecha_fin}.xlsx`,
  };
}

async function generateGeneralReport(req, data) {
  const proyectoId = req.user.proyectoId;
  const projectName = await getProjectName(proyectoId);
  const fechaInicio = parseDateOnly(data.fecha_inicio, "fecha_inicio");
  const fechaFin = parseDateOnly(data.fecha_fin, "fecha_fin");

  if (fechaInicio > fechaFin) {
    throw new Error("fecha_inicio no puede ser posterior a fecha_fin.");
  }

  const pagos = await prisma.pago.findMany({
    where: {
      proyecto_id: proyectoId,
    },
    include: {
      predio: {
        include: {
          manzana: { select: { valor: true } },
          lote: { select: { valor: true } },
        },
      },
      cliente_pago: {
        include: {
          cliente: {
            select: {
              dni: true,
              nombres: true,
              apellidos: true,
            },
          },
        },
      },
      cuota: {
        where: {
          OR: [
            { tipo: "INICIAL" },
            {
              estado: true,
              fecha_pago: {
                gte: fechaInicio,
                lt: nextDay(fechaFin),
              },
            },
          ],
        },
        orderBy: { numero_cuota: "asc" },
      },
    },
    orderBy: {
      predio_id: "asc",
    },
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema Valle Dorado";
  const sheet = workbook.addWorksheet("Reporte general");
  sheet.columns = [
    { key: "predio", width: 14 },
    { key: "manzana", width: 16 },
    { key: "lote", width: 14 },
    { key: "clientes", width: 48 },
    { key: "totalInicial", width: 24 },
    { key: "totalMensual", width: 28 },
    { key: "totalPagado", width: 20 },
  ];

  const blue = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
  const lightBlue = { type: "pattern", pattern: "solid", fgColor: { argb: "FF5B9BD5" } };
  const whiteBold = { bold: true, color: { argb: "FFFFFFFF" } };

  sheet.mergeCells("A1:G1");
  sheet.getCell("A1").value = `REPORTE GENERAL - ${projectName}`;
  sheet.getCell("A1").font = { ...whiteBold, size: 14 };
  sheet.getCell("A1").alignment = { horizontal: "center" };
  sheet.getCell("A1").fill = blue;

  sheet.addRow([]);
  sheet.mergeCells("A3:G3");
  sheet.getCell("A3").value = "RESUMEN DE LOTES Y PAGOS";
  sheet.getCell("A3").font = whiteBold;
  sheet.getCell("A3").fill = lightBlue;
  sheet.addRow(["Rango de fechas", `${data.fecha_inicio} al ${data.fecha_fin}`]);
  sheet.addRow(["Predios con plan de pago", pagos.length]);
  sheet.addRow([]);

  const header = sheet.addRow([
    "Predio ID",
    "Manzana",
    "Lote",
    "Clientes y DNI",
    "Total inicial pagado",
    "Total mensual pagado",
    "Total pagado",
  ]);
  header.font = whiteBold;
  header.fill = blue;
  header.alignment = { horizontal: "center", vertical: "middle", wrapText: true };

  let totalInicial = 0;
  let totalMensual = 0;

  for (const pago of pagos) {
    const cuotasInicialesPagadas = pago.cuota.filter(
      (cuota) => cuota.tipo === "INICIAL" && cuota.estado === true,
    );
    const cuotasMensualesPagadas = pago.cuota.filter(
      (cuota) => cuota.tipo !== "INICIAL" && cuota.estado === true,
    );
    const totalInicialPagado = cuotasInicialesPagadas.reduce(
      (sum, cuota) => sum + Number(cuota.monto),
      0,
    );
    const totalMensualPagado = cuotasMensualesPagadas.reduce(
      (sum, cuota) => sum + Number(cuota.monto),
      0,
    );
    const clientes = pago.cliente_pago
      .map(({ cliente }) => `${cliente.nombres} ${cliente.apellidos} - ${cliente.dni}`.trim())
      .join(" / ");

    const row = sheet.addRow([
      pago.predio.id,
      pago.predio.manzana.valor,
      pago.predio.lote.valor,
      clientes,
      totalInicialPagado,
      totalMensualPagado,
      totalInicialPagado + totalMensualPagado,
    ]);

    row.getCell(4).alignment = { vertical: "top", wrapText: true };
    row.getCell(5).numFmt = '"S/" #,##0.00';
    row.getCell(6).numFmt = '"S/" #,##0.00';
    row.getCell(7).numFmt = '"S/" #,##0.00';

    totalInicial += totalInicialPagado;
    totalMensual += totalMensualPagado;
  }

  const totalRow = sheet.addRow([
    "",
    "",
    "",
    "TOTALES",
    totalInicial,
    totalMensual,
    totalInicial + totalMensual,
  ]);
  totalRow.font = { bold: true };
  totalRow.getCell(5).numFmt = '"S/" #,##0.00';
  totalRow.getCell(6).numFmt = '"S/" #,##0.00';
  totalRow.getCell(7).numFmt = '"S/" #,##0.00';

  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFD9E2F3" } },
        left: { style: "thin", color: { argb: "FFD9E2F3" } },
        bottom: { style: "thin", color: { argb: "FFD9E2F3" } },
        right: { style: "thin", color: { argb: "FFD9E2F3" } },
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer,
    filename: `reporte-general-${data.fecha_inicio}-${data.fecha_fin}.xlsx`,
  };
}

export { generateIndividualReport, generateGeneralReport };
