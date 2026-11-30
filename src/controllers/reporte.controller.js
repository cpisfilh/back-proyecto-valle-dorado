import {
  generateGeneralReport,
  generateIndividualReport,
} from "../services/reporte.service.js";

function sendExcel(res, buffer, filename) {
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`,
  );
  res.setHeader("Content-Length", buffer.length);
  res.send(buffer);
}

export const individual = async (req, res) => {
  try {
    const { buffer, filename } = await generateIndividualReport(req, req.body);

    sendExcel(res, buffer, filename);
  } catch (error) {
    res.status(400).json({
      message: "error",
      error: error.message,
    });
  }
};

export const general = async (req, res) => {
  try {
    const { buffer, filename } = await generateGeneralReport(req, req.body);
    sendExcel(res, buffer, filename);
  } catch (error) {
    res.status(400).json({
      message: "error",
      error: error.message,
    });
  }
};
