EBI v23.11 — PRIORIDAD A IDIOMAS ORIGINALES (GRIEGO / HEBREO)
=============================================================
Paquete acumulativo sobre v23.8 / v23.9 / v23.10 (basta descomprimir este único ZIP).

INSTALACIÓN:
1. Descomprime este ZIP en la raíz de Herramienta-Exegesis/ sobrescribiendo:
   - index.html
   - verse-notes.css
   - js/ebi-original-matcher.js      (NUEVO: motor de verificación en idioma original)
   - js/morphology-studio.js
   - curso-markup/data/markup-studio.js
   - js/ebi-verse-notes.js
   - js/ebi-side-rail-pro.js
   - js/ebi-studies-store.js
   - js/sermon-studio.js
   - js/ebi-access-control.js
2. Sube los cambios a GitHub, redespliega en Coolify y recarga con Ctrl+F5.

QUÉ INCLUYE v23.11:
1. Motor compartido de prioridad a idiomas originales (js/ebi-original-matcher.js):
   - Consulta TAGNT+ / TAHOT+ (y fallbacks locales) vía EBIConcordance en memoria
     (0 escrituras en localStorage) para verificar el código Strong y lema griego/hebreo
     de cada palabra del pasaje.
2. 1. Morfología — Registro Vivo de las 9 Categorías Gramaticales agrupado por original:
   - Selector en cabecera:
     * 🏛️ Por Original (predeterminado): agrupa palabras que comparten el mismo lema
       Strong (ej. «toda / todas / todo» 7× G3956 πᾶς v.15, 16, 17, 18, 19, 20) y
       mantiene ESTRICTAMENTE SEPARADAS las palabras con distinto Strong aunque en
       español se escriban igual o parecido.
     * 🔤 Palabra + Strong: agrupa solo misma palabra en español + mismo Strong.
     * 📋 Orden: vista secuencial versículo a versículo.
   - Clic en cualquier código Strong (ej. G3956) para abrirlo directamente en Léxico.
3. 2. Markup — Registro Vivo de Hallazgos con unificación verificada (⊕ Unir / ✂):
   - Protección automática contra falsos homónimos: dos palabras iguales en español con
     distinto Strong en griego/hebreo ya NO se agrupan automáticamente.
   - Cada fila muestra su insignia original clicable (ej. G3956 πᾶς).
   - Botón «⊕ Unir» → «⊕ Unir aquí» para fusionar líneas similares (ej. «toda» v.15, 19
     + «todas» v.16, 17, 20 + «todo» v.16 → «toda / todas / todo (7×) · ✓ G3956 πᾶς»).
   - Si en el idioma original NO son la misma palabra, aparece un modal de advertencia
     comparando ambos códigos Strong y lemas griegos/hebreos para mantenerlas separadas
     (o unirlas conscientemente como familia léxica con distintivo ámbar ⚠️).
   - Botón «✂» para volver a separar cualquier línea unificada en cualquier momento.
