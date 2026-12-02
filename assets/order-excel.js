const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const workbookType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const encoder = new TextEncoder();

function escapeXml(value) {
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function cell(address, value, style = 0) {
  if (typeof value === "number") return '<c r="' + address + '" s="' + style + '"><v>' + value + '</v></c>';
  return '<c r="' + address + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + escapeXml(value) + '</t></is></c>';
}

function relationships(items) {
  const nodes = items.map(([id, type, target]) => '<Relationship Id="' + id + '" Type="' + office + '/' + type + '" Target="' + target + '"/>');
  return '<Relationships xmlns="' + packageRelationships + '">' + nodes.join("") + '</Relationships>';
}

function crc32(bytes) {
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    checksum ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      checksum = (checksum >>> 1) ^ ((checksum & 1) ? 0xedb88320 : 0);
    }
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

function zip(parts) {
  // Office Open XML is a ZIP package. These small parts use the ZIP "store" method.
  const files = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;

  for (const [filename, part] of Object.entries(parts)) {
    const name = encoder.encode(filename);
    const bytes = typeof part === "string"
      ? encoder.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + part)
      : part;
    const crc = crc32(bytes);
    const header = new Uint8Array(30 + name.length);
    const local = new DataView(header.buffer);
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, name.length, true);
    header.set(name, 30);
    files.push(header, bytes);

    const entry = new Uint8Array(46 + name.length);
    const central = new DataView(entry.buffer);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(14, 33, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, bytes.length, true);
    central.setUint32(24, bytes.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    entry.set(name, 46);
    directory.push(entry);
    directorySize += entry.length;
    offset += header.length + bytes.length;
  }

  const end = new Uint8Array(22);
  const trailer = new DataView(end.buffer);
  trailer.setUint32(0, 0x06054b50, true);
  trailer.setUint16(8, directory.length, true);
  trailer.setUint16(10, directory.length, true);
  trailer.setUint32(12, directorySize, true);
  trailer.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], { type: workbookType });
}

const styles = '<styleSheet xmlns="' + spreadsheet + '">'
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFAC132A"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function worksheet(rows, widths, picture) {
  const sheetRows = rows.map((values, index) => {
    const row = index + 1;
    const style = index === 0 || index === 2 || index === rows.length - 1 ? 1 : 0;
    const columns = values.map((value, column) => cell(String.fromCharCode(65 + column) + row, value, style));
    return '<row r="' + row + '">' + columns.join("") + '</row>';
  }).join("");
  const columns = widths.map((width, index) => {
    const n = index + 1;
    return '<col min="' + n + '" max="' + n + '" width="' + width + '" customWidth="1"/>';
  }).join("");

  return '<worksheet xmlns="' + spreadsheet + '" xmlns:r="' + office + '">'
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>' + columns + '</cols><sheetData>' + sheetRows + '</sheetData>'
    + '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="1"/>'
    + (picture ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
}

function drawing(picture) {
  const scale = Math.min(450 / picture.width, 375 / picture.height);
  const width = Math.round(picture.width * scale * 9525);
  const height = Math.round(picture.height * scale * 9525);
  const dimension = '<xdr:ext cx="' + width + '" cy="' + height + '"/>';
  return '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + office + '">'
    + '<xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>'
    + dimension + '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Gambar design"/><xdr:cNvPicPr/></xdr:nvPicPr>'
    + '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
    + '<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
}

