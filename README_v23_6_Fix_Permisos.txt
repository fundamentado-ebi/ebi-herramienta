EBI v23.6 — PARCHE DE PERMISOS PARA BOTONES AUTOMÁTICOS Y PANEL TUTOR
=====================================================================
Prerrequisito: tener instalado EBI v23.5.

INSTALACIÓN:
1. Descomprime este ZIP en la raíz de Herramienta-Exegesis/
   (sobrescribe únicamente js/ebi-access-control.js).
2. Sube/redespliega en Coolify y recarga el navegador con Ctrl+F5.

QUÉ CORRIGE:
1. Ocultamiento real de «Auto-colorear Todo», «Autocompletar», «Auto-marcar»,
   «Auto-frasear», «Auto-arquear», «Auto-diagramar» y «Auto-generar»
   (se corrigió un límite de palabra \b al final de la expresión regular que impedía
   reconocer verbos terminados en -ar/-ear).
2. Ocultamiento de los botones dinámicos «🧩 Completar Verbos», «Completar Sustantivos»,
   «Completar Preposiciones», «Completar Lente», «Completar Frases», «Completar Arcos»,
   «Revisor Morfológico Offline», etc.
3. Cierre automático del panel Tutor (#ebiRefPanel) cuando Tutor está restringido
   al Administrador + bloqueo de EBISideRailPro.toggleTab('tutor') y del atajo Alt+T.
4. Inspección de botones portaleados dentro de #ebiRefPanel (Inspector / Tutor)
   para que las reglas de cada taller se apliquen también en el panel lateral derecho.
