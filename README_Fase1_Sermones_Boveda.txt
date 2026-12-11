EBI v23.0 — FASE 1: CIMIENTOS DE SERMONES Y BÓVEDA PASTORAL
===========================================================
Arquitectura: Servidor Node.js (Coolify, zero-deps) + GitHub Contents API + Respaldo local (.json)

INSTALACIÓN:
1. Descomprime este ZIP directamente en la raíz de Herramienta-Exegesis/ (sobre v22.2).
2. Reinicia el servicio en Coolify (o ejecuta `node server.js` en local).
3. Variables de entorno opcionales en Coolify (tienen valores por defecto seguros):
   - GITHUB_SERMONS_FOLDER=sermones   (por defecto: sermones)
   - GITHUB_NOTES_FOLDER=notas        (por defecto: notas)
   (Conserva tus variables actuales GITHUB_REPO, GITHUB_BRANCH, GITHUB_FOLDER y GITHUB_TOKEN).

CONTENIDO DEL PAQUETE (5 archivos):
1. server.js
   - Mantiene 100% intactos /api/auth/*, /api/biblias/catalogo, /api/estudios/* y /api/github/*.
   - Añade /api/sermones/* (índice _index.json, CRUD de sermones por año, plantillas y borradores).
   - Añade /api/notas/* (Bóveda Pastoral boveda_notas.json + _index.json + borrador).
   - Cola secuencial de escritura + reintento automático 409 SHA + caché RAM 60 s.
   - Borradores atómicos en DATA_DIR/.drafts/ antes de cada commit a GitHub.
   - Bloqueo en serveStatic de /sermones/* y /notas/*.

2. js/ebi-sermon-store.js
   - Expone window.EBISermonStore con detección automática de entorno (Coolify/GitHub Admin vs
     sesión no-Admin vs ejecución local file://).
   - Esquemas normalizados ebi-sermon-v1 y ebi-notes-vault-v1 + 10 tipos de bloques + 4 plantillas.
   - Puente buildBlockFromWorkbenchItem() para capturar hallazgos desde la Mesa de Trabajo.
   - Generadores de entregables listos para Fases 2 y 3: Bosquejo, Hoja congregacional (con huecos
     [[palabra]]), Diapositivas y Markdown.
   - Importación/exportación local en archivos .json (0 escrituras en localStorage).

3. index.html
   - Registra <script src="./js/ebi-sermon-store.js"></script> justo después de ebi-studies-store.js.
   - Sin cambios visuales todavía (la pestaña mesa-sermon entra en Fase 2).

4. auditoria_fase1_sermones_boveda.json
   - Reporte de verificación de sintaxis, paridad de rutas (100%) y seguridad.

5. README_Fase1_Sermones_Boveda.txt
   - Esta guía de instalación y prueba rápida.

PRUEBA RÁPIDA EN CONSOLA DEL NAVEGADOR (F12):
  await EBISermonStore.detectMode(true)
  // -> En Coolify (Admin): { mode: 'github-admin', canUseGithub: true, sermonsFolder: 'sermones', notesFolder: 'notas', ... }
  // -> En local (file://): { mode: 'local-file', canUseGithub: false, ... }

  const s = EBISermonStore.createSermonFromTemplate('tpl_expositivo_clasico', {
    title: 'Prueba Fase 1',
    passage: 'Colosenses 1:13-14'
  });
  EBISermonStore.estimateSermonTime(s);
