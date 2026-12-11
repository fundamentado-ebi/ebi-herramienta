EBI v23.4 — CORRECCIONES INTEGRALES: DOCK SERMÓN, ENLACE COMPENDIO Y LIMPIEZA UI
=================================================================================
Prerrequisito: tener instaladas las Fases 1–4 (v23.0 a v23.3).

INSTALACIÓN:
1. Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/ (sobrescribiendo los 7 archivos).
2. Sube/redespliega en Coolify y recarga el navegador con Ctrl+F5 (limpiar caché).

QUÉ CORRIGE ESTE PAQUETE (9 archivos totales, 7 de código + auditoría + guía):
1. js/sermon-studio.js (v23.4)
   - Reemplaza el botón deformado del dock por una ficha nativa .ebi-dock-tile (8 / Sermón, 54x46 px)
     con flechas ← (panel izquierdo) y → (panel derecho / pantalla dividida).
   - Corrige el bloqueo visual del módulo anterior (ej. Pizarra quedaba azul al elegir Sermón) y
     restaura limpiamente cualquier módulo al volver a hacer clic en él.
   - Añade puente bidireccional con 6. Compendio: botón «🎤 Llevar Compendio a Sermón →» en Compendio
     y «📚 Importar Compendio → Sermón» en la Bandeja de Insumos con lectura dinámica de campos y bosquejo.
   - Excluye los textareas de la barra intrusiva de ebi-rich-notes.js.

2. js/ebi-sermon-store.js (v23.4)
   - Revalida automáticamente el estado de sesión Administrador (TTL corto de 8s si aún no está en modo
     github-admin) para que al desbloquear Admin cambie de inmediato a «☁️ GitHub».

3. js/ebi-podium-mode.js y podium-mode.css
   - Protegen el campo de notas post-predicación contra la barra intrusiva de ebi-rich-notes.js.

4. js/ebi-notes-vault.js (v23.4) y notes-vault.css
   - Revalidan sesión Admin al abrir Bóveda/Series y protegen los campos de texto contra ebi-rich-notes.js.

5. sermon-studio.css
   - Oculta la barra intrusiva .ebi-rn-bar dentro de Sermón, ajusta el ancho de bandeja a 288px,
     optimiza la vista en pantalla dividida (.layout-split) y estiliza la barra puente en 6. Compendio.
