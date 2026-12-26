/**
 * Surgical OOXML .docx Generator for:
 * 1. PF Form 11 Declaration Form (1 page per NEW employee, preserving EPFO logo & Bala signature/seal)
 * 2. Appointment Letters (1 page per NEW employee, preserving letterhead & management signature/stamp)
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
   * Make drawing docPr IDs unique per block so Microsoft Word never warns about duplicate IDs
   */
  function uniquifyDrawingIds(blockXml, blockIdx) {
    let counter = 1;
    const baseId = (blockIdx + 1) * 100;
    return blockXml.replace(/(<wp:docPr\b[^>]*?\bid=")d*(")/g, function (_m, p1, p2) {
      return p1 + (baseId + counter++) + p2;
    }).replace(/(<ns3:docPr\b[^>]*?\bid=")\d+(")/g, function (_m, p1, p2) {
      return p1 + (baseId + counter++) + p2;
    });
  }

  /**
   * Generate PF Form 11 Declaration .docx (Uint8Array)
   */
  async function generatePfForm11Docx(newEmployees, siteProfile) {
    const tpl = window.HR_TEMPLATES_BUNDLE.pfForm11;
    const zip = await window.JSZip.loadAsync(tpl.zipBase64, { base64: true });

    const blocks = [];
    const list = newEmployees && newEmployees.length > 0 ? newEmployees : [];

    for (let i = 0; i < list.length; i++) {
      const emp = list[i];
      const isLast = i === list.length - 1;
      let xml = isLast ? tpl.lastBlockXml : tpl.blockXml;

      const doj = window.AnnexureEngine.toDDMMYYYY(emp.doj) || "";
      const dob = window.AnnexureEngine.toDDMMYYYY(emp.dob) || "";
      const fatherOrSpouse = emp.fatherName || emp.spouseName || "";
      const gender = emp.gender || window.AnnexureEngine.inferGender(emp.desig, emp.empName);
      const marital = emp.maritalStatus || window.AnnexureEngine.inferMaritalStatus(emp.spouseName, emp.empName);

      xml = xml
        .replace(/\{\{EMP_CODE\}\}/g, escapeXml(emp.empCode || ""))
        .replace(/\{\{EMP_NAME\}\}/g, escapeXml(emp.empName || ""))
        .replace(/\{\{FATHER_NAME\}\}/g, escapeXml(fatherOrSpouse))
        .replace(/\{\{DOB\}\}/g, escapeXml(dob))
        .replace(/\{\{GENDER\}\}/g, escapeXml(gender))
        .replace(/\{\{MARITAL_STATUS\}\}/g, escapeXml(marital))
        .replace(/\{\{UAN\}\}/g, escapeXml(emp.uan || ""))
        .replace(/\{\{BANK_ACC\}\}/g, escapeXml(emp.bankAcc || ""))
        .replace(/\{\{IFSC\}\}/g, escapeXml(emp.ifsc || ""))
        .replace(/\{\{AADHAR\}\}/g, escapeXml(emp.aadhar || ""))
        .replace(/\{\{DOJ\}\}/g, escapeXml(doj))
        .replace(/\{\{PF_NO\}\}/g, escapeXml(emp.pfNo || ""))
        .replace(/\{\{PLACE\}\}/g, escapeXml(""));

      xml = uniquifyDrawingIds(xml, i);
      blocks.push(xml);
    }

    const fullDocXml = tpl.headerXml + blocks.join("") + tpl.footerXml;
    zip.file("word/document.xml", fullDocXml);

    return await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });
  }

  /**
   * Generate Appointment Letters .docx (Uint8Array)
   */
  async function generateAppointmentLetterDocx(newEmployees, siteProfile) {
    const tpl = window.HR_TEMPLATES_BUNDLE.appointmentLetter;
    const zip = await window.JSZip.loadAsync(tpl.zipBase64, { base64: true });

    const blocks = [];
    const list = newEmployees && newEmployees.length > 0 ? newEmployees : [];
    const siteName = (siteProfile && siteProfile.appointmentSiteName) || "RMZ INFINITY GURUGRAM";
    const city = (siteProfile && siteProfile.appointmentCity) || "GURUGRAM";

    for (let i = 0; i < list.length; i++) {
      const emp = list[i];
      let xml = i === 0 ? tpl.firstBlockXml : tpl.nextBlockXml;

      const doj = window.AnnexureEngine.toDDMMYYYY(emp.doj) || "";
      const gross = emp.gross || emp.minWages || "";

      xml = xml
        .replace(/\{\{DOJ\}\}/g, escapeXml(doj))
        .replace(/\{\{EMP_NAME\}\}/g, escapeXml(emp.empName || ""))
        .replace(/\{\{DESIG\}\}/g, escapeXml(emp.desig || ""))
        .replace(/\{\{GROSS\}\}/g, escapeXml(gross))
        .replace(/\{\{SITE_NAME\}\}/g, escapeXml(siteName))
        .replace(/\{\{CITY\}\}/g, escapeXml(city));

      xml = uniquifyDrawingIds(xml, i);
      blocks.push(xml);
    }

    const fullDocXml = tpl.headerXml + blocks.join("") + tpl.footerXml;
    zip.file("word/document.xml", fullDocXml);

    return await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });
  }

  window.DocxGenerator = {
    generatePfForm11Docx,
    generateAppointmentLetterDocx
  };
})();
