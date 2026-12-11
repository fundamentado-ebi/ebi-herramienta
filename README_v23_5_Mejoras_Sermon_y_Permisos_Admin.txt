EBI v23.5 — MEJORAS DE SERMÓN + CONTROL DE PERMISOS POR ROL (ADMIN vs TODOS)
============================================================================
Paquete integral y autocontenido (incluye todas las correcciones del Dock y
Compendio de v23.4 + las 3 mejoras de Sermón + el Control de Visibilidad por Rol).

INSTALACIÓN:
1. Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/
   sobrescribiendo los archivos existentes.
2. Sube/redespliega en Coolify (reiniciando server.js para activar /api/config/features).
3. Recarga el navegador con Ctrl+F5.

NOVEDADES INCLUIDAS (13 archivos):
1. Control de Permisos y Visibilidad por Rol (server.js + js/ebi-access-control.js + access-control.css)
   - Por defecto para usuarios estándar (no Admin) quedan ocultos y bloqueados:
       * 7. Asistente Exegético IA
       * Pizarra Libre (PDF)
       * 8. Sermón y Púlpito
       * Pestaña Tutor (barra derecha), funciones IA en talleres y pestaña IA de Configuración.
   - Panel de Administración en «Configuración -> Acceso y Contraseña»:
       * Permite elegir individualmente (Todos | Solo Admin) cada uno de los 9 Módulos
         y cada una de las 15 Funciones de Autocompletar / Auto-colorear / Revisión Offline / IA / Tutor.
       * 3 Perfiles rápidos: «🎓 Estudio Puro (Estudiantes)», «⚖️ Predeterminado», «🔓 Todo Visible».
       * Botón «👁️ Probar vista Usuario» para verificar cómo ve la app un usuario estándar sin cerrar sesión.
       * Persistencia atómica en el servidor Coolify (DATA_DIR/.features.json) + Exportar/Importar .json.
       * 0 escrituras en localStorage.

2. Las 3 Mejoras en 8. Sermón y Púlpito (js/sermon-studio.js v23.5)
   - «📖 + Versículo» (barra superior y en cada bloque «📖 + Vers.»): busca cualquier cita
     (ej. Col 2:14, Ro 8:28-30, Sal 23:1-3) en tus 9 Biblias locales (LBLA, NBLA, RVR1960, etc.)
     y la inserta directo en el bloque o como bloque Texto base.
   - «💾 Guardar sermón actual como plantilla» (en el modal «➕ Nuevo»): guarda tu propia
     estructura de bloques en GitHub (sermones/_plantillas.json) y permite eliminar plantillas propias.
   - «✨ Auditar IA»: envía tu pasaje, Núcleo Homilético y bloques a 7. Asistente Exegético IA
     con prompt neutral de fidelidad textual (se oculta automáticamente si IA está restringida).

3. Todas las correcciones de v23.4 incluidas:
   - Ficha nativa .ebi-dock-tile (8 / Sermón) con flechas ← y → para pantalla dividida.
   - Restauración limpia al cambiar entre Pizarra/talleres y Sermón.
   - Exclusión de la barra intrusiva de ebi-rich-notes.js en Sermón, Púlpito y Bóveda.
   - Puente bidireccional 6. Compendio <-> 8. Sermón y revalidación automática de sesión Admin.
