/**
 * 1-Page-Per-Employee Vector PDF Generator (using jsPDF)
 * Dedicates exactly 1 A4 page per employee for:
 * 1. Employment Cards PDF (1 page per NEW employee)
 * 2. Service Certificates PDF (1 page per LEFT employee)
 * 3. PF Form 11 Declaration PDF (1 page per NEW employee)
 * 4. Appointment Letters PDF (1 page per NEW employee)
 */
(function () {
  "use strict";

  function getJsPDF() {
    if (window.jspdf && window.jspdf.jsPDF) {
      return window.jspdf.jsPDF;
    }
    throw new Error("jsPDF library not loaded");
  }

  function safeAddImage(doc, dataUri, format, x, y, w, h) {
    if (!dataUri) return;
    try {
      doc.addImage(dataUri, format, x, y, w, h, undefined, "FAST");
    } catch (_) {
      // ignore image decode fallback
    }
  }

  function drawWrappedText(doc, text, x, y, maxWidth, lineHeight) {
    const lines = doc.splitTextToSize(String(text || ""), maxWidth);
    doc.text(lines, x, y);
    return lines.length * lineHeight;
  }

  /**
   * 1. Generate Employment Cards PDF — 1 dedicated A4 page per NEW employee
   */
  function generateEmploymentCardPdf(newEmployees, siteProfile) {
    const jsPDF = getJsPDF();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const list = newEmployees && newEmployees.length > 0 ? newEmployees : [];
    const imgs = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.images) || {};

    const ecFormNo = (siteProfile && siteProfile.ecFormNo) || "FORM - XIV";
    const contractor = (siteProfile && siteProfile.contractor) || "S.K.Facility Management Services Pvt.Ltd.";
    const workLocation = (siteProfile && siteProfile.workLocation) || "HOUSEKEEPING & MAINTENANCE SERVICES";
    const establishment = (siteProfile && siteProfile.establishment) || "M/S Jones Lang LaSalle property Consultants India Pvt.LTd, 8th Floor Block B-3 DLF World Tech park DLF IT SEZ Silokhera, Sec 30, Gurgaon Haryana 122001";
    const principalEmployer = (siteProfile && siteProfile.principalEmployer) || "";

    const count = Math.max(1, list.length);
    for (let i = 0; i < count; i++) {
      if (i > 0) doc.addPage("a4", "portrait");
      const emp = list[i] || { srNo: "", empName: "", desig: "", minWages: "", doj: "" };
      const doj = window.AnnexureEngine.toDDMMYYYY(emp.doj) || "";
      const wage = emp.minWages || emp.gross || "";

      // Outer border
      const left = 12;
      const top = 16;
      const width = 186;
      const height = 165;
      doc.setLineWidth(0.5);
      doc.setDrawColor(20, 20, 20);
      doc.rect(left, top, width, height);

      // Header row
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(ecFormNo, left + 4, top + 8);
      doc.setFontSize(13);
      doc.text("EMPLOYMENT CARD", left + width / 2, top + 8, { align: "center" });
      doc.setFontSize(10);
      doc.text(String(i + 1), left + width - 6, top + 8, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("[See Rule 75 ]", left + width / 2, top + 14, { align: "center" });

      doc.setLineWidth(0.25);
      doc.line(left, top + 17, left + width, top + 17);

      // Site Metadata Block
      let curY = top + 23;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      curY += drawWrappedText(doc, `Name & Address Of Contractor - ${contractor}`, left + 3, curY, width - 6, 4.5) + 2;
      curY += drawWrappedText(doc, `Name & Location Of Work - ${workLocation}`, left + 3, curY, width - 6, 4.5) + 2;
      curY += drawWrappedText(doc, `Name & Address of Establishment in/under which Contract is Carried on - ${establishment}`, left + 3, curY, width - 6, 4.5) + 2;
      curY += drawWrappedText(doc, `Name & Address of the Principal Employer - ${principalEmployer}`, left + 3, curY, width - 6, 4.5) + 3;

      // Table Grid
      const tblTop = Math.max(top + 64, curY);
      const headerH = 22;
      const bodyH = 48;
      // 8 Columns: Name(34), SrNo(18), Desig(26), WageRate(24), WagePeriod(20), PeriodOfEmp(24), Remarks(18), Signature(22) = 186mm
      const colWidths = [34, 18, 26, 24, 20, 24, 18, 22];
      const headers = [
        "Name of the Workman",
        "Sr.No. in the register of workman employed",
        "Nature of Employment / Designation",
        "Wage rate (with particular unit, in case of piece work)",
        "Wage period",
        "Period of Employment",
        "Remarks",
        "Signature"
      ];

      doc.setLineWidth(0.35);
      doc.rect(left, tblTop, width, headerH + bodyH);
      doc.line(left, tblTop + headerH, left + width, tblTop + headerH);

      let cx = left;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      for (let c = 0; c < colWidths.length; c++) {
        const cw = colWidths[c];
        if (c > 0) {
          doc.line(cx, tblTop, cx, tblTop + headerH + bodyH);
        }
        const hLines = doc.splitTextToSize(headers[c], cw - 2);
        doc.text(hLines, cx + cw / 2, tblTop + 5, { align: "center" });
        cx += cw;
      }

      // Data row values
      const vals = [
        String(emp.empName || ""),
        String(emp.srNo || ""),
        String(emp.desig || ""),
        String(wage),
        "MONTHLY",
        String(doj),
        "",
        ""
      ];
      cx = left;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      for (let c = 0; c < colWidths.length; c++) {
        const cw = colWidths[c];
        const vLines = doc.splitTextToSize(vals[c], cw - 2);
        doc.text(vLines, cx + cw / 2, tblTop + headerH + 10, { align: "center" });
        cx += cw;
      }

      // Contractor Stamp & Signature at bottom right of card
      const sigY = top + height - 8;
      if (imgs.contractorStamp) {
        safeAddImage(doc, imgs.contractorStamp, "PNG", left + width - 62, sigY - 28, 45, 24);
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("Signature of the Contractor", left + width - 8, sigY, { align: "right" });

      // Subtle footer page indicator
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      doc.text(`Employment Card — Page ${i + 1} of ${count} (${emp.empName || ""})`, left + width / 2, 287, { align: "center" });
      doc.setTextColor(0, 0, 0);
    }

    return new Uint8Array(doc.output("arraybuffer"));
  }

  /**
   * 2. Generate Service Certificates PDF — 1 dedicated A4 page per LEFT employee
   */
  function generateServiceCertificatePdf(leftEmployees, siteProfile) {
    const jsPDF = getJsPDF();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const list = leftEmployees && leftEmployees.length > 0 ? leftEmployees : [];
    const imgs = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.images) || {};

    const scFormNo = (siteProfile && siteProfile.scFormNo) || "FORM - XV";
    const contractor = (siteProfile && siteProfile.contractor) || "S.K.Facility Management Services Pvt. Ltd. C-344 Sushant Lok I, Gurgaon Haryana";
    const establishment = (siteProfile && siteProfile.establishment) || "M/S Jones Lang LaSalle property Consultants India Pvt.LTd, 8th Floor Block B-3 DLF World Tech park DLF IT SEZ Silokhera, Sec 30, Gurgaon Haryana 122001";
    const workLocation = (siteProfile && siteProfile.workLocation) || "HOUSEKEEPING & MAINTENANCE SERVICES";
    const principalEmployer = (siteProfile && siteProfile.principalEmployer) || "";
    const wageDivisor = Number((siteProfile && siteProfile.wageDivisor) || 30.5) || 30.5;

    const count = Math.max(1, list.length);
    for (let i = 0; i < count; i++) {
      if (i > 0) doc.addPage("a4", "portrait");
      const emp = list[i] || {
        srNo: "", empName: "", dob: "", fatherName: "", fromDate: "", leftDate: "", actualDays: 0, desig: "", gross: 0
      };

      const dob = window.AnnexureEngine.toDDMMYYYY(emp.dob) || "";
      const fromDate = window.AnnexureEngine.toDDMMYYYY(emp.fromDate) || "";
      const leftDate = window.AnnexureEngine.toDDMMYYYY(emp.leftDate) || "";
      const days = Number(emp.actualDays) || 0;
      const rate = Number(emp.gross || emp.minWages) || 0;
      const earned = Math.round((rate / wageDivisor) * days);
      const ded = Math.round(earned * 0.13);
      const paid = Math.round(earned - ded);

      const left = 10;
      const top = 14;
      const width = 190;
      const height = 215;

      doc.setLineWidth(0.5);
      doc.setDrawColor(20, 20, 20);
      doc.rect(left, top, width, height);

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(scFormNo, left + 4, top + 8);
      doc.setFontSize(13);
      doc.text("SERVICE CERTIFICATE", left + width / 2, top + 8, { align: "center" });
      doc.setFontSize(10);
      doc.text(String(i + 1), left + width - 5, top + 8, { align: "right" });

      doc.setFontSize(9.5);
      doc.text("[See Rule 77]", left + 4, top + 14);
      doc.line(left, top + 17, left + width, top + 17);

      // Key-Value Fields
      const labelX = left + 4;
      const valX = left + 76;
      const valW = width - 80;
      let curY = top + 23;

      function addFieldRow(label, subLabel, value) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(label, labelX, curY);
        if (subLabel) {
          doc.text(subLabel, labelX, curY + 4.5);
        }
        doc.setFont("helvetica", "bold");
        const usedH = drawWrappedText(doc, value, valX, curY, valW, 4.5);
        const step = Math.max(subLabel ? 10 : 7, usedH + 3);
        curY += step;
      }

      addFieldRow("Name and Address of Contractor:", "Sub- Contractor:", contractor);
      addFieldRow("Name and Address of the Establishment", "in/under which contract is carried on:", establishment);
      addFieldRow("Nature and location of Work:", "", workLocation);
      addFieldRow("Name and Address of the workman:", "", emp.empName || "");
      addFieldRow("Name and Address of the Principal Employer:", "", principalEmployer);
      addFieldRow("DATE OF BIRTH:", "", dob);
      addFieldRow("Identification Marks:", "", "");
      addFieldRow("Father's / Husband's Name:", "", emp.fatherName || "");

      // 10-Column Statutory Table
      const tblTop = Math.max(top + 108, curY + 2);
      const hdrH = 22;
      const numRowH = 6;
      const dataRowH = 34;
      // Col widths sum to 190mm:
      // 1:S.No(12), 2:From(20), 3:To(20), 4:Days(16), 5:Nature(24), 6:Rate(22), 7:Earned(20), 8:Ded(18), 9:Paid(20), 10:Remarks(18) = 190
      const colW = [12, 20, 20, 16, 24, 22, 20, 18, 20, 18];

      doc.setLineWidth(0.35);
      doc.rect(left, tblTop, width, hdrH + numRowH + dataRowH);
      doc.line(left, tblTop + hdrH, left + width, tblTop + hdrH);
      doc.line(left, tblTop + hdrH + numRowH, left + width, tblTop + hdrH + numRowH);

      // Sub-split in Col 2 & 3 ("Total period which employed" -> "From" | "To")
      const col2X = left + colW[0];
      const col3X = col2X + colW[1];
      const col4X = col3X + colW[2];
      doc.line(col2X, tblTop + 11, col4X, tblTop + 11);

      let cx = left;
      const colTitles = [
        "S.No.",
        "From",
        "To",
        "Actual Number of Days Worked",
        "Nature of work done",
        "Rate of wages (with particulars of unit)",
        "Total Wages Earned By Workman",
        "Total Deduction Made if Any",
        "Total Wages Actually Paid",
        "Remarks"
      ];

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      for (let c = 0; c < colW.length; c++) {
        const w = colW[c];
        if (c > 0) {
          const lineTop = c === 2 ? tblTop + 11 : tblTop;
          doc.line(cx, lineTop, cx, tblTop + hdrH + numRowH + dataRowH);
        }
        if (c === 1) {
          doc.text("Total period employed", col2X + (colW[1] + colW[2]) / 2, tblTop + 5, { align: "center" });
          doc.text("From", cx + w / 2, tblTop + 17, { align: "center" });
        } else if (c === 2) {
          doc.text("To", cx + w / 2, tblTop + 17, { align: "center" });
        } else {
          const lines = doc.splitTextToSize(colTitles[c], w - 1.5);
          doc.text(lines, cx + w / 2, tblTop + 4.5, { align: "center" });
        }
        // Column number 1..10
        doc.text(String(c + 1), cx + w / 2, tblTop + hdrH + 4.2, { align: "center" });
        cx += w;
      }

      // Data values
      const rowVals = [
        String(emp.srNo || ""),
        fromDate,
        leftDate,
        String(days),
        String(emp.desig || ""),
        String(rate),
        String(earned),
        String(ded),
        String(paid),
        ""
      ];
      cx = left;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      for (let c = 0; c < colW.length; c++) {
        const w = colW[c];
        const vLines = doc.splitTextToSize(rowVals[c], w - 1.5);
        doc.text(vLines, cx + w / 2, tblTop + hdrH + numRowH + 10, { align: "center" });
        cx += w;
      }

      // Footer of Service Certificate
      const footY = top + height - 10;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("Place…………………", left + 4, footY - 8);
      doc.text("Date………………….", left + 4, footY);

      if (imgs.contractorStamp) {
        safeAddImage(doc, imgs.contractorStamp, "PNG", left + width - 58, footY - 28, 44, 23);
      }
      doc.text("Signature of the Contractor", left + width - 6, footY, { align: "right" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      doc.text(`Service Certificate — Page ${i + 1} of ${count} (${emp.empName || ""})`, left + width / 2, 287, { align: "center" });
      doc.setTextColor(0, 0, 0);
    }

    return new Uint8Array(doc.output("arraybuffer"));
  }

  /**
   * 3. Generate PF Form 11 Declaration PDF — 1 dedicated A4 page per NEW employee
   */
  function generatePfForm11Pdf(newEmployees, siteProfile) {
    const jsPDF = getJsPDF();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const list = newEmployees && newEmployees.length > 0 ? newEmployees : [];
    const imgs = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.images) || {};

    const count = Math.max(1, list.length);
    for (let i = 0; i < count; i++) {
      if (i > 0) doc.addPage("a4", "portrait");
      const emp = list[i] || {};
      const doj = window.AnnexureEngine.toDDMMYYYY(emp.doj) || "";
      const dob = window.AnnexureEngine.toDDMMYYYY(emp.dob) || "";
      const fatherOrSpouse = emp.fatherName || emp.spouseName || "";
      const gender = emp.gender || window.AnnexureEngine.inferGender(emp.desig, emp.empName);
      const marital = emp.maritalStatus || window.AnnexureEngine.inferMaritalStatus(emp.spouseName, emp.empName);

      const left = 10;
      const width = 190;

      // EPFO Logo top-left
      if (imgs.epfoLogo) {
        safeAddImage(doc, imgs.epfoLogo, "PNG", left, 8, 18, 18);
      }

      // Header Titles
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("EMPLOYEES PROVIDENT FUND ORGANIZATION", left + 22, 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text("Employees provident funds scheme, 1952 (paragraph 34 & 57) & Employees pension scheme 1995 (paragraph 24)", left + 22, 16.5);

      // Emp Code Box top-right
      doc.setLineWidth(0.35);
      doc.rect(left + 132, 18, 58, 11);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.text(`Emp Code: ${emp.empCode || ""}`, left + 134, 22.5);
      doc.text(`Company: S.K. Facility Mgmt.`, left + 134, 27);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("New Form No.11 - Declaration Form", left + 65, 22);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.text("(To be retained by the employer for future reference)", left + 60, 26);
      doc.text("(Declaration by a person taking up employment in any establishment on which EPF Scheme, 1952 and/or EPS 1995 is applicable)", left + 8, 32);

      // Main Table
      let y = 34;
      const c1 = 10;
      const c2 = 98;
      const c3 = 82;

      function drawRow(numStr, labelStr, valStr, rowH = 6.2) {
        doc.rect(left, y, width, rowH);
        doc.line(left + c1, y, left + c1, y + rowH);
        doc.line(left + c1 + c2, y, left + c1 + c2, y + rowH);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.8);
        if (numStr) doc.text(String(numStr), left + c1 / 2, y + rowH / 2 + 1, { align: "center" });
        const lLines = doc.splitTextToSize(labelStr, c2 - 3);
        doc.text(lLines, left + c1 + 2, y + 3.9);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        const vLines = doc.splitTextToSize(String(valStr || ""), c3 - 4);
        doc.text(vLines, left + c1 + c2 + 2, y + 4.1);
        y += rowH;
      }

      drawRow("1", "Name of the member", emp.empName || "", 6.2);
      drawRow("2", "Father's Name ( ) Spouse's Name ( ) (Please Tick Whichever Is Applicable)", fatherOrSpouse, 7.8);
      drawRow("3", "Date of Birth (DD/MM/YYYY)", dob, 6.2);
      drawRow("4", "Gender: ( Male / Female / Transgender )", gender, 6.2);
      drawRow("5", "Marital Status (Married / Unmarried / Widow / Divorce)", marital, 6.2);
      drawRow("6", "Email ID / Mobile No:", "", 6.2);
      drawRow("7*", "Whether earlier a member of Employees' Provident Fund Scheme, 1952", "Yes [  ]   No [  ]", 6.2);
      drawRow("8*", "Whether earlier a member of Employees' Pension Scheme, 1995", "Yes [  ]   No [  ]", 6.2);

      // Section 9 Header
      doc.rect(left, y, width, 5.8);
      doc.line(left + c1, y, left + c1, y + 5.8);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      doc.text("9", left + c1 / 2, y + 3.9, { align: "center" });
      doc.text("If response to any or both of (7) & (8) above is yes. MANDATORY FILL UP THE (COLUMN 9)", left + c1 + 2, y + 3.9);
      y += 5.8;

      drawRow("", "a) Universal Account Number (UAN)", emp.uan || "", 6.2);
      drawRow("", "b) Previous PF a/c No: AP | HYD | EST.CODE | EXTN | PF NO.", "", 6.2);
      drawRow("", "c) Date of exit from previous employment (DD/MM/YYYY)", "", 6.2);
      drawRow("", "d) Scheme Certificate No (if Issued)", "", 5.8);
      drawRow("", "e) Pension Payment Order (PPO) No (if Issued)", "", 5.8);

      // Section 10
      drawRow("10", "a) International Worker:", "Yes [  ]   No [  ]", 5.8);
      drawRow("", "b) If Yes, State Country Of Origin (India / Name of Other Country)", "", 5.8);
      drawRow("", "c) Passport No", "", 5.8);
      drawRow("", "d) Validity Of Passport (DD/MM/YYYY) to (DD/MM/YYYY)", "", 5.8);

      // Section 11 KYC
      doc.rect(left, y, width, 5.8);
      doc.line(left + c1, y, left + c1, y + 5.8);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);
      doc.text("11", left + c1 / 2, y + 3.9, { align: "center" });
      doc.text("KYC Details: (attach Self attested copies of following KYCs) **", left + c1 + 2, y + 3.9);
      y += 5.8;

      const bankCombined = [emp.bankAcc, emp.ifsc].filter(Boolean).join("   ");
      drawRow("", "a) Bank Account No. & IFS code", bankCombined, 6.2);
      drawRow("", "b) AADHAR Number (12 Digit)", emp.aadhar || "", 6.2);
      drawRow("", "c) Permanent Account Number (PAN), If available", "", 6.2);

      // UNDERTAKING
      y += 4;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("UNDERTAKING", left + width / 2, y, { align: "center" });
      y += 4.2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      doc.text("1) Certified that the Particulars are true to the best of my Knowledge.", left, y);
      y += 3.8;
      doc.text("2) I authorize EPFO to use my Aadhar for verification / e-KYC purpose for service delivery.", left, y);
      y += 3.8;
      y += drawWrappedText(
        doc,
        "3) Kindly transfer the funds and service details, if applicable, from the previous PF account as declared above to the present P.F. Account (The Transfer would be possible only if the identified KYC details approved by previous employer has been verified by present employer).",
        left,
        y,
        width,
        3.6
      ) + 0.8;
      doc.text(`4) In case of changes in above details the same will be intimated to employer at the earliest.   Date: ${doj}`, left, y);
      y += 5.5;
      doc.setFont("helvetica", "bold");
      doc.text("Place: ................................", left, y);
      doc.text("Signature of Member", left + width - 5, y, { align: "right" });

      // DECLARATION BY PRESENT EMPLOYER
      y += 4.5;
      doc.line(left, y - 2, left + width, y - 2);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("DECLARATION BY PRESENT EMPLOYER", left + width / 2, y + 2, { align: "center" });
      y += 6.5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.text(
        `A) The member Mr./Ms. ${emp.empName || ""} has joined on ${doj} and has been allotted PF Number ${emp.pfNo || ""}`,
        left,
        y
      );
      y += 4.2;
      doc.text("B) In case person was earlier not a member of EPF Scheme, 1952 and EPS, 1995:", left, y);
      y += 4.2;
      doc.setFont("helvetica", "bold");
      doc.text(`    • (Post allotment of UAN) The UAN Allotted for the member is: ${emp.uan || ""}`, left, y);
      y += 4.2;
      doc.setFont("helvetica", "normal");
      doc.text("    • Please Tick the Appropriate Option: The KYC details of the above member in the UAN database", left, y);
      y += 3.8;
      doc.text("      [  ] Have not been uploaded     [  ] Have been uploaded but not approved     [  ] Have been uploaded and approved with DSC", left, y);
      y += 4.2;
      doc.text("C) In case the person was earlier a member of EPF Scheme, 1952 and EPS, 1995:", left, y);
      y += 3.8;
      doc.text("    • The above PF account number / UAN of the member as mentioned in (a) above has been tagged with his/her UAN/previous member ID.", left, y);
      y += 3.8;
      doc.text("    • [  ] The KYC details of the above member in the UAN database have been approved with Digital Signature Certificate.", left, y);
      y += 3.8;
      doc.text("    • [  ] As the DSC of establishment are not registered with EPFO the member has been informed to file physical claim (Form 13).", left, y);

      y += 18;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(`Date:  ${doj}`, left, y);

      if (imgs.balaSignSeal) {
        safeAddImage(doc, imgs.balaSignSeal, "JPEG", left + width - 58, y - 16, 46, 18);
      }
      doc.text("Signature of Employer With seal of Establishment", left + width - 2, y + 6, { align: "right" });
    }

    return new Uint8Array(doc.output("arraybuffer"));
  }

  /**
   * 4. Generate Appointment Letters PDF — 1 dedicated A4 page per NEW employee
   */
  function generateAppointmentLetterPdf(newEmployees, siteProfile) {
    const jsPDF = getJsPDF();
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const list = newEmployees && newEmployees.length > 0 ? newEmployees : [];
    const imgs = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.images) || {};

    const siteName = (siteProfile && siteProfile.appointmentSiteName) || "RMZ INFINITY GURUGRAM";
    const city = (siteProfile && siteProfile.appointmentCity) || "GURUGRAM";

    const count = Math.max(1, list.length);
    for (let i = 0; i < count; i++) {
      if (i > 0) doc.addPage("a4", "portrait");
      const emp = list[i] || {};
      const doj = window.AnnexureEngine.toDDMMYYYY(emp.doj) || "";
      const gross = emp.gross || emp.minWages || "";

      const left = 15;
      const width = 180;

      // Company Letterhead Header Image
      if (imgs.skHeaderLogo) {
        safeAddImage(doc, imgs.skHeaderLogo, "JPEG", left, 8, width, 24);
      } else {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.text("S.K. FACILITY MANAGEMENT SERVICES PVT. LTD.", left + width / 2, 18, { align: "center" });
      }

      let y = 38;
      doc.setFont("times", "bold");
      doc.setFontSize(10.5);
      doc.text(`Date: - ${doj}`, left + width, y, { align: "right" });

      y += 7;
      doc.text(`Dear ${emp.empName || ""},`, left, y);

      y += 7;
      doc.text(`Sub: Appointment Letter for the post of ${emp.desig || ""}`, left, y);

      y += 6;
      doc.setFont("times", "normal");
      doc.text(`On a GROSS Salary of Rs. ${gross}/- per month at our site ${siteName}`, left, y);

      y += 7;
      doc.setFont("times", "bold");
      doc.text("Date of Joining: ", left, y);
      doc.setFont("times", "normal");
      doc.text(`You have to join us on ${doj}`, left + 28, y);

      y += 7;
      doc.setFont("times", "bold");
      doc.text("Place/Transfer:", left, y);
      doc.setFont("times", "normal");
      y += drawWrappedText(
        doc,
        `Your present place of work will be ${city}, but during the course of the service, you shall be liable to be posted/transferred anywhere to serve any of the Company's sites or any other establishment in India, at the sole discretion of the Management.`,
        left,
        y + 4.5,
        width,
        4.5
      ) + 6;

      doc.setFont("times", "bold");
      doc.text("TERMS AND CONDITIONS OF APPOINTMENT:", left, y);
      y += 6;
      doc.text("Probation/Confirmation", left, y);
      y += 5;
      doc.setFont("times", "normal");
      y += drawWrappedText(
        doc,
        "1. You will be initially on probation, for three months with effect from date of joining which may be extended or reduced at the sole discretion of the Management.",
        left,
        y,
        width,
        4.5
      ) + 2;
      y += drawWrappedText(
        doc,
        "2. During the probation period, your services can be terminated (notice period) with 15 days' notice on either side and without any reasons whatsoever and after confirmation notice period will be of One Month.",
        left,
        y,
        width,
        4.5
      ) + 4;

      doc.setFont("times", "bold");
      doc.text("TERMS & CONDITIONS ...........................................................................................................................", left, y);
      y += 6;

      doc.setFont("times", "normal");
      doc.setFontSize(9.5);
      const clauses = [
        "1. If and when information furnished by you regarding your credentials is found to be incorrect or not true, you will be liable for termination or such other action as the Management deems fit.",
        "2. The Management will expect you to work with a high standard of initiative, efficiency, honesty and sincerity, responsibility.",
        "3. During your service with the Company, you will not enroll yourself directly or indirectly in any other Undertaking, Business, Employment or Activities prejudicial/detrimental to the interest of the Company. If found guilty then management will take the action against you.",
        "4. If you are found guilty for damage, misplacement, loss of company property (equipments, machinery, uniform) as well as client capital items, you will be punished in terms of fine or job lost.",
        "5. Before leaving the company you have to take the NOC from supervisor/area manager of company.",
        "6. After getting NOC from your Area manager, you will get Full & Final from HO or Branch office which is near to you.",
        "7. If you are found guilty for Theft, Indiscipline, Misbehavior, then the management has the right to take action against you in terms of fine or loss of Job immediately.",
        "8. You cannot leave the organization without information of management, as if you do that the management has the right to take action against you or to block your wages/benefits.",
        "9. You are adequately trained to carry out particular duties & tasks before employment. Health & Safety training is also provided to you by the Company.",
        "10. Your place of work can be changed at the sole discretion of the management to any branch, unit and factory of site either in existence or which may come into existence.",
        "11. You cannot be the part of any Manpower strike before intimating Management authority in written and giving them 15 days chance to take decision on both side win-win conclusion.",
        "Kindly return one copy of this letter duly signed by you as a token of your acceptance of our offer."
      ];

      for (const cText of clauses) {
        y += drawWrappedText(doc, cText, left, y, width, 4.1) + 1.8;
      }

      y += 6;
      doc.setFont("times", "bold");
      doc.setFontSize(10);
      doc.text("For and on behalf of the Management", left + 8, y);
      doc.text("Employee sign……………………", left + width - 8, y, { align: "right" });

      if (imgs.mgmtSignStamp) {
        safeAddImage(doc, imgs.mgmtSignStamp, "PNG", left + 14, y + 2, 42, 22);
      }

      doc.text(`Date:- ${doj}`, left + width - 8, y + 22, { align: "right" });

      // Footer image
      if (imgs.skFooter) {
        safeAddImage(doc, imgs.skFooter, "PNG", left, 274, width, 14);
      } else {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text("Regd.office: C-344, Sushant Lok, Phase-I, Gurgaon-122002   Tel.: 0124-2572625   E-mail: info@skfacility.com", left + width / 2, 284, { align: "center" });
      }
    }

    return new Uint8Array(doc.output("arraybuffer"));
  }

  window.PdfGenerator = {
    generateEmploymentCardPdf,
    generateServiceCertificatePdf,
    generatePfForm11Pdf,
    generateAppointmentLetterPdf
  };
})();
