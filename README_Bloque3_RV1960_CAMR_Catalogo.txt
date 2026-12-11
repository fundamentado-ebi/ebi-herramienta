EBI v22.2 — BLOQUE 3: RV1960+ DEPURADA + CAMR_AF REPARADO + UNIFICACIÓN CATÁLOGO/SERVIDOR
=========================================================================================

INSTALACIÓN:
Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/ (sobre Bloque 1 v22.0 y Bloque 2 v22.1).
Conserva intactos TAHOT_SM, TBESH, WLC_SM, BHS_SM, TAGNT_SM, TBESG, TGNT_SM, INA27 e IBY.

CONTENIDO DEL PAQUETE (12 archivos):
1.  biblias/rv1960_strong_morf.json           — RV1960+ depurada (31,102 versículos · 395,032 tokens):
                                                eliminadas 29 fugas RTF ('bb), 2,429 versículos con marcas
                                                editoriales («...» *), 558 espacios tras ¿/¡ y 2 códigos
                                                morfológicos huérfanos (H/G). 0 palabras perdidas.
2.  biblias/js/rv1960_strong_morf.js          — Módulo JS offline (file://) RV1960+ con paridad exacta.
3.  biblias/diccionario_morfologia_camr_af.json — CAMR_AF v22.2 (3,144 entradas: 1,099 RMAC, 1,216 AF_HEB,
                                                829 GR_COMPACT). Añadidas 66 entradas faltantes (15 GR_COMPACT,
                                                4 AF_HEB, 47 duales ~) logrando 100% de resolución en RV1960+.
                                                Corregidos 49 pronombres ("neutro"->"nominativo"), 38 descripciones
                                                verbales, 35 "ImPerfecto", 21 "H locativo" duplicados, VAPP-SNM/SNN,
                                                VP-S3P y 918 etiquetas de esquema mal asignadas.
4.  biblias/js/diccionario_morfologia_camr_af.js — Módulo JS offline (file://) CAMR_AF con paridad exacta.
5.  biblias/catalogo.js                       — Preserva las banderas de Bloques 1 y 2 (hasExtendedStrong,
                                                hasSegmentation, hasKetivQere, hasVariants, isExtendedStrong)
                                                en upsert() y scanWindowGlobals().
6.  biblias/catalogo_custom.js                — Manifiesto offline consolidado con AT (TAHOT+, WLC+, BHS+, TBESH)
                                                y NT (TAGNT+, iNA27+, iBY+, TGNT+, TBESG).
7.  biblias/actualizar_catalogo.js            — Corregido bug crítico que clasificaba TBESH/TBESG en taggedBibles
                                                en lugar de lexicons; preserva todas las banderas extendidas.
8.  server.js                                 — Corregido el mismo bug en /api/biblias/catalogo para Coolify/Node
                                                manteniendo paridad 100% entre modo servidor y modo offline.
9.  js/ebi-concordance.js                     — Soporte nativo del operador de análisis dual (~) en decodeMorphCode()
                                                y formato mejorado para entradas duales de CAMR_AF.
10. js/ebi-linguistics-hybrid.js              — Auto-coloreado morfológico compatible con códigos duales (~) y
                                                respaldo ampliado para GR_COMPACT.
11. auditoria_bloque3_rv1960_catalogo.json    — Reporte de auditoría forense completa del Bloque 3 (0 errores).
12. README_Bloque3_RV1960_CAMR_Catalogo.txt   — Esta guía de instalación y resumen de cambios.
