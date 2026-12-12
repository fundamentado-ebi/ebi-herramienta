EBI v23.12 — AUDITORÍA DE EXACTITUD, ESTABILIDAD Y RENDIMIENTO
==============================================================
Paquete acumulativo sobre v23.8 / v23.9 / v23.10 / v23.11 (descomprime este único ZIP).

INSTALACIÓN:
1. Descomprime este ZIP en la raíz de Herramienta-Exegesis/ sobrescribiendo los archivos.
2. Sube los cambios a GitHub, redespliega en Coolify y recarga con Ctrl+F5.

CORRECCIONES DE EXACTITUD Y BUGS RESUELTOS (v23.12):
1. Caché de fallos + condición de carrera al arranque (js/ebi-original-matcher.js):
   - Antes: si el interlineal aún no había terminado de cargar al abrir la página, el fallo
     se guardaba de forma permanente en memoria y nunca volvía a intentar resolver ese versículo.
   - Ahora: solo se cachean lecturas válidas (ready=true) y el motor escucha `ebi:catalog-updated`
     para re-sincronizar Morfología y Markup automáticamente cuando llegan TAGNT+ / TAHOT+.
2. Líneas unificadas (⊕ Unir) en 2. Markup al recargar, cambiar pincel o borrar:
   - Al recargar la página antes de que cargue el interlineal, las líneas unificadas ya NO
     se separan ni pierden sus notas (clave de respaldo `memberLegacyKeys`).
   - Al cambiar el pincel (`tagId`) de una línea unificada, el grupo se actualiza en lugar
     de romperse.
   - Al eliminar una línea unificada (`✕`) o limpiar un lente, se limpia `state.mergeGroups`,
     se quitan todas sus marcas del lente y se resetea `mergingSourceId`.
   - Al cambiar de lente (`goToStep`), se cancela cualquier unión pendiente.
3. Exactitud exegética en Griego/Hebreo (js/ebi-original-matcher.js):
   - En hebreo (TAHOT+), prioriza el lema de contenido real sobre prefijos (H9001–H9009, H853).
   - Al comparar frases multi-palabra, ignora artículos compartidos (ej. G3588 «la tierra»
     vs «la cruz») para evitar falsas coincidencias verdes.
   - Rechaza fallbacks puramente posicionales si el interlineal no encontró coincidencia real.
4. Estudios guardados / GitHub / PC .json (ebi-studies-store.js, morphology-studio.js, markup-studio.js):
   - Al abrir un estudio guardado, resetea `mergeGroups` si no venían en el archivo (evita
     arrastrar uniones del estudio anterior) y precarga el interlineal original automáticamente.
5. Fuga de listener `keydown` en el modal de advertencia al unir líneas: corregida.
6. Clic en insignias Strong (ej. G3956): abre directamente el panel lateral 🔎 Léxico sin
   sacarte de la Mesa de Trabajo.

OPTIMIZACIONES DE RENDIMIENTO (RAPIDEZ):
7. Caché O(1) por palabra (`wordCache`) y por lema Strong (`strongMetaCache`) en memoria.
8. 1. Morfología: `collectGroupedTokens()` se ejecuta 1 sola vez por render (antes 3 veces).
9. 2. Markup: `Engine.scanPassageOffline()` se cachea por texto del pasaje (0 escaneos en cada clic).
10. Permisos por rol (`ebi-access-control.js`): atajo ultrarrápido para Administrador (0 regex
    en cada clic) y escaneo acotado solo al módulo que mutó para usuarios estándar.
11. Notas por versículo (`ebi-verse-notes.js`): actualiza únicamente el módulo que cambió.
