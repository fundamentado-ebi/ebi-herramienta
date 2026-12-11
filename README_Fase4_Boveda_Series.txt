EBI v23.3 — FASE 4: BÓVEDA PASTORAL Y GESTOR DE SERIES / CALENDARIO
===================================================================
Prerrequisito: tener instaladas Fases 1 (v23.0), 2 (v23.1) y 3 (v23.2).

INSTALACIÓN:
1. Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/.
2. Sube/redespliega en Coolify y recarga el navegador con Ctrl+F5.

CONTENIDO DEL PAQUETE (6 archivos):
1. js/ebi-notes-vault.js (window.EBINotesVault)
   - Bóveda Pastoral (notas/boveda_notas.json + notas/_index.json):
     * Buscador instantáneo por texto, categoría, #etiqueta, código Strong (H/G) y pasaje.
     * Nube de etiquetas y Strongs frecuentes con filtro en 1 clic.
     * Crear, editar, fijar (pin) y eliminar notas atómicas (sincronizado con GitHub o local .json).
     * Botón «➕ Al sermón» para insertar cualquier nota como bloque en el sermón activo.
     * Importación/Exportación de respaldo .json (combinar o reemplazar).
   - Gestor de Series y Calendario (sermones/_index.json):
     * Panel de estadísticas (total, series activas, predicados, listos, en preparación).
     * Agrupación por Serie (con «➕ Nuevo en esta serie») y vista Calendario por mes/año.
     * Apertura directa de cualquier sermón en Editor o en Modo Púlpito.
   - 0 escrituras en localStorage.

2. notes-vault.css
   - Estilos encapsulados (.env-*) compatibles con Modo Claro y body.dark-mode.

3. js/sermon-studio.js (v23.3)
   - Añade botones «🏛️ Bóveda» y «📅 Series» en la barra superior de 8. Sermón y Púlpito.
   - Expone insertVaultNote(), openSermonByPath() y newSermonInSeries().

4. index.html
   - Vincula `./notes-vault.css` y `./js/ebi-notes-vault.js`.

5. auditoria_fase4_boveda_series.json
   - Reporte de verificación técnica (0 errores JS/CSS/HTML, 0 fugas).

6. README_Fase4_Boveda_Series.txt
   - Esta guía de instalación y uso.
