/**
 * Main UI Controller for Deeksha's HR Document & Annexure Automation Suite
 */
(function () {
  "use strict";

  const state = {
    step: 1,
    mode: "compare", // "compare" | "single"
    currentAnnexure: null,
    previousAnnexure: null,
    previousSiteData: null,
    selectedUnitCode: "851",
    selectedPresetKey: "851",
    startSrNo: 194,
    activeTab: "new", // "new" | "left"
    newEmployees: [],
    leftEmployees: [],
    customPresets: {}
  };

  // Load saved custom site presets from localStorage
  function loadSavedPresets() {
    try {
      const raw = localStorage.getItem("deeksha_hr_site_presets_v1");
      if (raw) {
        state.customPresets = JSON.parse(raw) || {};
      }
    } catch (_) {
      state.customPresets = {};
    }
    refreshPresetDropdown();
  }

  function refreshPresetDropdown() {
    const sel = document.getElementById("sitePresetSelect");
    if (!sel) return;
    const currentVal = sel.value || state.selectedPresetKey;
    sel.innerHTML = "";

    const builtIn = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.siteProfiles) || {};
    for (const key of Object.keys(builtIn)) {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = builtIn[key].profileName;
      sel.appendChild(opt);
    }
    for (const key of Object.keys(state.customPresets)) {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = state.customPresets[key].profileName + " (Saved)";
      sel.appendChild(opt);
    }
    const customOpt = document.createElement("option");
    customOpt.value = "custom";
    customOpt.textContent = "Custom / Auto-Adapted Site Address";
    sel.appendChild(customOpt);

    if ([...sel.options].some((o) => o.value === currentVal)) {
      sel.value = currentVal;
    }
  }

  function showToast(msg, isWarn = false) {
    const el = document.getElementById("statusToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden", "warn");
    if (isWarn) el.classList.add("warn");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.classList.add("hidden");
    }, 6500);
  }

  function goToStep(stepNum) {
    state.step = stepNum;
    for (let s = 1; s <= 3; s++) {
      const sec = document.getElementById(`stepSection${s}`);
      const nav = document.getElementById(`stepNav${s}`);
      if (sec) sec.classList.toggle("hidden", s !== stepNum);
      if (nav) nav.classList.toggle("active", s === stepNum);
    }
    if (stepNum === 2) {
      renderEmployeeTables();
    } else if (stepNum === 3) {
      updateStep3Badges();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getActiveSiteProfile() {
    return {
      unitCode: state.selectedUnitCode || "",
      profileName: document.getElementById("activeSitePill").textContent || "",
      ecFormNo: document.getElementById("cfgEcFormNo").value.trim() || "FORM - 10",
      scFormNo: document.getElementById("cfgScFormNo").value.trim() || "FORM - 11",
      wageDivisor: Number(document.getElementById("cfgWageDivisor").value) || 30,
      appointmentSiteName: document.getElementById("cfgApptSiteName").value.trim() || "RMZ INFINITY GURUGRAM",
      appointmentCity: document.getElementById("cfgApptCity").value.trim() || "GURUGRAM",
      contractor: document.getElementById("cfgContractor").value.trim(),
      workLocation: document.getElementById("cfgWorkLocation").value.trim(),
      establishment: document.getElementById("cfgEstablishment").value.trim(),
      principalEmployer: document.getElementById("cfgPrincipalEmployer").value.trim()
    };
  }

  function applyPresetToInputs(presetKey, fallbackUnitObj) {
    const builtIn = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.siteProfiles) || {};
    const p = builtIn[presetKey] || state.customPresets[presetKey];
    if (p) {
      document.getElementById("cfgEcFormNo").value = p.ecFormNo || "FORM - 10";
      document.getElementById("cfgScFormNo").value = p.scFormNo || "FORM - 11";
      document.getElementById("cfgWageDivisor").value = String(p.wageDivisor || 30);
      document.getElementById("cfgApptSiteName").value = p.appointmentSiteName || p.profileName || "RMZ INFINITY GURUGRAM";
      document.getElementById("cfgApptCity").value = p.appointmentCity || "GURUGRAM";
      document.getElementById("cfgContractor").value = p.contractor || "";
      document.getElementById("cfgWorkLocation").value = p.workLocation || "";
      document.getElementById("cfgEstablishment").value = p.establishment || "";
      document.getElementById("cfgPrincipalEmployer").value = p.principalEmployer || "";
      document.getElementById("activeSitePill").textContent = p.profileName || `Unit ${presetKey}`;
      if (p.defaultStartSrNo && !state.previousSiteData) {
        state.startSrNo = p.defaultStartSrNo;
        document.getElementById("initialSrNoInput").value = p.defaultStartSrNo;
        document.getElementById("step2StartSrNo").value = p.defaultStartSrNo;
      }
    } else if (fallbackUnitObj) {
      // Auto-adapt from selected Annexure Unit
      const uName = fallbackUnitObj.unitName || `Unit ${fallbackUnitObj.unitCode}`;
      const loc = fallbackUnitObj.location && fallbackUnitObj.location !== "-" ? fallbackUnitObj.location : "HOUSEKEEPING & MAINTENANCE SERVICES";
      document.getElementById("cfgApptSiteName").value = uName;
      document.getElementById("cfgPrincipalEmployer").value = uName;
      document.getElementById("cfgWorkLocation").value = `${loc} — ${uName}`;
      document.getElementById("activeSitePill").textContent = `${fallbackUnitObj.unitCode} — ${uName}`;
    }

    // Override with any extracted headers from uploaded Previous Site File
    if (state.previousSiteData && state.previousSiteData.extractedProfile) {
      const ep = state.previousSiteData.extractedProfile;
      if (ep.ecFormNo) document.getElementById("cfgEcFormNo").value = ep.ecFormNo;
      if (ep.scFormNo) document.getElementById("cfgScFormNo").value = ep.scFormNo;
      if (ep.wageDivisor) document.getElementById("cfgWageDivisor").value = String(ep.wageDivisor);
      if (ep.contractor) document.getElementById("cfgContractor").value = ep.contractor;
      if (ep.workLocation) document.getElementById("cfgWorkLocation").value = ep.workLocation;
      if (ep.establishment) document.getElementById("cfgEstablishment").value = ep.establishment;
      if (ep.principalEmployer) document.getElementById("cfgPrincipalEmployer").value = ep.principalEmployer;
    }
  }

  /**
   * Populate Unit dropdown when Current Annexure is uploaded
   */
  function populateUnitsDropdown(filterText = "") {
    const sel = document.getElementById("unitSelect");
    if (!sel || !state.currentAnnexure) return;

    const q = filterText.trim().toUpperCase();
    const units = state.currentAnnexure.units || [];
    const filtered = q
      ? units.filter((u) => u.unitCode.toUpperCase().includes(q) || u.unitName.toUpperCase().includes(q))
      : units;

    sel.innerHTML = "";
    for (const u of filtered) {
      const opt = document.createElement("option");
      opt.value = u.unitCode;
      opt.textContent = `${u.unitCode} — ${u.unitName} (${u.employees.length} employees)`;
      sel.appendChild(opt);
    }

    if (filtered.some((u) => u.unitCode === state.selectedUnitCode)) {
      sel.value = state.selectedUnitCode;
    } else if (filtered.length > 0) {
      state.selectedUnitCode = filtered[0].unitCode;
      sel.value = state.selectedUnitCode;
    }
  }

  /**
   * Recompute NEW and LEFT lists from current state
   */
  function recomputeEmployeesFromAnnexure() {
    if (!state.currentAnnexure) return;
    const startSrNo = Number(document.getElementById("initialSrNoInput").value) || 1;
    state.startSrNo = startSrNo;
    document.getElementById("step2StartSrNo").value = startSrNo;

    const useExistingSheets = state.mode === "single" && (state.currentAnnexure.hasNewSheet || state.currentAnnexure.hasLeftSheet);

    const res = window.AnnexureEngine.buildNewAndLeftLists({
      currentAnnexure: state.currentAnnexure,
      previousAnnexure: state.previousAnnexure,
      unitCode: state.selectedUnitCode,
      useExistingNewLeftSheets: useExistingSheets,
      startSrNo,
      previousSiteData: state.previousSiteData
    });

    state.newEmployees = res.newEmployees;
    state.leftEmployees = res.leftEmployees;

    const summaryEl = document.getElementById("step1DetectionSummary");
    if (summaryEl) {
      summaryEl.innerHTML =
        `✅ <strong>Unit ${state.selectedUnitCode}:</strong> Found <strong>${state.newEmployees.length} NEW joiner(s)</strong> and <strong>${state.leftEmployees.length} LEFT employee(s)</strong>. Click Next to review or edit before downloading.`;
    }
  }

  /**
   * Load built-in Sample Data (Unit 851 TBO Gurgaon or Unit 895 Conduent Noida)
   */
  function loadSampleDataset(unitCode) {
    const samples = (window.HR_TEMPLATES_BUNDLE && window.HR_TEMPLATES_BUNDLE.sampleDatasets) || {};
    const sample = samples[unitCode];
    if (!sample) return;

    state.selectedUnitCode = unitCode;
    state.selectedPresetKey = unitCode;
    state.startSrNo = sample.startSrNo;
    state.newEmployees = JSON.parse(JSON.stringify(sample.newEmployees));
    state.leftEmployees = JSON.parse(JSON.stringify(sample.leftEmployees));

    document.getElementById("unitSelect").value = unitCode;
    document.getElementById("sitePresetSelect").value = unitCode;
    document.getElementById("initialSrNoInput").value = sample.startSrNo;
    document.getElementById("step2StartSrNo").value = sample.startSrNo;

    applyPresetToInputs(unitCode);

    document.getElementById("step1DetectionSummary").innerHTML =
      `✅ <strong>Loaded Sample for Unit ${unitCode} (${sample.unitName}):</strong> <strong>${state.newEmployees.length} NEW joiners</strong> and <strong>${state.leftEmployees.length} LEFT employees</strong> ready!`;

    showToast(`Loaded Unit ${unitCode} (${sample.unitName}) — ${state.newEmployees.length} NEW joiners & ${state.leftEmployees.length} LEFT employees!`);
    goToStep(2);
  }

  /**
   * Render both NEW and LEFT editable tables in Step 2
   */
  function renderEmployeeTables() {
    document.getElementById("countNewBadge").textContent = String(state.newEmployees.length);
    document.getElementById("countLeftBadge").textContent = String(state.leftEmployees.length);

    // 1. Render NEW Joiners Table
    const newTbody = document.getElementById("newEmployeesTbody");
    newTbody.innerHTML = "";

    state.newEmployees.forEach((emp, idx) => {
      const tr = document.createElement("tr");
      if (emp.transferFlag) tr.classList.add("row-transfer");

      const transferHintHtml =
        emp.transferFlag && emp.empDoj && emp.empDoj !== emp.doj
          ? `<button type="button" class="doj-hint-btn" data-action="use-empdoj" data-idx="${idx}" title="Click to switch between Site DOJ (${emp.doj}) and Annexure EMPDOJ (${emp.empDoj})">⚠️ Annex DOJ: ${emp.empDoj}</button>`
          : "";

      tr.innerHTML = `
        <td><strong>${idx + 1}</strong></td>
        <td><input type="number" class="cell-input" data-list="new" data-idx="${idx}" data-field="srNo" value="${emp.srNo ?? ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="empCode" value="${emp.empCode || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="empName" value="${emp.empName || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="desig" value="${emp.desig || ""}" /></td>
        <td>
          <input type="text" class="cell-input ${emp.transferFlag ? "input-warn" : ""}" data-list="new" data-idx="${idx}" data-field="doj" value="${emp.doj || ""}" placeholder="DD/MM/YYYY" />
          ${transferHintHtml}
        </td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="dob" value="${emp.dob || ""}" placeholder="DD/MM/YYYY" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="fatherName" value="${emp.fatherName || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="spouseName" value="${emp.spouseName || ""}" /></td>
        <td>
          <select class="cell-select" data-list="new" data-idx="${idx}" data-field="gender">
            <option value="Male" ${emp.gender === "Male" ? "selected" : ""}>Male</option>
            <option value="Female" ${emp.gender === "Female" ? "selected" : ""}>Female</option>
            <option value="Transgender" ${emp.gender === "Transgender" ? "selected" : ""}>Transgender</option>
          </select>
        </td>
        <td>
          <select class="cell-select" data-list="new" data-idx="${idx}" data-field="maritalStatus">
            <option value="Married" ${emp.maritalStatus === "Married" ? "selected" : ""}>Married</option>
            <option value="Unmarried" ${emp.maritalStatus === "Unmarried" ? "selected" : ""}>Unmarried</option>
          </select>
        </td>
        <td><input type="number" class="cell-input" data-list="new" data-idx="${idx}" data-field="minWages" value="${emp.minWages || 0}" /></td>
        <td><input type="number" class="cell-input" data-list="new" data-idx="${idx}" data-field="gross" value="${emp.gross || 0}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="pfNo" value="${emp.pfNo || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="uan" value="${emp.uan || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="bankAcc" value="${emp.bankAcc || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="ifsc" value="${emp.ifsc || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="new" data-idx="${idx}" data-field="aadhar" value="${emp.aadhar || ""}" /></td>
        <td><button type="button" class="btn-del-row" data-action="del-new" data-idx="${idx}" title="Remove row">✕</button></td>
      `;
      newTbody.appendChild(tr);
    });

    // 2. Render LEFT Employees Table
    const leftTbody = document.getElementById("leftEmployeesTbody");
    leftTbody.innerHTML = "";
    const wageDivisor = Number(document.getElementById("cfgWageDivisor").value) || 30.5;

    state.leftEmployees.forEach((emp, idx) => {
      const tr = document.createElement("tr");
      const days = Number(emp.actualDays) || 0;
      const rate = Number(emp.gross || emp.minWages) || 0;
      const earned = Math.round((rate / wageDivisor) * days);
      const ded = Math.round(earned * 0.13);
      const paid = Math.round(earned - ded);

      tr.innerHTML = `
        <td><strong>${idx + 1}</strong></td>
        <td><input type="number" class="cell-input ${!emp.srNo ? "input-warn" : ""}" data-list="left" data-idx="${idx}" data-field="srNo" value="${emp.srNo ?? ""}" placeholder="Sr.No" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="empCode" value="${emp.empCode || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="empName" value="${emp.empName || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="desig" value="${emp.desig || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="dob" value="${emp.dob || ""}" placeholder="DD/MM/YYYY" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="fatherName" value="${emp.fatherName || ""}" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="fromDate" value="${emp.fromDate || ""}" placeholder="DD/MM/YYYY" /></td>
        <td><input type="text" class="cell-input" data-list="left" data-idx="${idx}" data-field="leftDate" value="${emp.leftDate || ""}" placeholder="DD/MM/YYYY" /></td>
        <td><input type="number" class="cell-input" data-list="left" data-idx="${idx}" data-field="actualDays" value="${days}" /></td>
        <td><input type="number" class="cell-input" data-list="left" data-idx="${idx}" data-field="gross" value="${rate}" /></td>
        <td><span class="calc-pill" id="leftEarned_${idx}">₹${earned}</span></td>
        <td><span class="calc-pill" id="leftDed_${idx}">₹${ded}</span></td>
        <td><span class="calc-pill" id="leftPaid_${idx}">₹${paid}</span></td>
        <td><button type="button" class="btn-del-row" data-action="del-left" data-idx="${idx}" title="Remove row">✕</button></td>
      `;
      leftTbody.appendChild(tr);
    });
  }

  function updateStep3Badges() {
    const nNew = state.newEmployees.length;
    const nLeft = state.leftEmployees.length;
    document.getElementById("docBadgeEc").textContent = `${nNew} NEW Employee${nNew === 1 ? "" : "s"} (${nNew} PDF Page${nNew === 1 ? "" : "s"})`;
    document.getElementById("docBadgeSc").textContent = `${nLeft} LEFT Employee${nLeft === 1 ? "" : "s"} (${nLeft} PDF Page${nLeft === 1 ? "" : "s"})`;
    document.getElementById("docBadgePf").textContent = `${nNew} NEW Employee${nNew === 1 ? "" : "s"} (${nNew} Page${nNew === 1 ? "" : "s"})`;
    document.getElementById("docBadgeAppt").textContent = `${nNew} NEW Employee${nNew === 1 ? "" : "s"} (${nNew} Letter${nNew === 1 ? "" : "s"})`;
  }

  /**
   * Trigger a browser file download from a Uint8Array
   */
  function downloadBytes(uint8Arr, filename, mimeType) {
    const blob = new Blob([uint8Arr], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function safeFileSlug() {
    const p = getActiveSiteProfile();
    const raw = p.unitCode ? `Unit_${p.unitCode}` : "Site";
    return raw.replace(/[^A-Za-z0-9_-]/g, "_");
  }

  /**
   * Wire up all DOM event listeners
   */
  function initEvents() {
    loadSavedPresets();
    applyPresetToInputs("851");

    // Step navigation pills
    for (let s = 1; s <= 3; s++) {
      document.getElementById(`stepNav${s}`).addEventListener("click", () => goToStep(s));
    }

    document.getElementById("btnGoToStep2").addEventListener("click", () => {
      if (state.newEmployees.length === 0 && state.leftEmployees.length === 0) {
        loadSampleDataset(state.selectedUnitCode || "851");
        return;
      }
      goToStep(2);
    });
    document.getElementById("btnBackToStep1").addEventListener("click", () => goToStep(1));
    document.getElementById("btnGoToStep3").addEventListener("click", () => goToStep(3));
    document.getElementById("btnBackToStep2").addEventListener("click", () => goToStep(2));

    // Sample Loader buttons
    document.getElementById("btnLoadSample851").addEventListener("click", () => loadSampleDataset("851"));
    document.getElementById("btnLoadSample895").addEventListener("click", () => loadSampleDataset("895"));

    // Mode tabs in Step 1
    document.getElementById("modeCompareBtn").addEventListener("click", () => {
      state.mode = "compare";
      document.getElementById("modeCompareBtn").classList.add("active");
      document.getElementById("modeSingleBtn").classList.remove("active");
      document.getElementById("dropZonePrevious").classList.remove("hidden");
      recomputeEmployeesFromAnnexure();
    });
    document.getElementById("modeSingleBtn").addEventListener("click", () => {
      state.mode = "single";
      document.getElementById("modeSingleBtn").classList.add("active");
      document.getElementById("modeCompareBtn").classList.remove("active");
      document.getElementById("dropZonePrevious").classList.add("hidden");
      recomputeEmployeesFromAnnexure();
    });

    // File Upload 1: Current Month Annexure
    document.getElementById("fileCurrentAnnexure").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const statusEl = document.getElementById("statusCurrentAnnexure");
        statusEl.textContent = `Reading ${file.name}...`;
        const buf = await file.arrayBuffer();
        const parsed = await window.AnnexureEngine.parseAnnexureWorkbook(buf, file.name);
        state.currentAnnexure = parsed;

        document.getElementById("dropZoneCurrent").classList.add("loaded");
        statusEl.textContent = `Loaded: ${file.name} (${parsed.mainRows.length} rows, ${parsed.units.length} units)`;

        populateUnitsDropdown(document.getElementById("unitSearchInput").value);
        const unitObj = parsed.units.find((u) => u.unitCode === state.selectedUnitCode) || parsed.units[0];
        if (unitObj) {
          state.selectedUnitCode = unitObj.unitCode;
          if (unitObj.unitCode === "851" || unitObj.unitCode === "895") {
            state.selectedPresetKey = unitObj.unitCode;
            document.getElementById("sitePresetSelect").value = unitObj.unitCode;
            applyPresetToInputs(unitObj.unitCode, unitObj);
          } else {
            document.getElementById("sitePresetSelect").value = "custom";
            applyPresetToInputs("custom", unitObj);
          }
        }
        recomputeEmployeesFromAnnexure();
        showToast(`Loaded Current Annexure (${file.name}) successfully!`);
      } catch (err) {
        showToast(`Could not read Excel file: ${err.message}`, true);
      }
    });

    // File Upload 2: Previous Month Annexure
    document.getElementById("filePreviousAnnexure").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const statusEl = document.getElementById("statusPreviousAnnexure");
        statusEl.textContent = `Reading ${file.name}...`;
        const buf = await file.arrayBuffer();
        const parsed = await window.AnnexureEngine.parseAnnexureWorkbook(buf, file.name);
        state.previousAnnexure = parsed;

        document.getElementById("dropZonePrevious").classList.add("loaded");
        statusEl.textContent = `Loaded: ${file.name} (${parsed.mainRows.length} rows)`;
        recomputeEmployeesFromAnnexure();
        showToast(`Loaded Previous Month Annexure (${file.name}) and compared NEW & LEFT employees!`);
      } catch (err) {
        showToast(`Could not read Previous Annexure: ${err.message}`, true);
      }
    });

    // File Upload 3: Optional Previous Site Employment Card / Service Certificate
    document.getElementById("filePreviousSite").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const statusEl = document.getElementById("statusPreviousSite");
        statusEl.textContent = `Reading ${file.name}...`;
        const buf = await file.arrayBuffer();
        const parsedSite = window.AnnexureEngine.parsePreviousSiteFile(buf, file.name);
        state.previousSiteData = parsedSite;

        document.getElementById("dropZoneSiteFile").classList.add("loaded");
        statusEl.textContent = `Loaded: ${file.name}${parsedSite.nextStartSrNo ? ` (Next Sr.No: ${parsedSite.nextStartSrNo})` : ""}`;

        if (parsedSite.nextStartSrNo) {
          state.startSrNo = parsedSite.nextStartSrNo;
          document.getElementById("initialSrNoInput").value = parsedSite.nextStartSrNo;
          document.getElementById("step2StartSrNo").value = parsedSite.nextStartSrNo;
        }
        applyPresetToInputs(state.selectedPresetKey);
        recomputeEmployeesFromAnnexure();
        showToast(`Extracted site headers and Register Sr. Nos. from ${file.name}!`);
      } catch (err) {
        showToast(`Could not read site file: ${err.message}`, true);
      }
    });

    // Unit filter & selection
    document.getElementById("unitSearchInput").addEventListener("input", (e) => {
      populateUnitsDropdown(e.target.value);
    });

    document.getElementById("unitSelect").addEventListener("change", (e) => {
      state.selectedUnitCode = e.target.value;
      const unitObj =
        state.currentAnnexure &&
        state.currentAnnexure.units.find((u) => u.unitCode === state.selectedUnitCode);
      if (state.selectedUnitCode === "851" || state.selectedUnitCode === "895") {
        state.selectedPresetKey = state.selectedUnitCode;
        document.getElementById("sitePresetSelect").value = state.selectedUnitCode;
        applyPresetToInputs(state.selectedUnitCode, unitObj);
      } else {
        document.getElementById("sitePresetSelect").value = "custom";
        applyPresetToInputs("custom", unitObj);
      }
      recomputeEmployeesFromAnnexure();
    });

    document.getElementById("sitePresetSelect").addEventListener("change", (e) => {
      state.selectedPresetKey = e.target.value;
      const unitObj =
        state.currentAnnexure &&
        state.currentAnnexure.units.find((u) => u.unitCode === state.selectedUnitCode);
      applyPresetToInputs(state.selectedPresetKey, unitObj);
    });

    document.getElementById("initialSrNoInput").addEventListener("change", () => {
      recomputeEmployeesFromAnnexure();
    });

    // Save custom site preset
    document.getElementById("btnSaveSitePreset").addEventListener("click", () => {
      const name = document.getElementById("newPresetNameInput").value.trim();
      if (!name) {
        showToast("Please type a name for this Site Preset first.", true);
        return;
      }
      const key = "saved_" + name.toLowerCase().replace(/[^a-z0-9]/g, "_");
      const profile = getActiveSiteProfile();
      profile.profileName = name;
      profile.defaultStartSrNo = Number(document.getElementById("step2StartSrNo").value) || 1;
      state.customPresets[key] = profile;
      try {
        localStorage.setItem("deeksha_hr_site_presets_v1", JSON.stringify(state.customPresets));
      } catch (_) {}
      refreshPresetDropdown();
      document.getElementById("sitePresetSelect").value = key;
      document.getElementById("activeSitePill").textContent = name;
      document.getElementById("newPresetNameInput").value = "";
      showToast(`Saved Site Preset "${name}" for future months!`);
    });

    // Step 2: Table Tabs (NEW vs LEFT)
    document.getElementById("tabBtnNew").addEventListener("click", () => {
      state.activeTab = "new";
      document.getElementById("tabBtnNew").classList.add("active");
      document.getElementById("tabBtnLeft").classList.remove("active");
      document.getElementById("panelNewTable").classList.remove("hidden");
      document.getElementById("panelLeftTable").classList.add("hidden");
      document.getElementById("srRenumberControl").classList.remove("hidden");
    });

    document.getElementById("tabBtnLeft").addEventListener("click", () => {
      state.activeTab = "left";
      document.getElementById("tabBtnLeft").classList.add("active");
      document.getElementById("tabBtnNew").classList.remove("active");
      document.getElementById("panelLeftTable").classList.remove("hidden");
      document.getElementById("panelNewTable").classList.add("hidden");
      document.getElementById("srRenumberControl").classList.add("hidden");
    });

    // Step 2: Auto-Renumber Sr. No.
    document.getElementById("btnRenumberNew").addEventListener("click", () => {
      const start = Number(document.getElementById("step2StartSrNo").value) || 1;
      state.startSrNo = start;
      document.getElementById("initialSrNoInput").value = start;
      state.newEmployees.forEach((emp, i) => {
        emp.srNo = start + i;
      });
      renderEmployeeTables();
      showToast(`Re-numbered all ${state.newEmployees.length} NEW employees starting from Sr. No. ${start}!`);
    });

    // Step 2: Add Employee Row
    document.getElementById("btnAddRow").addEventListener("click", () => {
      if (state.activeTab === "new") {
        const nextSr =
          state.newEmployees.length > 0
            ? (Number(state.newEmployees[state.newEmployees.length - 1].srNo) || 0) + 1
            : state.startSrNo;
        state.newEmployees.push({
          srNo: nextSr,
          empCode: "",
          empName: "",
          desig: "HOUSE BOY",
          doj: "01/11/2026",
          dob: "",
          fatherName: "",
          spouseName: "",
          gender: "Male",
          maritalStatus: "Unmarried",
          minWages: 15221,
          gross: 18978,
          pfNo: "",
          uan: "",
          bankAcc: "",
          ifsc: "",
          aadhar: "",
          transferFlag: false
        });
      } else {
        state.leftEmployees.push({
          srNo: "",
          empCode: "",
          empName: "",
          desig: "HOUSE BOY",
          dob: "",
          fatherName: "",
          fromDate: "01/10/2026",
          leftDate: "31/10/2026",
          actualDays: 15,
          gross: 18978
        });
      }
      renderEmployeeTables();
    });

    // Step 2: Delegated cell edits and row actions
    document.getElementById("stepSection2").addEventListener("input", (e) => {
      const target = e.target;
      const listType = target.getAttribute("data-list");
      const idx = Number(target.getAttribute("data-idx"));
      const field = target.getAttribute("data-field");
      if (!listType || isNaN(idx) || !field) return;

      const arr = listType === "new" ? state.newEmployees : state.leftEmployees;
      if (!arr[idx]) return;

      let val = target.value;
      if (["srNo", "minWages", "gross", "actualDays"].includes(field)) {
        val = val === "" ? "" : Number(val);
      }
      arr[idx][field] = val;

      // Live update calculated wage pills for LEFT employees
      if (listType === "left" && (field === "actualDays" || field === "gross")) {
        const wageDivisor = Number(document.getElementById("cfgWageDivisor").value) || 30.5;
        const days = Number(arr[idx].actualDays) || 0;
        const rate = Number(arr[idx].gross) || 0;
        const earned = Math.round((rate / wageDivisor) * days);
        const ded = Math.round(earned * 0.13);
        const paid = Math.round(earned - ded);
        const eEl = document.getElementById(`leftEarned_${idx}`);
        const dEl = document.getElementById(`leftDed_${idx}`);
        const pEl = document.getElementById(`leftPaid_${idx}`);
        if (eEl) eEl.textContent = `₹${earned}`;
        if (dEl) dEl.textContent = `₹${ded}`;
        if (pEl) pEl.textContent = `₹${paid}`;
      }
    });

    document.getElementById("stepSection2").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      const idx = Number(btn.getAttribute("data-idx"));
      if (action === "del-new") {
        state.newEmployees.splice(idx, 1);
        renderEmployeeTables();
      } else if (action === "del-left") {
        state.leftEmployees.splice(idx, 1);
        renderEmployeeTables();
      } else if (action === "use-empdoj") {
        const emp = state.newEmployees[idx];
        if (emp && emp.empDoj) {
          const prev = emp.doj;
          emp.doj = emp.empDoj;
          emp.empDoj = prev;
          renderEmployeeTables();
        }
      }
    });

    document.getElementById("cfgWageDivisor").addEventListener("change", () => {
      renderEmployeeTables();
    });

    // Step 3: Select/Unselect All checkboxes
    document.getElementById("btnCheckAllDocs").addEventListener("click", () => {
      document.querySelectorAll(".doc-check").forEach((c) => {
        c.checked = true;
        c.closest(".doc-card").classList.add("selected");
      });
    });
    document.getElementById("btnUncheckAllDocs").addEventListener("click", () => {
      document.querySelectorAll(".doc-check").forEach((c) => {
        c.checked = false;
        c.closest(".doc-card").classList.remove("selected");
      });
    });
    document.querySelectorAll(".doc-check").forEach((chk) => {
      chk.addEventListener("change", (e) => {
        e.target.closest(".doc-card").classList.toggle("selected", e.target.checked);
      });
    });

    // Individual Download Buttons in Step 3
    const dlExcelWorkbook = async () => {
      const profile = getActiveSiteProfile();
      const bytes = await window.XlsxGenerator.generateEmploymentAndServiceCertXlsx(
        state.newEmployees,
        state.leftEmployees,
        profile,
        true
      );
      downloadBytes(
        bytes,
        `EMPLOYMENT_CARD_&_SERVICE_CERTIFICATE_${safeFileSlug()}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      showToast("Downloaded Employment Card & Service Certificate Excel (.xlsx)!");
    };

    document.getElementById("btnDlEcScXlsx").addEventListener("click", dlExcelWorkbook);
    document.getElementById("btnDlScXlsx2").addEventListener("click", dlExcelWorkbook);

    document.getElementById("btnDlEcPdf").addEventListener("click", () => {
      const profile = getActiveSiteProfile();
      const bytes = window.PdfGenerator.generateEmploymentCardPdf(state.newEmployees, profile);
      downloadBytes(bytes, `EMPLOYMENT_CARDS_${safeFileSlug()}_${state.newEmployees.length}_Pages.pdf`, "application/pdf");
      showToast(`Downloaded Employment Cards PDF (${state.newEmployees.length} pages, 1 page per employee)!`);
    });

    document.getElementById("btnDlScPdf").addEventListener("click", () => {
      const profile = getActiveSiteProfile();
      const bytes = window.PdfGenerator.generateServiceCertificatePdf(state.leftEmployees, profile);
      downloadBytes(bytes, `SERVICE_CERTIFICATES_${safeFileSlug()}_${state.leftEmployees.length}_Pages.pdf`, "application/pdf");
      showToast(`Downloaded Service Certificates PDF (${state.leftEmployees.length} pages, 1 page per employee)!`);
    });

    document.getElementById("btnDlPfDocx").addEventListener("click", async () => {
      const profile = getActiveSiteProfile();
      const bytes = await window.DocxGenerator.generatePfForm11Docx(state.newEmployees, profile);
      downloadBytes(
        bytes,
        `PF_Form11_${safeFileSlug()}.docx`,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      showToast("Downloaded PF Form 11 Word (.docx)!");
    });

    document.getElementById("btnDlPfPdf").addEventListener("click", () => {
      const profile = getActiveSiteProfile();
      const bytes = window.PdfGenerator.generatePfForm11Pdf(state.newEmployees, profile);
      downloadBytes(bytes, `PF_Form11_${safeFileSlug()}_${state.newEmployees.length}_Pages.pdf`, "application/pdf");
      showToast(`Downloaded PF Form 11 PDF (${state.newEmployees.length} pages, 1 page per employee)!`);
    });

    document.getElementById("btnDlApptDocx").addEventListener("click", async () => {
      const profile = getActiveSiteProfile();
      const bytes = await window.DocxGenerator.generateAppointmentLetterDocx(state.newEmployees, profile);
      downloadBytes(
        bytes,
        `Appointment_Letters_${safeFileSlug()}.docx`,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      showToast("Downloaded Appointment Letters Word (.docx)!");
    });

    document.getElementById("btnDlApptPdf").addEventListener("click", () => {
      const profile = getActiveSiteProfile();
      const bytes = window.PdfGenerator.generateAppointmentLetterPdf(state.newEmployees, profile);
      downloadBytes(bytes, `Appointment_Letters_${safeFileSlug()}_${state.newEmployees.length}_Pages.pdf`, "application/pdf");
      showToast(`Downloaded Appointment Letters PDF (${state.newEmployees.length} pages, 1 page per employee)!`);
    });

    document.getElementById("btnDlAnnexureXlsx").addEventListener("click", () => {
      const profile = getActiveSiteProfile();
      const bytes = window.XlsxGenerator.generateUpdatedAnnexureXlsx(
        state.currentAnnexure,
        state.newEmployees,
        state.leftEmployees,
        profile
      );
      downloadBytes(
        bytes,
        `Updated_Annexure_NEW_LEFT_${safeFileSlug()}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      showToast("Downloaded Updated Annexure (.xlsx) with NEW & LEFT tabs!");
    });

    // Bulk ZIP Download of all checked documents & formats
    document.getElementById("btnDownloadSelectedZip").addEventListener("click", async () => {
      const profile = getActiveSiteProfile();
      const slug = safeFileSlug();
      const zip = new window.JSZip();
      let fileCount = 0;

      const wantEc = document.getElementById("chkEmploymentCard").checked;
      const wantSc = document.getElementById("chkServiceCert").checked;
      const wantPf = document.getElementById("chkPfForm11").checked;
      const wantAppt = document.getElementById("chkAppointmentLetter").checked;
      const wantAnnex = document.getElementById("chkUpdatedAnnexure").checked;

      if ((wantEc && document.getElementById("chkEcXlsx").checked) || (wantSc && document.getElementById("chkScXlsx").checked)) {
        const xlBytes = await window.XlsxGenerator.generateEmploymentAndServiceCertXlsx(
          state.newEmployees,
          state.leftEmployees,
          profile,
          true
        );
        zip.file(`EMPLOYMENT_CARD_&_SERVICE_CERTIFICATE_${slug}.xlsx`, xlBytes);
        fileCount++;
      }

      if (wantEc && document.getElementById("chkEcPdf").checked) {
        const ecPdf = window.PdfGenerator.generateEmploymentCardPdf(state.newEmployees, profile);
        zip.file(`EMPLOYMENT_CARDS_${slug}_${state.newEmployees.length}_Pages.pdf`, ecPdf);
        fileCount++;
      }

      if (wantSc && document.getElementById("chkScPdf").checked) {
        const scPdf = window.PdfGenerator.generateServiceCertificatePdf(state.leftEmployees, profile);
        zip.file(`SERVICE_CERTIFICATES_${slug}_${state.leftEmployees.length}_Pages.pdf`, scPdf);
        fileCount++;
      }

      if (wantPf && document.getElementById("chkPfDocx").checked) {
        const pfDocx = await window.DocxGenerator.generatePfForm11Docx(state.newEmployees, profile);
        zip.file(`PF_Form11_${slug}.docx`, pfDocx);
        fileCount++;
      }

      if (wantPf && document.getElementById("chkPfPdf").checked) {
        const pfPdf = window.PdfGenerator.generatePfForm11Pdf(state.newEmployees, profile);
        zip.file(`PF_Form11_${slug}_${state.newEmployees.length}_Pages.pdf`, pfPdf);
        fileCount++;
      }

      if (wantAppt && document.getElementById("chkAppointmentLetter").checked && document.getElementById("chkApptDocx").checked) {
        const apptDocx = await window.DocxGenerator.generateAppointmentLetterDocx(state.newEmployees, profile);
        zip.file(`Appointment_Letters_${slug}.docx`, apptDocx);
        fileCount++;
      }

      if (wantAppt && document.getElementById("chkApptPdf").checked) {
        const apptPdf = window.PdfGenerator.generateAppointmentLetterPdf(state.newEmployees, profile);
        zip.file(`Appointment_Letters_${slug}_${state.newEmployees.length}_Pages.pdf`, apptPdf);
        fileCount++;
      }

      if (wantAnnex && document.getElementById("chkAnnexXlsx").checked) {
        const annexBytes = window.XlsxGenerator.generateUpdatedAnnexureXlsx(
          state.currentAnnexure,
          state.newEmployees,
          state.leftEmployees,
          profile
        );
        zip.file(`Updated_Annexure_NEW_LEFT_${slug}.xlsx`, annexBytes);
        fileCount++;
      }

      if (fileCount === 0) {
        showToast("Please check at least one document and format to download.", true);
        return;
      }

      const zipBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
      downloadBytes(zipBytes, `HR_Documents_Bundle_${slug}.zip`, "application/zip");
      showToast(`Downloaded ZIP bundle with ${fileCount} generated files!`);
    });
  }

  document.addEventListener("DOMContentLoaded", initEvents);
})();