function workbook(sheets) {
  const manifest = {
    "/xl/workbook.xml": "spreadsheetml.sheet.main",
    "/xl/styles.xml": "spreadsheetml.styles",
  };
  const parts = {
    "_rels/.rels": relationships([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/styles.xml": styles,
  };
  const sheetTags = [];
  const workbookLinks = [];

  for (const [index, sheet] of sheets.entries()) {
    const n = index + 1;
    const id = "rId" + n;
    const sheetPath = "xl/worksheets/sheet" + n + ".xml";
    const sheetName = escapeXml(sheet.name).replaceAll('"', '&quot;');
    sheetTags.push('<sheet name="' + sheetName + '" sheetId="' + n + '" r:id="' + id + '"/>');
    workbookLinks.push([id, "worksheet", "worksheets/sheet" + n + ".xml"]);
    manifest["/" + sheetPath] = "spreadsheetml.worksheet";
    parts[sheetPath] = worksheet(sheet.rows, sheet.widths, sheet.picture);
    if (!sheet.picture) continue;

    const drawingName = "drawing" + n + ".xml";
    const drawingPath = "xl/drawings/" + drawingName;
    const imageName = "design" + n + ".png";
    manifest["/" + drawingPath] = "drawing";
    parts["xl/worksheets/_rels/sheet" + n + ".xml.rels"] = relationships([["rId1", "drawing", "../drawings/" + drawingName]]);
    parts[drawingPath] = drawing(sheet.picture);
    parts["xl/drawings/_rels/" + drawingName + ".rels"] = relationships([["rId1", "image", "../media/" + imageName]]);
    parts["xl/media/" + imageName] = sheet.picture.bytes;
  }

  workbookLinks.push(["rId" + (sheets.length + 1), "styles", "styles.xml"]);
  parts["xl/workbook.xml"] = '<workbook xmlns="' + spreadsheet + '" xmlns:r="' + office + '"><sheets>' + sheetTags.join("") + '</sheets></workbook>';
  parts["xl/_rels/workbook.xml.rels"] = relationships(workbookLinks);
  const contentTypes = Object.entries(manifest).map(([part, type]) =>
    '<Override PartName="' + part + '" ContentType="application/vnd.openxmlformats-officedocument.' + type + '+xml"/>'
  ).join("");

  return zip({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
      + contentTypes + '</Types>',
    ...parts,
  });
}

function sumQuantities(values) {
  return values.reduce((sum, quantity) => sum + quantity, 0);
}

function typeSheet(jobName, rows, picture, shirtType, name = shirtType) {
  return {
    name, picture, widths: [14, 29, 3],
    rows: [["JOB NAME", jobName], ["JENIS BAJU", shirtType], ["SAIZ", "KUANTITI"], ...rows, ["JUMLAH", sumQuantities(rows.map(([, quantity]) => quantity))]],
  };
}

export function createSizingWorkbook(jobName, rows, picture, shirtType) {
  return workbook([typeSheet(jobName, rows, picture, shirtType, "Sizing List")]);
}

export function createCartSizingWorkbook(jobName, orders) {
  const allSizes = [...new Set(orders.flatMap((order) => order.rows.map(([size]) => size)))];
  const quantities = orders.map((order) => new Map(order.rows));
  const combinedRows = allSizes.map((size) => {
    const values = quantities.map((type) => type.get(size) ?? 0);
    return [size, ...values, sumQuantities(values)];
  });
  const totals = orders.map((order) => sumQuantities(order.rows.map(([, quantity]) => quantity)));
  const summary = {
    name: "Ringkasan",
    widths: [14, ...orders.map(() => 29), 14],
    rows: [
      ["JOB NAME", jobName],
      ["", ""],
      ["SAIZ", ...orders.map((order) => order.shirtType), "JUMLAH"],
      ...combinedRows,
      ["JUMLAH", ...totals, sumQuantities(totals)],
    ],
  };
  return workbook([summary, ...orders.map((order) => typeSheet(jobName, order.rows, order.picture, order.shirtType))]);
}

async function capturePicture(image) {
  const source = image.src;
  await image.decode();
  if (image.src !== source || !image.naturalWidth || !image.naturalHeight) {
    throw new Error("Gambar design tidak tersedia.");
  }
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("Gambar design tidak tersedia.");

  return { width: canvas.width, height: canvas.height, bytes: new Uint8Array(await png.arrayBuffer()) };
}

function downloadWorkbook(file, jobName, suffix) {
  const fileName = jobName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").trim().slice(0, 100) || "Katalog";
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName + " - " + suffix + ".xlsx";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function downloadSizingWorkbook(jobName, rows, image, shirtType) {
  const picture = await capturePicture(image);
  downloadWorkbook(createSizingWorkbook(jobName, rows, picture, shirtType), jobName, shirtType + " - Sizing List");
}

export async function downloadCartSizingWorkbook(jobName, orders) {
  const withPictures = await Promise.all(orders.map(async (order) => {
    const image = new Image();
    image.src = order.image;
    return { ...order, picture: await capturePicture(image) };
  }));
  downloadWorkbook(createCartSizingWorkbook(jobName, withPictures), jobName, "Sizing List");
}
