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

export function createSizingWorkbook(jobName, rows, picture, shirtType) {
  const total = rows.reduce((sum, [, quantity]) => sum + quantity, 0);
  const table = [["JOB NAME", jobName], ["JENIS BAJU", shirtType], ["SAIZ", "KUANTITI"], ...rows, ["JUMLAH", total]];
  const sheetRows = table.map(([label, value], index) => {
    const row = index + 1;
    const style = index === 0 || index === 2 || index === table.length - 1 ? 1 : 0;
    return '<row r="' + row + '">' + cell("A" + row, label, style) + cell("B" + row, value, style) + '</row>';
  }).join("");
  const scale = Math.min(450 / picture.width, 375 / picture.height);
  const width = Math.round(picture.width * scale * 9525);
  const height = Math.round(picture.height * scale * 9525);
  const dimension = '<xdr:ext cx="' + width + '" cy="' + height + '"/>';
  const manifest = {
    "/xl/workbook.xml": "spreadsheetml.sheet.main",
    "/xl/worksheets/sheet1.xml": "spreadsheetml.worksheet",
    "/xl/styles.xml": "spreadsheetml.styles",
    "/xl/drawings/drawing1.xml": "drawing",
  };
  const contentTypes = Object.entries(manifest).map(([part, type]) =>
    '<Override PartName="' + part + '" ContentType="application/vnd.openxmlformats-officedocument.' + type + '+xml"/>'
  ).join("");

  return zip({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
      + contentTypes + '</Types>',
    "_rels/.rels": relationships([["rId1", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": '<workbook xmlns="' + spreadsheet + '" xmlns:r="' + office + '"><sheets><sheet name="Sizing List" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": relationships([["rId1", "worksheet", "worksheets/sheet1.xml"], ["rId2", "styles", "styles.xml"]]),
    "xl/styles.xml": '<styleSheet xmlns="' + spreadsheet + '">'
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFAC132A"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="' + spreadsheet + '" xmlns:r="' + office + '">'
      + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols><col min="1" max="1" width="14" customWidth="1"/><col min="2" max="2" width="29" customWidth="1"/><col min="3" max="3" width="3" customWidth="1"/></cols>'
      + '<sheetData>' + sheetRows + '</sheetData><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="1"/><drawing r:id="rId1"/></worksheet>',
    "xl/worksheets/_rels/sheet1.xml.rels": relationships([["rId1", "drawing", "../drawings/drawing1.xml"]]),
    "xl/drawings/drawing1.xml": '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + office + '">'
      + '<xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>'
      + dimension + '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Gambar design"/><xdr:cNvPicPr/></xdr:nvPicPr>'
      + '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
      + '<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>',
    "xl/drawings/_rels/drawing1.xml.rels": relationships([["rId1", "image", "../media/design.png"]]),
    "xl/media/design.png": picture.bytes,
  });
}

export async function downloadSizingWorkbook(jobName, rows, image, shirtType) {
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

  const workbook = createSizingWorkbook(jobName, rows, {
    width: canvas.width,
    height: canvas.height,
    bytes: new Uint8Array(await png.arrayBuffer()),
  }, shirtType);
  const fileName = jobName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").trim().slice(0, 100) || "Katalog";
  const url = URL.createObjectURL(workbook);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName + " - " + shirtType + " - Sizing List.xlsx";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
