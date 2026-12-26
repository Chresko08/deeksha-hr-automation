/**
 * Surgical OOXML .xlsx Generator for:
 * 1. Employment Card & Service Certificate Workbook (.xlsx)
 *    - Preserves exact cell styles, borders, merges, row heights, live formulas,
 *      1-employee-per-page print breaks, AND embeds Contractor Stamp/Signature on every block.
 * 2. Updated Monthly Annexure Workbook (.xlsx) with NEW and LEFT sheets.
 */
(function () {
  "use strict";

  function escapeXml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  /**
   * Shift all row numbers in a row XML string by rowOffset
   */
  function shiftRowXml(rowXml, baseRowNum, rowOffset) {
    if (rowOffset === 0) return rowXml;
    const newRowNum = baseRowNum + rowOffset;
    let out = rowXml.replace(/^<row\s+r="\d+"/, `<row r="${newRowNum}"`);
    // Shift cell refs like r="A23" -> r="A55"
    out = out.replace(/(<c\s+r="[A-Z]+)(\d+)(")/g, function (_m, p1, rNum, p3) {
      return p1 + ( parseInt(rNum, 10) + rowOffset ) + p3;
    });
    // Shift formula row refs on row 23 (F23, D23, G23, H23)
    out = out.replace(/(<f>[\s\S]*?<\/f>)/g, function (fBlock) {
      return fBlock.replace(/([A-Z]+)(\d+)/g, function (_m2, col, rNum) {
        return col + (parseInt(rNum, 10) + rowOffset);
      });
    });
    return out;
  }

  /**
   * Shift a mergeCell ref like "A23:B26" by rowOffset
   */
  function shiftMergeRef(ref, rowOffset) {
    if (rowOffset === 0) return ref;
    return ref.replace(/([A-Z]+)(\d+)/g, function (_m, col, rNum) {
      return col + (parseInt(rNum, 10) + rowOffset);
    });
  }

  /**
   * Format a date cell for Excel OOXML: if valid date, write numeric serial with date style; else inlineStr
   */
  function makeDateCellXml(cellRef, styleId, dateVal) {
    const serial = window.AnnexureEngine.toExcelSerial(dateVal);
    if (serial !== null) {
      return `<c r="${cellRef}" s="${styleId}" t="n"><v>${serial}</v></c>`;
    }
    const str = window.AnnexureEngine.toDDMMYYYY(dateVal) || String(dateVal || "");
    if (!str) {
      return `<c r="${cellRef}" s="${styleId}" t="inlineStr"/>`;
    }
    return `<c r="${cellRef}" s="${styleId}" t="inlineStr"><is><t>${escapeXml(str)}</t></is></c>`;
  }

  /**
   * Format a numeric or text cell for Sr.No
   */
  function makeSrNoCellXml(cellRef, styleId, srNoVal) {
    const num = Number(srNoVal);
    if (srNoVal !== "" && srNoVal !== null && srNoVal !== undefined && !isNaN(num)) {
      return `<c r="${cellRef}" s="${styleId}" t="n"><v>${num}</v></c>`;
    }
    const str = String(srNoVal || "").trim();
    if (!str) {
      return `<c r="${cellRef}" s="${styleId}" t="n"/>`;
    }
    return `<c r="${cellRef}" s="${styleId}" t="inlineStr"><is><t>${escapeXml(str)}</t></is></c>`;
  }

  /**
   * Build xl/drawings/drawingN.xml anchoring the Contractor Stamp/Signature image on every block
   */
  function buildStampDrawingXml(numBlocks, stride, startCol, startRow0, endCol, endRow0) {
    const anchors = [];
    for (let i = 0; i < numBlocks; i++) {
      const rFrom = startRow0 + i * stride;
      const rTo = endRow0 + i * stride;
      const picId = i + 2;
      anchors.push(
        `<xdr:twoCellAnchor editAs="oneCell">` +
          `<xdr:from><xdr:col>${startCol}</xdr:col><xdr:colOff>150000</xdr:colOff><xdr:row>${rFrom}</xdr:row><xdr:rowOff>50000</xdr:rowOff></xdr:from>` +
          `<xdr:to><xdr:col>${endCol}</xdr:col><xdr:colOff>1700000</xdr:colOff><xdr:row>${rTo}</xdr:row><xdr:rowOff>150000</xdr:rowOff></xdr:to>` +
          `<xdr:pic>` +
            `<xdr:nvPicPr><xdr:cNvPr id="${picId}" name="ContractorStamp_${picId}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
            `<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1" cstate="print"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
            `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1650000" cy="950000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>` +
          `</xdr:pic>` +
          `<xdr:clientData/>` +
        `</xdr:twoCellAnchor>`
      );
    }
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
      anchors.join("") +
      `</xdr:wsDr>`
    );
  }

  /**
   * Build the Service Certificate worksheet XML (sheet1.xml)
   */
  function buildServiceCertificateSheetXml(leftEmployees, siteProfile, includeDrawing) {
    const scTpl = window.HR_TEMPLATES_BUNDLE.excelTemplate.sc;
    const stride = scTpl.stride; // 32
    const list = leftEmployees && leftEmployees.length > 0 ? leftEmployees : [];

    const scFormNo = (siteProfile && siteProfile.scFormNo) || "FORM - XV";
    const contractor = (siteProfile && siteProfile.contractor) || "S.K.Facility Management Services Pvt. Ltd. C-344 Sushant Lok I, Gurgaon Haryana";
    const establishment = (siteProfile && siteProfile.establishment) || "M/S Jones Lang LaSalle property Consultants India Pvt.LTd, 8th Floor Block B-3 DLF World Tech park DLF IT SEZ Silokhera, Sec 30, Gurgaon Haryana 122001";
    const workLocation = (siteProfile && siteProfile.workLocation) || "HOUSEKEEPING & MAINTENANCE SERVICES";
    const principalEmployer = (siteProfile && siteProfile.principalEmployer) || "";
    const wageDivisor = Number((siteProfile && siteProfile.wageDivisor) || 30.5) || 30.5;

    const allRowsXml = [];
    const allMerges = [];
    const rowBreakIds = [];

    const count = Math.max(1, list.length);
    for (let i = 0; i < count; i++) {
      const emp = list[i] || {
        srNo: "", empName: "", dob: "", fatherName: "", fromDate: "", leftDate: "", actualDays: 0, desig: "", gross: 0
      };
      const offset = i * stride;
      const days = Number(emp.actualDays) || 0;
      const rate = Number(emp.gross || emp.minWages) || 0;
      const earned = Math.round((rate / wageDivisor) * days * 100) / 100;
      const ded = Math.round(earned * 0.13 * 100) / 100;
      const paid = Math.round((earned - ded) * 100) / 100;

      for (const rObj of scTpl.rows) {
        let rXml = rObj.xml;
        rXml = rXml
          .replace(/\{\{SC_FORM_NO\}\}/g, escapeXml(scFormNo))
          .replace(/\{\{BLOCK_INDEX\}\}/g, String(i + 1))
          .replace(/\{\{SC_CONTRACTOR\}\}/g, escapeXml(contractor))
          .replace(/\{\{SC_ESTABLISHMENT\}\}/g, escapeXml(establishment))
          .replace(/\{\{SC_WORK_LOCATION\}\}/g, escapeXml(workLocation))
          .replace(/\{\{EMP_NAME\}\}/g, escapeXml(emp.empName || ""))
          .replace(/\{\{SC_PRINCIPAL_EMPLOYER\}\}/g, escapeXml(principalEmployer))
          .replace(/\{\{DOB_CELL\}\}/g, makeDateCellXml("G15", "22", emp.dob))
          .replace(/\{\{FATHER_NAME\}\}/g, escapeXml(emp.fatherName || ""))
          .replace(/\{\{SR_NO_CELL\}\}/g, makeSrNoCellXml("A23", "37", emp.srNo))
          .replace(/\{\{FROM_DATE_CELL\}\}/g, makeDateCellXml("B23", "38", emp.fromDate))
          .replace(/\{\{TO_DATE_CELL\}\}/g, makeDateCellXml("C23", "38", emp.leftDate))
          .replace(/\{\{DAYS_WORKED\}\}/g, String(days))
          .replace(/\{\{DESIG\}\}/g, escapeXml(emp.desig || ""))
          .replace(/\{\{GROSS_RATE\}\}/g, String(rate))
          .replace(/\{\{WAGE_DIVISOR\}\}/g, String(wageDivisor))
          .replace(/\{\{EARNED_VAL\}\}/g, String(earned))
          .replace(/\{\{DED_VAL\}\}/g, String(ded))
          .replace(/\{\{PAID_VAL\}\}/g, String(paid));

        allRowsXml.push(shiftRowXml(rXml, rObj.r, offset));
      }

      for (const mRef of scTpl.merges) {
        allMerges.push(`<mergeCell ref="${shiftMergeRef(mRef, offset)}"/>`);
      }

      if (i < count - 1) {
        rowBreakIds.push(31 + offset);
      }
    }

    const maxRow = 31 + (count - 1) * stride;
    const rowBreaksXml =
      rowBreakIds.length > 0
        ? `<rowBreaks count="${rowBreakIds.length}" manualBreakCount="${rowBreakIds.length}">` +
          rowBreakIds.map((id) => `<brk id="${id}" max="16383" man="1"/>`).join("") +
          `</rowBreaks>`
        : "";
    const drawingTag = includeDrawing
      ? `<drawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>`
      : "";

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<sheetPr><outlinePr summaryBelow="1" summaryRight="1"/><pageSetUpPr fitToPage="1"/></sheetPr>` +
        `<dimension ref="A1:Q${maxRow}"/>` +
        `<sheetViews><sheetView workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>` +
        `<sheetFormatPr baseColWidth="8" defaultRowHeight="15"/>` +
        scTpl.colsXml +
        `<sheetData>${allRowsXml.join("")}</sheetData>` +
        `<mergeCells count="${allMerges.length}">${allMerges.join("")}</mergeCells>` +
        `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>` +
        `<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>` +
        rowBreaksXml +
        drawingTag +
      `</worksheet>`
    );
  }

  /**
   * Build the Employment Card worksheet XML (sheet2.xml)
   */
  function buildEmploymentCardSheetXml(newEmployees, siteProfile, includeDrawing) {
    const ecTpl = window.HR_TEMPLATES_BUNDLE.excelTemplate.ec;
    const stride = ecTpl.stride; // 22
    const list = newEmployees && newEmployees.length > 0 ? newEmployees : [];

    const ecFormNo = (siteProfile && siteProfile.ecFormNo) || "FORM - XIV";
    const contractor = (siteProfile && siteProfile.contractor) || "S.K.Facility Management Services Pvt.Ltd.";
    const establishment = (siteProfile && siteProfile.establishment) || "M/S Jones Lang LaSalle property Consultants India Pvt.LTd, 8th Floor Block B-3 DLF World Tech park DLF IT SEZ Silokhera, Sec 30, Gurgaon Haryana 122001";
    const workLocation = (siteProfile && siteProfile.workLocation) || "HOUSEKEEPING & MAINTENANCE SERVICES";
    const principalEmployer = (siteProfile && siteProfile.principalEmployer) || "";

    const allRowsXml = [];
    const allMerges = [];
    const rowBreakIds = [];

    const count = Math.max(1, list.length);
    for (let i = 0; i < count; i++) {
      const emp = list[i] || {
        srNo: "", empName: "", desig: "", minWages: 0, doj: ""
      };
      const offset = i * stride;
      const wage = Number(emp.minWages || emp.gross) || 0;

      for (const rObj of ecTpl.rows) {
        let rXml = rObj.xml;
        rXml = rXml
          .replace(/\{\{EC_FORM_NO\}\}/g, escapeXml(ecFormNo))
          .replace(/\{\{BLOCK_INDEX\}\}/g, String(i + 1))
          .replace(/\{\{EC_CONTRACTOR\}\}/g, escapeXml(contractor))
          .replace(/\{\{EC_WORK_LOCATION\}\}/g, escapeXml(workLocation))
          .replace(/\{\{EC_ESTABLISHMENT\}\}/g, escapeXml(establishment))
          .replace(/\{\{EC_PRINCIPAL_EMPLOYER\}\}/g, escapeXml(principalEmployer))
          .replace(/\{\{EMP_NAME\}\}/g, escapeXml(emp.empName || ""))
          .replace(/\{\{EC_SR_NO_CELL\}\}/g, makeSrNoCellXml("B11", "80", emp.srNo))
          .replace(/\{\{DESIG\}\}/g, escapeXml(emp.desig || ""))
          .replace(/\{\{MIN_WAGES\}\}/g, String(wage))
          .replace(/\{\{EC_DOJ_CELL\}\}/g, makeDateCellXml("F11", "84", emp.doj));

        allRowsXml.push(shiftRowXml(rXml, rObj.r, offset));
      }

      for (const mRef of ecTpl.merges) {
        allMerges.push(`<mergeCell ref="${shiftMergeRef(mRef, offset)}"/>`);
      }

      if (i < count - 1) {
        rowBreakIds.push(21 + offset);
      }
    }

    const maxRow = 21 + (count - 1) * stride;
    const rowBreaksXml =
      rowBreakIds.length > 0
        ? `<rowBreaks count="${rowBreakIds.length}" manualBreakCount="${rowBreakIds.length}">` +
          rowBreakIds.map((id) => `<brk id="${id}" max="16383" man="1"/>`).join("") +
          `</rowBreaks>`
        : "";
    const drawingTag = includeDrawing
      ? `<drawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>`
      : "";

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<sheetPr><outlinePr summaryBelow="1" summaryRight="1"/><pageSetUpPr fitToPage="1"/></sheetPr>` +
        `<dimension ref="A1:J${maxRow}"/>` +
        `<sheetViews><sheetView workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>` +
        `<sheetFormatPr baseColWidth="8" defaultRowHeight="15"/>` +
        ecTpl.colsXml +
        `<sheetData>${allRowsXml.join("")}</sheetData>` +
        `<mergeCells count="${allMerges.length}">${allMerges.join("")}</mergeCells>` +
        `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>` +
        `<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>` +
        rowBreaksXml +
        drawingTag +
      `</worksheet>`
    );
  }

  /**
   * Generate Employment Card & Service Certificate .xlsx workbook (Uint8Array)
   */
  async function generateEmploymentAndServiceCertXlsx(newEmployees, leftEmployees, siteProfile, includeStamp = true) {
    const xlTpl = window.HR_TEMPLATES_BUNDLE.excelTemplate;
    const zip = await window.JSZip.loadAsync(xlTpl.zipBase64, { base64: true });

    const scCount = Math.max(1, (leftEmployees && leftEmployees.length) || 0);
    const ecCount = Math.max(1, (newEmployees && newEmployees.length) || 0);

    const s1Xml = buildServiceCertificateSheetXml(leftEmployees, siteProfile, includeStamp);
    const s2Xml = buildEmploymentCardSheetXml(newEmployees, siteProfile, includeStamp);

    zip.file("xl/worksheets/sheet1.xml", s1Xml);
    zip.file("xl/worksheets/sheet2.xml", s2Xml);

    if (includeStamp && xlTpl.contractorStampRawBase64) {
      zip.file("xl/media/image1.png", xlTpl.contractorStampRawBase64, { base64: true });

      // Drawing 1 for Service Certificate (sheet1): Col H..J (col 7..9), rows 24..30 in each 32-row block
      const drawing1Xml = buildStampDrawingXml(scCount, 32, 7, 23, 9, 30);
      // Drawing 2 for Employment Card (sheet2): Col F..H (col 5..7), rows 14..20 in each 22-row block
      const drawing2Xml = buildStampDrawingXml(ecCount, 22, 5, 13, 7, 20);

      zip.file("xl/drawings/drawing1.xml", drawing1Xml);
      zip.file("xl/drawings/drawing2.xml", drawing2Xml);

      const drawingRelsXml =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>` +
        `</Relationships>`;
      zip.file("xl/drawings/_rels/drawing1.xml.rels", drawingRelsXml);
      zip.file("xl/drawings/_rels/drawing2.xml.rels", drawingRelsXml);

      zip.file(
        "xl/worksheets/_rels/sheet1.xml.rels",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>` +
        `</Relationships>`
      );
      zip.file(
        "xl/worksheets/_rels/sheet2.xml.rels",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing2.xml"/>` +
        `</Relationships>`
      );

      // Update [Content_Types].xml to declare png and drawings
      let ctXml = await zip.file("[Content_Types].xml").async("string");
      if (!ctXml.includes('Extension="png"')) {
        ctXml = ctXml.replace(
          "<Types ",
          '<Types '
        ).replace(
          "</Types>",
          '<Default Extension="png" ContentType="image/png"/>' +
          '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' +
          '<Override PartName="/xl/drawings/drawing2.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' +
          "</Types>"
        );
        zip.file("[Content_Types].xml", ctXml);
      }
    }

    return await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });
  }

  /**
   * Generate Updated Annexure .xlsx with NEW and LEFT tabs populated
   */
  function generateUpdatedAnnexureXlsx(currentAnnexure, newEmployees, leftEmployees, siteProfile) {
    const wb = window.XLSX.utils.book_new();

    // If we have the original workbook, keep its main report sheet
    if (currentAnnexure && currentAnnexure.workbook && currentAnnexure.mainSheetName) {
      const origMainWs = currentAnnexure.workbook.Sheets[currentAnnexure.mainSheetName];
      window.XLSX.utils.book_append_sheet(wb, origMainWs, currentAnnexure.mainSheetName);
    }

    // Build NEW sheet AOA
    const newHeader = [
      "UNITCODE", "UNITNAME", "Location", "DESINAME", "EMPCODE", "EMPNAME",
      "SR NO.", "DOJ", "SpouseName", "FatherName", "BANKNAME", "PAYMODE",
      "CARDACCNO", "PFNO", "ESINO", "WDay", "PayableDay", "Min.Wages", "GROSS",
      "EmpDOB", "EMPDOJ", "UANNUMBER", "AadharCardNo", "BankIFSCCode"
    ];
    const newAoa = [newHeader];
    for (const emp of newEmployees || []) {
      newAoa.push([
        (siteProfile && siteProfile.unitCode) || "",
        (siteProfile && siteProfile.profileName) || "",
        "-",
        emp.desig || "",
        emp.empCode || "",
        emp.empName || "",
        emp.srNo || "",
        window.AnnexureEngine.toDDMMYYYY(emp.doj) || "",
        emp.spouseName || "",
        emp.fatherName || "",
        emp.bankName || "",
        "NEFT",
        emp.bankAcc || "",
        emp.pfNo || "",
        emp.esiNo || "",
        emp.wDay || 0,
        emp.payableDay || 0,
        emp.minWages || 0,
        emp.gross || 0,
        window.AnnexureEngine.toDDMMYYYY(emp.dob) || "",
        window.AnnexureEngine.toDDMMYYYY(emp.empDoj || emp.doj) || "",
        emp.uan || "",
        emp.aadhar || "",
        emp.ifsc || ""
      ]);
    }
    const newWs = window.XLSX.utils.aoa_to_sheet(newAoa);
    window.XLSX.utils.book_append_sheet(wb, newWs, "NEW");

    // Build LEFT sheet AOA
    const leftHeader = [
      "UNITCODE", "UNITNAME", "Location", "DESINAME", "EMPCODE", "EMPNAME",
      "SR NO.", "DOJ", "LEFT DATE", "ACTUAL DAYS", "FatherName",
      "Min.Wages", "GROSS", "EmpDOB", "EMPDOJ"
    ];
    const leftAoa = [leftHeader];
    for (const emp of leftEmployees || []) {
      leftAoa.push([
        (siteProfile && siteProfile.unitCode) || "",
        (siteProfile && siteProfile.profileName) || "",
        "-",
        emp.desig || "",
        emp.empCode || "",
        emp.empName || "",
        emp.srNo || "",
        window.AnnexureEngine.toDDMMYYYY(emp.fromDate) || "",
        window.AnnexureEngine.toDDMMYYYY(emp.leftDate) || "",
        emp.actualDays || 0,
        emp.fatherName || "",
        emp.minWages || 0,
        emp.gross || 0,
        window.AnnexureEngine.toDDMMYYYY(emp.dob) || "",
        window.AnnexureEngine.toDDMMYYYY(emp.fromDate) || ""
      ]);
    }
    const leftWs = window.XLSX.utils.aoa_to_sheet(leftAoa);
    window.XLSX.utils.book_append_sheet(wb, leftWs, "LEFT");

    const outBuf = window.XLSX.write(wb, { bookType: "xlsx", type: "array" });
    return new Uint8Array(outBuf);
  }

  window.XlsxGenerator = {
    generateEmploymentAndServiceCertXlsx,
    generateUpdatedAnnexureXlsx
  };
})();
