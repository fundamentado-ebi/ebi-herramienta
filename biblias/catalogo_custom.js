// Catálogo personalizado offline (incluye iNA27+ e iBY+ Interlineales Griego-Español)
window.__EXEGESIS_CUSTOM_CATALOG__ = {
  "plainBibles": [],
  "taggedBibles": [
    {
      "id": "INA27",
      "slug": "ina27_interlineal",
      "shortTitle": "iNA27+ (Interlineal NA27)",
      "name": "Interlineal Griego–Español Nestle-Aland 27 (NT) con Strong y Morfología RMAC",
      "type": "interlinear_gr_es",
      "scope": "NT",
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
