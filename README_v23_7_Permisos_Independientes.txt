EBI v23.7 — PERMISOS 100 % INDEPENDIENTES POR MÓDULO Y FUNCIÓN
==============================================================
Prerrequisito: tener instalado EBI v23.5 (o v23.6).

INSTALACIÓN:
1. Descomprime este ZIP en la raíz de Herramienta-Exegesis/ sobrescribiendo:
   - server.js
   - js/ebi-access-control.js
   - access-control.css
2. Sube y redespliega en Coolify (reiniciando server.js para activar el esquema ebi-features-v2).
3. Recarga el navegador con Ctrl+F5.

QUÉ INCLUYE (9 MÓDULOS + 26 FUNCIONES INDEPENDIENTES):
1. Separación total de niveles de ayuda en cada taller:
   - 1. Morfología:
       * Revisor Morfológico Offline (cómo voy / aciertos y faltantes)
       * Completar categoría activa (Completar Verbos, Sustantivos, Adverbios, etc.)
       * Auto-colorear Todo (resolución masiva)
       * Pistas y Evaluación IA
   - 2. Estudio Markup (7 Lentes):
       * Revisor / Diagnóstico Offline
       * Completar lente / categoría activa
       * Pre-marcar Lente / Auto-marcar 7 Lentes
       * Completar Mandato / Mandatos+
       * Pistas y Evaluación IA
   - 3. Fraseo DIALS, 4. Arcing y 5. Diagramming:
       * Revisor Offline | Completar parcial | Auto-resolver masivo | IA (4 controles cada uno)
   - 6. Compendio:
       * Auto-generar Síntesis | Enviar a IA | Puente «Llevar a Sermón»
   - Panel Lateral y Configuración:
       * Pestaña Tutor (si está en «Todos», filtra internamente las secciones Offline e IA según los permisos del taller)
       * Pestaña IA y APIs en Configuración

2. Interfaz agrupada por taller en «Configuración -> Acceso y Contraseña»:
   - Cada taller muestra su propia caja con botones rápidos «Todos» / «Solo Admin» y etiquetas de nivel
     (Revisor, Parcial, Masivo, Pre-marcar, Mandatos+, IA).
   - 4 perfiles rápidos: «🎓 Estudio Puro», «🧭 Autoevaluación (Solo Offline)», «⚖️ Predeterminado» y «🔓 Todo Visible».
   - Compatible con tu .features.json previo (migración automática v1 -> v2) y 0 escrituras en localStorage.
