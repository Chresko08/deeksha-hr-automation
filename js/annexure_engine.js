/**
 * Annexure Parser, Diff Engine & Smart Field Inference
 * Handles .xlsx and .xls files, normalizes column headers, diffs Current vs Previous Month
 * Annexures by EMPCODE, extracts existing NEW/LEFT sheets, and computes smart defaults.
 */
(function () {
  "use strict";

  const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
  const MS_PER_DAY = 86400000;

  /**
   * Convert an Excel serial number or date string into DD/MM/YYYY
   */
  function toDDMMYYYY(val) {
    if (val === null || val === undefined || val === "") return "";
    if (typeof val === "number" && val > 15000 && val < 90000) {
      const dt = new Date(EXCEL_EPOCH_MS + Math.round(val) * MS_PER_DAY);
      const dd = String(dt.getUTCDate()).padStart(2, "0");
      const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
      const yyyy = dt.getUTCFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }
    const str = String(val).trim();
    if (!str || str === "-" || str.toUpperCase() === "NA" || str.toUpperCase() === "NONE") return "";

    // Check if numeric string representing Excel serial
    if (/^\d{5}(\.\d+)?$/.test(str)) {
      const serial = Math.round(parseFloat(str));
      if (serial > 15000 && serial < 90000) {
        return toDDMMYYYY(serial);
      }
    }

    // Handle DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY or DD.MM.YYYY
    const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
    if (dmyMatch) {
      let dd = parseInt(dmyMatch[1], 10);
      let mm = parseInt(dmyMatch[2], 10);
      let yyyy = parseInt(dmyMatch[3], 10);
      if (yyyy < 100) yyyy += 2000;
      if (mm > 12 && dd <= 12) {
        // Swapped MM/DD/YYYY fallback if month > 12
        const tmp = dd;
        dd = mm;
        mm = tmp;
      }
      return `${String(dd).padStart(2, "0")}/${String(mm).padStart(2, "0")}/${yyyy}`;
    }

    // Handle YYYY-MM-DD
    const ymdMatch = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
    if (ymdMatch) {
      const yyyy = ymdMatch[1];
      const mm = String(parseInt(ymdMatch[2], 10)).padStart(2, "0");
      const dd = String(parseInt(ymdMatch[3], 10)).padStart(2, "0");
      return `${dd}/${mm}/${yyyy}`;
    }

    // Handle typo like 26/082026
    const typoMatch = str.match(/^(\d{2})\/(\d{2})(\d{4})$/);
    if (typoMatch) {
      return `${typoMatch[1]}/${typoMatch[2]}/${typoMatch[3]}`;
    }

    return str;
  }

  /**
   * Convert DD/MM/YYYY string or serial into Excel serial integer (or null if invalid)
   */
  function toExcelSerial(val) {
    if (val === null || val === undefined || val === "") return null;
    if (typeof val === "number" && val > 15000 && val < 90000) {
      return Math.round(val);
    }
    const norm = toDDMMYYYY(val);
    const m = norm.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return null;
    const dd = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    const yyyy = parseInt(m[3], 10);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const utc = Date.UTC(yyyy, mm - 1, dd);
    return Math.round((utc - EXCEL_EPOCH_MS) / MS_PER_DAY);
  }

  /**
   * Parse DD/MM/YYYY into { dd, mm, yyyy }
   */
  function parseDMY(val) {
    const norm = toDDMMYYYY(val);
    const m = norm.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return null;
    return {
      dd: parseInt(m[1], 10),
      mm: parseInt(m[2], 10),
      yyyy: parseInt(m[3], 10)
    };
  }

  function daysInMonth(mm, yyyy) {
    return new Date(Date.UTC(yyyy, mm, 0)).getUTCDate();
  }

  function normalizeHeader(h) {
    return String(h || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }

  /**
   * Map a row array using a header map
   */
  function extractRowFields(rowArr, colMap) {
    function get(keys, defVal = "") {
      for (const k of keys) {
        const idx = colMap[k];
        if (idx !== undefined && rowArr[idx] !== undefined && rowArr[idx] !== null && rowArr[idx] !== "") {
          return rowArr[idx];
        }
      }
      return defVal;
    }

    const empCode = String(get(["EMPCODE", "EMPLOYEECODE", "CODE"])).trim();
    const empName = String(get(["EMPNAME", "EMPLOYEENAME", "NAME", "WORKMANNAME"])).trim().replace(/\s+/g, " ");
    const unitCode = String(get(["UNITCODE", "UNIT"])).trim();
    const unitName = String(get(["UNITNAME", "SITENAME", "CLIENTNAME"])).trim().replace(/\s+/g, " ");
    const location = String(get(["LOCATION", "NATUREOFWORK"])).trim();
    const desig = String(get(["DESINAME", "DESIGNATION", "NATUREOFEMPLOYMENT"])).trim().replace(/\s+/g, " ");

    const srNoRaw = get(["SRNO", "SNO", "SERIALNO"], "");
    const srNo = srNoRaw !== "" && !isNaN(Number(srNoRaw)) ? Number(srNoRaw) : "";

    const dojCol = toDDMMYYYY(get(["DOJ"], ""));
    const empDojCol = toDDMMYYYY(get(["EMPDOJ", "DATEOFJOINING", "JOININGDATE"], ""));
    const leftDateCol = toDDMMYYYY(get(["LEFTDATE", "EXITDATE", "TODATE", "DOL"], ""));
    const dob = toDDMMYYYY(get(["EMPDOB", "DOB", "DATEOFBIRTH"], ""));

    const fatherNameRaw = String(get(["FATHERNAME", "FATHERSNAME", "FATHERHUSBANDNAME"], "")).trim().replace(/\s+/g, " ");
    const spouseNameRaw = String(get(["SPOUSENAME", "SPOUSE", "HUSBANDNAME"], "")).trim().replace(/\s+/g, " ");

    const cleanFather = ["-", "NA", "N/A", "NONE"].includes(fatherNameRaw.toUpperCase()) ? "" : fatherNameRaw;
    const cleanSpouse = ["-", "NA", "N/A", "NONE"].includes(spouseNameRaw.toUpperCase()) ? "" : spouseNameRaw;

    const wDay = Number(get(["WDAY", "WORKDAYS"], 0)) || 0;
    const payableDay = Number(get(["PAYABLEDAY", "ACTUALDAYS", "DAYSWORKED"], wDay)) || wDay || 0;
    const actualDaysCol = get(["ACTUALDAYS"], "");
    const actualDays = actualDaysCol !== "" && !isNaN(Number(actualDaysCol)) ? Number(actualDaysCol) : payableDay;

    const minWages = Number(get(["MINWAGES", "MINWAGE", "BASICDA", "WAGERATE"], 0)) || 0;
    const gross = Number(get(["GROSS", "GROSSSALARY", "RATEOFWAGES"], minWages)) || minWages || 0;

    const bankName = String(get(["BANKNAME", "BANK"], "")).trim();
    const bankAcc = String(get(["CARDACCNO", "BANKACCNO", "ACCOUNTNO", "ACCNO"], "")).trim();
    const ifsc = String(get(["BANKIFSCCODE", "IFSCCODE", "IFSC"], "")).trim();
    const pfNo = String(get(["PFNO", "PFNUMBER"], "")).trim();
    const esiNo = String(get(["ESINO", "ESINUMBER"], "")).trim();
    const uan = String(get(["UANNUMBER", "UAN", "UANNO"], "")).trim();
    const aadhar = String(get(["AADHARCARDNO", "AADHARNO", "AADHAAR", "AADHAR"], "")).trim();
    const salMonth = Number(get(["SALMONTH", "MONTH"], 0)) || 0;
    const salYear = Number(get(["SALYEAR", "YEAR"], 0)) || 0;

    return {
      unitCode,
      unitName,
      location,
      desig,
      empCode,
      empName,
      srNo,
      dojCol,
      empDoj: empDojCol || dojCol,
      leftDateCol,
      actualDays,
      dob,
      fatherName: cleanFather,
      spouseName: cleanSpouse,
      wDay,
      payableDay,
      minWages,
      gross,
      bankName,
      bankAcc: bankAcc === "0" ? "" : bankAcc,
      ifsc: ifsc === "0" ? "" : ifsc,
      pfNo: pfNo === "0" ? "" : pfNo,
      esiNo: esiNo === "0" ? "" : esiNo,
      uan: uan === "0" ? "" : uan,
      aadhar: aadhar === "0" ? "" : aadhar,
      salMonth,
      salYear,
      rawRow: rowArr
    };
  }

  /**
   * Infer Gender ("Male" or "Female") from Designation and Name
   */
  function inferGender(desig, empName) {
    const d = String(desig || "").toUpperCase();
    if (d.includes("LADY") || d.includes("FEMALE") || d.includes("WOMAN") || d.includes("GIRL")) {
      return "Female";
    }
    if (d.includes("BOY") || d.includes("MALE") || d.includes("MAN") || d.includes("GENT")) {
      return "Male";
    }
    const n = String(empName || "").toUpperCase();
    const femaleIndicators = ["DEVI", "KHATUN", "BIBI", "KUMARI", "BEGUM", "BAI", "KAUR", "LATA", "REENA", "SEEMA", "POOJA", "SUNITA", "ANITA", "GEETA", "NEHA", "PRIYA", "KAJAL", "BHARTI", "SUSHMA", "SANGITA", "SHASI", "LAXMI", "MANGALA", "PARBINA", "BISAKHA"];
    for (const kw of femaleIndicators) {
      if (n.split(/\s+/).includes(kw) || n.endsWith(" " + kw)) {
        return "Female";
      }
    }
    return "Male";
  }

  /**
   * Infer Marital Status ("Married" or "Unmarried") from SpouseName & Employee Name
   */
  function inferMaritalStatus(spouseName, empName) {
    const sp = String(spouseName || "").trim().toUpperCase();
    const emp = String(empName || "").trim().toUpperCase();
    if (!sp || sp === "-" || sp === "NA" || sp === "N/A" || sp === "NONE" || sp === "UNMARRIED" || sp === "0") {
      return "Unmarried";
    }
    // Notice in LEFT sheet sometimes SpouseName was accidentally set to EMPNAME
    if (sp === emp) {
      return "Unmarried";
    }
    return "Married";
  }

  /**
   * Compute smart Site Joining Date (DOJ) for a NEW employee on a site
   */
  function resolveNewEmployeeDoj(emp, salMonth, salYear) {
    // 1. If explicit DOJ column was already filled in the NEW sheet, use it
    if (emp.dojCol) {
      const parsedEmpDoj = parseDMY(emp.empDoj);
      const parsedDojCol = parseDMY(emp.dojCol);
      const isTransfer = Boolean(
        parsedEmpDoj &&
        parsedDojCol &&
        (parsedEmpDoj.mm !== parsedDojCol.mm || parsedEmpDoj.yyyy !== parsedDojCol.yyyy)
      );
      return { doj: emp.dojCol, transferFlag: isTransfer };
    }

    // 2. Check if EMPDOJ is in the current salary month & year
    const m = salMonth || 11;
    const y = salYear || 2026;
    const parsed = parseDMY(emp.empDoj);
    if (parsed && parsed.mm === m && parsed.yyyy === y) {
      return { doj: emp.empDoj, transferFlag: false };
    }

    // 3. Employee has an older EMPDOJ (transferred from another site/unit!)
    // Estimate joining date in the current salary month from PayableDay / WDay
    const maxDays = daysInMonth(m, y);
    const worked = emp.payableDay || emp.wDay || 1;
    let estDay = 1;
    if (worked > 0 && worked < maxDays) {
      estDay = Math.max(1, maxDays - worked + 1);
    }
    const estDoj = `${String(estDay).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
    return {
      doj: estDoj,
      transferFlag: true
    };
  }

  /**
   * Compute smart From Date and Left Date (To Date) for a LEFT employee
   */
  function resolveLeftEmployeeDates(emp, prevRecord, salMonth, salYear) {
    const fromDate = (prevRecord && prevRecord.doj) || emp.dojCol || emp.empDoj || "";
    const srNo = (prevRecord && prevRecord.srNo) || emp.srNo || "";
    const actualDays = emp.actualDays || emp.payableDay || emp.wDay || 1;

    if (emp.leftDateCol) {
      return { srNo, fromDate, leftDate: emp.leftDateCol, actualDays };
    }

    // Estimate Left Date from FromDate and Actual Days Worked in the exit month (emp.salMonth / salYear)
    const exitM = emp.salMonth || salMonth || 10;
    const exitY = emp.salYear || salYear || 2026;
    const maxD = daysInMonth(exitM, exitY);
    const parsedFrom = parseDMY(fromDate);

    let exitDay = Math.min(maxD, Math.max(1, actualDays));
    if (parsedFrom && parsedFrom.mm === exitM && parsedFrom.yyyy === exitY) {
      // Joined and left in the same month (e.g. From 12/10/2026 + 1 day = 13/10/2026)
      exitDay = Math.min(maxD, parsedFrom.dd + actualDays);
    }
    const leftDate = `${String(exitDay).padStart(2, "0")}/${String(exitM).padStart(2, "0")}/${exitY}`;
    return { srNo, fromDate, leftDate, actualDays };
  }

  /**
   * Parse a SheetJS worksheet into header map + structured rows
   */
  function parseSheetRows(ws) {
    const aoa = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
    if (!aoa || aoa.length === 0) return { headerRow: [], colMap: {}, rows: [] };

    // Find the header row (within first 5 rows that contains EMPCODE or EMPNAME)
    let headerRowIdx = 0;
    for (let i = 0; i < Math.min(5, aoa.length); i++) {
      const normRow = (aoa[i] || []).map(normalizeHeader);
      if (normRow.includes("EMPCODE") || normRow.includes("EMPNAME")) {
        headerRowIdx = i;
        break;
      }
    }

    const headerRow = aoa[headerRowIdx] || [];
    const colMap = {};
    headerRow.forEach((cellVal, idx) => {
      const norm = normalizeHeader(cellVal);
      if (norm && colMap[norm] === undefined) {
        colMap[norm] = idx;
      }
    });

    const rows = [];
    for (let r = headerRowIdx + 1; r < aoa.length; r++) {
      const rowArr = aoa[r];
      if (!rowArr || rowArr.length === 0) continue;
      const item = extractRowFields(rowArr, colMap);
      if (item.empCode || item.empName) {
        rows.push(item);
      }
    }

    return { headerRow, colMap, rows };
  }

  /**
   * Parse an uploaded Annexure workbook (.xlsx or .xls)
   */
  async function parseAnnexureWorkbook(arrayBuffer, fileName) {
    const wb = window.XLSX.read(arrayBuffer, { type: "array", cellFormula: false, raw: true });
    let mainSheetName = wb.SheetNames[0];
    let newSheetName = null;
    let leftSheetName = null;

    for (const sName of wb.SheetNames) {
      const u = sName.trim().toUpperCase();
      if (u === "NEW" || u.startsWith("NEW ")) {
        newSheetName = sName;
      } else if (u === "LEFT" || u.startsWith("LEFT ")) {
        leftSheetName = sName;
      } else if (u.includes("REPORT") || u.includes("ANNEX") || u.includes("SALARY") || u.includes("SHEET1")) {
        mainSheetName = sName;
      }
    }

    const mainParsed = parseSheetRows(wb.Sheets[mainSheetName]);
    const newParsed = newSheetName ? parseSheetRows(wb.Sheets[newSheetName]) : null;
    const leftParsed = leftSheetName ? parseSheetRows(wb.Sheets[leftSheetName]) : null;

    // Group main rows by unitCode
    const unitsMap = new Map();
    let detectedMonth = 0;
    let detectedYear = 0;

    for (const row of mainParsed.rows) {
      if (!detectedMonth && row.salMonth) detectedMonth = row.salMonth;
      if (!detectedYear && row.salYear) detectedYear = row.salYear;
      const uCode = row.unitCode || "ALL";
      if (!unitsMap.has(uCode)) {
        unitsMap.set(uCode, {
          unitCode: uCode,
          unitName: row.unitName || `Unit ${uCode}`,
          location: row.location || "",
          employees: []
        });
      }
      unitsMap.get(uCode).employees.push(row);
    }

    // Also check if the xlsx file has an embedded externalLink1.xml with cached previous month rows
    const cachedExternalRows = await extractCachedExternalLinkRows(arrayBuffer);

    return {
      fileName,
      workbook: wb,
      mainSheetName,
      mainHeaderRow: mainParsed.headerRow,
      mainRows: mainParsed.rows,
      units: Array.from(unitsMap.values()).sort((a, b) => Number(a.unitCode) - Number(b.unitCode)),
      hasNewSheet: Boolean(newParsed && newParsed.rows.length > 0),
      hasLeftSheet: Boolean(leftParsed && leftParsed.rows.length > 0),
      newSheetRows: newParsed ? newParsed.rows : [],
      leftSheetRows: leftParsed ? leftParsed.rows : [],
      cachedExternalRows,
      salMonth: detectedMonth || 11,
      salYear: detectedYear || 2026
    };
  }

  /**
   * Extract cached previous-month employee codes/names from xl/externalLinks/externalLink1.xml if present
   */
  async function extractCachedExternalLinkRows(arrayBuffer) {
    try {
      const zip = await window.JSZip.loadAsync(arrayBuffer);
      const extFile = zip.file("xl/externalLinks/externalLink1.xml");
      if (!extFile) return [];
      const xmlText = await extFile.async("string");
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, "application/xml");
      const rowEls = doc.getElementsByTagName("row");
      const result = [];
      for (let i = 0; i < rowEls.length; i++) {
        const cells = rowEls[i].getElementsByTagName("cell");
        let empCode = "";
        let empName = "";
        for (let j = 0; j < cells.length; j++) {
          const rAttr = cells[j].getAttribute("r") || "";
          const vEl = cells[j].getElementsByTagName("v")[0];
          const val = vEl ? vEl.textContent.trim() : "";
          if (rAttr.startsWith("E")) empCode = val;
          if (rAttr.startsWith("F")) empName = val;
        }
        if (empCode) {
          result.push({ empCode, empName });
        }
      }
      return result;
    } catch (_) {
      return [];
    }
  }

  /**
   * Parse an optional Previous Month Site File (Employment Card & Service Certificate .xlsx or .xls)
   * Extracts:
   * - Site headers (Contractor, Establishment, Principal Employer, Location, Form Nos, Wage Divisor)
   * - Highest existing Register Sr. No. (so NEW joiners start at maxSrNo + 1)
   * - Historical Employee Map (Name -> { srNo, doj }) for matching LEFT employees
   */
  function parsePreviousSiteFile(arrayBuffer, fileName) {
    const wb = window.XLSX.read(arrayBuffer, { type: "array", cellFormula: true, raw: true });
    const extractedProfile = {};
    let maxSrNo = 0;
    const historyByName = {};

    for (const sName of wb.SheetNames) {
      const u = sName.toUpperCase();
      const ws = wb.Sheets[sName];
      const aoa = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });

      if (u.includes("EMPLOYMENT") || u.includes("EMPLOYEEMENT") || u.includes("CARD")) {
        for (let r = 0; r < aoa.length; r++) {
          const row = aoa[r] || [];
          const aVal = String(row[0] || "").trim();
          if (aVal.startsWith("FORM") && !extractedProfile.ecFormNo) {
            extractedProfile.ecFormNo = aVal;
          } else if (aVal.includes("Name & Address Of Contractor") && !extractedProfile.contractor) {
            extractedProfile.contractor = aVal.split(/[-_]/).slice(1).join("-").trim();
          } else if (aVal.includes("Name & Location Of Work") && !extractedProfile.workLocation) {
            extractedProfile.workLocation = aVal.split(/[-_]/).slice(1).join("-").trim();
          } else if (aVal.includes("Name & Address of Establishment") && !extractedProfile.establishment) {
            extractedProfile.establishment = aVal.replace(/^Name\s*&\s*Address\s*of\s*Establishment\s*in\/under\s*which\s*contract\s*is\s*carried\s*on[\s\-_:]*/i, "").trim();
          } else if (aVal.includes("Principal Employer") && !extractedProfile.principalEmployer) {
            extractedProfile.principalEmployer = aVal.split(/[-_]/).slice(1).join("-").trim();
          } else if (aVal.includes("Name of the") && aVal.includes("Workman")) {
            // Next row has employee details
            const dataRow = aoa[r + 1] || [];
            const empName = String(dataRow[0] || "").trim().replace(/\s+/g, " ");
            const srNo = Number(dataRow[1]);
            const doj = toDDMMYYYY(dataRow[5]);
            if (!isNaN(srNo) && srNo > maxSrNo && srNo < 50000) {
              maxSrNo = srNo;
            }
            if (empName && !empName.startsWith("#")) {
              historyByName[empName.toUpperCase()] = {
                srNo: !isNaN(srNo) ? srNo : "",
                doj: doj || ""
              };
            }
          }
        }
      } else if (u.includes("SERVICE") || u.includes("SERTIFICATE") || u.includes("CERTIFICATE")) {
        for (let r = 0; r < aoa.length; r++) {
          const row = aoa[r] || [];
          const aVal = String(row[0] || "").trim();
          const gVal = String(row[6] || "").trim();
          if (aVal.startsWith("FORM") && !extractedProfile.scFormNo) {
            extractedProfile.scFormNo = aVal;
          } else if (aVal.includes("Name and Address of Contractor") && gVal && !extractedProfile.contractor) {
            extractedProfile.contractor = gVal;
          } else if (aVal.includes("Name and Address of the Establishment") && gVal && !extractedProfile.establishment) {
            extractedProfile.establishment = gVal.replace(/^Name\s*&\s*Address\s*of\s*Establishment\s*in\/under\s*which\s*contract\s*is\s*carried\s*on[\s\-_:]*/i, "").trim();
          } else if (aVal.includes("Nature and location of Work") && gVal && !extractedProfile.workLocation) {
            extractedProfile.workLocation = gVal;
          } else if (aVal.includes("Principal Employer") && gVal && !extractedProfile.principalEmployer) {
            extractedProfile.principalEmployer = gVal;
          }
        }
        // Check formula in G23 or G24 for 30 vs 30.5 divisor
        for (const cellKey of Object.keys(ws)) {
          if (cellKey.startsWith("G") && ws[cellKey] && ws[cellKey].f) {
            if (ws[cellKey].f.includes("30.5")) {
              extractedProfile.wageDivisor = 30.5;
              break;
            } else if (ws[cellKey].f.includes("/30*")) {
              extractedProfile.wageDivisor = 30;
              break;
            }
          }
        }
      }
    }

    return {
      fileName,
      extractedProfile,
      nextStartSrNo: maxSrNo > 0 ? maxSrNo + 1 : null,
      historyByName
    };
  }

  /**
   * Build the final editable NEW and LEFT lists given Current Annexure, optional Previous Annexure,
   * selected Unit Code, starting Sr. No., and optional Previous Site File history.
   */
  function buildNewAndLeftLists({
    currentAnnexure,
    previousAnnexure,
    unitCode,
    useExistingNewLeftSheets,
    startSrNo,
    previousSiteData
  }) {
    const salMonth = currentAnnexure.salMonth || 11;
    const salYear = currentAnnexure.salYear || 2026;
    const historyByName = (previousSiteData && previousSiteData.historyByName) || {};

    let rawNewRows = [];
    let rawLeftRows = [];

    if (useExistingNewLeftSheets && (currentAnnexure.hasNewSheet || currentAnnexure.hasLeftSheet)) {
      rawNewRows = currentAnnexure.newSheetRows.filter(
        (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
      );
      rawLeftRows = currentAnnexure.leftSheetRows.filter(
        (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
      );
    } else if (previousAnnexure) {
      // Compare Current Annexure vs Previous Annexure for selected Unit
      const currUnitRows = currentAnnexure.mainRows.filter(
        (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
      );
      const prevUnitRows = previousAnnexure.mainRows.filter(
        (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
      );

      const prevCodes = new Set(prevUnitRows.map((r) => r.empCode));
      const currCodes = new Set(currUnitRows.map((r) => r.empCode));

      rawNewRows = currUnitRows.filter((r) => !prevCodes.has(r.empCode));
      rawLeftRows = prevUnitRows.filter((r) => !currCodes.has(r.empCode));
    } else {
      // Fallback: if single annexure has NEW/LEFT sheets for this unit, use them
      const matchingNew = currentAnnexure.newSheetRows.filter(
        (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
      );
      const matchingLeft = currentAnnexure.leftSheetRows.filter(
        (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
      );
      if (matchingNew.length > 0 || matchingLeft.length > 0) {
        rawNewRows = matchingNew;
        rawLeftRows = matchingLeft;
      } else {
        // Check if currentAnnexure has cached externalLink rows (like Unit 851 in NOV ANNEXURE 2026.xlsx)
        const currUnitRows = currentAnnexure.mainRows.filter(
          (r) => !unitCode || unitCode === "ALL" || r.unitCode === String(unitCode)
        );
        if (currentAnnexure.cachedExternalRows && currentAnnexure.cachedExternalRows.length > 0) {
          const prevCodes = new Set(currentAnnexure.cachedExternalRows.map((r) => r.empCode));
          const overlap = currUnitRows.filter((r) => prevCodes.has(r.empCode));
          if (overlap.length > 0) {
            rawNewRows = currUnitRows.filter((r) => !prevCodes.has(r.empCode));
          } else {
            rawNewRows = currUnitRows;
          }
        } else {
          rawNewRows = currUnitRows;
        }
      }
    }

    // Determine initial Sr. No.
    let currentSr = Number(startSrNo) || 1;
    if (!startSrNo && rawNewRows.length > 0 && rawNewRows[0].srNo) {
      currentSr = Number(rawNewRows[0].srNo);
    }

    const newEmployees = rawNewRows.map((emp, idx) => {
      const resolvedDoj = resolveNewEmployeeDoj(emp, salMonth, salYear);
      const assignedSr = emp.srNo ? Number(emp.srNo) : currentSr + idx;
      return {
        srNo: assignedSr,
        empCode: emp.empCode,
        empName: emp.empName,
        desig: emp.desig,
        doj: resolvedDoj.doj,
        empDoj: emp.empDoj,
        dob: emp.dob,
        fatherName: emp.fatherName || emp.spouseName || "",
        spouseName: emp.spouseName || "",
        gender: inferGender(emp.desig, emp.empName),
        maritalStatus: inferMaritalStatus(emp.spouseName, emp.empName),
        minWages: emp.minWages,
        gross: emp.gross,
        wDay: emp.wDay,
        payableDay: emp.payableDay,
        pfNo: emp.pfNo,
        esiNo: emp.esiNo,
        uan: emp.uan,
        bankName: emp.bankName,
        bankAcc: emp.bankAcc,
        ifsc: emp.ifsc,
        aadhar: emp.aadhar,
        transferFlag: resolvedDoj.transferFlag,
        rawRow: emp.rawRow
      };
    });

    const leftEmployees = rawLeftRows.map((emp) => {
      const prevRec = historyByName[emp.empName.toUpperCase()] || null;
      const resolvedLeft = resolveLeftEmployeeDates(emp, prevRec, salMonth, salYear);
      return {
        srNo: resolvedLeft.srNo,
        empCode: emp.empCode,
        empName: emp.empName,
        desig: emp.desig,
        dob: emp.dob,
        fatherName: emp.fatherName || emp.spouseName || "",
        fromDate: resolvedLeft.fromDate,
        leftDate: resolvedLeft.leftDate,
        actualDays: resolvedLeft.actualDays,
        gross: emp.gross,
        minWages: emp.minWages,
        rawRow: emp.rawRow
      };
    });

    return {
      newEmployees,
      leftEmployees
    };
  }

  window.AnnexureEngine = {
    toDDMMYYYY,
    toExcelSerial,
    parseDMY,
    inferGender,
    inferMaritalStatus,
    parseAnnexureWorkbook,
    parsePreviousSiteFile,
    buildNewAndLeftLists
  };
})();
