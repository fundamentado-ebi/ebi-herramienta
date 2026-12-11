// Catálogo personalizado offline (AT: TAHOT+ con Morf. Nativa, WLC+, BHS+ | NT: iNA27+ e iBY+ Griego-Español)
window.__EXEGESIS_CUSTOM_CATALOG__ = {
  "plainBibles": [],
  "taggedBibles": [
    {
      "id": "TAHOT_SM",
      "slug": "tahot_interlineal",
      "shortTitle": "TAHOT+ (Hebreo/Arameo + Morf. Nativa)",
      "name": "Translators Amalgamated Hebrew OT (TAHOT · Códice de Leningrado) con Strong y Morfología ETCBC/OSHB",
      "type": "tagged_he",
      "scope": "OT",
      "lang": "he",
      "dir": "rtl",
      "r2l": true,
      "hasStrong": true,
      "hasMorph": true,
      "hasHebrewRef": true,
      "isInterlinear": true,
      "format": "tokenized",
      "globalNs": "__EXEGESIS_INTERLINEAR__",
      "globalKey": "TAHOT_SM",
      "jsonPath": "./biblias/tahot_interlineal.json",
      "jsPath": "./biblias/js/tahot_interlineal.js",
      "morphSchemes": {
        "AT": "ETCBC / OpenScriptures (TAHOT Hebreo y Arameo)"
      }
    },
    {
      "id": "WLC_SM",
      "slug": "wlc_strong",
      "shortTitle": "WLC+ (Tanaj Hebreo + Strong)",
      "name": "Westminster Leningrad Codex (WLC) vocalizado con números Strong (AT)",
      "type": "tagged_he",
      "scope": "OT",
      "lang": "he",
      "dir": "rtl",
      "r2l": true,
      "hasStrong": true,
      "hasMorph": false,
      "hasHebrewRef": true,
      "isInterlinear": true,
      "format": "tokenized",
      "globalNs": "__EXEGESIS_INTERLINEAR__",
      "globalKey": "WLC_SM",
      "jsonPath": "./biblias/wlc_strong.json",
      "jsPath": "./biblias/js/wlc_strong.js"
    },
    {
      "id": "BHS_SM",
      "slug": "bhs_strong",
      "shortTitle": "BHS+ (Hebreo + Strong)",
      "name": "Biblia Hebraica Stuttgartensia (BHS) con números Strong (AT)",
      "type": "tagged_he",
      "scope": "OT",
      "lang": "he",
      "dir": "rtl",
      "r2l": true,
      "hasStrong": true,
      "hasMorph": false,
      "hasHebrewRef": false,
      "isInterlinear": true,
      "format": "tokenized",
      "globalNs": "__EXEGESIS_INTERLINEAR__",
      "globalKey": "BHS_SM",
      "jsonPath": "./biblias/bhs_strong.json",
      "jsPath": "./biblias/js/bhs_strong.js"
    },
    {
      "id": "INA27",
      "slug": "ina27_interlineal",
      "shortTitle": "iNA27+ (Interlineal NA27)",
      "name": "Interlineal Griego–Español Nestle-Aland 27 (NT) con Strong y Morfología RMAC",
      "type": "interlinear_gr_es",
      "scope": "NT",
      "lang": "el",
      "dir": "ltr",
      "r2l": false,
      "hasStrong": true,
      "hasMorph": true,
      "isInterlinear": true,
      "format": "tokenized",
      "globalNs": "__EXEGESIS_INTERLINEAR__",
      "globalKey": "INA27",
      "jsonPath": "./biblias/ina27_interlineal.json",
      "jsPath": "./biblias/js/ina27_interlineal.js",
      "morphSchemes": {
        "NT": "Robinson RMAC"
      }
    },
    {
      "id": "IBY",
      "slug": "iby_interlineal",
      "shortTitle": "iBY+ (Interlineal Bizantino)",
      "name": "Interlineal Griego–Español Texto Bizantino (NT) con Strong y Morfología RMAC",
      "type": "interlinear_gr_es",
      "scope": "NT",
      "lang": "el",
      "dir": "ltr",
      "r2l": false,
      "hasStrong": true,
      "hasMorph": true,
      "isInterlinear": true,
      "format": "tokenized",
      "globalNs": "__EXEGESIS_INTERLINEAR__",
      "globalKey": "IBY",
      "jsonPath": "./biblias/iby_interlineal.json",
      "jsPath": "./biblias/js/iby_interlineal.js",
      "morphSchemes": {
        "NT": "Robinson RMAC"
      }
    }
  ],
  "lexicons": [],
  "morphDicts": []
};
if (window.EBIBibleRegistry) { window.EBIBibleRegistry.mergeManifest(window.__EXEGESIS_CUSTOM_CATALOG__); }
