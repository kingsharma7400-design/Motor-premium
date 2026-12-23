/* =========================================================
   OICL Premium Calculator V31.0  ·  Main Application
   Built per "Revised MOTOR TARIFF wef_01.06.22_NEW.pdf"
   DATE FORMAT FIX: DD-MM-YYYY — FULL INDIAN STANDARD
   Class D Age Brackets w.e.f. 01.07.2026: 1-5yr | 5-7yr | 7+ yrs
   ========================================================= */

(function () {
  'use strict';

  /* ============================================================
     1.  Utility helpers + DATE UTILITIES (DD-MM-YYYY)
     ============================================================ */
  const $  = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);
  const fmt = (n) => {
    if (Math.abs(n - Math.round(n)) < 0.005) return '₹ ' + Math.round(n).toLocaleString('en-IN');
    return '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  /* Parse number from input; strips ₹, commas, spaces (e.g. 23,00,000) */
  const num = (id) => {
    const el = $(id);
    if (!el) return 0;
    let v = String(el.value == null ? '' : el.value).trim();
    if (!v) return 0;
    v = v.replace(/₹/g, '').replace(/,/g, '').replace(/\s/g, '');
    const n = Number(v);
    return isNaN(n) ? 0 : n;
  };

  /* ===== DATE FORMAT DD-MM-YYYY — START ===== */
  function pad2(n){ return String(n).padStart(2,'0'); }

  // Format any Date / date-string → "DD-MM-YYYY"
  function formatDateDDMMYYYY(input){
    if(!input) return '';
    const d = safeParseDate(input);
    if(!d || isNaN(d)) return '';
    return pad2(d.getDate()) + '-' + pad2(d.getMonth()+1) + '-' + d.getFullYear();
  }

  // Parse DD-MM-YYYY | DD/MM/YYYY | YYYY-MM-DD → Date object
  function safeParseDate(str){
    if(!str) return null;
    if(str instanceof Date) return str;
    str = String(str).trim();
    // YYYY-MM-DD
    if(/^\d{4}-\d{2}-\d{2}$/.test(str)){
      const [y,m,da] = str.split('-').map(Number);
      const dt = new Date(y, m-1, da);
      return isNaN(dt) ? null : dt;
    }
    // DD-MM-YYYY
    let m = str.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if(m){
      const dd = +m[1], mm = +m[2], yy = +m[3];
      const dt = new Date(yy, mm-1, dd);
      // validate rollover (e.g. 31-02)
      if(dt.getFullYear()===yy && dt.getMonth()===mm-1 && dt.getDate()===dd) return dt;
      return null;
    }
    // DD/MM/YYYY
    m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(m){
      const dd = +m[1], mm = +m[2], yy = +m[3];
      const dt = new Date(yy, mm-1, dd);
      if(dt.getFullYear()===yy && dt.getMonth()===mm-1 && dt.getDate()===dd) return dt;
      return null;
    }
    // fallback native
    const dt = new Date(str);
    return isNaN(dt) ? null : dt;
  }

  function isValidDDMMYYYY(s){
    return !!safeParseDate(s);
  }

  // Convert any accepted format → DD-MM-YYYY string
  function toDDMMYYYY(s){
    return formatDateDDMMYYYY(s);
  }

  // Add N years to a DD-MM-YYYY date, return DD-MM-YYYY
  function addYearsDDMMYYYY(dateStr, years){
    const d = safeParseDate(dateStr);
    if(!d) return '';
    const e = new Date(d);
    e.setFullYear(e.getFullYear() + years);
    e.setDate(e.getDate() - 1); // policy end = start + years - 1 day
    return formatDateDDMMYYYY(e);
  }

  // today in DD-MM-YYYY
  function todayDDMMYYYY(){
    return formatDateDDMMYYYY(new Date());
  }
  /* ===== DATE FORMAT DD-MM-YYYY — END ===== */

  function calcAge(policyDateStr, dorStr) {
    const p = safeParseDate(policyDateStr);
    const d = safeParseDate(dorStr);
    if (!p || !d || isNaN(p) || isNaN(d)) return 0;
    const diff = (p - d) / (1000 * 60 * 60 * 24 * 365.25);
    return Math.max(0, diff);
  }

  function bracketRate(slabs, value) {
    if (!slabs) return { rate: 0, age5: 0, age10: 0, age10plus: 0 };
    for (const s of slabs) {
      if (value <= s.max) return s;
    }
    return slabs[slabs.length - 1];
  }

  function depreciationFactor(ageYears) {
    for (const s of DEPRECIATION_TABLE) {
      if (ageYears <= s.max) return s.factor;
    }
    return 0.50;
  }

  const round = (n) => Math.round(n);

  function getAgeBasedODRate(slab) {
    /* Returns rate based on vehicle age (≤5, 5-10, >10 years) */
    if (!slab) return 0;
    if (slab.age5 !== undefined && slab.age10 !== undefined && slab.age10plus !== undefined) {
      /* Older structure */
      return { age5: slab.age5, age7: slab.age7, age7plus: slab.age7plus, age10: slab.age10, age10plus: slab.age10plus };
    }
    return slab;
  }

  function pickODRate(zonedSlabs, age, ccValue) {
    if (!zonedSlabs) return 0;
    const slab = bracketRate(zonedSlabs, ccValue);
    if (!slab) return 0;
    /* Age band logic:
       - ≤5 years: use age5
       - 5-7 years: use age7 if exists (Taxi/Commercial), else fall back to age10 (Pvt Car/EV)
       - 7-10 years: use age7plus if exists, else age10
       - >10 years: use age10plus */
    if (age <= 5) return slab.age5 || slab.rate || 0;
    if (age <= 7) return slab.age7 || slab.age10 || slab.age5 || slab.rate || 0;
    /* FIX: Class D (Misc-D / Ambulance) me slab age5 / age7 / age10plus rakhta hai —
       na age7plus hota hai na age10. Pehle 7-10 yrs par teeno miss ho jaate the
       aur rate 0 aa jaata tha (OD premium ₹0). Ab age10plus par fall back karo. */
    if (age <= 10) return slab.age7plus || slab.age10 || slab.age10plus || slab.rate || 0;
    return slab.age10plus || slab.age7plus || slab.age10 || slab.rate || 0;
  }

  /* RTI rate lookup — age-wise & vehicle-type-wise from RTI_RATES
     PVT CAR (incl. evPvtCar / miscD) — UPDATED per "RTI NEW RATES"
     circular to 5-year age slabs:
       <=1 yr : new          (0.10)
       <=2 yr : firstRenewal (0.14)
       <=3 yr : secondRenewal(0.20)
       <=4 yr : thirdRenewal (0.28)
       <=5 yr : fourthRenewal(0.39) — continues for ages > 5 yrs
     Two Wheeler & Commercial — old 3-slab table: >2 yrs = secondRenewal
     (continues for >3 yrs, as no separate 4th-year rate is provided). */
  function getRTIRate(vehicleType, ageYears) {
    /* TAXI: New 0.45, 1st renewal (2nd yr) 0.55, 2nd renewal (3rd yr) 0.70 — NOT available above 3 years */
    if (vehicleType === 'taxi') {
      if (ageYears > 3) return 0;              // RTI not available after 3 years
      if (ageYears <= 1) return 0.45;
      if (ageYears <= 2) return 0.55;
      return 0.70;                             // 2-3 years
    }
    let rtiCategory;
    if (['pvtCar', 'evPvtCar', 'miscD'].includes(vehicleType)) {
      rtiCategory = RTI_RATES.pvtCar;
    } else if (['twoWheeler', 'evTwoWheeler'].includes(vehicleType)) {
      rtiCategory = RTI_RATES.twoWheeler;
    } else {
      rtiCategory = RTI_RATES.commercial;
    }
    if (!rtiCategory) return 0;
    if (ageYears <= 1) return rtiCategory.new || 0;
    if (ageYears <= 2) return rtiCategory.firstRenewal || 0;
    /* Pvt Car now defines 4th/5th-year slabs; 2W & Commercial tables
       don't, so they keep falling back to their last slab (secondRenewal). */
    if (ageYears <= 3) return rtiCategory.secondRenewal || 0;
    if (ageYears <= 4) return (rtiCategory.thirdRenewal != null ? rtiCategory.thirdRenewal : rtiCategory.secondRenewal) || 0;
    return (rtiCategory.fourthRenewal != null ? rtiCategory.fourthRenewal
          : (rtiCategory.thirdRenewal != null ? rtiCategory.thirdRenewal : rtiCategory.secondRenewal)) || 0;
  }

  /* ============================================================
     2.  Tabs
     ============================================================ */
  /* Har tab ka apna page heading — Motor wale me hi "Motor Premium
     Calculator" dikhe, Fire me "Fire", Mediclaim me "Medical", PA me "PA". */
  const PAGE_TITLES = {
    calc:    ['Motor Premium Calculator',   'Own Damage (OD) & Third Party (TP) Premium Calculator'],
    fire:    ['Fire Premium Calculator',    'Fire & Allied Perils · Theft / Burglary Premium Calculator'],
    pa:      ['PA Premium Calculator',      'Personal Accident Premium Calculator'],
    med:     ['Medical Premium Calculator', 'Health / Mediclaim Premium Calculator'],
    products:['Extended Product Suite',    'WC · CAR / EAR · CPM · PA Parivaar · Shop · Office · Health'],
    quote:   ['Quotation',                  'Motor Insurance Quotation'],
    hquote:  ['Health Quotation',           'Health / Mediclaim Insurance Quotation'],
    history: ['Quote History',              'Saved quotations & calculation history'],
    about:   ['About',                      'Oriental Insurance Premium Calculator']
  };

  window.setPageTitle = function (tab) {
    const t = PAGE_TITLES[tab];
    if (!t) return;
    const m = $('pageTitleMain'), sb = $('pageTitleSub');
    if (m)  m.textContent  = t[0];
    if (sb) sb.textContent = t[1];
    document.title = t[0] + ' · Oriental Insurance';
  };

  /* Fire tab ke andar Fire <-> Theft switch par subtitle bhi badle */
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('#tab-fire .op-tab');
    if (!t) return;
    const sb = $('pageTitleSub');
    if (!sb) return;
    sb.textContent = (t.dataset.op === 'theft')
      ? 'Theft / Burglary Premium Calculator'
      : 'Fire & Allied Perils Premium Calculator';
  });

  $$('.nav-item').forEach((b) => {
    b.addEventListener('click', () => {
      $$('.nav-item').forEach((x) => x.classList.remove('active'));
      $$('.tab-content').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      $('tab-' + b.dataset.tab).classList.add('active');
      window.setPageTitle(b.dataset.tab);
    });
  });

  /* ============================================================
     3.  Vehicle-type aware UI updates
     ============================================================ */
  function updateCCLabel() {
    const vt = $('vehicleType').value;
    const meta = VEHICLE_META[vt] || VEHICLE_META.pvtCar;
    $('ccLabel').textContent = meta.ccHint + ' (' + meta.unit + ')';
    $('ccHint').textContent = meta.unit === 'GVW kg'
      ? 'Enter Gross Vehicle Weight in kg (e.g. 12000)'
      : meta.unit === 'Seats'
        ? 'Enter total seating capacity (incl. driver)'
        : meta.unit === 'KW'
          ? 'Enter Power in KW (e.g. 75 KW)'
          : 'Enter Cubic Capacity in CC';

    /* NOTE: CC / Seating are NO LONGER auto-filled on vehicle type change.
       User must type these values explicitly (kept blank until entered). */

    /* PCCV: CC/Seats column not required — disable it (Seating Capacity field is used instead). */
    const isPCCVtype = ['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(vt);
    const ccField = $('cc');
    const ccFieldWrap = ccField ? ccField.closest('.field') : null;
    if (isPCCVtype) {
      ccField.disabled = true;
      ccField.value = '0'; /* PCCV: CC not applicable — auto 0 so validation passes */
      ccField.style.opacity = '0.5';
      ccField.style.cursor = 'not-allowed';
      if (ccFieldWrap) ccFieldWrap.style.opacity = '0.55';
      $('ccHint').textContent = 'Auto 0 for PCCV — enter actual seats in Seating Capacity field';
    } else {
      ccField.disabled = false;
      if (ccField.value === '0') ccField.value = ''; /* clear PCCV auto-0 when switching back */
      ccField.style.opacity = '';
      ccField.style.cursor = '';
      if (ccFieldWrap) ccFieldWrap.style.opacity = '';
    }
  }

  /* Private Car TP replacement for the employee / paid-driver LL inputs.
     Each selected cover charges on the full seating capacity entered by the
     agent (including driver). First display auto-selects both covers; a manual
     untick is retained until reset, so the agent remains in control. */
  function updatePrivateCarOccupantCovers() {
    const vt = $('vehicleType') ? $('vehicleType').value : '';
    const policy = $('policyType') ? $('policyType').value : '';
    const privateCar = ['pvtCar', 'evPvtCar'].includes(vt);
    const policyMeta = POLICY_META[policy] || { includesTP: true };
    const show = privateCar && policyMeta.includesTP;
    const standardLl = $('standardLlFields');
    const privateBox = $('privateCarOccupantCovers');
    const passPaOption = $('passPaOption');
    const passPa = $('passPa');
    const passPaSIField = $('passPaSIField');
    const pa = $('privateOccupantPa');
    const ll = $('privateOccupantLl');
    const paLimit = $('privateOccupantPaSIField');

    if (standardLl) standardLl.style.display = show ? 'none' : '';
    if (privateBox) privateBox.style.display = show ? '' : 'none';
    // The Private Car occupant PA replacement avoids showing two overlapping
    // passenger-PA choices. Existing PA Un-named Passenger behavior remains
    // unchanged for all other vehicle types.
    if (passPaOption) passPaOption.style.display = show ? 'none' : '';
    if (show && passPa) {
      passPa.checked = false;
      if (passPaSIField) passPaSIField.style.display = 'none';
    }

    [pa, ll].forEach(function (control) {
      if (!control) return;
      control.disabled = !show;
      if (show && control.dataset.userChoice !== 'manual') control.checked = true;
      if (!show) control.checked = false;
    });
    if (paLimit) paLimit.style.display = show && pa && pa.checked ? '' : 'none';
  }

  function updateAddOnVisibility() {
    const vt = $('vehicleType').value;
    const isClassD = (vt === 'miscD' || vt === 'ambulance');
    const isGCCV = (vt === 'gccv' || vt === 'gccv3w');
    const isTaxi = (vt === 'taxi');
    const is2W = (vt === 'twoWheeler' || vt === 'evTwoWheeler');
    const rsaPolicy = $('policyType').value;
    let rsaTerm = Number($('policyTerm') ? $('policyTerm').value : 0) || 1;
    if (rsaPolicy === 'bundle') rsaTerm = is2W ? 5 : 3;
    const rsaContext = {
      vehicleType: vt,
      policyType: rsaPolicy,
      policyTerm: rsaTerm,
      ageYears: calcAge($('policyDate').value, $('dor').value),
      seating: num('seating'),
      gvw: num('cc')
    };
    const rsaEligibleVehicle = typeof isRSAEligible === 'function' && isRSAEligible(rsaContext);
    const rsaEligiblePolicy = ['package','bundle','saod','liability'].includes(rsaPolicy);
    // Battery Protect Pvt Car wording: only a new EV / Hybrid EV Private Car
    // insured concurrently under its Bundled base policy. 31 days is the same
    // new-vehicle window used by the V31 Quick Quote policy inference.
    const BPC_NEW_VEHICLE_YEARS = 31 / 365.25;
    const batteryEligibleFuel = ['Electric', 'Hybrid'].includes($('fuelType').value);
    const bpcNewEvPvtCarBundle = ['pvtCar', 'evPvtCar'].includes(vt) && batteryEligibleFuel && rsaPolicy === 'bundle' &&
      rsaContext.ageYears >= 0 && rsaContext.ageYears <= BPC_NEW_VEHICLE_YEARS;
    const pccvBatteryTypes = ['taxi','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'];
    // Commercial Battery / GCCV Engine age and rate selection always use first registration.
    const commercialAgeBasis = 'registration date';
    const pccvBatteryAge = calcAge($('policyDate').value, $('dor').value);
    const hasPccvBatteryDates = !!safeParseDate($('policyDate').value) && !!safeParseDate($('dor').value);
    // PCCV Battery Protect: EV / HEV vehicle, Package Policy and up to five
    // years from first registration.
    const bpcPccvEvPackage = pccvBatteryTypes.includes(vt) && rsaPolicy === 'package' &&
      batteryEligibleFuel && hasPccvBatteryDates && pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
    const bpcGccvEvPackage = vt === 'gccv' && rsaPolicy === 'package' &&
      batteryEligibleFuel && hasPccvBatteryDates && pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
    // GCCV Engine Protect: Package Policy only, up to five years calculated
    // from first registration.
    const gccvEnginePackage = vt === 'gccv' && rsaPolicy === 'package';
    const gccvEngineProtectEligible = gccvEnginePackage && hasPccvBatteryDates &&
      pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
    // Engine Protect Two Wheeler guideline: Bundled or Standalone OD (SAOD)
    // only, age not exceeding 5 years, and no mid-term inclusion.
    const hasEngineProtectDates = !!safeParseDate($('policyDate').value) && !!safeParseDate($('dor').value);
    const twoWEngineProtectEligible = is2W && hasEngineProtectDates &&
      ['bundle', 'saod'].includes(rsaPolicy) && rsaContext.ageYears >= 0 && rsaContext.ageYears <= 5;

    // Two Wheeler: Dep Cap (Nil Dep), Engine Protect (age slabs 0.067–0.14%),
    // RTI, Electrical Accessories and Towing (₹300 fixed) enabled
    const allowedForTwoWheeler = ['nilDep', 'engineProt', 'rti', 'elecAcc', 'towing', 'rsa'];

    // Class D: Only these add-ons enabled - Nil Dep, RTI, CNG Kit, Overturning
    const allowedForClassD = ['nilDep', 'rti', 'cngKit', 'overturning'];

    // TAXI: Dep Cap, Consumables, Key Replacement, RTI, CNG Kit, Electrical Accessories, Tyre & Rim
    const allowedForTaxi = ['nilDep', 'consumables', 'keyRepl', 'rti', 'cngKit', 'elecAcc', 'tyreRim'];

    // GCCV: Dep Cap, Engine Protect (subject to Package / age guard),
    // Consumables, CNG OD/TP, Towing and geographical extensions.
    const allowedForGCCV = ['nilDep', 'engineProt', 'consumables', 'cngKit', 'towing', 'geoExtOD', 'geoExtTP'];

    const addonIds = ['nilDep', 'engineProt', 'consumables', 'keyRepl', 'rti', 'tyreRim', 'altCar', 'batteryProt', 'emiProt', 'persBelong', 'elecAcc', 'cngKit', 'towing', 'rsa', 'overturning', 'geoExtOD', 'geoExtTP'];

    addonIds.forEach(id => {
      const el = $(id);
      if (!el) return;
      let allowed = true;
      if (isClassD) allowed = allowedForClassD.includes(id);
      if (isGCCV) allowed = allowedForGCCV.includes(id);
      if (isTaxi) allowed = allowedForTaxi.includes(id);
      // Battery Protect products are EV-only. The attached Pvt Car Bundled
      // wording is stricter: new EV / Hybrid EV Pvt Car + Bundled base policy.
      // The separately configured EV 2W BPC continues under its own schedule.
      if (id === 'batteryProt') {
        const bpcEvOrHybrid2W = ['twoWheeler', 'evTwoWheeler'].includes(vt) && batteryEligibleFuel;
        allowed = bpcNewEvPvtCarBundle || bpcEvOrHybrid2W || bpcPccvEvPackage || bpcGccvEvPackage;
      } else if (id === 'engineProt' && vt === 'gccv') {
        allowed = gccvEngineProtectEligible;
      } else if (id === 'engineProt' && is2W) {
        allowed = twoWEngineProtectEligible;
      } else if (is2W) {
        allowed = allowedForTwoWheeler.includes(id);
      }
      // RSA has a flat premium and is offered only to classes supported by its rate schedule.
      if (id === 'rsa') allowed = rsaEligibleVehicle && rsaEligiblePolicy;

      if (allowed) {
        el.disabled = false;
        el.parentElement.style.display = '';
        el.parentElement.style.opacity = '1';
        el.parentElement.style.cursor = '';
      } else {
        el.disabled = true;
        el.checked = false;
        el.parentElement.style.display = 'none'; /* hidden instead of greyed (user request) */
      }
    });

    // RSA is deliberately outside OD/TP panels: it can be sold with OD or Liability-only cover.
    const rsaSection = $('rsaSection');
    const rsaHint = $('rsaRateHint');
    const rsaAvailable = rsaEligibleVehicle && rsaEligiblePolicy;
    if (rsaSection) rsaSection.style.display = rsaAvailable ? '' : 'none';
    if (rsaHint && rsaAvailable) {
      const rsaAmount = typeof getRSAPremium === 'function' ? getRSAPremium(rsaContext) : 0;
      const rsaLabel = typeof getRSAPolicyLabel === 'function' ? getRSAPolicyLabel(rsaContext) : 'Selected policy';
      rsaHint.textContent = 'RSA premium: ₹' + rsaAmount.toLocaleString('en-IN') + ' flat — ' + rsaLabel + '. No U/W or NCB discount; GST applies.';
    }

    // Visual label: for GCCV Nil Dep works as Dep Cap.
    const nilDepText = $('nilDepText');
    if (nilDepText) {
      nilDepText.textContent = isGCCV ? 'Dep Cap Cover' : 'NIL Depreciation Cover';
    }

    // Show towing SI selector only when towing is checked + GCCV
    const towingLimitField = $('towingLimitField');
    const towingCb = $('towing');
    if (towingLimitField && towingCb) {
      const showTowingLimit = isGCCV && towingCb.checked;
      towingLimitField.style.display = showTowingLimit ? '' : 'none';
    }

    // Explain the supplied Engine Protect underwriting guard in the form.
    const engineProtText = $('engineProtText');
    if (engineProtText) engineProtText.textContent = vt === 'gccv' ? 'Engine Protect — GCCV Package' : 'Engine Protection Cover';
    const engineProtUwHint = $('engineProtUwHint');
    const engineProtUwText = $('engineProtUwText');
    if (engineProtUwHint) {
      // Do not show an unnecessary GCCV rejection paragraph. The Engine Protect
      // add-on itself is simply hidden when it is not eligible; retain the rate
      // disclosure only for an eligible GCCV Package risk.
      const showEngineProtectionHint = is2W || (vt === 'gccv' && gccvEngineProtectEligible);
      engineProtUwHint.style.display = showEngineProtectionHint ? '' : 'none';
      if (engineProtUwText && is2W) {
        engineProtUwText.textContent = twoWEngineProtectEligible
          ? 'Engine Protect: eligible on Bundled / SAOD policy up to 5 years. Rate: 0.067% / 0.077% / 0.090% / 0.110% / 0.140% of IDV by age. No NCB on this add-on; mid-term inclusion is not permitted. Engine Protect claim depreciation is waived only when eligible Nil Dep is also opted; otherwise base-policy depreciation applies.'
          : 'Engine Protect: available only on Bundled / SAOD policy up to 5 years from first registration / invoice. Package, TP-only and over-5-year risks are not eligible.';
      } else if (engineProtUwText && vt === 'gccv' && gccvEngineProtectEligible) {
        engineProtUwText.textContent = 'GCCV Engine Protect: Package Policy only; age ≤ 5 years from ' + commercialAgeBasis + '. Rate: 0.09% / 0.11% / 0.13% / 0.15% / 0.19% of IDV by age. Covers internal Engine, Gearbox and/or Transmission parts for specified water-ingress or accidental external-cause lubricating-oil-leakage consequential damage. No mid-term inclusion. Nil depreciation applies only when eligible Dep Cap / Nil Dep is also selected; otherwise base-policy depreciation applies. The guideline has no separate co-pay, claim-frequency cap, mandatory pre-inspection or waiting-period condition; material pre-existing mechanical damage/leakage requires underwriting referral.';
      }
    }

    // Show the rating option only for an eligible Battery Protect product.
    const bpCoPayField = $('bpCoPayField');
    const bpCb = $('batteryProt');
    const bpCoPayLabel = $('bpCoPayLabel');
    const bpCoPayHelp = $('bpCoPayHelp');
    const batteryProtText = $('batteryProtText');
    if (batteryProtText) {
      batteryProtText.textContent = (['pvtCar', 'evPvtCar'].includes(vt) && batteryEligibleFuel)
        ? 'Battery Protect — New EV / Hybrid Pvt Car (Bundled only)'
        : pccvBatteryTypes.includes(vt)
          ? 'Battery Protect — EV / Hybrid PCCV Package'
          : vt === 'gccv'
            ? 'Battery Protect — EV / Hybrid GCCV Package'
            : (['twoWheeler', 'evTwoWheeler'].includes(vt) && batteryEligibleFuel)
              ? 'Battery Protect — EV / Hybrid 2-Wheeler'
              : 'Battery Protection';
    }
    if (bpCoPayField && bpCb) {
      const isEvPvtCarBpc = bpcNewEvPvtCarBundle;
      const isPccvBpc = bpcPccvEvPackage;
      const isGccvBpc = bpcGccvEvPackage;
      const isEvOrHybrid2WBpc = ['twoWheeler', 'evTwoWheeler'].includes(vt) && batteryEligibleFuel;
      const isBpcVehicle = isEvPvtCarBpc || isEvOrHybrid2WBpc || isPccvBpc || isGccvBpc;
      const showBpCoPay = isBpcVehicle && bpCb.checked && !bpCb.disabled;
      bpCoPayField.style.display = showBpCoPay ? '' : 'none';
      if (isEvPvtCarBpc) {
        if (bpCoPayLabel) bpCoPayLabel.textContent = 'Battery Protect Option — New EV / Hybrid Pvt Car';
        if (bpCoPayHelp) bpCoPayHelp.innerHTML = 'Private Car Bundled Battery Protect: <strong>0.34% of IDV</strong> for both With and Without Co-Pay options in the new-vehicle slab. Covers specified consequential damage from water ingression or short circuit / electrical surge to original insured EV components, subject to wording. Max 2 claims · no NCB on this add-on · mid-term inclusion not permitted · OEM-authorised repair and prior Company approval required.';
      } else if (isPccvBpc) {
        const isTaxiBpc = vt === 'taxi';
        if (bpCoPayLabel) bpCoPayLabel.textContent = isTaxiBpc ? 'Battery Protect Option — EV / Hybrid Taxi PCCV' : 'Battery Protect Option — EV / Hybrid PCCV';
        if (bpCoPayHelp) bpCoPayHelp.innerHTML = isTaxiBpc
          ? 'PCCV Package Battery Protect — Taxi schedule (% of IDV): Without Co-Pay <strong>0.34/0.42/0.56/0.76/1.06</strong> · With Co-Pay <strong>0.34/0.38/0.45/0.53/0.53</strong> (0–1 → 4–5 years). With Co-Pay claim share: Nil / 10% / 20% / 30% / 50%. Max 2 claims · no mid-term inclusion. First-time renewal inclusion needs pre-inspection, odometer and 1 month / 1,000 km waiting period.'
          : 'PCCV Package Battery Protect — Other PCCV schedule (% of IDV): Without Co-Pay <strong>0.34/0.39/0.44/0.52/0.62</strong> · With Co-Pay <strong>0.34/0.35/0.35/0.36/0.36</strong> (0–1 → 4–5 years). With Co-Pay claim share: Nil / 10% / 20% / 30% / 50%. Max 2 claims · no mid-term inclusion. First-time renewal inclusion needs pre-inspection, odometer and 1 month / 1,000 km waiting period.';
      } else if (isGccvBpc) {
        if (bpCoPayLabel) bpCoPayLabel.textContent = 'Battery Protect Option — EV / Hybrid GCCV';
        if (bpCoPayHelp) bpCoPayHelp.innerHTML = 'GCCV Package Battery Protect (% of IDV): Without Co-Pay <strong>0.20/0.24/0.28/0.34/0.43</strong> · With Co-Pay <strong>0.20/0.21/0.23/0.24/0.25</strong> (0–1 → 4–5 years). With Co-Pay claim share: Nil / 10% / 20% / 30% / 50%. Max 2 claims · no mid-term inclusion. First-time renewal inclusion needs pre-inspection, odometer and 1 month / 1,000 km waiting period.';
      } else {
        if (bpCoPayLabel) bpCoPayLabel.textContent = 'Battery Protect Option — EV 2-Wheeler';
        if (bpCoPayHelp) bpCoPayHelp.innerHTML = '% of IDV (0–1 → 4–5 yr) — Without Co-Pay: <strong>0.15/0.17/0.20/0.23/0.28</strong> · With Co-Pay: <strong>0.15/0.15/0.16/0.16/0.16</strong><br>EV/HEV 2W only · Age ≤ 5 yrs · Max 2 claims · No NCB on this add-on';
      }
    }

    /* Hide orphan SI boxes when their checkbox got hidden/unchecked above */
    [['persBelong','persBelongSIField'],['passPa','passPaSIField']].forEach(function (pair) {
      const cb = $(pair[0]), fld = $(pair[1]);
      if (cb && fld && (!cb.checked || cb.disabled || (cb.parentElement && cb.parentElement.style.display === 'none'))) {
        fld.style.display = 'none';
      }
    });

    // Private Car uses occupant PA / selected Legal Liability instead of the
    // generic employee and paid-driver LL fields.
    updatePrivateCarOccupantCovers();

    // CPA Term selector (Bundle Policy — Pvt Car / 2W only)
    updateCpaTermVisibility();
  }

  /* CPA Term UI:
     Bundle + Private Car / EV Car  → 1 Year  OR  3 Year
     Bundle + Two Wheeler / EV 2W   → 1 Year  OR  5 Year
     Other policies / vehicle types → hide (CPA follows policy term) */
  function updateCpaTermVisibility() {
    const field = $('cpaTermField');
    const sel = $('cpaTerm');
    const hint = $('cpaTermHint');
    const odPa = $('odPa');
    if (!field || !sel) return;

    const vt = $('vehicleType') ? $('vehicleType').value : '';
    const policy = $('policyType') ? $('policyType').value : '';
    const isCarFamily = (vt === 'pvtCar' || vt === 'evPvtCar');
    const is2WFamily = (vt === 'twoWheeler' || vt === 'evTwoWheeler');
    const isBundle = (policy === 'bundle');
    const show = isBundle && (isCarFamily || is2WFamily) && odPa && odPa.checked;

    field.style.display = show ? '' : 'none';
    if (!show) return;

    const prev = sel.value;
    sel.innerHTML = '';
    if (isCarFamily) {
      const o1 = document.createElement('option');
      o1.value = '1';
      o1.textContent = '1 Year CPA';
      const o3 = document.createElement('option');
      o3.value = '3';
      o3.textContent = '3 Year CPA (Full Bundle Term)';
      sel.appendChild(o1);
      sel.appendChild(o3);
      if (hint) hint.textContent = 'Private Car Bundle: choose 1-Year CPA or 3-Year CPA. TP remains 3-Year.';
    } else {
      const o1 = document.createElement('option');
      o1.value = '1';
      o1.textContent = '1 Year CPA';
      const o5 = document.createElement('option');
      o5.value = '5';
      o5.textContent = '5 Year CPA (Full Bundle Term)';
      sel.appendChild(o1);
      sel.appendChild(o5);
      if (hint) hint.textContent = 'Two Wheeler Bundle: choose 1-Year CPA or 5-Year CPA. TP remains 5-Year.';
    }
    // restore previous selection if still valid, else default to full term
    const valid = Array.from(sel.options).some(o => o.value === prev);
    if (valid) {
      sel.value = prev;
    } else {
      sel.value = isCarFamily ? '3' : '5';
    }
  }

  /* Req 4: grey-out (disable) a set of fields — used for Liability-Only where
     OD Valuation & Discounts are irrelevant. */
  function setFieldsDisabled(disabled, ids) {
    ids.forEach(function (id) {
      const el = $(id);
      if (!el) return;
      el.disabled = disabled;
      const wrap = el.closest('.field');
      if (wrap) {
        wrap.style.opacity = disabled ? '0.55' : '';
        wrap.style.pointerEvents = disabled ? 'none' : '';
      }
      el.style.opacity = disabled ? '0.6' : '';
    });
  }

  function updatePolicySections() {
    let policy = $('policyType').value;
    const vt = $('vehicleType').value;
    /* Policy-Type options: all 4 for Car/2W families (incl. EV); only
       Package + Liability for commercial vehicles. Skipped while restoring
       old quotes so historic data is never corrupted. */
    const ptSel = $('policyType');
    if (ptSel) {
      if (window.__oicRestoring) {
        /* Restoring an old quote: unhide every option so historic data loads intact */
        Array.from(ptSel.options).forEach(function (o) { o.hidden = false; o.disabled = !o.value; });
      } else {
      const showAllPolicies = !vt || ['pvtCar', 'evPvtCar', 'twoWheeler', 'evTwoWheeler'].includes(vt);
      Array.from(ptSel.options).forEach(function (o) {
        if (!o.value) return;
        const keep = showAllPolicies || o.value === 'package' || o.value === 'liability';
        o.hidden = !keep;
        o.disabled = !keep;
      });
      if (policy) {
        const curOpt = ptSel.querySelector('option[value="' + policy + '"]');
        if (curOpt && curOpt.disabled) { ptSel.value = ''; policy = ''; }
      }
      }
    }
    const meta = POLICY_META[policy] || { includesOD: true, includesTP: true, allowMultiYear: true, label: '' };
    const vehMeta = VEHICLE_META[vt] || VEHICLE_META.pvtCar;

    /* Req: NIL Dep Discount max — 40% for Pvt Car / 2W, 20% for all other vehicles */
    const isPvtCarFamily = ['pvtCar', 'evPvtCar'].includes(vt);
    const is2WLike = ['twoWheeler', 'evTwoWheeler'].includes(vt);
    const ndEl = $('ndDiscount');
    if (ndEl) {
      const ndMax = (isPvtCarFamily || is2WLike) ? 40 : 20;
      ndEl.max = ndMax;
      const ndLabel = $('ndDiscountLabel');
      if (ndLabel) ndLabel.textContent = (vt === 'gccv' || vt === 'gccv3w') ? 'Dep Cap Discount %' : 'NIL Dep. / Dep Cap Discount %';
      updateDepCapDiscountLimit();
    }

    $('odAddonsSection').style.display = meta.includesOD ? '' : 'none';
    $('tpSection').style.display = meta.includesTP ? '' : 'none';

    // Req 4: disable Valuation + Discounts when OD is NOT included (Liability Only).
    // NOTE: 'addOnDiscount' is intentionally excluded — it is permanently fixed at 0 (disabled in HTML).
    setFieldsDisabled(!meta.includesOD,
      ['invoice','idv','idvNonElec','idvElec','ncb','uwDiscount','antiTheft','ndDiscount','ndRenDiscount']);

    // --- GCCV GST (split applied in calc; no on-screen detail per request) ---
    const gstInput = $('gst');
    if (gstInput && vt === 'gccv' && !gstInput.value) {
      gstInput.value = 18;
    }

    /* Term selector */
    // Hide policy term field - term is auto-determined based on policy type and vehicle
    /* Policy Term — ENABLED but OPTIONAL (user request, not compulsory).
       Selectable only for Package policy on Car/2W family (multi-year TP
       slabs exist only there): 1/3 yr (5 yr = 2W only). Blank = AUTO →
       existing rules (Bundle: 3yr car / 5yr 2W; others: 1 yr; GCCV3W: 1 yr). */
    const termField = $('policyTermField');
    const termSelect = $('policyTerm');
    if (termField && termSelect) {
      const isPvt2WFam = ['pvtCar','evPvtCar','twoWheeler','evTwoWheeler'].includes(vt);
      const showTerm = (policy === 'package') && isPvt2WFam;
      termField.style.display = showTerm ? '' : 'none';
      termSelect.disabled = !showTerm;
      termSelect.style.opacity = showTerm ? '' : '0.5';
      if (!showTerm && termSelect.value) termSelect.value = '';   // clear stale selection → auto
      /* Blank option must stay selectable (field is optional) */
      const blankOpt = termSelect.querySelector('option[value=""]');
      if (blankOpt) { blankOpt.hidden = false; blankOpt.disabled = false; }
      /* 5-Year option strictly for Two Wheeler family */
      Array.from(termSelect.options).forEach(function (o) {
        if (o.value === '5') {
          const ok5 = (vt === 'twoWheeler' || vt === 'evTwoWheeler');
          o.hidden = !ok5; o.disabled = !ok5;
        }
      });
    }

    // Auto enable/disable OD add-ons based on vehicle type
    updateAddOnVisibility();

    // GCCV Extra GVW Loading section toggle
    const gccvSec = $('gccvGvwSection');
    if (gccvSec) {
      gccvSec.style.display = (vt === 'gccv') ? '' : 'none';
    }
    // Live preview update
    updateGccvPreview();
  }

  function updateGccvPreview() {
    const preview = $('gccvGvwPreview');
    if (!preview) return;
    const vt = $('vehicleType') ? $('vehicleType').value : '';
    if (vt !== 'gccv') {
      preview.textContent = '— Select GCCV —';
      preview.style.color = 'var(--text-3)';
      return;
    }
    const gvw = num('cc') || 0;
    const thresholdEl = $('gccvGvwThreshold');
    const rateEl = $('gccvGvwRate');
    const enabledEl = $('gccvGvwLoading');
    const threshold = thresholdEl ? (Number(thresholdEl.value) || 12000) : 12000;
    const rate = rateEl ? (Number(rateEl.value) || 0.27) : 0.27;
    const enabled = enabledEl ? (enabledEl.value === '1') : true;

    if (!enabled) {
      preview.textContent = 'Loading DISABLED';
      preview.style.color = '#ef4444';
      return;
    }
    if (gvw <= threshold) {
      preview.textContent = `${gvw.toLocaleString('en-IN')} kg — No loading (≤ ${threshold.toLocaleString('en-IN')} kg)`;
      preview.style.color = '#10b981';
    } else {
      const excess = gvw - threshold;
      const premium = excess * rate;
      preview.textContent = `${excess.toLocaleString('en-IN')} kg excess × ₹${rate} = ₹${premium.toLocaleString('en-IN')}`;
      preview.style.color = '#f59e0b';
    }
  }

  /* ============================================================
     4.  Auto-IDV helper — DD-MM-YYYY aware
     ============================================================ */
  $('autoIdv').addEventListener('click', () => {
    const invoice = num('invoice');
    const policyDateVal = $('policyDate').value || todayDDMMYYYY();
    const dorVal = $('dor').value;
    const age = calcAge(policyDateVal, dorVal);
    const f = depreciationFactor(age);
    const idv = Math.round(invoice * f);
    $('idv').value = idv;
  });

  /* ============================================================
     5.  Reset button
     ============================================================ */
  $('resetBtn').addEventListener('click', () => {
    // Single Vehicle Type dropdown (static options) — just reset the selection
    if ($('vehicleType')) {
      $('vehicleType').value = '';
    }
    $('fuelType').value   = '';
    $('cc').value         = '';
    $('seating').value    = '';
    $('dor').value        = '';
    $('policyDate').value = '';
    // clear date validation styles
    ['dor','policyDate'].forEach(id=>{
      const el=$(id); if(el){ el.classList.remove('is-valid','is-invalid'); }
    });
    $('policyType').value = '';
    $('policyTerm').value = '';
    $('zone').value       = '';
    if ($('state')) $('state').value = '';
    $('invoice').value    = '';
    $('idv').value        = '';
    if ($('insuredName')) $('insuredName').value = '';
    if ($('regNo')) $('regNo').value = '';
    $('idvNonElec').value = 0;
    $('idvElec').value    = 0;
    $('llCount').value    = 0;
    $('llPaid').value     = 0;
    if ($('privateOccupantPa')) { $('privateOccupantPa').checked = false; delete $('privateOccupantPa').dataset.userChoice; }
    if ($('privateOccupantLl')) { $('privateOccupantLl').checked = false; delete $('privateOccupantLl').dataset.userChoice; }
    if ($('privateOccupantPaSI')) $('privateOccupantPaSI').value = '200000';
    if ($('privateOccupantPaSIField')) $('privateOccupantPaSIField').style.display = 'none';
    $('gst').value        = 18;
    $('ncb').value        = '';
    $('uwDiscount').value = '';
    $('antiTheft').value  = 'No';
    $('ndDiscount').value = 0;
    $('ndRenDiscount').value = 0;
    $('addOnDiscount').value = 0;
    // GCCV Extra GVW reset
    if ($('gccvGvwLoading')) $('gccvGvwLoading').value = '1';
    if ($('gccvGvwThreshold')) $('gccvGvwThreshold').value = 12000;
    if ($('gccvGvwRate')) $('gccvGvwRate').value = 0.27;
    // ALL OD Add-ons & Owner-Driver PA unticked by default
    ['nilDep', 'engineProt', 'consumables', 'keyRepl', 'rti', 'tyreRim', 'altCar', 'batteryProt',
     'emiProt', 'persBelong', 'elecAcc', 'cngKit', 'towing', 'geoExtOD', 'geoExtTP', 'overturning',
     'odPa', 'passPa'].forEach((id) => {
      if ($(id)) $(id).checked = false;
    });
    if ($('towingLimit')) $('towingLimit').value = '10000';
    if ($('bpCoPay')) $('bpCoPay').value = 'standard'; /* BPC default: Without Co-Pay */
    if ($('passPaSI')) $('passPaSI').value = '100000';
    if ($('passPaSIField')) $('passPaSIField').style.display = 'none';
    if ($('cpaTermField')) $('cpaTermField').style.display = 'none';
    updateCCLabel();
    updatePolicySections();
    clearResults();
  });

  /* ============================================================
     5B.  Clear results panel (used on reset / before first calc)
     ============================================================ */
  function clearResults() {
    lastResult = null;
    if ($('commission')) $('commission').textContent = '₹ 0';
    if ($('commissionDetail')) $('commissionDetail').textContent = '—';
    ['quickTotalPremium','quickGstAmount','quickNetPremium'].forEach((id) => {
      if ($(id)) $(id).textContent = '₹ 0';
    });
    if ($('quickResultActions')) $('quickResultActions').hidden = true;
  }

  /* ============================================================
     5C.  Validate required fields before calculating — DD-MM-YYYY aware
     ============================================================ */
  function validateInputs() {
    const missing = [];
    let checks = [
      ['vehicleType', 'Vehicle Type'],
      ['fuelType', 'Fuel Type'],
      ['cc', 'Cubic Capacity / Seats / GVW'],
      ['seating', 'Seating Capacity'],
      ['policyType', 'Policy Type'],
      ['dor', 'Date of Registration (DD-MM-YYYY)'],
      ['policyDate', 'Policy Start Date (DD-MM-YYYY)'],
      ['zone', 'Zone'],
      ['state', 'State'],
      ['invoice', 'Invoice Price'],
      ['idv', 'IDV of Vehicle'],
      ['ncb', 'NCB %'],
      ['uwDiscount', 'U/W Discount %'],
      ['ndDiscount', 'NIL Dep. Discount %']
    ];
    // Req 4: for Liability-Only (TP) policies, Valuation & Discounts are disabled — skip them
    let polType = $('policyType') ? $('policyType').value : '';
    const skipIfLiability = ['invoice','idv','ncb','uwDiscount','ndDiscount'];
    checks = checks.filter(function (c) {
      return !(polType === 'liability' && skipIfLiability.indexOf(c[0]) !== -1);
    });
    checks.forEach(([id, label]) => {
      const el = $(id);
      if (!el || el.disabled) return; /* disabled fields (PCCV auto-0, liability valuation) are not required */
      if (el.value === '' || el.value === null || el.value === undefined) {
        missing.push(label);
      }
    });
    // Date format strict check
    const dateFields = [
      ['dor','Date of Registration'],
      ['policyDate','Policy Start Date']
    ];
    const badDates = [];
    dateFields.forEach(([id,label])=>{
      const el=$(id); if(!el) return;
      const v = el.value.trim();
      if(v && !isValidDDMMYYYY(v)){
        badDates.push(label + ' — use DD-MM-YYYY (e.g. 01-07-2026), got: ' + v);
        el.classList.add('is-invalid');
        el.classList.remove('is-valid');
      } else if(v){
        el.classList.remove('is-invalid');
        el.classList.add('is-valid');
      }
    });

    if (missing.length || badDates.length) {
      let msg = '';
      if(missing.length) msg += 'Please fill / select the following fields before calculating:\n\n- ' + missing.join('\n- ');
      if(badDates.length) msg += (msg?'\n\n':'') + '❌ Invalid DATE format (must be DD-MM-YYYY):\n\n- ' + badDates.join('\n- ');
      if (window.proToast) { window.proToast(msg, 'error', 6000); } else { alert(msg); }
      return false;
    }

    // logical check: DOR must be <= Policy Date
    const dorD = safeParseDate($('dor').value);
    const polD = safeParseDate($('policyDate').value);
    if(dorD && polD && dorD > polD){
      { const m='❌ Date of Registration ('+formatDateDDMMYYYY(dorD)+') cannot be AFTER Policy Start Date ('+formatDateDDMMYYYY(polD)+'). Please correct dates in DD-MM-YYYY format.'; if (window.proToast) window.proToast(m,'error',6000); else alert(m); }
      return false;
    }

    return true;
  }

  /* ============================================================
     6.  Core calculation engine
     ============================================================ */
  let lastResult = null;

  /* ---- PRO bridge: expose result + events for history/UI modules ---- */
  window.OIC = window.OIC || {};
  window.OIC.getLastResult = function(){ return lastResult; };
  window.OIC.version = '31.0-pro';

  /* ---- Shared PDF helpers (health quotation module inhe reuse karta hai) ---- */
  window.OIC.pdf = {
    renderHTMLToCanvas: function (html) { return renderHTMLToCanvas(html); },
    canvasToA4: function (canvas) { return canvasToSinglePageA4PDF(canvas); },
    download: function (blob, name) { return downloadPDFBlob(blob, name); },
    css: function () { return getQuotePrintCSS(); },
    today: function () { return todayDDMMYYYY(); }
  };

  function runCalc() {
    const inputs = {
      vehicleType:    $('vehicleType').value,
      fuelType:       $('fuelType').value,
      isElectric:     (['evPvtCar','evTwoWheeler'].includes($('vehicleType').value) || $('fuelType').value === 'Electric') ? 'Yes' : 'No',
      cc:             num('cc'),
      seating:        num('seating'),
      dor:            $('dor').value,            // DD-MM-YYYY
      policyDate:     $('policyDate').value,     // DD-MM-YYYY
      insuredName:    ($('insuredName') ? $('insuredName').value : '').trim(),
      regNo:          ($('regNo') ? $('regNo').value : '').trim().toUpperCase(),
      policyType:     $('policyType').value,
      policyTerm:     num('policyTerm') || 1,
      zone:           $('zone').value,
      state:          $('state') ? $('state').value : '',
      invoice:        num('invoice'),
      idv:            num('idv'),
      idvNonElec:     num('idvNonElec'),
      idvElec:        num('idvElec'),
      llCount:        num('llCount'),
      llPaid:         num('llPaid'),
      privateOccupantPaSI: $('privateOccupantPaSI') ? Number($('privateOccupantPaSI').value) || 200000 : 200000,
      gst:            num('gst'),
      ncb:            Number($('ncb').value),
      uwDiscount:     num('uwDiscount'),
      antiTheft:      $('antiTheft').value,
      ndDiscount:     num('ndDiscount'),
      ndRenDiscount:  num('ndRenDiscount'),
      addOnDiscount:  num('addOnDiscount'),
      // GCCV Extra GVW Loading auto inputs
      gccvGvwThreshold: 12000,
      gccvGvwRate: 0.27,
      // NEW GCCV Towing SI column
      towingLimit: Number($('towingLimit') ? $('towingLimit').value : 10000) || 10000,
      covers: {
        nilDep:        $('nilDep').checked,
        engineProt:    $('engineProt').checked,
        consumables:   $('consumables').checked,
        keyRepl:       $('keyRepl').checked,
        rti:           $('rti').checked,
        tyreRim:       $('tyreRim').checked,
        altCar:        $('altCar').checked,
        batteryProt:   $('batteryProt').checked,
        emiProt:       $('emiProt').checked,
        persBelong:    $('persBelong').checked,
        elecAcc:       $('elecAcc').checked,
        cngKit:        $('cngKit').checked,
        towing:        $('towing').checked,
        rsa:           $('rsa').checked,
        overturning:   $('overturning').checked,
        geoExtOD:      $('geoExtOD') ? $('geoExtOD').checked : false,
        geoExtTP:      $('geoExtTP') ? $('geoExtTP').checked : false,
        odPa:          $('odPa').checked,
        passPa:        $('passPa').checked,
        privateOccupantPa: $('privateOccupantPa') ? $('privateOccupantPa').checked : false,
        privateOccupantLl: $('privateOccupantLl') ? $('privateOccupantLl').checked : false
      },
      towingLimit: $('towingLimit') ? Number($('towingLimit').value) || 10000 : 10000,
      // PA Un-named Passengers SI (₹1 lakh or ₹2 lakh)
      passPaSI: $('passPaSI') ? Number($('passPaSI').value) || 100000 : 100000,
      /* Bundle CPA term: '1' | '3' | '5' — only used for Bundle Pvt Car / 2W */
      cpaTerm: $('cpaTerm') ? $('cpaTerm').value : ''
    };

    const policyMeta = POLICY_META[inputs.policyType];
    const includesOD = policyMeta.includesOD;
    const includesTP = policyMeta.includesTP;
    const allowMultiYear = policyMeta.allowMultiYear;
    const vehMeta = VEHICLE_META[inputs.vehicleType] || VEHICLE_META.pvtCar;
    const is2WLike = ['twoWheeler', 'evTwoWheeler'].includes(inputs.vehicleType);
    const isPCCV = ['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(inputs.vehicleType);
    const isCommercial = ['taxi','auto','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge','gccv','gccv3w','miscD','ambulance'].includes(inputs.vehicleType);
    const isPrivateCar = ['pvtCar', 'evPvtCar'].includes(inputs.vehicleType);
    const isElectricVehicle = inputs.isElectric === 'Yes' || ['evPvtCar', 'evTwoWheeler'].includes(inputs.vehicleType);

    /* Determine effective years */
    // Goods 3-Wheeler (gccv3w) is a 1-year-only policy — no long-term / 3-yr concept
    const isGCCV3W = (inputs.vehicleType === 'gccv3w');

    let years = 1;
    if (isGCCV3W) {
      years = 1; // commercial goods 3W: TP & policy term are always 1-year
    } else if (inputs.policyType === 'bundle') {
      // Bundle Policy: auto 3yr for cars, 5yr for 2W
      if (is2WLike) {
        years = 5; // Two Wheeler - 5 year
      } else {
        years = 3; // Private Car - 3 year
      }
    } else if (allowMultiYear) {
      if (is2WLike && vehMeta.allowFiveYear) {
        years = inputs.policyTerm; // can be 1, 3, or 5
      } else {
        years = inputs.policyTerm === 3 ? 3 : 1;
      }
    }

    /* Optional Policy Term override — Package policy only, Car/2W family
       (matches the now-enabled policyTerm dropdown; blank stays AUTO).
       OD remains 1-yr (as in Bundle) — multi-year applies to TP/CPA/LL/PA. */
    if (inputs.policyType === 'package' && !isGCCV3W) {
      const isPvt2WFamCalc = ['pvtCar','evPvtCar','twoWheeler','evTwoWheeler'].includes(inputs.vehicleType);
      if (isPvt2WFamCalc) {
        if (inputs.policyTerm === 3) years = 3;
        else if (inputs.policyTerm === 5 && is2WLike) years = 5;
      }
    }

    const age = calcAge(inputs.policyDate, inputs.dor);
    const zoneKey = getZoneKey(inputs.zone);

    /* ============================================================
       A.  OWN DAMAGE
       ============================================================ */
    const rows = [];
    let running = 0;
    let odTotal = 0;

    let basicRate = 0;  // declared outside if-block so lastResult can capture it
    if (includesOD) {
      // 1. Basic OD
      /* PCCV: basic rate ab SEATING BAND se resolve hota hai (6-17 / 17-36 / >36),
         taaki dropdown me galat category hone par bhi sahi rate pick ho. */
      const odRateKey = (typeof resolveODRateKey === 'function')
        ? resolveODRateKey(inputs.vehicleType, inputs.seating)
        : inputs.vehicleType;
      const odSlabs = OD_RATES[odRateKey] || OD_RATES[inputs.vehicleType];
      if (odSlabs && odSlabs[zoneKey]) {
        basicRate = pickODRate(odSlabs[zoneKey], age, inputs.cc);
      }
      // Add non-electrical accessories to main IDV for basic OD calculation
      const effectiveIdvForOD = inputs.idv + (inputs.idvNonElec || 0);
      let basic = round(effectiveIdvForOD * basicRate / 100);

      // 1A. Fixed OD Addition for PCCV categories (after basic rate on IDV)
      // 1A. Fixed OD Addition — based on SEATING CAPACITY for ALL bus types
      //      (PCCV + School Bus + Staff Bus). Bands: upto 18->350, 19-36->450, 37-60->550, >60->680
      let fixedAdd = 0;
      let fixedAddNote = '';
      const isBusType = ['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge','schoolBus','staffBus'].includes(inputs.vehicleType);
      if (isBusType) {
        const seats = parseFloat(inputs.seating) || 0;
        for (const slab of BUS_FIXED_OD_ADDITION) {
          if (seats <= slab.maxSeats) { fixedAdd = slab.amount; break; }
        }
        fixedAddNote = `${VEHICLE_META[inputs.vehicleType]?.label || 'Bus'} (${seats} seats)`;
      }
      const nonElecNote = inputs.idvNonElec > 0 ? ` + Non-Elec ₹${inputs.idvNonElec.toLocaleString('en-IN')}` : '';
      if (fixedAdd > 0) {
        basic += fixedAdd;
        rows.push({ label: 'Basic OD (Rate on IDV)', detail: `${basicRate.toFixed(3)} % of IDV ₹${inputs.idv.toLocaleString('en-IN')}${nonElecNote} (${zoneKey.toUpperCase()})`, value: basic - fixedAdd, group: 'od' });
        rows.push({ label: 'Add: Fixed OD Addition', detail: `₹ ${fixedAdd} (${fixedAddNote})`, value: fixedAdd, group: 'od' });
      } else {
        rows.push({ label: 'Basic OD', detail: `${basicRate.toFixed(3)} % of IDV ₹${inputs.idv.toLocaleString('en-IN')}${nonElecNote} (${zoneKey.toUpperCase()})`, value: basic, group: 'od' });
      }
      running = basic;

      // 1B. GCCV Extra GVW Loading — ₹0.27/kg above 12,000 kg GVW
      let gvwLoading = 0;
      let gvwExcessKg = 0;
      if (inputs.vehicleType === 'gccv') {
        const threshold = 12000;
        const ratePerKg = 0.27;

        if (inputs.cc > threshold) {
          gvwExcessKg = inputs.cc - threshold;
          gvwLoading = round(gvwExcessKg * ratePerKg);
          if (gvwLoading > 0) {
            basic += gvwLoading;
            running += gvwLoading;
            rows.push({
              label: 'Add: Extra GVW Loading (GCCV)',
              detail: `${gvwExcessKg.toLocaleString('en-IN')} kg × ₹${ratePerKg}/kg above ${threshold.toLocaleString('en-IN')} kg GVW`,
              value: gvwLoading,
              group: 'od'
            });
          }
        }
        if (gvwLoading === 0 && inputs.cc > 0) {
          rows.push({
            label: 'Extra GVW Loading',
            detail: `No loading — GVW ${inputs.cc.toLocaleString('en-IN')} kg ≤ ${threshold.toLocaleString('en-IN')} kg threshold (₹${ratePerKg}/kg above threshold)`,
            value: 0,
            group: 'od',
            muted: true
          });
        }
      }

      // 2. Engine Protection
      // Two Wheeler: Bundled / SAOD only, age <= 5 years. GCCV: Package only,
      // with first registration controlling the five-year eligibility limit.
      // Neither product can be added mid-term.
      let ep = 0;
      let epRate = 0;
      const isTwoWheelEngine = inputs.vehicleType === 'twoWheeler' || inputs.vehicleType === 'evTwoWheeler';
      const twoWheelEngineEligible = isTwoWheelEngine && ['bundle', 'saod'].includes(inputs.policyType) && age >= 0 && age <= 5;
      const isGccvEngine = inputs.vehicleType === 'gccv';
      const gccvEngineAge = calcAge(inputs.policyDate, inputs.dor);
      const gccvEngineAgeBasis = 'registration date';
      const gccvEngineEligible = isGccvEngine && inputs.policyType === 'package' && gccvEngineAge >= 0 && gccvEngineAge <= 5;
      const engineAgeForRate = isGccvEngine ? gccvEngineAge : age;
      if (inputs.covers.engineProt) {
        if (isTwoWheelEngine && !twoWheelEngineEligible) {
          rows.push({
            label: 'Engine Protection',
            detail: '⚠️ Two Wheeler Engine Protect is available only with Bundled / SAOD Policy up to 5 years; no mid-term inclusion.',
            value: 0, group: 'od', muted: true
          });
        } else if (isGccvEngine && !gccvEngineEligible) {
          rows.push({
            label: 'Engine Protection',
            detail: '⚠️ GCCV Engine Protect is available only with Package Policy up to 5 years from registration date; no mid-term inclusion.',
            value: 0, group: 'od', muted: true
          });
        } else {
          epRate = getEngineProtRate(inputs.vehicleType, inputs.fuelType, engineAgeForRate);
          if (epRate > 0) {
            ep = round(inputs.idv * epRate / 100);
            const depreciationDetail = inputs.covers.nilDep
              ? 'eligible Dep Cap / Nil Dep selected — no depreciation only while age ≤ 5 at add-on commencement'
              : 'base-policy depreciation applies (Dep Cap / Nil Dep not selected)';
            const detail = isTwoWheelEngine
              ? `${parseFloat(epRate.toFixed(3))} % of IDV (${inputs.fuelType}) · Bundled / SAOD · age ≤ 5 yr · no NCB on add-on`
              : isGccvEngine
                ? `${parseFloat(epRate.toFixed(3))} % of IDV ₹${inputs.idv.toLocaleString('en-IN')} · GCCV Package · age from ${gccvEngineAgeBasis} · no mid-term inclusion · ${depreciationDetail}`
                : `${parseFloat(epRate.toFixed(3))} % of IDV (${inputs.fuelType})`;
            rows.push({ label: 'Add: Engine Protection', detail, value: ep, group: 'od' });
            running += ep;
          } else {
            rows.push({ label: 'Engine Protection', detail: '⚠️ Not available for the selected vehicle age.', value: 0, group: 'od', muted: true });
          }
        }
      } else {
        rows.push({ label: 'Add: Engine Protection', detail: 'Not opted', value: 0, group: 'od', muted: true });
      }

      // 3. EP Disc/Load (Pvt Car / EV Pvt Car only)
      // ------------------------------------------------------------
      // PRIORITY logic (bullet-proof):
      //   A) IDV ≥ ₹20L  → LOADING side only (NEVER discount)
      //        CC ≤ 1500          → 0
      //        CC 1501–2499       → 10% loading
      //        CC ≥ 2500          → 15% loading
      //   B) ₹10L < IDV < ₹20L → MIDDLE
      //        CC ≤ 1500          → 10% discount (CC only)
      //        CC 1501–2499       → 0 (cancel)
      //        CC ≥ 2500          → 10% loading
      //   C) IDV ≤ ₹10L → DISCOUNT only (NEVER loading)
      //        CC ≤ 1500          → 15% discount (10+10 cap)
      //        CC > 1500          → 10% discount (IDV only)
      // NCB applies on final disc/load amount.
      // ------------------------------------------------------------
      let epDisc = 0;
      /* User-confirmed: Electric Private Car uses the same Engine Protect
         discount/loading matrix as Petrol / Diesel Private Car. The selected
         capacity is shown as KW for EV and CC for conventional vehicles. */
      const isPvtCarFamily = ['pvtCar', 'evPvtCar'].includes(inputs.vehicleType);
      if (ep > 0 && isPvtCarFamily) {
        let epAdjPct = 0;
        let epAdjReason = '';
        // Force numeric (avoid string compare bugs)
        const epIdv = Number(inputs.idv) || 0;
        let epCc = Number(inputs.cc) || 0;

        // ===== PRIORITY BRANCHES (mutually exclusive) =====
        if (epIdv >= 2000000) {
          // A) HIGH IDV — loading only, discount FORBIDDEN
          if (epCc >= 2500) {
            epAdjPct = 15;
            epAdjReason = 'IDV ≥ ₹20L AND Capacity ≥ 2500 — 15% loading';
          } else if (epCc > 1500) {
            epAdjPct = 10;
            epAdjReason = 'IDV ≥ ₹20L AND Capacity 1501–2499 — 10% loading';
          } else {
            epAdjPct = 0;
            epAdjReason = 'IDV ≥ ₹20L AND Capacity ≤ 1500 — No loading/discount';
          }
        } else if (epIdv > 1000000) {
          // B) MIDDLE IDV
          if (epCc >= 2500) {
            epAdjPct = 10;
            epAdjReason = '₹10L < IDV < ₹20L AND Capacity ≥ 2500 — 10% loading';
          } else if (epCc > 1500) {
            epAdjPct = 0;
            epAdjReason = '₹10L < IDV < ₹20L AND Capacity 1501–2499 — No loading/discount (cancel)';
          } else {
            epAdjPct = -10;
            epAdjReason = '₹10L < IDV < ₹20L AND Capacity ≤ 1500 — 10% discount (CC only)';
          }
        } else {
          // C) LOW IDV — discount only, loading FORBIDDEN
          if (epCc <= 1500) {
            epAdjPct = -15;
            epAdjReason = 'IDV ≤ ₹10L AND Capacity ≤ 1500 — 15% discount (10+10 capped)';
          } else {
            epAdjPct = -10;
            epAdjReason = 'IDV ≤ ₹10L AND Capacity > 1500 — 10% discount (IDV only)';
          }
        }

        epDisc = round(ep * epAdjPct / 100);
        const engineLabel = (inputs.vehicleType === 'evPvtCar' || (isElectricVehicle && ['pvtCar','evPvtCar'].includes(inputs.vehicleType)))
          ? `${inputs.cc || 0} KW`
          : `${inputs.cc || 0} CC`;
        if (epAdjPct < 0) {
          const epDiscNcb = inputs.ncb > 0 ? round(-epDisc * inputs.ncb / 100) : 0;
          const epDiscFinal = epDisc + epDiscNcb;
          const ncbNote = inputs.ncb > 0 ? ` (NCB ${inputs.ncb}% applied: −₹${Math.abs(epDiscNcb).toLocaleString('en-IN')})` : '';
          rows.push({ label: 'Less: EP Discount', detail: `${Math.abs(epAdjPct)} % discount on EP (${engineLabel}, IDV: ₹${epIdv.toLocaleString('en-IN')} — ${epAdjReason})${ncbNote}`, value: epDiscFinal, group: 'od' });
          running += epDiscFinal;
        } else if (epAdjPct > 0) {
          const epLoadNcb = inputs.ncb > 0 ? round(-epDisc * inputs.ncb / 100) : 0;
          const epLoadFinal = epDisc + epLoadNcb;
          const ncbNote = inputs.ncb > 0 ? ` (NCB ${inputs.ncb}% applied: −₹${Math.abs(epLoadNcb).toLocaleString('en-IN')})` : '';
          rows.push({ label: 'Add: EP Loading', detail: `${epAdjPct} % loading on EP (${engineLabel}, IDV: ₹${epIdv.toLocaleString('en-IN')} — ${epAdjReason})${ncbNote}`, value: epLoadFinal, group: 'od' });
          running += epLoadFinal;
        } else {
          rows.push({ label: 'EP Disc/Load', detail: `No discount / loading (${engineLabel}, IDV: ₹${epIdv.toLocaleString('en-IN')} — ${epAdjReason})`, value: 0, group: 'od', muted: true });
        }
      } else if (ep > 0) {
        rows.push({ label: 'EP Disc/Load', detail: 'Applicable for Pvt Car only', value: 0, group: 'od', muted: true });
      } else {
        rows.push({ label: 'EP Disc/Load', detail: '—', value: 0, group: 'od', muted: true });
      }

      // 4. Electrical Accessories (Non-Elec is added to main IDV, not separate)
      let elAcc = 0;
      if (inputs.covers.elecAcc) {
        const elRate = ADDON_FACTORS.elecAcc[inputs.vehicleType] || 4.00;
        
        if (inputs.idvElec > 0) {
          elAcc = round(inputs.idvElec * elRate / 100);
          rows.push({ label: 'Add: Electrical Accessories', detail: `${elRate.toFixed(2)} % of Elec. Accessories IDV ₹${inputs.idvElec.toLocaleString('en-IN')}`, value: elAcc, group: 'od' });
          running += elAcc;
        } else {
          rows.push({ label: 'Electrical Accessories', detail: 'Enter electrical accessories IDV to charge', value: 0, group: 'od', muted: true });
        }
        
        if (inputs.idvNonElec > 0) {
          rows.push({ label: 'Non-Electrical Accessories', detail: `₹${inputs.idvNonElec.toLocaleString('en-IN')} added to main IDV (included)`, value: 0, group: 'od', muted: true });
        }
      } else {
        if (inputs.idvElec > 0 || inputs.idvNonElec > 0) {
          rows.push({ label: 'Electrical / Non-Elec. Accessories', detail: 'Opt the checkbox to charge accessories cover', value: 0, group: 'od', muted: true });
        }
      }

      // 5. CNG/LPG OD
      let cngOD = 0;
      const isGCCV_OD = (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w');
      if (inputs.covers.cngKit && (inputs.fuelType === 'CNG' || inputs.fuelType === 'LPG' || isGCCV_OD)) {
        if (isGCCV_OD) {
          const cngBaseOD = Math.max(0, basic - (typeof gvwLoading !== 'undefined' ? gvwLoading : 0));
          cngOD = round(cngBaseOD * CNG_OD_PCT);
          if (cngOD > 0) {
            rows.push({ label: 'Add: CNG Cover (OD)', detail: `5% of Basic OD (₹${cngBaseOD.toLocaleString('en-IN')}) – GVW loading excluded [GCCV]`, value: cngOD, group: 'od' });
            running += cngOD;
          } else {
            rows.push({ label: 'CNG Cover (OD)', detail: 'Basic OD = 0', value: 0, group: 'od', muted: true });
          }
        } else if (inputs.vehicleType === 'taxi') {
          // TAXI: CNG OD picked on BASIC OD (not IDV) — 5% of Basic OD [per requirement]
          cngOD = round(basic * CNG_OD_PCT);
          if (cngOD > 0) {
            rows.push({ label: 'Add: CNG Cover (OD)', detail: `5% of Basic OD (₹${basic.toLocaleString('en-IN')}) [Taxi]`, value: cngOD, group: 'od' });
            running += cngOD;
          } else {
            rows.push({ label: 'CNG Cover (OD)', detail: 'Basic OD = 0', value: 0, group: 'od', muted: true });
          }
        } else {
          // Pvt Car (and other non-GCCV/non-Taxi): CNG OD = 5% of Basic OD
          cngOD = round(basic * CNG_OD_PCT);
          if (cngOD > 0) {
            rows.push({ label: 'Add: CNG Cover (OD)', detail: `5% of Basic OD (₹${basic.toLocaleString('en-IN')})`, value: cngOD, group: 'od' });
            running += cngOD;
          } else {
            rows.push({ label: 'CNG Cover (OD)', detail: 'Basic OD = 0', value: 0, group: 'od', muted: true });
          }
        }
      }

      // 6. Additional Towing
      let towing = 0;
      if (inputs.covers.towing) {
        if (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w') {
          const towingSI = Number($('towingLimit') ? $('towingLimit').value : 10000) || 10000;
          const towingRate = (towingSI > 10000) ? 0.075 : 0.05;
          towing = round(towingSI * towingRate);
          const pctLabel = (towingSI > 10000) ? '7.5%' : '5%';
          rows.push({
            label: 'Add: Additional Towing',
            detail: `₹${towingSI.toLocaleString('en-IN')} @ ${pctLabel}`,
            value: towing,
            group: 'od'
          });
        } else {
          /* Fixed towing charges per "TOWING CHARGES" circular:
             Two Wheeler ₹300 | Pvt Car ₹1,500 — EV variants same as ICE.
             Other types unchanged at legacy ₹2,000 (GCCV handled by SI slab above). */
          const vt = inputs.vehicleType;
          towing = (vt === 'twoWheeler' || vt === 'evTwoWheeler') ? 300
                : (vt === 'pvtCar' || vt === 'evPvtCar') ? 1500
                : 2000;
          rows.push({ label: 'Add: Additional Towing', detail: `Fixed ₹${towing.toLocaleString('en-IN')}`, value: towing, group: 'od' });
        }
        running += towing;
      }

      // 6A. Road Side Assistance (RSA) — flat premium from the RSA UW table.
      // This is outside U/W and NCB bases; GST is applied with the applicable OD premium.
      let rsa = 0;
      if (inputs.covers.rsa) {
        const rsaContext = {
          vehicleType: inputs.vehicleType,
          policyType: inputs.policyType,
          policyTerm: years,
          ageYears: age,
          seating: inputs.seating,
          gvw: inputs.cc
        };
        rsa = typeof getRSAPremium === 'function' ? getRSAPremium(rsaContext) : 0;
        const rsaLabel = typeof getRSAPolicyLabel === 'function' ? getRSAPolicyLabel(rsaContext) : 'Selected policy';
        if (rsa > 0) {
          rows.push({
            label: 'Add: Roadside Assistance (RSA)',
            detail: '₹' + rsa.toLocaleString('en-IN') + ' flat — ' + rsaLabel + ' · no U/W / NCB discount',
            value: rsa,
            group: 'od'
          });
          running += rsa;
        } else {
          rows.push({
            label: 'Roadside Assistance (RSA)',
            detail: 'Not available for this vehicle capacity / GVW',
            value: 0,
            group: 'od',
            muted: true
          });
        }
      }

      // 6B. Geographical Extension (OD)
      let geoExtOD = 0;
      if (inputs.covers.geoExtOD) {
        geoExtOD = 400;
        rows.push({ label: 'Add: Geographical Extension (OD)', detail: 'Fixed ₹400', value: geoExtOD, group: 'od' });
        running += geoExtOD;
      }

      // 7. Overturning Cover
      //    Class D (Misc-D / Ambulance) -> 5 per mille of IDV.
      //    Baaki vehicles -> 5 % of Basic OD (purana behaviour).
      let overturn = 0;
      if (inputs.covers.overturning) {
        const otPerMille = (ADDON_FACTORS.overturningIdvPerMille || {})[inputs.vehicleType];
        if (otPerMille) {
          const otIdv = Number(inputs.idv) || 0;
          overturn = round(otIdv * otPerMille / 1000);
          rows.push({
            label: 'Add: Overturning Cover',
            detail: otPerMille + ' per mille (\u2030) of IDV \u20b9' + otIdv.toLocaleString('en-IN'),
            value: overturn, group: 'od'
          });
        } else {
          overturn = round(basic * 0.05);
          rows.push({ label: 'Add: Overturning Cover', detail: '5 % of Basic', value: overturn, group: 'od' });
        }
        running += overturn;
      }

      // 8. IMT-23
      const imt23Rate = ADDON_FACTORS.imt23[inputs.vehicleType] || 0;
      let imt23 = 0;
      if (imt23Rate > 0) {
        const isGCCVWithExtras = (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w');
        /* Class D (Misc-D / Ambulance): IMT-23 Basic + Overturning Cover par lagta hai. */
        const isClassDImt = (inputs.vehicleType === 'miscD' || inputs.vehicleType === 'ambulance');
        const imtBase = isGCCVWithExtras
          ? (basic + (inputs.covers.geoExtOD && geoExtOD > 0 ? geoExtOD : 0) + (inputs.covers.towing && towing > 0 ? towing : 0) + (inputs.covers.cngKit && cngOD > 0 ? cngOD : 0))
          : (isClassDImt ? (basic + overturn) : basic);
        imt23 = round(imtBase * imt23Rate / 100);
        const parts = [`${basic.toLocaleString('en-IN')} (Basic)`];
        if (inputs.covers.geoExtOD && geoExtOD > 0) parts.push(`₹${geoExtOD} (Geo)`);
        if (inputs.covers.towing && towing > 0) parts.push(`₹${towing} (Tow)`);
        if (isGCCVWithExtras && inputs.covers.cngKit && cngOD > 0) parts.push(`₹${cngOD} (CNG)`);
        const imtDetail = isGCCVWithExtras
          ? `${imt23Rate} % of Basic + Geo + Towing + CNG (${parts.join(' + ')})`
          : (isClassDImt && overturn > 0
              ? `${imt23Rate} % of Basic + Overturning (₹${basic.toLocaleString('en-IN')} + ₹${overturn.toLocaleString('en-IN')} = ₹${imtBase.toLocaleString('en-IN')})`
              : `${imt23Rate} % of Basic OD`);
        rows.push({ label: 'Add: IMT-23', detail: imtDetail, value: imt23, group: 'od' });
        running += imt23;
      } else if (inputs.vehicleType !== 'taxi') {
        /* Taxi: IMT-23 not applicable — row hidden completely */
        rows.push({ label: 'Add: IMT-23 (Basic+El+CNG+Tow)', detail: '—', value: 0, group: 'od', muted: true });
      }

      // 9. U/W Discount
      const uwBase = basic + elAcc + cngOD + overturn + imt23;
      const uwAmt  = round(-uwBase * inputs.uwDiscount / 100);
      if (uwAmt) {
        rows.push({ label: 'Less: U/W Discount', detail: `${inputs.uwDiscount} % on Basic+El+IMT+CNG+OT`, value: uwAmt, group: 'od' });
        running += uwAmt;
      }
      const postUWBase = running;
      const isGCCVDepCap = (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w');
      const commercialDepCapBase = basic + imt23 
        + (isGCCVDepCap ? geoExtOD : 0)
        + (cngOD > 0 ? cngOD : 0)
        + (elAcc > 0 ? elAcc : 0);

      // 10. Consumables Cover
      let consum = 0;
      if (inputs.covers.consumables) {
        const isGCCV = (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w');
        /* TAXI removed from fixed 0.25% list — taxi now uses age-based table (0.10 / 0.11 / 0.14 upto 5 yrs) */
        const isOtherCommercial = ['auto','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge','miscD','ambulance'].includes(inputs.vehicleType);

        if (isGCCV) {
          const cRate = getConsumablesRate(age, 'gccv');
          consum = round(inputs.idv * cRate / 100);
          rows.push({ 
            label: 'Add: Consumables Cover', 
            detail: `${cRate.toFixed(2)} % of IDV (GCCV — age: ${age.toFixed(1)} yr)`, 
            value: consum, 
            group: 'od' 
          });
          running += consum;
        } else if (inputs.vehicleType === 'taxi') {
          /* TAXI: age-based — 0.10% (new), 0.11% (2-3 yr), 0.14% (3-5 yr). >5 yr NOT available.
             Charged on (IDV + Non-Elec Accessories) per requirement */
          const cRate = getConsumablesRate(age, 'taxi');
          if (cRate > 0) {
            const consumBase = inputs.idv + inputs.idvNonElec;
            consum = round(consumBase * cRate / 100);
            rows.push({
              label: 'Add: Consumables Cover',
              detail: `${cRate.toFixed(2)} % of (IDV + Non-Elec Acc) ₹${consumBase.toLocaleString('en-IN')} (Taxi — age: ${age.toFixed(1)} yr)`,
              value: consum,
              group: 'od'
            });
            running += consum;
          } else {
            rows.push({ label: 'Consumables Cover', detail: '⚠️ Not available — taxi age exceeds 5 years', value: 0, group: 'od', muted: true });
          }
        } else if (isOtherCommercial) {
          const cRate = 0.25;
          consum = round(inputs.idv * cRate / 100);
          rows.push({ 
            label: 'Add: Consumables Cover', 
            detail: `${cRate.toFixed(2)} % of IDV (Commercial — fixed)`, 
            value: consum, 
            group: 'od' 
          });
          running += consum;
        } else if (age > 5) {
          rows.push({ label: 'Consumables Cover', detail: '⚠️ Not available — vehicle age exceeds 5 years', value: 0, group: 'od', muted: true });
        } else {
          const cRate = getConsumablesRate(age);
          /* ===== FIX FOR PVT CAR + EV PVT CAR (User Request) =====
             - pvtCar & evPvtCar: Consumables on (Basic IDV + Non-Elec + Elec) = Total IDV
          */
          let consumBase = inputs.idv;
          let consumDetailExtra = '';
          if (['pvtCar','evPvtCar'].includes(inputs.vehicleType)) {
            consumBase = (inputs.idv || 0) + (inputs.idvNonElec || 0) + (inputs.idvElec || 0);
            const tag = inputs.vehicleType==='evPvtCar' ? 'EV' : 'Pvt Car';
            consumDetailExtra = ` — ${tag}: Basic ₹${inputs.idv.toLocaleString('en-IN')} + Non-Elec ₹${(inputs.idvNonElec||0).toLocaleString('en-IN')} + Elec ₹${(inputs.idvElec||0).toLocaleString('en-IN')} = Total ₹${consumBase.toLocaleString('en-IN')}`;
          }
          consum = round(consumBase * cRate / 100);
          rows.push({ label: 'Add: Consumables Cover', detail: `${cRate.toFixed(2)} % of ${['pvtCar','evPvtCar'].includes(inputs.vehicleType)?'Total IDV':'IDV'} ₹${consumBase.toLocaleString('en-IN')} (age: ${age.toFixed(1)} yr)${consumDetailExtra}`, value: consum, group: 'od' });
          running += consum;
        }
      }

      // 11. Key Replacement
      let key = 0;
      if (inputs.covers.keyRepl) {
        if (inputs.vehicleType === 'taxi') {
          /* TAXI: ₹250 up to IDV ₹5L, ₹400 above ₹5L */
          key = (inputs.idv > 500000) ? 400 : 250;
          const keyNote = (inputs.idv > 500000) ? 'Taxi — IDV > ₹5L (₹400)' : 'Taxi — IDV ≤ ₹5L (₹250)';
          rows.push({ label: 'Add: Key Replacement', detail: keyNote, value: key, group: 'od' });
        } else {
          const keySlab = getKeyReplacementSlab(inputs.idv);
          key = keySlab.premium;
          rows.push({ label: 'Add: Key Replacement', detail: `${keySlab.label} — slab premium`, value: key, group: 'od' });
        }
        running += key;
      }

      // 12. RTI
      let rti = 0;
      if (inputs.covers.rti) {
        const rRate = getRTIRate(inputs.vehicleType, age);
        if (rRate > 0) {
          /* TAXI: RTI charged on (IDV + Non-Elec Accessories) per requirement */
          const rtiBase = (inputs.vehicleType === 'taxi')
            ? (inputs.idv + inputs.idvNonElec)
            : inputs.idv;
          rti = round(rtiBase * rRate / 100);
          const rtiDetail = (inputs.vehicleType === 'taxi')
            ? `${rRate.toFixed(2)} % of (IDV + Non-Elec Acc) ₹${rtiBase.toLocaleString('en-IN')} (age: ${age.toFixed(1)} yr)`
            : `${rRate.toFixed(2)} % of IDV (age: ${age.toFixed(1)} yr)`;
          rows.push({ label: 'Add: Return to Invoice (IDV)', detail: rtiDetail, value: rti, group: 'od' });
          running += rti;
        } else if (inputs.vehicleType === 'taxi' && age > 3) {
          rows.push({ label: 'Return to Invoice (RTI)', detail: '⚠️ Not available — taxi age exceeds 3 years', value: 0, group: 'od', muted: true });
        }
      }

      // 13. Nil Depreciation / Dep Cap — Calculated on Total IDV (Main + Non-Elec + Elec Accessories)
      let nd = 0;
      const totalIdvForDepCap = (inputs.idv || 0) + (inputs.idvNonElec || 0) + (inputs.idvElec || 0);
      const ndOdBase = isCommercial ? commercialDepCapBase : basic;
      if (inputs.covers.nilDep) {
        const ndResult = calcNilDepPremium({
          vehicleType: inputs.vehicleType,
          fuelType:    inputs.fuelType,
          age:         age,
          cc:          inputs.cc || inputs.seating,
          ncb:         inputs.ncb,
          idv:         totalIdvForDepCap,
          odPremium:   ndOdBase
        });
        if (ndResult.eligible && ndResult.premium > 0) {
          nd = ndResult.premium;
          const accessoriesNote = (inputs.idvNonElec > 0 || inputs.idvElec > 0)
            ? ` (IDV ₹${inputs.idv.toLocaleString('en-IN')} + Non-Elec ₹${inputs.idvNonElec.toLocaleString('en-IN')} + Elec ₹${inputs.idvElec.toLocaleString('en-IN')})`
            : '';
          const detail = (ndResult.basis === 'IDV')
            ? `${ndResult.rate} % of Total IDV ₹${totalIdvForDepCap.toLocaleString('en-IN')}${accessoriesNote}`
            : (inputs.vehicleType === 'taxi'
                ? `${ndResult.rate} % of (OD + Elec Acc + CNG OD) (₹${ndOdBase.toLocaleString('en-IN')})`
                : `${ndResult.rate} % of OD + Extra GVW + IMT-23${isGCCVDepCap ? ' + Geo Ext OD + CNG OD' : ''} (₹${ndOdBase.toLocaleString('en-IN')})`);
          rows.push({ label: 'Add: Nil Depreciation Cover', detail: detail, value: nd, group: 'od' });
          running += nd;
        } else if (!ndResult.eligible) {
          rows.push({
            label: 'Nil Depreciation Cover',
            detail: '⚠️ ' + ndResult.reason,
            value: 0,
            group: 'od',
            muted: true
          });
        }
      }

      // 14. Alternate Car Benefit
      let acb = 0;
      if (inputs.covers.altCar) {
        const acbRate = ADDON_FACTORS.altCar[inputs.vehicleType] || 0.10;
        acb = round(inputs.idv * acbRate / 100);
        rows.push({ label: 'Add: Alternative Car Benefit', detail: `${acbRate} % of IDV`, value: acb, group: 'od' });
        running += acb;
      }

      // 15. Battery Protection
      // Supports separately controlled new EV Pvt Car, EV 2W, PCCV and GCCV
      // Package Battery Protect schedules. Commercial age always uses first registration.
      let bp = 0;
      if (inputs.covers.batteryProt) {
        const BPC_NEW_VEHICLE_YEARS = 31 / 365.25;
        const batteryEligibleFuel = ['Electric', 'Hybrid'].includes(inputs.fuelType);
        const isEv2W = ['twoWheeler', 'evTwoWheeler'].includes(inputs.vehicleType) && batteryEligibleFuel;
        const isNewEvPvtCarBundle = ['pvtCar', 'evPvtCar'].includes(inputs.vehicleType) && batteryEligibleFuel &&
          inputs.policyType === 'bundle' && age >= 0 && age <= BPC_NEW_VEHICLE_YEARS;
        const batteryRatingVehicle = inputs.vehicleType === 'pvtCar' ? 'evPvtCar'
          : inputs.vehicleType === 'twoWheeler' ? 'evTwoWheeler'
          : inputs.vehicleType;
        const pccvBatteryTypes = ['taxi','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'];
        const pccvBatteryAge = calcAge(inputs.policyDate, inputs.dor);
        const pccvBatteryAgeBasis = 'registration date';
        const isPccvEvPackage = pccvBatteryTypes.includes(inputs.vehicleType) &&
          inputs.policyType === 'package' && ['Electric', 'Hybrid'].includes(inputs.fuelType) && pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
        const isGccvEvPackage = inputs.vehicleType === 'gccv' && inputs.policyType === 'package' &&
          ['Electric', 'Hybrid'].includes(inputs.fuelType) && pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
        const bpCoPayEl = $('bpCoPay');
        const isCoPayProduct = isEv2W || isNewEvPvtCarBundle || isPccvEvPackage || isGccvEvPackage;
        const bpCoPay = (isCoPayProduct && bpCoPayEl && bpCoPayEl.value === 'coPay') ? 'coPay' : 'standard';
        const ev2wData = ADDON_FACTORS.batteryProt.evTwoWheeler;
        const ev2wMaxAge = (ev2wData && ev2wData.maxAge != null) ? ev2wData.maxAge : 5;

        if (!isNewEvPvtCarBundle && !isEv2W && !isPccvEvPackage && !isGccvEvPackage) {
          rows.push({
            label: 'Battery Protect',
            detail: '⚠️ Available only for an eligible EV / Hybrid EV product and its required policy type / age.',
            value: 0, group: 'od', muted: true
          });
        } else if (isEv2W && age > ev2wMaxAge) {
          rows.push({ label: 'Add: Battery Protection', detail: '⚠️ Not available — EV 2W age exceeds 5 years (UW: Decline)', value: 0, group: 'od', muted: true });
        } else {
          const batteryAge = (isPccvEvPackage || isGccvEvPackage) ? pccvBatteryAge : age;
          const bpRate = getBatteryProtRate(batteryRatingVehicle, batteryAge, bpCoPay);
          if (bpRate <= 0) {
            rows.push({ label: 'Battery Protect', detail: '⚠️ Not available for the selected vehicle / policy / age.', value: 0, group: 'od', muted: true });
          } else {
            const batteryBase = inputs.idv || 0;
            const commercialCoPayPct = (isPccvEvPackage || isGccvEvPackage) && typeof getBatteryProtCoPayPercent === 'function'
              ? getBatteryProtCoPayPercent(inputs.vehicleType, batteryAge, bpCoPay) : 0;
            const coPayTag = isCoPayProduct ? (bpCoPay === 'coPay' ? 'With Co-Pay' : 'Without Co-Pay') : '';
            let detail;
            if (isNewEvPvtCarBundle) {
              detail = `${bpRate.toFixed(2)} % of IDV ₹${batteryBase.toLocaleString('en-IN')} — New EV / Hybrid Pvt Car Bundled · ${coPayTag} · max 2 claims · no NCB`;
            } else if (isPccvEvPackage) {
              const pccvClass = inputs.vehicleType === 'taxi' ? 'Taxi PCCV' : 'PCCV Other Category';
              const share = bpCoPay === 'coPay' ? ` · insured co-pay ${commercialCoPayPct}%` : '';
              detail = `${bpRate.toFixed(2)} % of IDV ₹${batteryBase.toLocaleString('en-IN')} — ${pccvClass} Package · age from ${pccvBatteryAgeBasis} · ${coPayTag}${share} · max 2 claims · no mid-term inclusion`;
            } else if (isGccvEvPackage) {
              const share = bpCoPay === 'coPay' ? ` · insured co-pay ${commercialCoPayPct}%` : '';
              detail = `${bpRate.toFixed(2)} % of IDV ₹${batteryBase.toLocaleString('en-IN')} — GCCV Package · age from ${pccvBatteryAgeBasis} · ${coPayTag}${share} · max 2 claims · no mid-term inclusion`;
            } else {
              detail = `${bpRate.toFixed(2)} % of IDV ₹${batteryBase.toLocaleString('en-IN')} — EV 2W · ${coPayTag}`;
            }
            bp = round(batteryBase * bpRate / 100);
            rows.push({ label: 'Add: Battery Protection', detail, value: bp, group: 'od' });
            running += bp;
          }
        }
      }

      // 17. Tyre & Rim — Charged on INVOICE PRICE, not IDV
      let tr = 0;
      if (inputs.covers.tyreRim) {
        const trRate = ADDON_FACTORS.tyreRim[inputs.vehicleType] || 0.20;
        tr = round(inputs.invoice * trRate / 100);
        rows.push({ label: 'Add: Tyre & Rim Protection', detail: `${trRate} % of Invoice Price (₹${inputs.invoice.toLocaleString('en-IN')})`, value: tr, group: 'od' });
        running += tr;
      }

      // 18-19. EMI / PB
      if (inputs.covers.emiProt) {
        rows.push({ label: 'Add: EMI Protection', detail: 'Quote-based', value: 0, group: 'od', muted: true });
      }
      // Show/hide Personal Belongings SI selector
    const persBelongSIField = $('persBelongSIField');
    const persBelongCb = $('persBelong');
    if (persBelongSIField && persBelongCb) {
      persBelongSIField.style.display = persBelongCb.checked ? '' : 'none';
    }
    
    // 18. Personal Belongings Cover
      if (inputs.covers.persBelong) {
        const persBelongSI = Number($('persBelongSI') ? $('persBelongSI').value : 5000) || 5000;
        let pbPremium = 0;
        if (persBelongSI === 10000) {
          pbPremium = 650;
        } else {
          pbPremium = 400; // ₹5,000 SI
        }
        rows.push({ label: 'Add: Loss of Personal Belongings', detail: `SI ₹${persBelongSI.toLocaleString('en-IN')} (Fixed Premium)`, value: pbPremium, group: 'od' });
        running += pbPremium;
      }

      // 20. ND Discount
      let ndDisc = 0;
      if (nd > 0 && inputs.ndDiscount > 0) {
        ndDisc = round(-nd * inputs.ndDiscount / 100);
        const ndDiscLabel = (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w') ? 'Less: Dep Cap Discount' : 'Less: NIL Dep. Discount';
        rows.push({ label: ndDiscLabel, detail: `${inputs.ndDiscount} % on ND premium`, value: ndDisc, group: 'od' });
        running += ndDisc;
      }

      // 21. Add-on Discount
      const addonBase = rti + acb + bp + tr;
      if (addonBase > 0 && inputs.addOnDiscount > 0) {
        const v = round(-addonBase * inputs.addOnDiscount / 100);
        rows.push({ label: 'Less: Add-on Discount', detail: `${inputs.addOnDiscount} % on RTI/ACB/BP/TR`, value: v, group: 'od' });
        running += v;
      }

      // 22. ND Renewal Discount
      let ndRenDisc = 0;
      if (nd > 0 && inputs.ndRenDiscount > 0) {
        ndRenDisc = round(-nd * inputs.ndRenDiscount / 100);
        rows.push({ label: 'Less: Renewal Disc (NIL Dep)', detail: `${inputs.ndRenDiscount} %`, value: ndRenDisc, group: 'od' });
        running += ndRenDisc;
      }

      // 23. Anti-theft Discount
      let atd = 0;
      if (inputs.antiTheft === 'Yes') {
        atd = Math.max(-ANTI_THEFT_CAP, +(-postUWBase * ANTI_THEFT_PCT / 100).toFixed(2));
        rows.push({ label: 'Less: Anti-Theft Discount', detail: `2.5 % of (Basic+EP+El-Disc), cap ₹ ${ANTI_THEFT_CAP}`, value: atd, group: 'od' });
        running += atd;
      }

      // 24. NCB
      let ncbAmt = 0;
      if (inputs.ncb > 0) {
        const isClassD = ['miscD','ambulance'].includes(inputs.vehicleType);
        let ncbBase, ncbDetail;
        if (isPCCV) {
          const netDepCap = Math.max(0, nd + ndDisc + ndRenDisc);
          ncbBase = Math.max(0, postUWBase + netDepCap + atd);
          ncbDetail = `On OD Premium after IMT-23 & U/W Disc ₹${postUWBase.toLocaleString('en-IN')} + Dep Cap after discount ₹${netDepCap.toLocaleString('en-IN')} - Anti-Theft Discount ₹${Math.abs(atd).toLocaleString('en-IN')}`;
        } else if (isClassD) {
          // Class D (Ambulance / Misc D): NCB on OD after UW + Nil Dep after Dep Cap discount
          const netDepCap = Math.max(0, nd + ndDisc + ndRenDisc);
          ncbBase = Math.max(0, postUWBase + netDepCap + atd);
          ncbDetail = `On OD Premium after IMT-23 & U/W Disc ₹${postUWBase.toLocaleString('en-IN')} + Dep Cap after discount ₹${netDepCap.toLocaleString('en-IN')} - Anti-Theft Discount ₹${Math.abs(atd).toLocaleString('en-IN')}`;
        } else if (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w') {
          // GCCV Engine Protect is expressly rated with no NCB. postUWBase
          // already contains EP, so remove it before applying commercial NCB.
          const netDepCap = Math.max(0, nd + ndDisc + ndRenDisc);
          const gccvNcbBaseExcludingEngine = Math.max(0, postUWBase - ep);
          ncbBase = Math.max(0, gccvNcbBaseExcludingEngine + netDepCap + atd);
          const engineExclusion = ep > 0 ? ` + Engine Protect ₹${ep.toLocaleString('en-IN')} excluded (no NCB)` : '';
          ncbDetail = `On Towing + OD after U/W Disc (₹${gccvNcbBaseExcludingEngine.toLocaleString('en-IN')}) + Dep Cap after Disc (₹${netDepCap.toLocaleString('en-IN')}) + Geo Ext OD - Anti-Theft Discount ₹${Math.abs(atd).toLocaleString('en-IN')}${engineExclusion}`;
        } else if (inputs.vehicleType === 'taxi') {
          /* TAXI: NCB on OD after UW + Dep Cap after Dep Cap Discount */
          const netDepCap = Math.max(0, nd + ndDisc + ndRenDisc);
          ncbBase = Math.max(0, postUWBase + netDepCap + atd);
          ncbDetail = `On OD after U/W Disc ₹${postUWBase.toLocaleString('en-IN')} + Dep Cap after Discount ₹${netDepCap.toLocaleString('en-IN')} - Anti-Theft Discount ₹${Math.abs(atd).toLocaleString('en-IN')}`;
        } else {
          const basicAfterUW = round(basic * (100 - inputs.uwDiscount) / 100);
          /* NCB FIX: Electric Accessories premium par bhi NCB lena hai (User Request)
             UW Discount ke baad ka Elec Acc premium include karo
          */
          const elAccAfterUW = round(elAcc * (100 - inputs.uwDiscount) / 100);
          const engineProtectForNCB = isTwoWheelEngine ? 0 : ep;
          ncbBase = Math.max(0, basicAfterUW + engineProtectForNCB + elAccAfterUW + atd);
          let ncbParts = [`Basic after UW Disc ₹${basicAfterUW.toLocaleString('en-IN')}`];
          if (atd < 0) ncbParts.push(`less Anti-Theft Discount ₹${Math.abs(atd).toLocaleString('en-IN')}`);
          if (engineProtectForNCB > 0) ncbParts.push(`EP ₹${engineProtectForNCB.toLocaleString('en-IN')}`);
          if (isTwoWheelEngine && ep > 0) ncbParts.push(`Engine Protect ₹${ep.toLocaleString('en-IN')} excluded (no NCB)`);
          if (elAccAfterUW > 0) ncbParts.push(`Elec Acc after UW ₹${elAccAfterUW.toLocaleString('en-IN')} (₹${elAcc.toLocaleString('en-IN')} - ${inputs.uwDiscount}% UW)`);
          ncbDetail = `On (${ncbParts.join(' + ')})`;
        }
        ncbAmt = round(-ncbBase * inputs.ncb / 100);
        rows.push({ label: `Less: NCB (${inputs.ncb} %)`, detail: ncbDetail, value: ncbAmt, group: 'od' });
        running += ncbAmt;
      }
      odTotal = Math.max(0, round(running));

      /* Two Wheeler minimum OD premium floor (Rs.100) */
      if (is2WLike && includesOD && odTotal < 100) {
        const minOdAdj = 100 - odTotal;
        rows.push({ label: 'Add: Minimum OD Premium', detail: 'Two Wheeler minimum OD premium floor ₹100 applied', value: minOdAdj, group: 'od' });
        odTotal = 100;
      }
    }

    /* ============================================================
       B.  LIABILITY (TP)
       ============================================================ */
    const tpRows = [];
    let tpRun = 0;
    let tpTotal = 0;
    let basicTP = 0;

    if (includesTP) {
      /* PCCV: TP bhi seating band se resolve (6-17 / 17-36 / >36) */
      const tpRateKey = (typeof resolveODRateKey === 'function')
        ? resolveODRateKey(inputs.vehicleType, inputs.seating)
        : inputs.vehicleType;
      const tpSlabs = TP_RATES[tpRateKey] || TP_RATES[inputs.vehicleType];
      let slabKey = 'annual';
      if (years === 3) slabKey = 'threeYear';
      else if (years === 5) slabKey = 'fiveYear';
      if (!tpSlabs || !tpSlabs[slabKey]) slabKey = 'annual';
      const slab = tpSlabs && tpSlabs[slabKey];

      basicTP = 0;
      let cpaAvailable = 0;
      let cpaInTP = 0;
      let cpaNote = '';
      let cpaYearsUsed = years; // actual CPA term charged (may differ from TP years on Bundle)
      let perPassenger = 0;
      const matched = slab ? bracketRate(slab, inputs.cc) : null;

      /* Resolve CPA premium for Bundle policies where user can choose
         1-Year CPA OR full-term CPA (3yr Car / 5yr 2W).
         TP premium always stays full multi-year; only CPA amount changes. */
      function resolveBundleCpa(vehicleType, fullTermYears, chosenTerm) {
        const isCar = (vehicleType === 'pvtCar' || vehicleType === 'evPvtCar');
        const is2W  = (vehicleType === 'twoWheeler' || vehicleType === 'evTwoWheeler');
        const term = parseInt(chosenTerm, 10);
        // Annual CPA rates
        const annualCpa = isCar ? 320 : (is2W ? 360 : 320);
        // Full-term CPA from rate tables (preferred) — fall back to annual × years
        let fullCpa = 0;
        if (matched && matched.cpa) {
          fullCpa = matched.cpa;
        } else if (isCar && fullTermYears === 3) {
          fullCpa = 900;
        } else if (is2W && fullTermYears === 5) {
          fullCpa = 1607;
        } else {
          fullCpa = annualCpa * fullTermYears;
        }

        if (term === 1) {
          return { amount: annualCpa, years: 1, label: '1 Year' };
        }
        // full term (3 for car, 5 for 2W) or any other value → full
        return {
          amount: fullCpa,
          years: fullTermYears,
          label: fullTermYears + ' Year'
        };
      }

      if (matched) {
        if (matched.tp !== undefined) {
          basicTP = matched.tp;
          cpaAvailable = matched.cpa || 0;
          if (inputs.vehicleType === 'gccv' && cpaAvailable === 0) {
            cpaAvailable = 320 * years;
          }
          const isBundledCpaVehicle = ['pvtCar', 'evPvtCar'].includes(inputs.vehicleType);
          const is2WCpaVehicle = ['twoWheeler', 'evTwoWheeler'].includes(inputs.vehicleType);
          const isBundleWithCpaChoice = (inputs.policyType === 'bundle') && (isBundledCpaVehicle || is2WCpaVehicle);

          if (isBundleWithCpaChoice && inputs.covers.odPa) {
            const cpaPick = resolveBundleCpa(inputs.vehicleType, years, inputs.cpaTerm);
            cpaInTP = cpaPick.amount;
            cpaAvailable = cpaPick.amount;
            cpaYearsUsed = cpaPick.years;
            cpaNote = (isBundledCpaVehicle ? 'Mandatory – ' : '') + 'Opted · ' + cpaPick.label + ' CPA';
          } else if (isBundledCpaVehicle) {
            // Owner-Driver PA (CPA) is MANDATORY for Pvt Car — include when opted
            cpaInTP = inputs.covers.odPa ? cpaAvailable : 0;
            cpaNote = inputs.covers.odPa ? 'Mandatory – Opted' : 'Mandatory – Not opted';
            cpaYearsUsed = years;
          } else {
            cpaInTP = inputs.covers.odPa ? cpaAvailable : 0;
            cpaNote = inputs.covers.odPa ? 'Opted' : 'Not opted';
            cpaYearsUsed = years;
          }
          perPassenger = matched.perPassenger || 0;
        } else if (matched.baseTp !== undefined) {
          basicTP = matched.baseTp;
          perPassenger = matched.perPassenger || 0;
          cpaAvailable = 320 * years;
          cpaInTP = inputs.covers.odPa ? cpaAvailable : 0;
          cpaNote = inputs.covers.odPa ? 'Opted' : 'Not opted';
          cpaYearsUsed = years;
        }
      }

      const isPCCVtp = ['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(inputs.vehicleType);
      // Passenger count = Seating - 1 (excluding driver) for ALL vehicle types
      const paxCount = Math.max(0, inputs.seating - 1);
      let ppTP = 0;
      if (perPassenger > 0 && paxCount > 0) {
        ppTP = perPassenger * paxCount;
      }

      const totalTPBeforeCPA = basicTP + ppTP;
      tpRows.push({ label: 'Basic TP Cover', qty: years + ' yr', rate: basicTP, value: totalTPBeforeCPA, group: 'tp' });
      tpRun += totalTPBeforeCPA;

      if (ppTP > 0) {
        tpRows.push({ label: 'TP for Passengers', qty: paxCount, rate: perPassenger, value: ppTP, group: 'tp' });
      }

      if (cpaInTP > 0) {
        if (!isCommercial) {
          const perYr = cpaYearsUsed > 0 ? (cpaInTP / cpaYearsUsed) : cpaInTP;
          tpRows.push({ label: 'CPA (Owner-Driver PA)', qty: cpaYearsUsed + ' yr', rate: perYr, value: cpaInTP, group: 'tp', detail: cpaNote || 'Opted' });
        } else {
          tpRows.push({ label: 'CPA (Owner-Driver PA)', qty: cpaYearsUsed + ' yr', rate: 320, value: cpaInTP, group: 'tp', detail: cpaNote || 'Opted' });
        }
        tpRun += cpaInTP;
      } else if (cpaAvailable > 0) {
        tpRows.push({ label: 'CPA (Owner-Driver PA)', qty: years + ' yr', rate: cpaAvailable / years, value: 0, group: 'tp', detail: cpaNote || 'Not opted', muted: true });
      }

      if (!isPrivateCar && inputs.llCount > 0) {
        const isLLCommercial = ['taxi','auto','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(inputs.vehicleType);
        const llRate = isLLCommercial ? TP_FLAT.llEmployeeCommercial.perYear : TP_FLAT.llEmployee.perYear;
        const llEmp = inputs.llCount * llRate * years;
        tpRows.push({ label: 'LL to Employees', qty: inputs.llCount + ' × ' + years + ' yr', rate: llRate, value: llEmp, group: 'tp' });
        tpRun += llEmp;
      }

      if (!isPrivateCar && inputs.llPaid > 0) {
        const isLLCommercial = ['taxi','auto','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(inputs.vehicleType);
        const llRate = isLLCommercial ? TP_FLAT.llPaidDrvCommercial.perYear : TP_FLAT.llPaidDrv.perYear;
        const llPaid = inputs.llPaid * llRate * years;
        tpRows.push({ label: 'LL to Paid Driver / NFPP', qty: inputs.llPaid + ' × ' + years + ' yr', rate: llRate, value: llPaid, group: 'tp' });
        tpRun += llPaid;
      }

      const isGCCV_TP = inputs.vehicleType === 'gccv';
      if (inputs.covers.cngKit && (inputs.fuelType === 'CNG' || inputs.fuelType === 'LPG' || isGCCV_TP)) {
        const cngTP = TP_FLAT.cngTP_PerLakh;
        tpRows.push({ label: 'CNG Cover – TP', qty: 1, rate: cngTP, value: cngTP, group: 'tp', detail: 'Flat premium' });
        tpRun += cngTP;
      }

      if (inputs.covers.geoExtTP) {
        const geoTP = 100;
        tpRows.push({ label: 'Geographical Extension (TP)', qty: 1, rate: geoTP, value: geoTP, group: 'tp', detail: 'Fixed premium' });
        tpRun += geoTP;
      }

      // RSA can also be selected on a Liability-only policy. On a policy with
      // OD it has already been charged in the OD add-on rows above.
      if (!includesOD && inputs.covers.rsa) {
        const rsaContext = {
          vehicleType: inputs.vehicleType,
          policyType: inputs.policyType,
          policyTerm: years,
          ageYears: age,
          seating: inputs.seating,
          gvw: inputs.cc
        };
        const rsaTP = typeof getRSAPremium === 'function' ? getRSAPremium(rsaContext) : 0;
        const rsaLabel = typeof getRSAPolicyLabel === 'function' ? getRSAPolicyLabel(rsaContext) : 'Liability only';
        if (rsaTP > 0) {
          tpRows.push({
            label: 'Roadside Assistance (RSA)',
            qty: 1,
            rate: rsaTP,
            value: rsaTP,
            group: 'tp',
            detail: '₹' + rsaTP.toLocaleString('en-IN') + ' flat — ' + rsaLabel + ' · add-on GST applies'
          });
          tpRun += rsaTP;
        }
      }

      if (!isPrivateCar && inputs.covers.passPa && inputs.seating > 1) {
        const passengerCount = Math.max(0, inputs.seating - 1);
        // SI per person from selector (₹1 lakh or ₹2 lakh)
        const passPaSIEl = $('passPaSI');
        const siPerPerson = passPaSIEl ? (Number(passPaSIEl.value) || 100000) : 100000;
        const paRatePerPerson = round((siPerPerson / 100000) * TP_FLAT.passPA.ratePerLakh);
        const passPA = passengerCount * paRatePerPerson * years;
        tpRows.push({
          label: 'PA Un-named Passengers',
          qty: passengerCount + ' × ' + years + ' yr',
          rate: paRatePerPerson,
          value: passPA,
          group: 'tp',
          detail: `SI ${fmt(siPerPerson)} per person @ ₹${TP_FLAT.passPA.ratePerLakh}/lakh/yr`
        });
        tpRun += passPA;
      }

      // Private Car-only occupant covers replace LL to Employees / Paid Driver.
      // The requested count is the complete Seating Capacity, including driver.
      if (isPrivateCar && inputs.covers.privateOccupantPa && inputs.seating > 0) {
        const occupantCount = Math.max(0, inputs.seating);
        const paConfig = TP_FLAT.pvtCarOccupantPA;
        // Manual PA SI is per occupant. Keep it within the user-approved
        // ₹1 lakh–₹15 lakh range, then rate ₹12 for every ₹1 lakh.
        const paSi = Math.max(paConfig.minSI, Math.min(paConfig.maxSI, inputs.privateOccupantPaSI));
        const paRate = round((paSi / 100000) * paConfig.ratePerLakhPerPersonPerYear);
        const occupantPA = occupantCount * paRate * years;
        tpRows.push({
          label: 'PA Cover for Occupants',
          qty: occupantCount + ' × ' + years + ' yr',
          rate: paRate,
          value: occupantPA,
          group: 'tp',
          detail: 'SI ' + fmt(paSi) + ' per occupant @ ₹' + paConfig.ratePerLakhPerPersonPerYear + ' / lakh / person / year · full seating capacity including driver'
        });
        tpRun += occupantPA;
      }

      if (isPrivateCar && inputs.covers.privateOccupantLl && inputs.seating > 0) {
        const occupantCount = Math.max(0, inputs.seating);
        const llRate = TP_FLAT.pvtCarOccupantLL.perPersonPerYear;
        const occupantLL = occupantCount * llRate * years;
        tpRows.push({
          label: 'Legal Liability for Occupants',
          qty: occupantCount + ' × ' + years + ' yr',
          rate: llRate,
          value: occupantLL,
          group: 'tp',
          detail: '₹' + llRate + ' per person / year · full seating capacity including driver'
        });
        tpRun += occupantLL;
      }

      tpTotal = Math.max(0, round(tpRun));
      tpRows.push({ label: 'TP TOTAL', qty: '', rate: '', value: tpTotal, group: 'tpTotal', bold: true });
    } else {
      tpRows.push({ label: 'TP not applicable for this policy type', qty: '', rate: '', value: 0, group: 'tpTotal', bold: true, muted: true });
    }

    /* ============================================================
       C.  GST + Net
       ============================================================ */
    const totalPremium = odTotal + tpTotal;
    let odGstRate, tpGstRate;
    let odGstAmt = 0, tpGstAmt = 0;
    let gstAmt = 0;
    let gstSplit = false;
    let tpBasicGstAmt = 0, tpAddonsGstAmt = 0;
    const isGCCV = (inputs.vehicleType === 'gccv' || inputs.vehicleType === 'gccv3w');

    if (isGCCV) {
      gstSplit = true;
      odGstRate = 18;
      tpGstRate = 5;
      const tpGstBasicOnly = true;
      odGstAmt = round(odTotal * odGstRate / 100);
      if (tpGstBasicOnly && typeof basicTP !== 'undefined' && basicTP > 0) {
        const basicTpValue = Math.min(basicTP, tpTotal);
        const tpAddonsValue = Math.max(0, tpTotal - basicTpValue);
        tpBasicGstAmt = round(basicTpValue * tpGstRate / 100);
        tpAddonsGstAmt = round(tpAddonsValue * 18 / 100);
        tpGstAmt = tpBasicGstAmt + tpAddonsGstAmt;
      } else {
        tpGstAmt = round(tpTotal * tpGstRate / 100);
      }
      gstAmt = odGstAmt + tpGstAmt;
    } else {
      odGstRate = inputs.gst;
      tpGstRate = inputs.gst;
      gstAmt = round(totalPremium * inputs.gst / 100);
      odGstAmt = includesOD ? round(odTotal * odGstRate / 100) : 0;
      tpGstAmt = includesTP ? round(tpTotal * tpGstRate / 100) : 0;
    }

    const net = round(totalPremium + gstAmt);

    /* ---- Commission:
           OD premium × odRate%  +  TP premium × tpRate% ---- */
    /* commission_rates.js agar load na ho to calculation crash na ho —
       live site par asli getCommissionRates() maujood hai, wahi use hogi.
       FIX: PCCV & Auto commission profiles read SEATS in the 4th param
       (their signature names it "gvw") — app ka cc field PCCV pe 0 / auto pe
       engine CC hota hai, isliye seating pass karo; baaki sab ke liye cc
       (jisme GCCV ka GVW kg bhi aata hai). */
    const commVehParam = (['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge','auto'].includes(inputs.vehicleType))
      ? inputs.seating
      : inputs.cc;
    const commRates = (typeof getCommissionRates === 'function')
      ? getCommissionRates(inputs.vehicleType, inputs.policyType, age, commVehParam, inputs.uwDiscount, inputs.state)
      : { od: 0, tp: 0, note: 'commission_rates.js load nahi hua' };
    const commissionOD = round(odTotal * commRates.od / 100);
    const commissionTP = round(tpTotal * commRates.tp / 100);
    const commission = commissionOD + commissionTP;

    lastResult = {
      inputs, odRows: rows, tpRows: tpRows,
      odTotal, tpTotal, totalPremium, gstAmt, net,
      commission, commissionOD, commissionTP,
      commissionOdRate: commRates.od, commissionTpRate: commRates.tp,
      commissionNote: commRates.note || '',
      basicRate, policyMeta, years,
      includesOD, includesTP,
      gstSplit,
      odGstRate, tpGstRate,
      odGstAmt, tpGstAmt,
      tpBasicGstAmt, tpAddonsGstAmt,
      isGCCV,
      age // expose age for quotation
    };

    renderResults(lastResult);
    renderQuotation(lastResult);
    if (typeof updateGccvPreview === 'function') updateGccvPreview();
    /* ---- PRO: notify history/UI modules ---- */
    try {
      window.OIC.lastInputsSnapshot = lastResult.inputs;
      window.dispatchEvent(new CustomEvent('premium:calculated', { detail: lastResult }));
    } catch (e) { console.warn('PRO event dispatch failed', e); }
  }

  /* ============================================================
     7.  Render · Calculator panel
     ============================================================ */
  function renderResults(r) {
    // The calculator panel deliberately stays input-focused.  The generated
    // commission and quotation action sit immediately below Generate Premium;
    // the complete premium schedule is rendered in the quotation tab.
    if ($('commission')) $('commission').textContent = fmt(r.commission);
    if ($('commissionDetail')) {
      let commDetailText = '(OD ' + r.commissionOdRate + '% + TP ' + r.commissionTpRate + '%)';
      if (r.commissionNote) commDetailText += ' — ' + r.commissionNote;
      $('commissionDetail').textContent = commDetailText;
    }
    if ($('quickTotalPremium')) $('quickTotalPremium').textContent = fmt(r.totalPremium);
    if ($('quickGstAmount')) $('quickGstAmount').textContent = fmt(r.gstAmt);
    if ($('quickNetPremium')) $('quickNetPremium').textContent = fmt(r.net);
    if ($('quickResultActions')) $('quickResultActions').hidden = false;
  }

  /* ============================================================
     8.  Render · Quotation — DD-MM-YYYY
     ============================================================ */
  function renderQuotation(r) {
    const i = r.inputs;
    const todayStr = todayDDMMYYYY();
    if($('qDate')) $('qDate').textContent = todayStr;
    if($('qDateTop')) $('qDateTop').textContent = todayStr;
    if($('qGeneratedAt')) $('qGeneratedAt').textContent = todayStr + ' ' + new Date().toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});

    /* PCCV: CC field is auto-0 — show Seating Capacity instead so quotation never prints "0 Seats" */
    const isPCCVquote = ['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(i.vehicleType);
    const ccDisplayVal = isPCCVquote ? (i.seating || '\u2014') : i.cc;
    $('qVehicle').textContent = (VEHICLE_META[i.vehicleType]?.label || 'Pvt Car') + ' (' + ccDisplayVal + ' ' + (VEHICLE_META[i.vehicleType]?.unit || 'CC') + ')';
    $('qCc').textContent = ccDisplayVal + ' ' + (VEHICLE_META[i.vehicleType]?.unit || 'CC');
    /* Sum Insured = Vehicle IDV + accessories (\u2014 for Liability-Only / zero IDV) */
    const sumInsuredQ = (Number(i.idv) || 0) + (Number(i.idvNonElec) || 0) + (Number(i.idvElec) || 0);
    if ($('qSumInsured')) $('qSumInsured').textContent = sumInsuredQ > 0 ? fmt(sumInsuredQ) : '\u2014';
    $('qFuel').textContent = i.fuelType;
    const termLabel = r.years === 5 ? '5-Year' : (r.years === 3 ? '3-Year' : '1-Year');
    $('qPolicy').textContent = (i.policyType === 'bundle' && r.years === 3)
      ? 'Bundle Policy (3-Year)'
      : (i.policyType === 'bundle' && r.years === 5)
      ? 'Bundle Policy (5-Year)'
      : r.policyMeta.label + ' · ' + termLabel;

    // ===== DD-MM-YYYY DATES =====
    const dorFormatted = formatDateDDMMYYYY(i.dor) || '—';
    const policyStartFormatted = formatDateDDMMYYYY(i.policyDate) || '—';
    
    // For bundled policy: OD = 1 year, TP = 3 years (car) or 5 years (2W)
    let policyEndFormatted, odEndFormatted, tpEndFormatted;
    
    if (i.policyType === 'bundle') {
      // Bundled policy: OD is always 1 year
      odEndFormatted = i.policyDate ? addYearsDDMMYYYY(i.policyDate, 1) : '—';
      // TP is 3 years for car, 5 years for 2W
      tpEndFormatted = i.policyDate ? addYearsDDMMYYYY(i.policyDate, r.years) : '—';
      policyEndFormatted = tpEndFormatted; // Main end date is TP end date
    } else {
      // Package/SAOD/Liability: single term
      policyEndFormatted = i.policyDate ? addYearsDDMMYYYY(i.policyDate, r.years) : '—';
      odEndFormatted = policyEndFormatted;
      tpEndFormatted = policyEndFormatted;
    }

    $('qDor').textContent = dorFormatted;
    if($('qPolicyStart')) $('qPolicyStart').textContent = policyStartFormatted;
    if($('qPolicyEnd')) $('qPolicyEnd').textContent = policyEndFormatted;
    
    // Store for display in period label
    r.odEndFormatted = odEndFormatted;
    r.tpEndFormatted = tpEndFormatted;
    
    // Show OD and TP periods separately for bundled policy
    if (i.policyType === 'bundle') {
      if ($('qOdPeriodWrap')) $('qOdPeriodWrap').style.display = '';
      if ($('qTpPeriodWrap')) $('qTpPeriodWrap').style.display = '';
      if ($('qOdPeriod')) $('qOdPeriod').textContent = `${policyStartFormatted} → ${odEndFormatted} (1 yr)`;
      if ($('qTpPeriod')) $('qTpPeriod').textContent = `${policyStartFormatted} → ${tpEndFormatted} (${r.years} yr)`;
    } else {
      if ($('qOdPeriodWrap')) $('qOdPeriodWrap').style.display = 'none';
      if ($('qTpPeriodWrap')) $('qTpPeriodWrap').style.display = 'none';
    }

    // ===== INSURED NAME / REG. NO. / STATE =====
    if($('qInsuredName')) $('qInsuredName').textContent = (i.insuredName || '—');
    if($('qRegNo')) $('qRegNo').textContent = (i.regNo || '—');
    if($('qState')) $('qState').textContent = (i.state || '—');

    // Period label
    if($('qPeriodLabel')){
      if (i.policyType === 'bundle') {
        // Bundled policy: show separate OD and TP periods
        $('qPeriodLabel').innerHTML = `OD: ${policyStartFormatted} → ${r.odEndFormatted} (1 yr) | TP: ${policyStartFormatted} → ${r.tpEndFormatted} (${r.years} yr)`;
      } else {
        $('qPeriodLabel').textContent = `Period: ${policyStartFormatted} → ${policyEndFormatted} (${r.years} yr)`;
      }
    }
    // Age label
    if($('qAgeLabel') && r.age !== undefined){
      $('qAgeLabel').textContent = `Vehicle Age: ${r.age.toFixed(1)} yr`;
    }

    /* GST % label — GCCV Liability-Only shows 5% (TP only); otherwise entered rate.
       NOTE: rebuild the label HTML every time — a previous GCCV split render
       replaces this cell's innerHTML (destroying #qGstPct), which used to crash
       all later renders + silently break history auto-save. */
    const qGstRowEl = $('qGstRow');
    if (qGstRowEl) {
      qGstRowEl.querySelector('td:first-child').innerHTML =
        'GST @ <span id="qGstPct">' + ((r.isGCCV && i.policyType === 'liability') ? 5 : i.gst) + '</span>%';
    }

    $('qOdTotal').textContent = fmt(r.odTotal);
    $('qTpTotal').textContent = fmt(r.tpTotal);
    $('qTotal').textContent = fmt(r.totalPremium);
    $('qGst').textContent = fmt(r.gstAmt);
    $('qNet').textContent = fmt(r.net);

    /* GCCV GST Split display in quotation */
    if (r.isGCCV && r.gstSplit) {
      const gstRow = $('qGstRow');
      const gstSplitOd = $('qGstSplitOd');
      const gstSplitTp = $('qGstSplitTp');
      const gstSplitTpAddons = $('qGstSplitTpAddons');
      
      if (gstRow) {
        const isBasicOnly = (r.tpBasicGstAmt > 0 || r.tpAddonsGstAmt > 0);
        if (isBasicOnly) {
          gstRow.querySelector('td:first-child').innerHTML = `<strong>GST Total</strong> <span style="font-size:10px;color:#b45309">— OD 18% | Basic TP 5% | Add-ons 18%</span>`;
        } else {
          gstRow.querySelector('td:first-child').innerHTML = `<strong>GST Total</strong> <span style="font-size:10px;color:#64748b">(OD 18% + TP 5%)</span>`;
        }
      }
      
      if (gstSplitOd) {
        gstSplitOd.style.display = '';
        $('qGstOdAmt').textContent = fmt(r.odGstAmt);
      }
      
      if (gstSplitTp) {
        gstSplitTp.style.display = '';
        $('qGstTpAmt').textContent = fmt(r.tpGstAmt - (r.tpAddonsGstAmt || 0));
      }
      
      if (gstSplitTpAddons && r.tpAddonsGstAmt > 0) {
        gstSplitTpAddons.style.display = '';
        $('qGstTpAddonsAmt').textContent = fmt(r.tpAddonsGstAmt);
      }
    } else {
      // Hide GST split rows for non-GCCV
      if ($('qGstSplitOd')) $('qGstSplitOd').style.display = 'none';
      if ($('qGstSplitTp')) $('qGstSplitTp').style.display = 'none';
      if ($('qGstSplitTpAddons')) $('qGstSplitTpAddons').style.display = 'none';
    }

    /* Premium Summary box (clean document style) */
    if ($('qOdTotal2')) $('qOdTotal2').textContent = fmt(r.odTotal);
    if ($('qTpTotal2')) $('qTpTotal2').textContent = fmt(r.tpTotal);
    if ($('qGst2')) $('qGst2').textContent = fmt(r.gstAmt);
    if ($('qNet2')) $('qNet2').textContent = fmt(r.net);
    if ($('qGstPct2')) $('qGstPct2').textContent = (r.isGCCV && r.inputs.policyType === 'liability') ? 5 : r.inputs.gst;

    $('qRowOdTotal').style.display = r.includesOD ? '' : 'none';
    $('qRowTpTotal').style.display = r.includesTP ? '' : 'none';
    $('qOdHead').textContent = r.includesOD ? 'Own Damage Premium (A)' : 'Own Damage Premium — Not Applicable';
    $('qTpHead').textContent = r.includesTP ? 'Liability Premium (B) — TP + PA' : 'Liability Premium — Not Applicable';

    /* OD table */
    const odBody = $('qOdTable').querySelector('tbody');
    odBody.innerHTML = '';
    if (!r.includesOD) {
      odBody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:30px; color:var(--text-3);">Not applicable for Liability-Only policy</td></tr>';
    } else {
      r.odRows.forEach((row) => {
        const tr = document.createElement('tr');
        if (row.bold) tr.classList.add('final-row');
        const sign = row.value > 0 ? '+ ' : (row.value < 0 ? '− ' : '');
        const valStr = row.value === 0 ? '—' : sign + fmt(Math.abs(row.value));
        tr.innerHTML = `
          <td>
            <div class="label-cell">
              <span class="label-main">${row.label}</span>
              ${row.detail ? '<span class="label-detail">' + row.detail + '</span>' : ''}
            </div>
          </td>
          <td class="num">${row.detail || '—'}</td>
          <td class="right num">${valStr}</td>
        `;
        odBody.appendChild(tr);
      });
    }

    /* TP table */
    const tpBody = $('qTpTable').querySelector('tbody');
    tpBody.innerHTML = '';
    if (!r.includesTP) {
      tpBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:30px; color:var(--text-3);">Not applicable for Stand-alone OD policy</td></tr>';
    } else {
      r.tpRows.forEach((row) => {
        const tr = document.createElement('tr');
        if (row.bold) tr.classList.add('final-row');
        if (row.muted) tr.classList.add('muted');
        const rate = row.rate ? fmt(row.rate) : '—';
        tr.innerHTML = `
          <td>
            <div class="label-cell">
              <span class="label-main">${row.label}</span>
              ${row.detail ? '<span class="label-detail">' + row.detail + '</span>' : ''}
            </div>
          </td>
          <td class="num">${row.qty !== undefined && row.qty !== '' ? row.qty : '—'}</td>
          <td class="num">${rate}</td>
          <td class="right num">${fmt(row.value)}</td>
        `;
        tpBody.appendChild(tr);
      });
    }

    if (!$('quoteNumber').dataset.locked) {
      let seq = parseInt(localStorage.getItem('quoteSeq') || '0', 10);
      if (isNaN(seq) || seq < 0) seq = 0;
      seq = seq + 1;
      localStorage.setItem('quoteSeq', String(seq));
      $('quoteNumber').textContent = String(seq).padStart(4, '0');
    }
  }

  /* NOTE: Vehicle Type is a single static dropdown now (all options in index.html).
     The old two-step parent-Type -> Category mapping was removed. */

  /* ============================================================
     8.7. U/W DISCOUNT AUTO-PICK
     - Auto-fills max "Upto" % based on vehicle type, CC/GVW/seats,
       age, quote NCB (>=20% = With NCB), IDV band, Brand New and SAOD.
     - The former Festival +10-point zero-NCB uplift is disabled.
     - Field remains editable; user can lower it manually.
     ============================================================ */
  let uwManuallyEdited = false;

  function autoPickUWDiscount() {
    const uwEl = $('uwDiscount');
    if (!uwEl) return;
    const vt = $('vehicleType').value;
    if (!vt || typeof getUWDiscountAuto !== 'function') return;

    const dorV = $('dor').value.trim();
    /* Policy Start Date field is hidden — agar khaali ho to aaj ki date use karo,
       warna auto-pick chup-chaap skip ho jaata tha aur U/W % blank reh jaata tha. */
    let pdV = $('policyDate').value.trim();
    if (!pdV || !isValidDDMMYYYY(pdV)) pdV = todayDDMMYYYY();

    let age = 0, brandNew = false;
    if (dorV && isValidDDMMYYYY(dorV)) {
      age = calcAge(pdV, dorV);
      /* Brand New = DOR same as Policy Start Date */
      brandNew = (formatDateDDMMYYYY(dorV) === formatDateDDMMYYYY(pdV));
    } else {
      return; // DOR abhi incomplete — wait
    }

    const r = getUWDiscountAuto({
      vehicleType: vt,
      cc:          Number($('cc').value) || 0,
      seating:     Number($('seating').value) || 0,
      idv:         Number($('idv').value) || 0,
      age:         age,
      ncb:         Number($('ncb').value) || 0,
      policyType:  $('policyType').value,
      brandNew:    brandNew,
      isEV:        (['evPvtCar','evTwoWheeler'].includes(vt) || ($('fuelType') && $('fuelType').value === 'Electric'))
    });
    if (!r) {
      uwEl.classList.remove('discount-over-limit');
      uwEl.removeAttribute('aria-invalid');
      return;
    }

    if (!uwManuallyEdited) {
      uwEl.value = r.pct;
    }
    /* hint below the field */
    let hint = document.getElementById('uwAutoHint');
    if (!hint) {
      hint = document.createElement('span');
      hint.id = 'uwAutoHint';
      hint.style.cssText = 'font-size:10px;color:#2563eb;margin-top:2px;display:block;';
      uwEl.parentElement.appendChild(hint);
    }
    hint.textContent = '✓ Auto: max ' + r.pct + '% — ' + r.note + (uwManuallyEdited ? ' (manual value in use)' : '');
    /* warn if user exceeds allowed max */
    const cur = Number(uwEl.value) || 0;
    const isOverLimit = cur > r.pct;
    uwEl.classList.toggle('discount-over-limit', isOverLimit);
    if (isOverLimit) uwEl.setAttribute('aria-invalid', 'true'); else uwEl.removeAttribute('aria-invalid');
    if (isOverLimit) {
      hint.textContent = '⚠️ Max allowed ' + r.pct + '% (' + r.note + ') — entered ' + cur + '%. Entered discount is retained; approval required.';
      hint.style.color = '#dc2626';
    } else {
      hint.style.color = '#2563eb';
    }
  }

  function updateDepCapDiscountLimit() {
    const ndEl = $('ndDiscount');
    if (!ndEl) return;
    const vt = $('vehicleType') ? $('vehicleType').value : '';
    const ndMax = ['pvtCar','evPvtCar','twoWheeler','evTwoWheeler'].includes(vt) ? 40 : 20;
    const current = Number(ndEl.value) || 0;
    const overLimit = current > ndMax;
    ndEl.classList.toggle('discount-over-limit', overLimit);
    if (overLimit) ndEl.setAttribute('aria-invalid', 'true'); else ndEl.removeAttribute('aria-invalid');
    let hint = document.getElementById('ndDiscountLimitHint');
    if (!hint) {
      hint = document.createElement('span');
      hint.id = 'ndDiscountLimitHint';
      hint.style.cssText = 'font-size:10px;color:#2563eb;margin-top:2px;display:block;';
      ndEl.parentElement.appendChild(hint);
    }
    hint.textContent = overLimit
      ? '⚠️ Allowed maximum ' + ndMax + '% — entered ' + current + '%. Entered discount is retained; approval required.'
      : 'Maximum permitted Dep Cap / NIL Dep discount: ' + ndMax + '%.';
    hint.style.color = overLimit ? '#dc2626' : '#2563eb';
  }

  /* ------------------------------------------------------------
     PCCV: Seating capacity ke hisaab se category AUTO-SWITCH
     (6-17 / 17-36 / Above 36). Isse basic rate + U/W discount
     hamesha actual seats ke hisaab se pick hota hai.
     ------------------------------------------------------------ */
  function autoSwitchPCCVCategory() {
    const vtEl = $('vehicleType');
    const seatEl = $('seating');
    if (!vtEl || !seatEl || typeof getPCCVSeatBand !== 'function') return;
    const vt = vtEl.value;
    if (!['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(vt)) return;
    const seats = Number(seatEl.value) || 0;
    if (seats <= 0) return;
    const want = getPCCVSeatBand(seats).key;
    if (want !== vt && vtEl.querySelector('option[value="' + want + '"]')) {
      vtEl.value = want;
      const lbl = (VEHICLE_META[want] && VEHICLE_META[want].label) || want;
      if (window.proToast) window.proToast(seats + ' seats → ' + lbl + ' auto-selected', 'info');
      if (typeof updateCCLabel === 'function') updateCCLabel();
      if (typeof updateAddOnVisibility === 'function') updateAddOnVisibility();
    }
  }
  if ($('seating')) {
    ['input','change'].forEach(ev =>
      $('seating').addEventListener(ev, () => { autoSwitchPCCVCategory(); autoPickUWDiscount(); }));
  }

  /* re-pick on relevant field changes */
  ['vehicleType','cc','seating','ncb','idv','policyType','fuelType','dor','policyDate'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('change', () => { uwManuallyEdited = false; autoPickUWDiscount(); });
    if (el.tagName === 'INPUT') el.addEventListener('input', () => { uwManuallyEdited = false; autoPickUWDiscount(); });
  });
  /* manual typing in uwDiscount = user override */
  if ($('uwDiscount')) {
    $('uwDiscount').addEventListener('input', () => { uwManuallyEdited = true; autoPickUWDiscount(); });
  }
  if ($('ndDiscount')) {
    $('ndDiscount').addEventListener('input', updateDepCapDiscountLimit);
    $('ndDiscount').addEventListener('change', updateDepCapDiscountLimit);
  }

  /* ============================================================
     9.  Buttons / bindings + DATE INPUT BINDING (DD-MM-YYYY)
     ============================================================ */

  // --- Date input mask & validation ---
  function bindDateInput(id){
    const el = $(id);
    if(!el) return;
    el.setAttribute('placeholder','DD-MM-YYYY');
    el.setAttribute('maxlength','10');
    el.setAttribute('inputmode','numeric');
    el.addEventListener('input', function(e){
      let v = e.target.value.replace(/[^\d]/g,'').slice(0,8);
      let out = '';
      if(v.length >= 1) out = v.slice(0,2);
      if(v.length >= 3) out += '-' + v.slice(2,4);
      if(v.length >= 5) out += '-' + v.slice(4,8);
      e.target.value = out;
      // live validation styling
      if(out.length===10){
        if(isValidDDMMYYYY(out)){
          el.classList.remove('is-invalid'); el.classList.add('is-valid');
        } else {
          el.classList.remove('is-valid'); el.classList.add('is-invalid');
        }
      } else {
        el.classList.remove('is-valid','is-invalid');
      }
    });
    el.addEventListener('blur', function(){
      const v = el.value.trim();
      if(!v) { el.classList.remove('is-valid','is-invalid'); return; }
      // try to normalize separators
      let norm = v.replace(/\//g,'-').replace(/\./g,'-');
      // if user typed YYYY-MM-DD, convert
      if(/^\d{4}-\d{2}-\d{2}$/.test(norm)){
        norm = formatDateDDMMYYYY(norm);
        el.value = norm;
      }
      if(isValidDDMMYYYY(norm)){
        el.value = formatDateDDMMYYYY(norm); // normalize padding
        el.classList.remove('is-invalid'); el.classList.add('is-valid');
      } else {
        el.classList.remove('is-valid'); el.classList.add('is-invalid');
      }
    });
    // paste handler
    el.addEventListener('paste', function(e){
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData).getData('text');
      const cleaned = pasted.replace(/[^\d]/g,'').slice(0,8);
      let out = cleaned;
      if(cleaned.length>4) out = cleaned.slice(0,2)+'-'+cleaned.slice(2,4)+'-'+cleaned.slice(4);
      else if(cleaned.length>2) out = cleaned.slice(0,2)+'-'+cleaned.slice(2);
      el.value = out;
      el.dispatchEvent(new Event('input'));
    });
  }

  bindDateInput('dor');
  bindDateInput('policyDate');

  // Today button
  const todayBtn = $('todayBtn');
  if(todayBtn){
    todayBtn.addEventListener('click', function(e){
      e.preventDefault();
      const pd = $('policyDate');
      if(pd){
        pd.value = todayDDMMYYYY();
        pd.classList.remove('is-invalid'); pd.classList.add('is-valid');
        // Setting .value does not notify the valuation / add-on listeners.
        // Dispatch change so the Today shortcut behaves exactly like a typed
        // Policy Start Date for GCCV IDV and eligible add-ons.
        pd.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }

  /* Calculate Premium — ONLY trigger point for running the calculation */
  $('calcBtn').addEventListener('click', () => {
    if (!validateInputs()) return;
    runCalc();
  });

  $('quoteBack').addEventListener('click', () => {
    $$('.nav-item').forEach((x) => x.classList.remove('active'));
    $$('.tab-content').forEach((x) => x.classList.remove('active'));
    document.querySelector('[data-tab="calc"]').classList.add('active');
    $('tab-calc').classList.add('active');
    window.setPageTitle('calc');
  });
  // printQuote bound later to 1-page visual PDF download (not browser print)
  
  $('shareQuote').addEventListener('click', () => {
    if (!lastResult) {
      if (window.proToast) window.proToast('Please calculate premium first before sharing/exporting.','warning'); else alert('Please calculate premium first before sharing/exporting.');
      return;
    }
    const m = $('shareModal');
    if (m) m.style.display = 'flex';
  });

  // Smart Quick Quote actions use the same existing share/PDF/Excel pipelines.
  // They do not recalculate or alter premium / commission values.
  if ($('quickShareQuote')) $('quickShareQuote').addEventListener('click', () => {
    $('shareQuote').click();
  });
  if ($('quickDownloadPdf')) $('quickDownloadPdf').addEventListener('click', () => {
    $('printQuote').click();
  });
  if ($('quickDownloadExcel')) $('quickDownloadExcel').addEventListener('click', () => {
    if (!lastResult) {
      if (window.proToast) window.proToast('Please calculate premium first before exporting.','warning'); else alert('Please calculate premium first before exporting.');
      return;
    }
    if (window.OICExcel && typeof window.OICExcel.exportMotorQuote === 'function') {
      window.OICExcel.exportMotorQuote();
    } else if (window.proToast) {
      window.proToast('Excel export is loading. Please try once again.','info');
    }
  });

  /* ---- Share modal wiring ---- */
  const shareModalEl = $('shareModal');
  if (shareModalEl) {
    shareModalEl.addEventListener('click', (e) => {
      if (e.target === shareModalEl) shareModalEl.style.display = 'none';
    });
  }
  if ($('shareCancel')) {
    $('shareCancel').addEventListener('click', () => {
      if (shareModalEl) shareModalEl.style.display = 'none';
    });
  }

  function buildShareText(r) {
    const i = r.inputs;
    const today = todayDDMMYYYY();
    const qNo = $('quoteNumber') ? $('quoteNumber').textContent : '0001';
    return `🏢 *ORIENTAL INSURANCE - Motor Premium Quotation*\n\n📋 Quotation No: ${qNo}\n📅 Date: ${today}\n\n🚗 *Vehicle Details:*\n• Type: ${VEHICLE_META[i.vehicleType]?.label || 'Pvt Car'}\n• ${VEHICLE_META[i.vehicleType]?.unit || 'CC'}: ${i.cc}\n• Fuel: ${i.fuelType}\n• Zone: ${i.zone}
• Insured Name: ${i.insuredName || '—'}
• Reg. No.: ${i.regNo || '—'}\n\n📊 *Premium Breakdown:*\n• Own Damage (OD): ₹${r.odTotal.toLocaleString('en-IN')}\n• Third Party (TP): ₹${r.tpTotal.toLocaleString('en-IN')}\n• GST: ₹${r.gstAmt.toLocaleString('en-IN')}\n• *Net Premium: ₹${r.net.toLocaleString('en-IN')}*\n\n📅 Policy: ${r.policyMeta.label} (${r.years} Year)\n\n_This is an indicative quotation. Final premium subject to inspection & underwriting._`;
  }

  function buildShareEmail(r) {
    const i = r.inputs;
    const today = todayDDMMYYYY();
    const qNo = $('quoteNumber') ? $('quoteNumber').textContent : '0001';
    const subject = `Motor Premium Quotation - Oriental Insurance (${qNo})`;
    const body =
`Dear Customer,

Please find below the indicative premium quotation from The Oriental Insurance Company Ltd.

Quotation No : ${qNo}
Date         : ${today}
Vehicle      : ${VEHICLE_META[i.vehicleType]?.label || 'Pvt Car'} (${VEHICLE_META[i.vehicleType]?.unit || 'CC'}: ${i.cc}, Fuel: ${i.fuelType}, Zone: ${i.zone})
Policy       : ${r.policyMeta.label} (${r.years} Year)

Premium Breakdown:
- Own Damage (OD) : Rs. ${r.odTotal.toLocaleString('en-IN')}
- Third Party (TP): Rs. ${r.tpTotal.toLocaleString('en-IN')}
- GST             : Rs. ${r.gstAmt.toLocaleString('en-IN')}
- Net Premium     : Rs. ${r.net.toLocaleString('en-IN')}

This is an indicative quotation. Final premium is subject to inspection & underwriting.

Regards,
Oriental Insurance`;
    return { subject, body };
  }

  /* ============================================================
     SHARE AS PDF — same visual layout as Quotation tab (#quoteDoc)
     ONE PAGE A4 — full quote scaled to fit a single A4 sheet.
     NEVER falls back to plain text share.
     ============================================================ */
  function pdfEscape(s){ return String(s).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)'); }
  function sanitizeAscii(s){ return String(s).replace(/₹/g,'Rs.').replace(/[–—]/g,'-').replace(/[^\x20-\x7E]/g,''); }

  function downloadPDFBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
  }

  /* Compact CSS — designed so full quotation fits cleanly on 1 A4 page */
  function getQuotePrintCSS() {
    return `
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; padding: 0; background: #fff; font-family: Arial, Helvetica, sans-serif; color: #0a2540; }
      .quote-doc { width: 794px; padding: 14px 18px 12px; background: #fff; position: relative; }
      .quote-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 2.5px solid #0a2540; }
      .logo-circle { width: 34px; height: 34px; border-radius: 50%; background: #0a2540; color: #fbbf24; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 11px; margin-bottom: 3px; }
      .brand-title { font-size: 13px; font-weight: 800; color: #0a2540; letter-spacing: 0.2px; }
      .quote-no { text-align: right; }
      .quote-no-label { font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; }
      .quote-num { font-size: 22px; font-weight: 800; color: #0a2540; line-height: 1.05; }
      .quote-summary { background: #0a2540; color: #fff; border-radius: 8px; padding: 8px 12px; margin-bottom: 8px; }
      .qs-title { font-size: 9px; letter-spacing: 1px; text-transform: uppercase; color: rgba(255,255,255,0.6); font-weight: 700; margin-bottom: 6px; }
      .qs-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
      .qs-item { display: flex; flex-direction: column; gap: 2px; }
      .qs-item span { font-size: 9px; color: rgba(255,255,255,0.55); font-weight: 600; }
      .qs-item b { font-size: 13px; font-weight: 800; color: #fff; }
      .qs-grand { border-left: 2px solid rgba(245,158,11,0.6); padding-left: 10px; }
      .qs-grand span { color: #fbbf24 !important; }
      .qs-grand b { color: #fbbf24 !important; font-size: 14px !important; }
      .quote-meta { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 7px 10px; margin-bottom: 6px; font-size: 10px; }
      .quote-meta strong { display: block; font-size: 8px; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 1px; }
      .quote-meta span { color: #0a2540; font-weight: 600; }
      .chip-row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; font-size: 9px; }
      .chip { padding: 2px 8px; border-radius: 6px; font-weight: 600; border: 1px solid; }
      .chip-g { background: #f0fdf4; border-color: #bbf7d0; color: #065f46; }
      .chip-o { background: #fff7ed; border-color: #fde68a; color: #92400e; }
      .chip-b { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
      h3.sec { font-size: 11px; font-weight: 800; color: #0a2540; margin: 8px 0 3px; padding-bottom: 2px; border-bottom: 1.5px solid #e2e8f0; }
      table.bt { width: 100%; border-collapse: collapse; font-size: 9px; margin-bottom: 4px; }
      table.bt th { background: #f1f5f9; color: #475569; text-align: left; padding: 3px 5px; font-size: 8px; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 1.5px solid #cbd5e1; }
      table.bt th.right, table.bt td.right { text-align: right; white-space: nowrap; }
      table.bt td { padding: 2.5px 5px; border-bottom: 1px solid #e2e8f0; vertical-align: top; color: #0f172a; }
      table.bt .muted { opacity: 0.45; }
      table.bt .final-row td { font-weight: 700; background: #f8fafc; }
      .label-main { font-weight: 700; display: block; line-height: 1.2; }
      .label-detail { font-size: 7.5px; color: #64748b; display: block; margin-top: 0; line-height: 1.2; }
      table.ft { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10px; }
      table.ft td { padding: 4px 8px; border-bottom: 1px solid #e2e8f0; }
      table.ft td.right { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
      table.ft tr.bold td { font-weight: 800; background: #f8fafc; }
      table.ft tr.grand td { background: #0a2540; color: #fff; font-weight: 800; font-size: 12px; border: none; }
      table.ft tr.grand td:last-child { color: #fbbf24; font-size: 13px; }
      .quote-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 10px; }
      .sig-block { flex: 1; font-size: 8.5px; color: #64748b; }
      .sig-line { border-bottom: 1px solid #94a3b8; height: 22px; margin-top: 2px; }
      .doc-watermark { position: absolute; inset: 0; z-index: 0; pointer-events: none; background-image: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='280'%20height='180'%3E%3Ctext%20x='8'%20y='105'%20transform='rotate(-35%208%20105)'%20font-family='Arial,sans-serif'%20font-size='36'%20font-weight='bold'%20fill='%230f172a'%20fill-opacity='0.06'%3EOICL%3C/text%3E%3C/svg%3E"); background-repeat: repeat; background-size: 280px 180px; }
      .quote-doc > *:not(.doc-watermark) { position: relative; z-index: 1; }
      .disclaimer { margin-top: 8px; font-size: 7.5px; color: #64748b; line-height: 1.35; border-top: 1px solid #e2e8f0; padding-top: 6px; }
      .disclaimer strong { font-weight: 800 !important; color: #0a2540 !important; }
    `;
  }

  /* Build standalone HTML that matches Quotation tab content from lastResult + live DOM values */
  function buildQuoteHTMLForPDF(r) {
    const i = r.inputs;
    const qNo = ($('quoteNumber') ? $('quoteNumber').textContent : '0001');
    const today = todayDDMMYYYY();
    const dor = formatDateDDMMYYYY(i.dor) || ($('qDor') ? $('qDor').textContent : '—');
    const pStart = formatDateDDMMYYYY(i.policyDate) || ($('qPolicyStart') ? $('qPolicyStart').textContent : '—');
    const pEnd = i.policyDate ? addYearsDDMMYYYY(i.policyDate, r.years) : ($('qPolicyEnd') ? $('qPolicyEnd').textContent : '—');
    const _isPCCVpdf = ['pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'].includes(i.vehicleType);
    const _ccVal = _isPCCVpdf ? (i.seating || '\u2014') : i.cc;
    const _sumIns = (Number(i.idv) || 0) + (Number(i.idvNonElec) || 0) + (Number(i.idvElec) || 0);
    const veh = (VEHICLE_META[i.vehicleType]?.label || 'Pvt Car') + ' (' + _ccVal + ' ' + (VEHICLE_META[i.vehicleType]?.unit || 'CC') + ')';
    const termLabel = r.years === 5 ? '5-Year' : (r.years === 3 ? '3-Year' : '1-Year');
    const polLabel = (i.policyType === 'bundle' && r.years === 3)
      ? 'Bundle Policy (3-Year)'
      : (i.policyType === 'bundle' && r.years === 5)
      ? 'Bundle Policy (5-Year)'
      : (r.policyMeta.label + ' · ' + termLabel);
    const ageTxt = (r.age !== undefined) ? r.age.toFixed(1) + ' yr' : '—';
    const gstPct = (r.isGCCV && i.policyType === 'liability') ? 5 : i.gst;

    function money(n) {
      return 'Rs. ' + Math.round(n).toLocaleString('en-IN');
    }
    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    let odRowsHtml = '';
    if (!r.includesOD) {
      odRowsHtml = '<tr><td colspan="3" style="text-align:center;padding:16px;color:#94a3b8;">Not applicable for Liability-Only policy</td></tr>';
    } else {
      (r.odRows || []).forEach(row => {
        if (row.muted && row.value === 0) return;
        const sign = row.value > 0 ? '+ ' : (row.value < 0 ? '- ' : '');
        const valStr = row.value === 0 ? '—' : sign + money(Math.abs(row.value));
        odRowsHtml += `<tr class="${row.bold ? 'final-row' : ''} ${row.muted ? 'muted' : ''}">
          <td><span class="label-main">${esc(row.label)}</span>${row.detail ? '<span class="label-detail">' + esc(row.detail) + '</span>' : ''}</td>
          <td>${esc(row.detail || '—')}</td>
          <td class="right">${esc(valStr)}</td>
        </tr>`;
      });
    }

    let tpRowsHtml = '';
    if (!r.includesTP) {
      tpRowsHtml = '<tr><td colspan="4" style="text-align:center;padding:16px;color:#94a3b8;">Not applicable for Stand-alone OD policy</td></tr>';
    } else {
      (r.tpRows || []).forEach(row => {
        if (row.muted && row.value === 0) return;
        const rate = (row.rate !== undefined && row.rate !== '') ? money(row.rate) : '—';
        tpRowsHtml += `<tr class="${row.bold ? 'final-row' : ''} ${row.muted ? 'muted' : ''}">
          <td><span class="label-main">${esc(row.label)}</span>${row.detail ? '<span class="label-detail">' + esc(row.detail) + '</span>' : ''}</td>
          <td>${esc(row.qty !== undefined && row.qty !== '' ? row.qty : '—')}</td>
          <td>${esc(rate)}</td>
          <td class="right">${esc(money(row.value || 0))}</td>
        </tr>`;
      });
    }

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${getQuotePrintCSS()}</style></head><body>
      <div class="quote-doc" id="pdfRoot">
        <div class="doc-watermark" aria-hidden="true"></div>
        <div class="quote-head">
          <div>
            <div class="logo-circle">OIC</div>
            <div class="brand-title">ORIENTAL INSURANCE COMPANY LTD</div>
          </div>
          <div class="quote-no">
            <div class="quote-no-label">Quotation</div>
            <div class="quote-num">${esc(qNo)}</div>
            <div style="font-size:10px;color:#64748b;margin-top:4px;">Date: <b style="color:#0a2540;">${esc(today)}</b></div>
          </div>
        </div>

        <div class="quote-summary">
          <div class="qs-title">Premium Summary</div>
          <div class="qs-grid">
            <div class="qs-item"><span>Own Damage (OD)</span><b>${esc(money(r.odTotal))}</b></div>
            <div class="qs-item"><span>Third Party (TP)</span><b>${esc(money(r.tpTotal))}</b></div>
            <div class="qs-item"><span>GST @ ${esc(gstPct)}%</span><b>${esc(money(r.gstAmt))}</b></div>
            <div class="qs-item qs-grand"><span>Net Premium Payable</span><b>${esc(money(r.net))}</b></div>
          </div>
        </div>

        <div class="quote-meta">
          <div><strong>Insured Name</strong><span>${esc(i.insuredName || '—')}</span></div>
          <div><strong>Reg. No.</strong><span>${esc(i.regNo || '—')}</span></div>
          <div><strong>Quotation Date</strong><span>${esc(today)}</span></div>
          <div><strong>Vehicle</strong><span>${esc(veh)}</span></div>
          <div><strong>CC / GVW</strong><span>${esc(_ccVal + ' ' + (VEHICLE_META[i.vehicleType]?.unit || 'CC'))}</span></div>
          <div><strong>Sum Insured (IDV)</strong><span style="color:#047857;font-weight:700;">${esc(_sumIns > 0 ? money(_sumIns) : '\u2014')}</span></div>
          <div><strong>Fuel</strong><span>${esc(i.fuelType)}</span></div>
          <div><strong>Policy Type</strong><span>${esc(polLabel)}</span></div>
          <div><strong>Reg. Date</strong><span>${esc(dor)}</span></div>
          <div><strong>Policy Start</strong><span style="color:#047857;font-weight:700;">${esc(pStart)}</span></div>
          <div><strong>Policy End</strong><span style="color:#b45309;font-weight:700;">${esc(pEnd)}</span></div>
          ${i.policyType === 'bundle' ? `
            <div><strong>OD Period</strong><span style="color:#0369a1;font-weight:700;">${esc(pStart)} → ${esc(r.odEndFormatted || addYearsDDMMYYYY(i.policyDate, 1))} (1 yr)</span></div>
            <div><strong>TP Period</strong><span style="color:#b45309;font-weight:700;">${esc(pStart)} → ${esc(r.tpEndFormatted || pEnd)} (${r.years} yr)</span></div>
          ` : ''}
          <div><strong>State</strong><span>${esc(i.state || '—')}</span></div>
        </div>

        <div class="chip-row">
          ${i.policyType === 'bundle' ? `
            <span class="chip chip-o">OD: ${esc(pStart)} → ${esc(r.odEndFormatted || addYearsDDMMYYYY(i.policyDate, 1))} (1 yr)</span>
            <span class="chip chip-o">TP: ${esc(pStart)} → ${esc(r.tpEndFormatted || pEnd)} (${r.years} yr)</span>
          ` : `
            <span class="chip chip-o">Period: ${esc(pStart)} → ${esc(pEnd)} (${r.years} yr)</span>
          `}
          <span class="chip chip-b">Vehicle Age: ${esc(ageTxt)}</span>
        </div>

        <h3 class="sec">${r.includesOD ? 'Own Damage Premium (A)' : 'Own Damage Premium — Not Applicable'}</h3>
        <table class="bt">
          <thead><tr><th>Cover</th><th>Detail</th><th class="right">Premium</th></tr></thead>
          <tbody>${odRowsHtml}</tbody>
        </table>

        <h3 class="sec">${r.includesTP ? 'Liability Premium (B) — TP + PA' : 'Liability Premium — Not Applicable'}</h3>
        <table class="bt">
          <thead><tr><th>Cover</th><th>Quantity</th><th>Rate</th><th class="right">Premium</th></tr></thead>
          <tbody>${tpRowsHtml}</tbody>
        </table>

        <table class="ft">
          <tbody>
            ${r.includesOD ? `<tr><td>Own Damage Premium (A)</td><td class="right">${esc(money(r.odTotal))}</td></tr>` : ''}
            ${r.includesTP ? `<tr><td>Liability Premium (B)</td><td class="right">${esc(money(r.tpTotal))}</td></tr>` : ''}
            <tr class="bold"><td>Total Premium before GST</td><td class="right">${esc(money(r.totalPremium))}</td></tr>
            <tr><td>GST @ ${esc(gstPct)}%${r.isGCCV ? ' <span style="font-size:9px;color:#64748b">(OD 18% + TP 5%)</span>' : ''}</td><td class="right">${esc(money(r.gstAmt))}</td></tr>
            ${r.isGCCV && r.gstSplit ? `
              <tr style="font-size:9px;color:#64748b;"><td style="padding-left:20px;">↳ OD GST @ 18%</td><td class="right">${esc(money(r.odGstAmt))}</td></tr>
              <tr style="font-size:9px;color:#047857;font-weight:600;"><td style="padding-left:20px;">↳ TP GST @ 5%</td><td class="right" style="color:#047857;">${esc(money(r.tpGstAmt - (r.tpAddonsGstAmt || 0)))}</td></tr>
              ${r.tpAddonsGstAmt > 0 ? `<tr style="font-size:9px;color:#64748b;"><td style="padding-left:20px;">↳ TP Add-ons GST @ 18%</td><td class="right">${esc(money(r.tpAddonsGstAmt))}</td></tr>` : ''}
            ` : ''}
            <tr class="grand"><td>Net Premium Payable</td><td class="right">${esc(money(r.net))}</td></tr>
          </tbody>
        </table>

        <div class="quote-foot">
          <div class="sig-block"><div>Signature</div><div class="sig-line"></div></div>
          <div class="sig-block"><div>Name of Agent / Agency Code</div><div class="sig-line"></div></div>
          <div class="sig-block"><div>Branch / Divisional Manager</div><div class="sig-line"></div></div>
        </div>

        <div class="disclaimer">
          Disclaimer: Premiums computed are indicative and based on publicly notified IRDAI rates &amp;
          standard Oriental Insurance add-on loading factors. Final premium is subject to underwriting,
          inspection &amp; GST rules in force on the date of policy issuance.<br>
          <strong>NCB is applicable only if no claim was reported in the previous policy year.</strong><br>
          <strong class="generated-by">Generated: ${esc(today)} · Customized by Mohit Sharma · © 2026 Mohit Sharma. All Rights Reserved.</strong>
        </div>
      </div>
    </body></html>`;
  }

  /* =========================================================
     HI-DPI PDF RENDER SETTINGS
     ---------------------------------------------------------
     scale 2 se output blur aa raha tha (~150 DPI). Ab A4 width
     794 CSS px ko target DPI par render karte hain:
        scale 4 -> ~300 DPI  (print quality, "4K")
        scale 6 -> ~450 DPI  (extra sharp, "8K")
     Browser canvas ki hard limit hoti hai, isliye area check
     karke safe scale chunte hain — warna canvas blank aa jata hai.
     ========================================================= */
  var PDF_TARGET_SCALE = 4;         // 794px A4 x4 = 3176px wide ≈ 384 DPI
  var MAX_CANVAS_SIDE  = 16384;     // browser texture limit
  var MAX_CANVAS_PX    = 40000000;  // ~40 MP — isse upar mobile Safari/Chrome
                                    // silently blank canvas de dete hain

  function bestScale(width, height, want) {
    var s = want || PDF_TARGET_SCALE;

    // Mobile / kam RAM wale device par thoda neeche rakho
    var mem = navigator.deviceMemory || 4;
    var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (mobile || mem <= 2) s = Math.min(s, 3);

    // Canvas budget me fit karo
    while (s > 1) {
      var w = Math.floor(width * s), h = Math.floor(height * s);
      if (w <= MAX_CANVAS_SIDE && h <= MAX_CANVAS_SIDE && (w * h) <= MAX_CANVAS_PX) break;
      s -= 0.5;
    }
    return Math.max(1, s);
  }

  /* Render HTML string into offscreen iframe, return full-height canvas of #pdfRoot */
  function renderHTMLToCanvas(html) {
    return new Promise((resolve, reject) => {
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:860px;height:1200px;border:0;opacity:0;pointer-events:none;';
      document.body.appendChild(iframe);
      const doc = iframe.contentDocument || iframe.contentWindow.document;
      doc.open();
      doc.write(html);
      doc.close();

      const cleanup = () => { try { iframe.remove(); } catch (e) {} };

      // Wait for layout
      setTimeout(() => {
        try {
          const root = doc.getElementById('pdfRoot') || doc.body;
          const width = Math.max(root.scrollWidth, 794);
          const height = Math.max(root.scrollHeight, 400);
          // Size iframe to full content
          iframe.style.width = width + 'px';
          iframe.style.height = height + 'px';

          // Prefer html2canvas if available; else SVG foreignObject snapshot
          const doSvgSnap = () => {
            const clone = root.cloneNode(true);
            // Serialize with styles already in document
            const styleText = Array.from(doc.querySelectorAll('style')).map(s => s.textContent).join('\n');
            const serializer = new XMLSerializer();
            let inner = serializer.serializeToString(clone);
            // foreignObject needs XHTML
            const svg =
              `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
              `<foreignObject width="100%" height="100%">` +
              `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;background:#fff;">` +
              `<style>${styleText}</style>${inner}</div></foreignObject></svg>`;

            const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
            const url = URL.createObjectURL(svgBlob);
            const img = new Image();
            img.onload = () => {
              try {
                const scale = bestScale(width, height);
                const canvas = document.createElement('canvas');
                canvas.width = Math.floor(width * scale);
                canvas.height = Math.floor(height * scale);
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.scale(scale, scale);
                ctx.drawImage(img, 0, 0, width, height);
                URL.revokeObjectURL(url);
                cleanup();
                resolve({ canvas, width, height });
              } catch (err) {
                URL.revokeObjectURL(url);
                cleanup();
                reject(err);
              }
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              cleanup();
              reject(new Error('SVG snapshot failed'));
            };
            img.src = url;
          };

          if (typeof window.html2canvas === 'function') {
            window.html2canvas(root, {
              scale: bestScale(width, height),
              useCORS: true,
              backgroundColor: '#ffffff',
              width: width,
              height: height,
              windowWidth: width,
              windowHeight: height,
              logging: false,
              imageTimeout: 0
            }).then(canvas => {
              cleanup();
              resolve({ canvas, width, height });
            }).catch(() => doSvgSnap());
          } else {
            doSvgSnap();
          }
        } catch (err) {
          cleanup();
          reject(err);
        }
      }, 250);
    });
  }

  /* ONE-PAGE A4 PDF — scales entire quotation image to fit a single A4 sheet */
  function canvasToSinglePageA4PDF(canvas) {
    // A4 in PDF points (1 pt = 1/72 inch)
    const pageW = 595.28;
    const pageH = 841.89;
    const margin = 16; // tight margin so more content fits
    const contentW = pageW - margin * 2;
    const contentH = pageH - margin * 2;

    // Fit FULL canvas onto ONE page (width + height)
    const scale = Math.min(contentW / canvas.width, contentH / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    // Centre horizontally, top-align with small offset
    const x = margin + (contentW - drawW) / 2;
    const y = pageH - margin - drawH; // PDF y is from bottom

    // Encode full canvas as JPEG
    // JPEG quality: 0.93 par text ke around ringing/blur artifacts aate the.
    // 0.985 lossless ke kaafi kareeb hai — file thodi badi, print crisp.
    const dataUrl = canvas.toDataURL('image/jpeg', 0.985);
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const jpeg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);

    function enc(str) {
      const a = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) a[i] = str.charCodeAt(i) & 0xff;
      return a;
    }

    const parts = [];
    let pos = 0;
    const offsets = [0];
    function add(u8) { parts.push(u8); pos += u8.length; }
    function addObj(num, bodyU8) {
      offsets[num] = pos;
      add(enc(num + ' 0 obj\n'));
      add(bodyU8);
      add(enc('\nendobj\n'));
    }

    add(enc('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n'));

    // 1 Catalog, 2 Pages, 3 Page, 4 Content, 5 Image
    addObj(1, enc('<< /Type /Catalog /Pages 2 0 R >>'));
    addObj(2, enc('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    addObj(3, enc(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW + ' ' + pageH +
      '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>'
    ));

    const stream =
      'q\n' +
      drawW.toFixed(2) + ' 0 0 ' + drawH.toFixed(2) + ' ' +
      x.toFixed(2) + ' ' + y.toFixed(2) + ' cm\n' +
      '/Im0 Do\nQ\n';
    addObj(4, enc('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'));

    const hdr =
      '<< /Type /XObject /Subtype /Image /Width ' + canvas.width +
      ' /Height ' + canvas.height +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate false' +
      ' /Filter /DCTDecode /Length ' +
      jpeg.length + ' >>\nstream\n';
    const ftr = '\nendstream';
    const imgBody = new Uint8Array(hdr.length + jpeg.length + ftr.length);
    imgBody.set(enc(hdr), 0);
    imgBody.set(jpeg, hdr.length);
    imgBody.set(enc(ftr), hdr.length + jpeg.length);
    addObj(5, imgBody);

    const xrefStart = pos;
    let xref = 'xref\n0 6\n';
    xref += '0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) {
      xref += String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n';
    }
    add(enc(xref));
    add(enc('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF'));

    let total = 0;
    parts.forEach(p => total += p.length);
    const out = new Uint8Array(total);
    let off = 0;
    parts.forEach(p => { out.set(p, off); off += p.length; });
    return new Blob([out], { type: 'application/pdf' });
  }

  // Alias kept for any older call sites
  function canvasToMultiPagePDF(canvas) {
    return canvasToSinglePageA4PDF(canvas);
  }

  /* Build 1-page A4 visual PDF blob of Quotation (NOT browser print) */
  async function buildOnePageQuotePDFBlob() {
    if (!lastResult) throw new Error('No calculation result');
    try { renderQuotation(lastResult); } catch (e) {}

    let canvas = null;

    // Always prefer standalone compact HTML (fits A4 one-page better than live DOM)
    try {
      const html = buildQuoteHTMLForPDF(lastResult);
      const snap = await renderHTMLToCanvas(html);
      canvas = snap.canvas;
    } catch (e1) {
      canvas = null;
    }

    // Fallback: capture live quotation DOM
    if (!canvas) {
      const liveDoc = $('quoteDoc');
      if (liveDoc && typeof window.html2canvas === 'function') {
        const tab = $('tab-quote');
        const wasHidden = tab && !tab.classList.contains('active');
        const prevDisplay = tab ? tab.style.display : '';
        if (wasHidden && tab) {
          tab.style.display = 'block';
          tab.style.position = 'absolute';
          tab.style.left = '-10000px';
          tab.style.top = '0';
          tab.style.width = '900px';
        }
        try {
          canvas = await window.html2canvas(liveDoc, {
            scale: bestScale(liveDoc.scrollWidth || 794, liveDoc.scrollHeight || 1123),
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false,
            imageTimeout: 0
          });
        } catch (e) { canvas = null; }
        if (wasHidden && tab) {
          tab.style.display = prevDisplay;
          tab.style.position = '';
          tab.style.left = '';
          tab.style.top = '';
          tab.style.width = '';
        }
      }
    }

    if (!canvas) throw new Error('Could not render quotation canvas');
    return canvasToSinglePageA4PDF(canvas);
  }

  async function sharePDFFile(mode) {
    // mode: 'share' | 'download' — both use SAME one-page visual PDF
    // NEVER falls back to window.print() (print layout is unreliable)
    if (!lastResult) {
      if (window.proToast) window.proToast('Please calculate premium first before sharing.','warning'); else alert('Please calculate premium first before sharing.');
      return;
    }

    const qNo = ($('quoteNumber') ? $('quoteNumber').textContent : '0001').replace(/[^\w-]/g, '') || '0001';
    const filename = 'OIC_Quotation_' + qNo + '.pdf';

    try {
      const blob = await buildOnePageQuotePDFBlob();
      const file = new File([blob], filename, { type: 'application/pdf', lastModified: Date.now() });

      if (mode === 'download') {
        downloadPDFBlob(blob, filename);
        if (shareModalEl) shareModalEl.style.display = 'none';
        return;
      }

      // Share mode: file only (no text)
      let shared = false;
      if (navigator.canShare) {
        try {
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file] });
            shared = true;
          }
        } catch (err) {
          if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
            shared = true; // user cancelled
          }
        }
      }

      if (!shared) {
        downloadPDFBlob(blob, filename);
        alert('1-Page A4 Quotation PDF downloaded as "' + filename + '".\n\nWhatsApp / Email se attach karke share karo.');
      }
    } catch (e) {
      console.error('PDF share failed', e);
      alert('Visual 1-page PDF ban nahi paya.\n\nInternet on karke dobara try karo (html2canvas load hona chahiye).\nPrint use mat karo — Share as PDF se hi sahi layout aata hai.');
    }
    if (shareModalEl) shareModalEl.style.display = 'none';
  }

  const spf = $('sharePdfFile');
  if (spf) spf.addEventListener('click', () => sharePDFFile('share'));
  if ($('sharePdf')) {
    // Same one-page visual PDF — download only (NOT browser print)
    $('sharePdf').addEventListener('click', () => sharePDFFile('download'));
  }

  // Quotation tab "Print Quotation" also downloads same 1-page visual PDF
  if ($('printQuote')) {
    $('printQuote').onclick = null;
    $('printQuote').addEventListener('click', () => {
      if (!lastResult) {
        if (window.proToast) window.proToast('Please calculate premium first.','warning'); else alert('Please calculate premium first.');
        return;
      }
      sharePDFFile('download');
    });
  }

  /* These only update visible sections/UI hints — they do NOT auto-calculate anymore */
  $('policyType').addEventListener('change', () => { updatePolicySections(); });
  $('policyTerm').addEventListener('change', () => { updateAddOnVisibility(); });
  // RSA eligibility/rate depends on capacity/GVW, seats and whether a long-term
  // policy is genuinely new, so refresh its availability/help when those change.
  ['cc','seating','dor','policyDate'].forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener('change', () => { updateAddOnVisibility(); });
  });

  /* Initial setup (Vehicle Type options are static in HTML now) */

  /* Policy Start Date is visible and editable. */

  updateCCLabel();
  updatePolicySections();
  updateAddOnVisibility();

  // Show a blank results panel until the user clicks Calculate Premium
  clearResults();

  // Set default policy start date = today DD-MM-YYYY (helpful)
  const pdEl = $('policyDate');
  if(pdEl && !pdEl.value){
    // leave blank initially to force user entry, but show hint via placeholder
    // uncomment next line to auto-fill:
    // pdEl.value = todayDDMMYYYY();
  }

  // Vehicle type change: only refresh UI sections, no auto-calculation
  $('vehicleType').addEventListener('change', () => {
    updateCCLabel();
    updatePolicySections();
    // GCCV Engine Protect is a Package-only product. A prior Car/2W Bundle
    // becomes invalid for GCCV during the policy refresh, so apply Package
    // afterwards when the policy is blank. The agent may still choose TP-only.
    if ($('vehicleType').value === 'gccv' && !$('policyType').value) {
      $('policyType').value = 'package';
      updatePolicySections();
    }
    updateAddOnVisibility();
  });

  /* Req 2: when Fuel Type = CNG, auto-tick the CNG/Kit cover so the CNG TP
     premium is added automatically. Only in the CNG case — if the user later
     switches away from CNG we un-tick only the auto-applied selection. */
  let cngAutoChecked = false;
  const fuelEl = $('fuelType');
  if (fuelEl) {
    fuelEl.addEventListener('change', () => {
      // Fuel decides Battery Protect eligibility (Electric / Hybrid only), so
      // refresh visible/disabled add-ons before applying the CNG convenience.
      updateAddOnVisibility();
      const cngCb = $('cngKit');
      if (cngCb) {
        if (fuelEl.value === 'CNG') {
          if (!cngCb.disabled) {
            cngCb.checked = true;
            cngAutoChecked = true;
          }
        } else if (cngAutoChecked) {
          cngCb.checked = false;
          cngAutoChecked = false;
        }
      }
      updateAddOnVisibility();
    });
  }

  // Show/hide towing limit column dynamically (UI only, no auto-calc)
  const towingCb = $('towing');
  if (towingCb) {
    towingCb.addEventListener('change', () => {
      updateAddOnVisibility();
    });
  }

  // Show/hide Battery Protect Co-Pay selector dynamically (UI only, no auto-calc)
  const batteryProtCb = $('batteryProt');
  if (batteryProtCb) {
    batteryProtCb.addEventListener('change', () => {
      updateAddOnVisibility();
    });
  }
  // Show/hide Personal Belongings SI selector when checkbox toggled
  const persBelongCb = $('persBelong');
  if (persBelongCb) {
    persBelongCb.addEventListener('change', () => {
      const siField = $('persBelongSIField');
      if (siField) {
        siField.style.display = persBelongCb.checked ? '' : 'none';
      }
    });
  }

  // Private Car occupant covers are initially auto-selected; an agent can
  // untick either one. Keep that deliberate choice during later UI refreshes.
  const privateOccupantPaCb = $('privateOccupantPa');
  const privateOccupantLlCb = $('privateOccupantLl');
  if (privateOccupantPaCb) {
    privateOccupantPaCb.addEventListener('change', () => {
      privateOccupantPaCb.dataset.userChoice = 'manual';
      updatePrivateCarOccupantCovers();
    });
  }
  if (privateOccupantLlCb) {
    privateOccupantLlCb.addEventListener('change', () => {
      privateOccupantLlCb.dataset.userChoice = 'manual';
      updatePrivateCarOccupantCovers();
    });
  }

  // Show/hide PA Un-named Passengers SI selector when checkbox toggled
  const passPaCb = $('passPa');
  if (passPaCb) {
    passPaCb.addEventListener('change', () => {
      const siField = $('passPaSIField');
      if (siField) {
        siField.style.display = passPaCb.checked ? '' : 'none';
      }
    });
  }

  // CPA Term selector — show when Owner-Driver PA is checked on Bundle (Pvt Car / 2W)
  const odPaCb = $('odPa');
  if (odPaCb) {
    odPaCb.addEventListener('change', () => {
      updateCpaTermVisibility();
    });
  }
  // Policy / vehicle change already calls updateAddOnVisibility → updateCpaTermVisibility

  // --- Global date display sync ---
  function syncAllDateDisplays(){
    const dstr = todayDDMMYYYY();
    const rev = $('revisionDate'); if(rev) rev.textContent = dstr;
    const live = $('liveUpdateDate'); if(live) live.textContent = dstr;
    const qd = $('qDate'); if(qd && qd.textContent==='18-06-2026') qd.textContent = dstr;
    const qdt = $('qDateTop'); if(qdt) qdt.textContent = dstr;
    const qgen = $('qGeneratedAt'); if(qgen) qgen.textContent = dstr;
  }
  syncAllDateDisplays();



  /* ============================================================
     10. SMART QUICK QUOTE — V31
     Only renewal essentials are requested.  Values flow into the
     existing tariff engine, which keeps the detailed form fully editable.
     ============================================================ */
  (function initSmartQuickQuote() {
    const q = (id) => $(id);
    const quickBox = q('smartQuote');
    if (!quickBox) return;

    let quickHasCalculated = false;
    let quickTimer = null;
    let quickIdvManuallyEdited = false;
    let quickNcbManuallyEdited = false;
    let quickUwManuallyEdited = false;
    let quickSeatsManuallyEdited = false;
    // Keep the customer's non-EV fuel selection when they temporarily switch
    // to an Electric vehicle and then return to a conventional vehicle.
    let quickLastConventionalFuel = '';
    let quickPolicyAutoUpdating = false;
    const BUNDLE_NEW_VEHICLE_DAYS = 31;
    const quickCoverIds = ['nilDep','engineProt','consumables','keyRepl','rti','tyreRim','towing','rsa','batteryProt','llPaid','passPa','odPa'];
    const personalVehicleTypes = ['pvtCar','evPvtCar','twoWheeler','evTwoWheeler'];
    const busVehicleTypes = ['schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge'];
    const quickPccvBatteryTypes = ['taxi','schoolBus','staffBus','pccvSmall','pccvMedium','pccvLarge','pccvExtraLarge'];
    const quickGccvBatteryTypes = ['gccv'];

    function dispatch(el, type) {
      if (el) el.dispatchEvent(new Event(type || 'change', { bubbles: true }));
    }
    function setField(id, value, fire) {
      const el = $(id);
      if (!el) return;
      el.value = value;
      if (fire) {
        dispatch(el, 'input');
        dispatch(el, 'change');
      }
    }
    function toDDMMYYYYFromISO(iso) {
      const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? (m[3] + '-' + m[2] + '-' + m[1]) : '';
    }
    function todayISO() {
      const d = new Date();
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
    function setQuickStatus(message, type) {
      const status = q('quickStatus');
      if (!status) return;
      status.textContent = message || '';
      status.className = 'smart-status' + (message ? ' ' + (type || 'info') : '');
    }
    function clearQuickErrors() {
      quickBox.querySelectorAll('.smart-error-field').forEach((el) => el.classList.remove('smart-error-field'));
    }
    function isElectricQuickVehicle(vt) {
      return vt === 'evPvtCar' || vt === 'evTwoWheeler';
    }
    function updateQuickPolicyOptions() {
      const vt = q('quickVehicleType').value;
      const sel = q('quickPolicy');
      if (!sel) return;
      const fullChoice = !vt || personalVehicleTypes.includes(vt);
      Array.from(sel.options).forEach((option) => {
        if (option.value === 'bundle' || option.value === 'saod') {
          option.disabled = !fullChoice;
          option.hidden = !fullChoice;
        }
      });
      if (!fullChoice && (sel.value === 'bundle' || sel.value === 'saod')) sel.value = 'package';
      // A bundle is treated as a new-vehicle policy in the Quick Quote flow.
    }
    function updateQuickVehicleUI() {
      const vt = q('quickVehicleType').value;
      const isEV = isElectricQuickVehicle(vt);
      const isBus = busVehicleTypes.includes(vt);
      const isTaxi = vt === 'taxi';
      const isGoods = vt === 'gccv' || vt === 'gccv3w';
      const isTwoWheeler = vt === 'twoWheeler' || vt === 'evTwoWheeler';
      const isPrivateCar = vt === 'pvtCar' || vt === 'evPvtCar';
      const capLabel = q('quickCapacityLabel');
      const capHelp = q('quickCapacityHelp');
      const seatsWrap = q('quickSeatsWrap');
      const seatsHelp = q('quickSeatsHelp');
      const fuel = q('quickFuelType');
      const fuelHelp = q('quickFuelHelp');
      const seats = q('quickSeats');

      if (isBus) {
        capLabel.innerHTML = 'Seating capacity <em>*</em>';
        capHelp.textContent = 'Including driver — enter actual seating capacity; rating band will be selected automatically';
      } else if (isGoods) {
        capLabel.innerHTML = 'Gross vehicle weight (kg) <em>*</em>';
        capHelp.textContent = 'GVW in kg, e.g. 12000';
      } else if (isEV) {
        capLabel.innerHTML = 'Power (kW) <em>*</em>';
        capHelp.textContent = 'Power rating in kW';
      } else {
        capLabel.innerHTML = 'Cubic capacity (CC) <em>*</em>';
        capHelp.textContent = 'Engine CC';
      }

      // Default seating is convenient, but it is never locked: the user can
      // override it for a higher-capacity vehicle and that exact count is used
      // in passenger/PA and other seating-sensitive calculations.
      const showSeats = !!vt && !isBus && !isGoods;
      if (seatsWrap) seatsWrap.style.display = showSeats ? '' : 'none';
      if (!quickSeatsManuallyEdited || !seats.value || Number(seats.value) < 1) {
        if (isPrivateCar) seats.value = 5;
        else if (isTwoWheeler) seats.value = 2;
        else if (isTaxi) seats.value = 5;
        else if (isGoods) seats.value = 1;
        else if (vt) seats.value = 1;
      }
      if (seatsHelp) {
        if (isPrivateCar) seatsHelp.textContent = 'Auto: 5 including driver — edit if actual seating is different.';
        else if (isTwoWheeler) seatsHelp.textContent = 'Auto: 2 including rider — edit if actual seating is different.';
        else if (isTaxi) seatsHelp.textContent = 'Auto: 5 including driver — edit according to permit / RC seating.';
        else seatsHelp.textContent = 'Including driver — edit to match the vehicle RC / permit.';
      }
      if (isEV) {
        if (fuel.value && fuel.value !== 'Electric') quickLastConventionalFuel = fuel.value;
        fuel.value = 'Electric';
        fuel.disabled = true;
        if (fuelHelp) fuelHelp.textContent = 'Electric vehicle selected — Fuel is automatically set to Electric.';
      } else {
        fuel.disabled = false;
        if (!fuel.value || fuel.value === 'Electric') fuel.value = quickLastConventionalFuel || '';
        if (fuel.value && fuel.value !== 'Electric') quickLastConventionalFuel = fuel.value;
        if (fuelHelp) fuelHelp.textContent = fuel.value
          ? fuel.value + ' selected — change Fuel if required.'
          : 'Select Petrol, Diesel, CNG / LPG, Hybrid or Electric to continue.';
      }
      updateQuickPolicyOptions();
    }
    function isoToDate(iso) {
      const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return null;
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
      return isNaN(d) ? null : d;
    }
    function dateToISO(date) {
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
    }
    function ageAtDate(whenISO, dorISO) {
      const when = isoToDate(whenISO);
      const dor = isoToDate(dorISO);
      if (!when || !dor || when < dor) return null;
      return (when - dor) / (1000 * 60 * 60 * 24 * 365.25);
    }
    function updateQuickPolicyHelp(message) {
      const help = q('quickPolicyHelp');
      if (help) help.textContent = message;
    }
    function autoSelectQuickPolicyFromRegistration() {
      const policy = q('quickPolicy');
      const previousNcb = q('quickPrevNcb');
      const vt = q('quickVehicleType').value;
      const dor = isoToDate(q('quickDor').value);
      const quoteDate = isoToDate(todayISO());
      const canBundle = personalVehicleTypes.includes(vt);

      // New private vehicles receive the long-term TP bundle.  While that
      // TP period remains live, renewal policy inference selects Stand-alone
      // OD (SAOD): 3 years for Private Car / EV Car and 5 years for 2W / EV 2W.
      // Once the bundled TP term ends, and for commercial classes, Package is
      // the automatic renewal selection.  Every automatic choice remains editable.
      let next = 'package';
      let message = 'Select registration date — eligible policy will auto-select. You can still change it manually.';
      if (!vt) {
        message = 'Select vehicle type and registration date — eligible policy will auto-select.';
      } else if (!dor || !quoteDate) {
        message = 'Registration date select karte hi policy auto-select hogi; you can manually change it later.';
      } else {
        const daysOld = Math.floor((quoteDate - dor) / (1000 * 60 * 60 * 24));
        const saodTermYears = ['pvtCar','evPvtCar'].includes(vt) ? 3
          : (['twoWheeler','evTwoWheeler'].includes(vt) ? 5 : 0);
        const tpEnd = new Date(dor.getTime());
        if (saodTermYears) {
          tpEnd.setFullYear(tpEnd.getFullYear() + saodTermYears);
          tpEnd.setDate(tpEnd.getDate() - 1); // inclusive long-term TP expiry
        }
        if (canBundle && daysOld >= 0 && daysOld <= BUNDLE_NEW_VEHICLE_DAYS) {
          next = 'bundle';
          message = 'New vehicle (first registration month) — New vehicle bundle auto-selected. You can change it manually.';
        } else if (daysOld < 0) {
          message = 'Registration date is in the future — Package renewal is selected until a valid date is entered.';
        } else if (saodTermYears && quoteDate <= tpEnd) {
          next = 'saod';
          message = 'Long-term TP is valid until ' + formatDateDDMMYYYY(dateToISO(tpEnd)) + ' — Stand-alone OD (SAOD) auto-selected. You can change it manually.';
        } else if (!canBundle) {
          message = 'This vehicle class uses Package renewal by default. You can select TP-only if required.';
        } else {
          message = 'Long-term TP has ended — Package renewal auto-selected. You can choose SAOD or TP-only if required.';
        }
      }

      const allowed = Array.from(policy.options).some((option) => option.value === next && !option.disabled);
      if (!allowed) next = 'package';
      const policyChanged = policy.value !== next;
      quickPolicyAutoUpdating = true;
      policy.value = next;
      if (next === 'bundle') {
        previousNcb.value = 'newVehicle';
      } else if (previousNcb.value === 'newVehicle') {
        previousNcb.value = '0';
      }
      // Keep every dependent Quick Quote control in sync as well as visibly
      // changing the select value.  This makes registration-date inference
      // work with keyboard entry, the native date picker and vehicle changes.
      if (policyChanged) dispatch(policy, 'change');
      quickPolicyAutoUpdating = false;
      updateQuickPolicyHelp(message);
      return next;
    }
    function rupees(n) {
      return '₹' + Math.round(n).toLocaleString('en-IN');
    }
    function quickDepCapMax() {
      const vt = q('quickVehicleType').value;
      return ['pvtCar','evPvtCar','twoWheeler','evTwoWheeler'].includes(vt) ? 40 : 20;
    }
    function updateQuickDepCapDiscount() {
      const input = q('quickDepCapDiscount');
      const note = q('quickDepCapNote');
      if (!input) return;
      const max = quickDepCapMax();
      const value = Number(input.value) || 0;
      const over = value > max;
      input.classList.toggle('discount-over-limit', over);
      if (over) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      if (note) {
        note.textContent = over
          ? '⚠️ Allowed maximum ' + max + '% — entered ' + value + '%. Entered discount will apply in red warning mode; approval required.'
          : 'Optional Dep Cap / NIL Dep discount. Maximum permitted: ' + max + '%. Nil Dep / Dep Cap cover selected hone par hi apply hoga.';
        note.style.color = over ? '#dc2626' : '';
      }
    }
    function updateQuickUwDiscount(force) {
      const input = q('quickUwDiscount');
      const note = q('quickUwNote');
      const vt = q('quickVehicleType').value;
      const dor = q('quickDor').value;
      const age = ageAtDate(todayISO(), dor);
      if (!input || !vt || age === null || typeof getUWDiscountAuto !== 'function') return;
      const isNewVehicle = q('quickPolicy').value === 'bundle' || q('quickPrevNcb').value === 'newVehicle';
      const festivalBrandNew = isNewVehicle || q('quickDor').value === todayISO();
      const rating = getUWDiscountAuto({
        vehicleType: vt,
        cc: Number(q('quickCapacity').value) || 0,
        seating: Number(q('quickSeats').value) || 0,
        idv: Number(q('quickIdv').value) || 0,
        age: age,
        ncb: Number(q('quickNcb').value) || 0,
        policyType: q('quickPolicy').value,
        brandNew: festivalBrandNew,
        isEV: isElectricQuickVehicle(vt)
      });
      if (!rating) {
        if (!quickUwManuallyEdited) input.value = '';
        input.classList.remove('discount-over-limit');
        input.removeAttribute('aria-invalid');
        if (note) { note.textContent = 'Vehicle rating details complete hote hi U/W maximum auto-fill hoga.'; note.style.color = ''; }
        return;
      }
      if (!quickUwManuallyEdited || force || input.value === '') input.value = rating.pct;
      const current = Number(input.value) || 0;
      const over = current > rating.pct;
      input.classList.toggle('discount-over-limit', over);
      if (over) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      if (note) {
        note.textContent = over
          ? '⚠️ Auto maximum ' + rating.pct + '% (' + rating.note + '), entered ' + current + '%. Entered discount will apply in red warning mode; approval required.'
          : '✓ Auto maximum U/W discount ' + rating.pct + '% — ' + rating.note + (quickUwManuallyEdited ? ' (manual value in use)' : '');
        note.style.color = over ? '#dc2626' : '';
      }
    }
    function previousAnnualPolicyStart(endISO) {
      // A standard annual policy starts 364 days before its inclusive expiry.
      const end = isoToDate(endISO);
      if (!end) return null;
      end.setDate(end.getDate() - 364);
      return dateToISO(end);
    }
    function updateSuggestedIdv(force) {
      const note = q('quickIdvNote');
      const policy = q('quickPolicy').value;
      const baseIdv = Number(q('quickLastIdv').value) || 0;
      const dor = q('quickDor').value;
      const prevEnd = q('quickPrevPolicyEnd').value;
      const baseLabel = q('quickIdvBaseLabel');
      const baseHelp = q('quickIdvBaseHelp');
      const prevEndWrap = q('quickPrevPolicyEndWrap');
      const isBrandNew = policy === 'bundle' || q('quickPrevNcb').value === 'newVehicle';

      // The requested practical renewal rule is intentionally separate from
      // the generic tariff depreciation table used by the detailed AUTO IDV tool.
      // New vehicle: 5% less from invoice. First renewal: 15% less from last
      // IDV. Every later renewal: 10% less from last IDV.
      if (baseLabel) baseLabel.innerHTML = isBrandNew
        ? 'Invoice / vehicle value (₹) <em>*</em>'
        : 'Last policy IDV (₹) <em>*</em>';
      if (baseHelp) baseHelp.textContent = isBrandNew
        ? 'Brand-new vehicle ka invoice / agreed base value'
        : 'Previous policy schedule par jo IDV tha';
      if (prevEndWrap) prevEndWrap.style.display = isBrandNew ? 'none' : '';

      if (policy === 'liability') {
        if (note) note.textContent = 'TP-only policy: IDV is not used for premium. It remains editable in detailed form.';
        return;
      }
      if (!baseIdv) {
        if (note) note.textContent = isBrandNew
          ? 'Brand-new vehicle ka invoice / agreed value enter karo — system uska 95% suggested IDV karega.'
          : 'Last policy IDV enter karo — system renewal rule ke hisaab se suggested current IDV nikalega.';
        return;
      }

      let multiplier = 0.90;
      let rule = 'Later renewal: last IDV par 10% less';
      let context = '';
      if (isBrandNew) {
        multiplier = 0.95;
        rule = 'Brand-new vehicle: invoice / base value par 5% less';
      } else {
        if (!dor || !prevEnd) {
          if (note) note.textContent = 'Registration date aur last policy date enter karo — first renewal (15%) ya later renewal (10%) rule auto-select hoga.';
          return;
        }
        const previousStart = previousAnnualPolicyStart(prevEnd);
        const previousAge = ageAtDate(previousStart, dor);
        if (previousAge === null) {
          if (note) note.textContent = 'Dates check karo: registration date last policy period se pehle / equal honi chahiye.';
          return;
        }
        if (previousAge <= 1) {
          multiplier = 0.85;
          rule = 'First renewal: last policy IDV par 15% less';
          context = ' (vehicle age at last policy start: ' + previousAge.toFixed(1) + ' yr)';
        } else {
          multiplier = 0.90;
          rule = 'Later renewal: last policy IDV par 10% less';
          context = ' (vehicle age at last policy start: ' + previousAge.toFixed(1) + ' yr)';
        }
      }

      const suggested = Math.round(baseIdv * multiplier);
      if (!quickIdvManuallyEdited || force || !Number(q('quickIdv').value)) {
        q('quickIdv').value = suggested;
      }
      if (note) {
        note.textContent = (quickIdvManuallyEdited ? 'Manual current IDV in use. ' : 'Auto suggestion: ')
          + rupees(baseIdv) + ' × ' + Math.round(multiplier * 100) + '% = ' + rupees(suggested)
          + '. ' + rule + context + '.';
      }
    }
    /* The original invoice / ex-showroom reverse calculation is retained only as
       an internal detail-form fallback. It is deliberately not displayed in the
       Smart Quote screen. */
    function updateEstimatedInvoice() {
      const display = q('quickInvoice');
      const idv = Number(q('quickIdv').value) || 0;
      const age = ageAtDate(todayISO(), q('quickDor').value);
      const policy = q('quickPolicy').value;
      let invoice = 0;
      if (policy !== 'liability' && age !== null && age <= 5 && idv > 0) {
        invoice = Math.round(idv / depreciationFactor(age));
      }
      if (display) display.value = invoice || '';
      return invoice;
    }
    function refreshSuggestedIdvAndInvoice(force) {
      updateSuggestedIdv(force);
      updateEstimatedInvoice();
      updateQuickUwDiscount(false);
      updateQuickDepCapDiscount();
    }

    function nextNcbSlab(previousNcb) {
      const n = Number(previousNcb) || 0;
      const next = { 0: 20, 20: 25, 25: 35, 35: 45, 45: 50, 50: 50 };
      return Object.prototype.hasOwnProperty.call(next, n) ? next[n] : 0;
    }
    function updateSuggestedNcb(force) {
      const previousNcbValue = q('quickPrevNcb').value;
      const previous = Number(previousNcbValue) || 0;
      const hasClaim = q('quickClaims').value === 'yes';
      const isNewPolicy = q('quickPolicy').value === 'bundle' || previousNcbValue === 'newVehicle';
      let value = 0;
      let reason = '';
      if (isNewPolicy) {
        value = 0;
        reason = 'New vehicle bundle → NCB 0%';
      } else if (hasClaim) {
        value = 0;
        reason = 'Claim reported in previous policy → NCB 0%';
      } else {
        value = nextNcbSlab(previous);
        reason = 'No claim: ' + previous + '% → ' + value + '%';
      }
      const ncbLockedAtZero = hasClaim || isNewPolicy;
      const ncbSelect = q('quickNcb');
      ncbSelect.disabled = ncbLockedAtZero;
      ncbSelect.style.opacity = ncbLockedAtZero ? '0.62' : '';
      if (ncbLockedAtZero) quickNcbManuallyEdited = false;
      if (!quickNcbManuallyEdited || force || ncbLockedAtZero) ncbSelect.value = String(value);
      const note = q('quickNcbNote');
      if (note) note.textContent = (quickNcbManuallyEdited ? 'Manual NCB in use. ' : 'Auto: ') + reason + (ncbLockedAtZero ? ' This field is locked at 0%.' : '') + ' NCB applies only to eligible OD premium, not TP / GST / PA.';
      updateQuickUwDiscount(false);
    }

    /* Synchronise Quick Quote add-on availability with the selected
       vehicle, age, NCB and policy facts. */
    function quickVehicleAllowsCover(id, vt) {
      if (id === 'llPaid') return true;
      const isClassD = vt === 'miscD' || vt === 'ambulance';
      const isGccv = vt === 'gccv' || vt === 'gccv3w';
      if (id === 'passPa') return !isGccv;
      if (id === 'batteryProt') return vt === 'pvtCar' || vt === 'twoWheeler' || vt === 'evTwoWheeler' || vt === 'evPvtCar' || quickPccvBatteryTypes.includes(vt) || quickGccvBatteryTypes.includes(vt);
      const isTaxi = vt === 'taxi';
      const is2w = vt === 'twoWheeler' || vt === 'evTwoWheeler';
      if (isClassD) return ['nilDep', 'rti'].includes(id);
      if (isGccv) return ['nilDep', 'consumables', 'towing'].includes(id) || (id === 'engineProt' && vt === 'gccv');
      if (isTaxi) return ['nilDep', 'consumables', 'keyRepl', 'rti', 'tyreRim'].includes(id);
      if (is2w) return ['nilDep', 'engineProt', 'rti', 'towing', 'rsa'].includes(id)
        || (id === 'batteryProt' && vt === 'evTwoWheeler');
      return true; // Private cars and the remaining permitted vehicle classes
    }
    function quickCoverEligible(id, vt, fuel, age, cc, ncb, policy) {
      if (id === 'llPaid') return policy !== 'saod';
      if (id === 'odPa') return policy !== 'saod';
      if (id === 'passPa') {
        const isBus = busVehicleTypes.includes(vt);
        const seats = isBus ? Number(q('quickCapacity').value) || 0 : Number(q('quickSeats').value) || 0;
        return policy !== 'saod' && !['gccv','gccv3w'].includes(vt) && seats > 1;
      }
      if (id === 'batteryProt') {
        // Private Car BPC follows the supplied wording: new EV / Hybrid EV
        // Private Car with Bundled Policy only. EV 2W keeps its separate schedule.
        const batteryEligibleFuel = fuel === 'Electric' || fuel === 'Hybrid';
        const newEvPvtCarBundle = ['pvtCar', 'evPvtCar'].includes(vt) && batteryEligibleFuel && policy === 'bundle' && age >= 0 && age <= (31 / 365.25);
        const evTwoWheelerBpc = ['twoWheeler', 'evTwoWheeler'].includes(vt) && batteryEligibleFuel && age >= 0 && age <= 5;
        const pccvBatteryAge = getQuickPccvBatteryAge();
        const pccvEvPackageBpc = quickPccvBatteryTypes.includes(vt) && policy === 'package' && ['Electric', 'Hybrid'].includes(fuel) &&
          pccvBatteryAge !== null && pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
        const gccvEvPackageBpc = quickGccvBatteryTypes.includes(vt) && policy === 'package' && ['Electric', 'Hybrid'].includes(fuel) &&
          pccvBatteryAge !== null && pccvBatteryAge >= 0 && pccvBatteryAge <= 5;
        return newEvPvtCarBundle || evTwoWheelerBpc || pccvEvPackageBpc || gccvEvPackageBpc;
      }
      if (id === 'rsa') {
        // RSA schedule is a flat charge. Passenger capacity in Smart Quote is
        // either the bus capacity field or the separate Taxi seats field.
        const is2w = vt === 'twoWheeler' || vt === 'evTwoWheeler';
        const isBus = busVehicleTypes.includes(vt);
        const rsaSeats = isBus ? cc : (Number(q('quickSeats').value) || 0);
        const rsaTerm = policy === 'bundle' ? (is2w ? 5 : 3) : 1;
        return typeof getRSAPremium === 'function' && getRSAPremium({
          vehicleType: vt,
          policyType: policy,
          policyTerm: rsaTerm,
          ageYears: age,
          seating: rsaSeats,
          gvw: cc
        }) > 0;
      }
      if (policy === 'liability') return false;
      if (!quickVehicleAllowsCover(id, vt)) return false;
      if (id === 'nilDep') {
        return typeof checkNilDepEligibility === 'function'
          ? checkNilDepEligibility(vt, fuel, age, cc, ncb).eligible
          : false;
      }
      /* Conservative age eligibility matrix selected for Quick Quote.
         A cover outside its cap is unticked + disabled even when an old rate
         table's final slab happens to return a premium. */
      if (id === 'rti') {
        const rtiAgeCap = vt === 'taxi' ? 3 : 5;
        return age <= rtiAgeCap && typeof getRTIRate === 'function' && getRTIRate(vt, age) > 0;
      }
      if (id === 'consumables') {
        return age <= 5 && (typeof getConsumablesRate !== 'function' || getConsumablesRate(age, vt) > 0);
      }
      if (id === 'keyRepl' || id === 'tyreRim' || id === 'batteryProt') {
        return age <= 5;
      }
      if (id === 'engineProt') {
        const isTwoWheelEngine = vt === 'twoWheeler' || vt === 'evTwoWheeler';
        if (isTwoWheelEngine) {
          return ['bundle', 'saod'].includes(policy) && age <= 5 &&
            typeof getEngineProtRate === 'function' && getEngineProtRate(vt, fuel, age) > 0;
        }
        if (vt === 'gccv') {
          const gccvEngineAge = getQuickPccvBatteryAge();
          return policy === 'package' && gccvEngineAge !== null && gccvEngineAge >= 0 && gccvEngineAge <= 5 &&
            typeof getEngineProtRate === 'function' && getEngineProtRate('gccv', fuel, gccvEngineAge) > 0;
        }
        // Private / EV car retains its separate Engine Protect age schedule.
        const engineAgeCap = (vt === 'pvtCar' || vt === 'evPvtCar') ? 10 : 5;
        return age <= engineAgeCap && typeof getEngineProtRate === 'function' && getEngineProtRate(vt, fuel, age) > 0;
      }
      return true;
    }
    function getQuickPccvBatteryAge() {
      return ageAtDate(todayISO(), q('quickDor').value);
    }
    function updateQuickPccvBatteryDateUI() {
      const coPayWrap = q('quickBpCoPayWrap');
      const coPayHelp = q('quickBpCoPayHelp');
      const vt = q('quickVehicleType').value;
      const isPackage = q('quickPolicy').value === 'package';
      const isBatteryEligibleFuel = ['Electric', 'Hybrid'].includes(q('quickFuelType').value);
      const showBattery = (quickPccvBatteryTypes.includes(vt) || quickGccvBatteryTypes.includes(vt)) && isPackage && isBatteryEligibleFuel;
      if (coPayWrap) coPayWrap.style.display = showBattery ? '' : 'none';
      if (coPayHelp && showBattery) {
        if (quickGccvBatteryTypes.includes(vt)) {
          coPayHelp.textContent = 'GCCV rate (% IDV, 0–1 → 4–5 yr): Without Co-Pay 0.20 / 0.24 / 0.28 / 0.34 / 0.43; With Co-Pay 0.20 / 0.21 / 0.23 / 0.24 / 0.25. With Co-Pay insured share: Nil / 10% / 20% / 30% / 50%.';
        } else if (vt === 'taxi') {
          coPayHelp.textContent = 'Taxi PCCV rate (% IDV, 0–1 → 4–5 yr): Without Co-Pay 0.34 / 0.42 / 0.56 / 0.76 / 1.06; With Co-Pay 0.34 / 0.38 / 0.45 / 0.53 / 0.53. With Co-Pay insured share: Nil / 10% / 20% / 30% / 50%.';
        } else {
          coPayHelp.textContent = 'PCCV rate (% IDV, 0–1 → 4–5 yr): Without Co-Pay 0.34 / 0.39 / 0.44 / 0.52 / 0.62; With Co-Pay 0.34 / 0.35 / 0.35 / 0.36 / 0.36. With Co-Pay insured share: Nil / 10% / 20% / 30% / 50%.';
        }
      }
    }
    function updateQuickPassPaUI() {
      const box = q('quickPassPaSIWrap');
      const input = document.querySelector('#quickAddons input[data-cover="passPa"]');
      if (!box) return;
      box.style.display = input && input.checked && !input.disabled ? '' : 'none';
    }

    function autoTickEligibleQuickAddons() {
      const vt = q('quickVehicleType').value;
      const dor = q('quickDor').value;
      const age = ageAtDate(todayISO(), dor);
      const policy = q('quickPolicy').value;
      const fuel = isElectricQuickVehicle(vt) ? 'Electric' : q('quickFuelType').value;
      const cc = Number(q('quickCapacity').value) || 0;
      const ncb = Number(q('quickNcb').value) || 0;
      const addonInputs = Array.from(document.querySelectorAll('#quickAddons input[data-cover]'));

      if (!vt || age === null) {
        addonInputs.forEach((input) => {
          input.checked = false;
          input.disabled = true;
          input.closest('.smart-addon').style.opacity = '0.48';
        });
        updateQuickPassPaUI();
        updateQuickPccvBatteryDateUI();
        return;
      }
      let selected = 0;
      let unavailable = 0;
      addonInputs.forEach((input) => {
        const isManualOptional = input.dataset.cover === 'llPaid' ||
          (input.dataset.cover === 'rsa' && policy === 'liability');
        const eligible = quickCoverEligible(input.dataset.cover, vt, fuel, age, cc, ncb, policy);
        // RSA is available on TP-only but is agent-selected there, matching the
        // source schedule. On OD/package policies it remains auto-selected.
        if (isManualOptional) input.checked = eligible ? input.checked : false;
        else input.checked = eligible;
        input.disabled = !eligible;
        const chip = input.closest('.smart-addon');
        if (chip) {
          chip.style.opacity = eligible ? '1' : '0.48';
          chip.title = eligible ? 'Available for this vehicle age' : 'Not available for this vehicle / age / policy';
        }
        if (input.checked) selected += 1;
        if (!eligible) unavailable += 1;
      });
      updateQuickPassPaUI();
      updateQuickPccvBatteryDateUI();
    }

    function quickRequiredFields() {
      const policy = q('quickPolicy').value;
      const vt = q('quickVehicleType').value;
      const fields = [
        [q('quickVehicleType'), 'Vehicle type'],
        [q('quickFuelType'), 'Fuel'],
        [q('quickCapacity'), 'CC / kW / seating / GVW'],
        [q('quickDor'), 'Registration date'],
        [q('quickZone'), 'Rating zone'],
        [q('quickState'), 'State'],
        [q('quickPolicy'), 'Policy type']
      ];
      const isBus = busVehicleTypes.includes(vt);
      const isGoods = vt === 'gccv' || vt === 'gccv3w';
      if (vt && !isBus && !isGoods) fields.push([q('quickSeats'), 'Seating capacity']);
      if (policy !== 'liability') {
        const isNewVehicle = policy === 'bundle' || q('quickPrevNcb').value === 'newVehicle';
        fields.push([q('quickLastIdv'), isNewVehicle ? 'Invoice / vehicle value' : 'Last policy IDV']);
        fields.push([q('quickIdv'), 'Current proposed IDV']);
        if (!isNewVehicle) {
          fields.push([q('quickPrevPolicyEnd'), 'Last policy date']);
        }
        fields.push([q('quickNcb'), 'NCB for this quote']);
      }
      return fields;
    }
    function validateQuickQuote(showError) {
      clearQuickErrors();
      const missing = [];
      quickRequiredFields().forEach(([el, label]) => {
        if (!el || String(el.value || '').trim() === '' || (el.type === 'number' && Number(el.value) <= 0)) {
          missing.push(label);
          if (el) el.classList.add('smart-error-field');
        }
      });
      const dor = q('quickDor').value;
      if (dor && dor > todayISO()) {
        missing.push('Registration date cannot be in the future');
        q('quickDor').classList.add('smart-error-field');
      }
      if (missing.length) {
        if (showError) setQuickStatus('Please complete: ' + missing.join(' · ') + '.', 'error');
        return false;
      }
      return true;
    }
    function selectSourceOption(id, value) {
      const el = $(id);
      if (!el) return false;
      const opt = Array.from(el.options).find((o) => o.value === value && !o.disabled);
      if (!opt) return false;
      el.value = value;
      dispatch(el, 'change');
      return true;
    }
    function applyQuickQuoteToTariffForm() {
      const vt = q('quickVehicleType').value;
      const policy = q('quickPolicy').value;
      const capacity = Number(q('quickCapacity').value) || 0;
      const seats = Number(q('quickSeats').value) || 1;
      const idv = Number(q('quickIdv').value) || 0;
      const invoice = updateEstimatedInvoice() || idv;
      const isBus = busVehicleTypes.includes(vt);
      const isGoods = vt === 'gccv' || vt === 'gccv3w';
      const isEV = isElectricQuickVehicle(vt);

      // Vehicle first: the existing UI then applies its eligibility and field rules.
      setField('vehicleType', vt, true);
      setField('fuelType', isEV ? 'Electric' : q('quickFuelType').value, true);
      if (!selectSourceOption('policyType', policy)) {
        setField('policyType', 'package', true);
      }
      // Existing tariff requires values that are not shown in the quick flow.
      // Use safe renewal defaults; all remain visible and editable in Advanced mode.
      setField('policyDate', todayDDMMYYYY(), true);
      setField('dor', toDDMMYYYYFromISO(q('quickDor').value), true);
      // Commercial Battery Protect in Smart Quote retains the agent's selected
      // With / Without Co-Pay rating option when it flows into detailed tariff.
      if ($('bpCoPay') && q('quickBpCoPay')) setField('bpCoPay', q('quickBpCoPay').value || 'standard', true);
      setField('zone', q('quickZone').value, true);
      setField('state', q('quickState').value, true);
      // Optional Smart Quote identity fields flow into the editable detailed
      // form and therefore into the quotation/share output as well.
      setField('insuredName', q('quickInsuredName').value.trim(), false);
      setField('regNo', q('quickRegNo').value.trim().toUpperCase(), false);
      if (isBus) {
        setField('cc', capacity, true);
        setField('seating', capacity, true);
      } else if (isGoods) {
        setField('cc', capacity, true);
        setField('seating', 1, true);
      } else {
        setField('cc', capacity, true);
        setField('seating', seats, true);
      }
      setField('invoice', invoice, true);
      setField('idv', idv, true);
      setField('idvNonElec', 0, true);
      setField('idvElec', 0, true);
      setField('ncb', q('quickNcb').value, true);
      const quickDepRaw = q('quickDepCapDiscount') ? q('quickDepCapDiscount').value.trim() : '';
      const quickDepDiscount = quickDepRaw === '' ? 0 : Math.max(0, Math.min(95, Number(quickDepRaw) || 0));
      setField('ndDiscount', quickDepDiscount, false);
      setField('ndRenDiscount', 0, true);
      updateDepCapDiscountLimit();
      setField('antiTheft', 'No', true);
      setField('gst', 18, true);
      setField('llCount', 0, true);
      setField('llPaid', 0, true);

      // U/W cap auto-picks by rule. A user-entered Quick value is retained even
      // when it exceeds the displayed automatic maximum; the red warning records
      // that office approval is required.
      uwManuallyEdited = false;
      autoPickUWDiscount();
      const manualUwRaw = q('quickUwDiscount') ? q('quickUwDiscount').value.trim() : '';
      const manualUw = Number(manualUwRaw);
      const hasQuickManualUw = quickUwManuallyEdited && manualUwRaw !== '' && !isNaN(manualUw);
      if (hasQuickManualUw) {
        const enteredUw = Math.max(0, Math.min(95, manualUw));
        setField('uwDiscount', enteredUw, false);
        uwManuallyEdited = true;
        autoPickUWDiscount();
        updateQuickUwDiscount(false);
      } else {
        if (!$('uwDiscount').value) setField('uwDiscount', 0, false);
        if (q('quickUwDiscount')) q('quickUwDiscount').value = $('uwDiscount').value || 0;
        quickUwManuallyEdited = false;
        updateQuickUwDiscount(false);
      }

      const selected = new Set(Array.from(document.querySelectorAll('#quickAddons input[data-cover]:checked')).map((el) => el.dataset.cover));
      if ($('passPaSI') && q('quickPassPaSI')) setField('passPaSI', q('quickPassPaSI').value || '100000', true);
      const unavailable = [];
      quickCoverIds.forEach((id) => {
        const wants = selected.has(id);
        if (id === 'llPaid') {
          // One paid driver is added from Smart Quote; detailed form remains
          // editable for more drivers / NFPP count.
          setField('llPaid', wants ? 1 : 0, true);
          return;
        }
        const source = $(id);
        if (!source) return;
        if (wants && source.disabled) unavailable.push(source.parentElement ? source.parentElement.textContent.trim() : id);
        source.checked = wants && !source.disabled;
        dispatch(source, 'change');
      });
      updateAddOnVisibility();
      updateCpaTermVisibility();
      return unavailable;
    }
    function quickCalculate(manual) {
      if (!validateQuickQuote(true)) return;
      const unavailable = applyQuickQuoteToTariffForm();
      if (!validateInputs()) {
        setQuickStatus('Quick inputs applied, but a detailed field needs attention. Open “Edit all details” to correct it.', 'error');
        return;
      }
      runCalc();
      quickHasCalculated = true;
      const note = unavailable.length ? ('  Note: ' + unavailable.join(', ') + ' selected vehicle par available nahi hai, so it was skipped.') : '';
      setQuickStatus((manual ? 'Premium generated. ' : 'Premium refreshed. ') + 'Niche full form se koi bhi value edit karke Recalculate kar sakte ho.' + note, 'info');
    }
    function scheduleQuickCalculation() {
      if (!quickHasCalculated) return;
      window.clearTimeout(quickTimer);
      quickTimer = window.setTimeout(() => {
        if (validateQuickQuote(false)) quickCalculate(false);
      }, 450);
    }
    function openAdvanced() {
      const panel = q('advancedFields');
      if (panel) panel.classList.add('is-open');
      const button = q('openAdvancedBtn');
      if (button) button.textContent = '✓ Detailed form open';
    }
    function closeAdvanced() {
      const panel = q('advancedFields');
      if (panel) panel.classList.remove('is-open');
      const button = q('openAdvancedBtn');
      if (button) button.textContent = '⚙ Edit all details';
      quickBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function resetQuickQuote() {
      quickHasCalculated = false;
      window.clearTimeout(quickTimer);
      q('quickVehicleType').value = '';
      q('quickFuelType').value = '';
      quickLastConventionalFuel = '';
      q('quickCapacity').value = '';
      q('quickSeats').value = '5';
      q('quickDor').value = '';
      q('quickZone').value = 'C';
      q('quickState').value = 'Punjab';
      q('quickPolicy').value = 'package';
      updateQuickPolicyHelp('Registration date select karte hi eligible policy auto-select hogi; aap baad mein manually change kar sakte ho.');
      q('quickInsuredName').value = '';
      q('quickRegNo').value = '';
      q('quickLastIdv').value = '';
      q('quickPrevPolicyEnd').value = '';
      q('quickIdv').value = '';
      if (q('quickInvoice')) q('quickInvoice').value = '';
      if (q('quickInvoiceNote')) q('quickInvoiceNote').textContent = '';
      q('quickPrevNcb').value = '0';
      q('quickClaims').value = 'no';
      q('quickNcb').value = '0';
      q('quickUwDiscount').value = '';
      q('quickDepCapDiscount').value = '';
      q('quickUwNote').textContent = 'Vehicle details ke basis par maximum U/W discount auto-fill hoga.';
      q('quickDepCapNote').textContent = 'NIL Dep / Dep Cap cover select hone par hi apply hoga.';
      quickIdvManuallyEdited = false;
      quickNcbManuallyEdited = false;
      quickUwManuallyEdited = false;
      quickSeatsManuallyEdited = false;
      if (q('quickPassPaSI')) q('quickPassPaSI').value = '100000';
      if (q('quickBpCoPay')) q('quickBpCoPay').value = 'standard';
      q('quickAddons').querySelectorAll('input').forEach((el) => { el.checked = el.dataset.cover === 'odPa'; });
      clearQuickErrors();
      setQuickStatus('', 'info');
      updateQuickVehicleUI();
      autoTickEligibleQuickAddons();
    }

    // Keep state list identical to the source form, avoiding a second list to maintain.
    const sourceState = $('state');
    const quickState = q('quickState');
    if (sourceState && quickState) {
      quickState.innerHTML = sourceState.innerHTML;
      quickState.value = 'Punjab';
    }
    const pdLabel = q('quickPolicyDateLabel');
    if (pdLabel) pdLabel.textContent = todayDDMMYYYY();

    q('quickVehicleType').addEventListener('change', () => {
      quickSeatsManuallyEdited = false;
      updateQuickVehicleUI();
      autoSelectQuickPolicyFromRegistration();
      quickIdvManuallyEdited = false;
      quickUwManuallyEdited = false;
      refreshSuggestedIdvAndInvoice(false);
      updateSuggestedNcb(false);
      autoTickEligibleQuickAddons();
      scheduleQuickCalculation();
    });
    q('quickFuelType').addEventListener('change', () => {
      const selectedFuel = q('quickFuelType').value;
      if (selectedFuel && selectedFuel !== 'Electric') quickLastConventionalFuel = selectedFuel;
      const fuelHelp = q('quickFuelHelp');
      if (fuelHelp && !q('quickFuelType').disabled) fuelHelp.textContent = selectedFuel
        ? selectedFuel + ' selected — change Fuel if required.'
        : 'Select Petrol, Diesel, CNG / LPG, Hybrid or Electric to continue.';
      quickUwManuallyEdited = false;
      updateQuickUwDiscount(false);
      autoTickEligibleQuickAddons();
      scheduleQuickCalculation();
    });

    ['quickCapacity','quickSeats','quickDor','quickPrevPolicyEnd','quickLastIdv','quickBpCoPay'].forEach((id) => {
      const el = q(id);
      if (!el) return;
      const refresh = () => {
        if (id === 'quickSeats') quickSeatsManuallyEdited = true;
        if (id === 'quickDor') autoSelectQuickPolicyFromRegistration();
        quickIdvManuallyEdited = false;
        quickUwManuallyEdited = false;
        refreshSuggestedIdvAndInvoice(false);
        autoTickEligibleQuickAddons();
        scheduleQuickCalculation();
      };
      el.addEventListener('input', refresh);
      el.addEventListener('change', refresh);
      // Native date controls may finalise typed values on blur rather than
      // emit an input event consistently across browsers.
      if (id === 'quickDor') el.addEventListener('blur', refresh);
    });
    ['quickZone','quickState'].forEach((id) => {
      const el = q(id); if (el) el.addEventListener('change', scheduleQuickCalculation);
    });
    ['quickInsuredName','quickRegNo'].forEach((id) => {
      const el = q(id); if (el) el.addEventListener('input', scheduleQuickCalculation);
    });
    q('quickPolicy').addEventListener('change', () => {
      if (!quickPolicyAutoUpdating && q('quickPolicy').value !== 'bundle' && q('quickPrevNcb').value === 'newVehicle') q('quickPrevNcb').value = '0';
      if (!quickPolicyAutoUpdating) updateQuickPolicyHelp('Manual policy selection in use — change it again anytime if required.');
      updateQuickPolicyOptions();
      quickIdvManuallyEdited = false;
      quickNcbManuallyEdited = false;
      quickUwManuallyEdited = false;
      refreshSuggestedIdvAndInvoice(false);
      updateSuggestedNcb(false);
      autoTickEligibleQuickAddons();
      scheduleQuickCalculation();
    });
    ['quickPrevNcb','quickClaims'].forEach((id) => {
      q(id).addEventListener('change', () => {
        quickNcbManuallyEdited = false;
        quickUwManuallyEdited = false;
        if (id === 'quickPrevNcb') {
          quickIdvManuallyEdited = false;
          refreshSuggestedIdvAndInvoice(false);
        }
        updateSuggestedNcb(false);
        autoTickEligibleQuickAddons();
        scheduleQuickCalculation();
      });
    });
    q('quickIdv').addEventListener('input', () => {
      quickIdvManuallyEdited = true;
      refreshSuggestedIdvAndInvoice(false);
      scheduleQuickCalculation();
    });
    q('quickNcb').addEventListener('change', () => {
      quickNcbManuallyEdited = true;
      updateSuggestedNcb(false);
      autoTickEligibleQuickAddons();
      scheduleQuickCalculation();
    });
    q('quickUwDiscount').addEventListener('input', () => {
      quickUwManuallyEdited = q('quickUwDiscount').value.trim() !== '';
      updateQuickUwDiscount(false);
      scheduleQuickCalculation();
    });
    q('quickDepCapDiscount').addEventListener('input', () => {
      updateQuickDepCapDiscount();
      scheduleQuickCalculation();
    });
    q('quickAddons').addEventListener('change', () => {
      updateQuickDepCapDiscount();
      updateQuickPassPaUI();
      scheduleQuickCalculation();
    });
    if (q('quickPassPaSI')) q('quickPassPaSI').addEventListener('change', scheduleQuickCalculation);
    q('quickCalcBtn').addEventListener('click', () => quickCalculate(true));
    q('openAdvancedBtn').addEventListener('click', openAdvanced);
    q('closeAdvancedBtn').addEventListener('click', closeAdvanced);
    // The original reset binding runs first; this clears the quick-flow state afterwards.
    if ($('resetBtn')) $('resetBtn').addEventListener('click', resetQuickQuote);

    if (q('quickFuelType').value !== 'Electric') quickLastConventionalFuel = q('quickFuelType').value || '';
    updateQuickVehicleUI();
    autoSelectQuickPolicyFromRegistration();
    refreshSuggestedIdvAndInvoice(false);
    updateSuggestedNcb(false);
    updateQuickUwDiscount(false);
    updateQuickDepCapDiscount();
    autoTickEligibleQuickAddons();
  })();


  /* Mobile menu toggle */
  const mobileMenuBtn = $('mobileMenuBtn');
  const sidebar = document.querySelector('.sidebar');
  const sidebarOverlay = $('sidebarOverlay');
  
  if (mobileMenuBtn && sidebar && sidebarOverlay) {
    mobileMenuBtn.addEventListener('click', () => {
      sidebar.classList.toggle('active');
      sidebarOverlay.classList.toggle('active');
    });
    
    sidebarOverlay.addEventListener('click', () => {
      sidebar.classList.remove('active');
      sidebarOverlay.classList.remove('active');
    });
    
    // Close sidebar when nav item is clicked on mobile
    $$('.nav-item').forEach(item => {
      item.addEventListener('click', () => {
        if (window.innerWidth <= 1300) {
          sidebar.classList.remove('active');
          sidebarOverlay.classList.remove('active');
        }
      });
    });
  }

  console.log('%c✓ OICL Premium Calculator V31.0 — DD-MM-YYYY ACTIVE', 'color:#fff;background:#0a2540;padding:6px 12px;border-radius:6px;font-weight:700;');
  console.log('Date parse test:', formatDateDDMMYYYY('2026-07-01'), '== 01-07-2026 ?', formatDateDDMMYYYY('2026-07-01')==='01-07-2026');

})();
