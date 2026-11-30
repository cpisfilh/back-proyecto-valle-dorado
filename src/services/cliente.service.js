import prisma from "../orm/prismaClient.js";

async function getClientes(req) {

  const proyectoId = req.user.proyectoId;

  return await prisma.cliente.findMany({
    where: {
      proyecto_id: proyectoId,
    },
    orderBy: {
      id: "desc",
    },
  });
}

async function getPrediosByCliente(req, clienteId) {

  const proyectoId = req.user.proyectoId;
  const id = Number(clienteId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("clienteId debe ser un entero positivo.");
  }

  const cliente = await prisma.cliente.findFirst({
    where: {
      id,
      proyecto_id: proyectoId,
    },
  });

  if (!cliente) {
    throw new Error("Cliente no encontrado.");
  }

  const relaciones = await prisma.cliente_predio.findMany({
    where: {
      cliente_id: id,
      predio: {
        proyecto_id: proyectoId,
      },
    },
    include: {
      predio: {
        include: {
          manzana: true,
          lote: true,
        },
      },
    },
    orderBy: {
      predio_id: "asc",
    },
  });

  return relaciones.map(({ predio }) => ({
    id: predio.id,
    manzana: predio.manzana.valor,
    lote: predio.lote.valor,
    label: `Manzana ${predio.manzana.valor} - Lote ${predio.lote.valor}`,
  }));
}

async function createCliente(req, data) {

  const proyectoId = req.user.proyectoId;

  const { proyecto_id, ...safeData } = data;

  return await prisma.cliente.create({
    data: {
      ...safeData,

      proyecto: {
        connect: {
          id: proyectoId
        }
      }
    },
  });
}

async function updateCliente(req, id, data) {

  const proyectoId = req.user.proyectoId;

  return await prisma.cliente.updateMany({
    where: {
      id,
      proyecto_id: proyectoId,
    },
    data,
  });
}

async function deleteCliente(req, id) {

  const proyectoId = req.user.proyectoId;

  return await prisma.cliente.deleteMany({
    where: {
      id,
      proyecto_id: proyectoId,
    },
  });
}

export {
  getClientes,
  getPrediosByCliente,
  createCliente,
  updateCliente,
  deleteCliente,
};
