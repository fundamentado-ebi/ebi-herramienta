EBI v23.1 — FASE 2: CONSTRUCTOR DE SERMÓN POR BLOQUES Y PUENTE EXEGÉTICO
========================================================================
Entorno principal: Coolify (Node.js) + GitHub (sermones/ y notas/) · Respaldo local (.json)

PRERREQUISITO:
Tener instalada la Fase 1 (v23.0: server.js y js/ebi-sermon-store.js).

INSTALACIÓN:
1. Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/ (sobre v23.0).
2. Sube los cambios a tu repositorio o redespliega en Coolify (recarga con Ctrl+F5 en el navegador).

CONTENIDO DEL PAQUETE (5 archivos):
1. js/sermon-studio.js
   - Nuevo módulo `window.SermonStudio` para la pestaña `8. Sermón y Púlpito` (`mesa-sermon`).
   - Bandeja de Insumos de la Mesa de Trabajo: lee el pasaje activo, Morfología, Markup (7 Lentes),
     Fraseo DIALS (Saborear), Arcing, Diagramming, Compendio y Bóveda Pastoral.
   - Constructor por bloques arrastrables (Drag & Drop con ⋮⋮ + flechas ↑/↓ para móvil/tablet),
     10 tipos de bloque, 10 colores semánticos, botón [[Hueco]] y envío directo a Bóveda Pastoral.
   - Estimador de tiempo de predicación en vivo (excluye Prompts de púlpito).
   - Vistas integradas: Bloques, Bosquejo, Hoja Iglesia (con espacios [[...]]), Diapositivas y Markdown.
   - Modales de Plantillas Homiléticas, Biblioteca de Sermones en GitHub/PC y Borradores Coolify (.drafts/).
   - Integración automática con el dock central de EBIBiblearcDesk y con «Enviar a…».
   - 0 escrituras en localStorage.

2. sermon-studio.css
   - Estilos encapsulados (.esm-*) compatibles con Modo Claro, Modo Oscuro (body.dark-mode),
     escritorio multipanel e impresión/PDF.

3. index.html
   - Vincula `./sermon-studio.css` y `./js/sermon-studio.js` (conservando `./js/ebi-sermon-store.js`).
   - Agrega `8. Sermón y Púlpito` en Accesos Rápidos, Menú Lateral, Cabecera, Pestañas de la Mesa,
     selector «Enviar a…» y contenedor `#mesa-sermon`.

4. auditoria_fase2_constructor_sermon.json
   - Reporte de verificación técnica (0 errores JS/CSS/HTML, 0 fugas).

5. README_Fase2_Constructor_Sermon.txt
   - Esta guía de instalación y uso.
