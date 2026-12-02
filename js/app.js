/* Proyecto Alemania: el colchón de hoy y el plan para un año allá.
   Los datos viven en /data/*.json; este archivo solo los muestra y calcula.
   Cada sección es una «ventana»: en el celular se ve una a la vez con la barra de abajo,
   en tablet o computador con la barra lateral. */

(() => {
  "use strict";

  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
    "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIA = 864e5;
  const MES_DIAS = 30.44;
  const CLAVE = "proyecto-alemania-v1";

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, attrs = {}, html) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === "class") n.className = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    if (html != null) n.innerHTML = html;
    return n;
  };

  /* Bloques que se abren al tocarlos. En el celular cada vista muestra primero lo corto
     y deja el resto en pliegues: un <details> con título, una línea de qué hay dentro
     y «Abrir»/«Cerrar» a la derecha. Sin animación: al abrirse, el bloque queda marcado
     con la línea amarilla a la izquierda. */
  const PLIEGUE_ACCION = '<span class="pliegue-accion" aria-hidden="true"><span class="pl-abrir">Abrir</span><span class="pl-cerrar">Cerrar</span></span>';
  function pliegue({ titulo, resumen = "", clase = "", id = null, nivel = "h4", abierto = false }) {
    const det = el("details", { class: ("pliegue " + clase).trim(), id, open: abierto });
    det.append(el("summary", {}, `<${nivel} class="pliegue-titulo">${titulo}</${nivel}>${resumen ? `<span class="pliegue-resumen">${resumen}</span>` : ""}${PLIEGUE_ACCION}`));
    const cuerpo = el("div", { class: "pliegue-cuerpo" });
    det.append(cuerpo);
    return { det, cuerpo };
  }
  /* Abre los pliegues que contienen a un elemento (para enlaces #id que apuntan adentro). */
  function abrirHasta(nodo) {
    for (let x = nodo; x; x = x.parentElement) if (x.tagName === "DETAILS") x.open = true;
  }

  const pesos = (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("es-CL");
  const euros = (n) => "€" + Math.round(n).toLocaleString("es-CL");
  const millones = (n) => "$" + (n / 1e6).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " millones";
  const soloDigitos = (s) => Number(String(s).replace(/[^\d]/g, "")) || 0;
  const mesAnio = (d) => `${MESES[d.getMonth()]} ${d.getFullYear()}`;
  const escapar = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  function sumarMeses(fecha, meses) {
    const enteros = Math.trunc(meses);
    const d = new Date(fecha.getFullYear(), fecha.getMonth() + enteros, fecha.getDate());
    const resto = meses - enteros;
    if (resto) d.setTime(d.getTime() + resto * MES_DIAS * DIA);
    return d;
  }
  const mesesEntre = (a, b) => (b - a) / (MES_DIAS * DIA);

  /* ---------- Estado ---------- */
  const DEFAULTS = {
    perfil: null,
    viaje: null,
    colchon: "recomendado",
    ahorro: [0, 0],
    economia: {},
    reparto: "mitad",
    respuestas: {},
    contacto: { 0: [], 1: [] },
    tc: null,
    pasaje: null,
    pasajeIda: null,
    soloIda: false,
    seguro: null,
    pasaporte: true,
    ciudad: "berlin",
    ingresoEscenario: "dos-completas",
    estacion: "decidir",
    pestana: "aleman",
    duda: null,
    tema: null,
    marcas: {},
    movs: {},
    colchonMeses: 3,
    colchonPrimero: true,
    colchonViaja: true,
    colchonOpcional: false,
    colchonSueldos: null,
    escenario: "full",
    combina: null
  };
  const LOCALES = new Set(["pestana", "estacion", "duda", "tema", "escenario", "lucasIngreso", "probarVivienda", "trabajo", "filtrosTrabajo", "vivirTope", "comunaSel", "anoMomento", "anoModo", "plataVista", "buscarPestana", "deFiltros", "deTrabajo", "vivTope"]);
  const copia = (o) => JSON.parse(JSON.stringify(o));

  function leerEstado() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; }
  }
  function guardarLocal() {
    try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch { /* sin almacenamiento: seguimos en memoria */ }
  }
  function guardar() {
    guardarLocal();
    if (window.Sincro) window.Sincro.cambio();
  }

  let plan, ciudades, dudas, prep, refugio, colchonData, trabajosData, barriosData, buscarData, anoData, novedadesData;
  const hoy = new Date();
  const estado = Object.assign(copia(DEFAULTS), leerEstado());

  /* Perfil del grupo: quiénes viajan. Sin perfil, la página abre la bienvenida para pedirlo;
     los datos que ya estaban anotados en el dispositivo se conservan. */

  const N = () => (estado.perfil && estado.perfil.nombres ? estado.perfil.nombres.length : 2);
  const activa = (i) => i < N();
  const sumaActivas = (arr) => arr.reduce((s, x, i) => s + (activa(i) ? (Number(x) || 0) : 0), 0);
  /* Elige el texto según viajen dos o uno. */
  const ld = (dos, uno) => (N() === 1 ? uno : dos);

  /* Vivienda en Santiago: quien arrienda arma primero el colchón; quien vive con su familia
     ahorra directo para el viaje y el colchón queda como opción («colchonOpcional»). */
  const enFamilia = () => Boolean(estado.perfil && estado.perfil.vivienda === "familia");
  const conColchon = () => !enFamilia() || estado.colchonOpcional === true;
  /* Elige el texto según la vivienda: «familia» solo si vive con su familia. */
  const lv = (arriendo, familia) => (enFamilia() ? familia : arriendo);

  /* Igual que porGrupo, pero por vivienda: «textoFamilia» reemplaza a «texto» si vive con su familia
     («textoFamiliaUno» pasa a «textoUno», que después resuelve porGrupo); lo marcado con «soloArriendo»
     desaparece para quien vive con su familia y lo marcado con «soloFamilia», para quien arrienda. */
  function porVivienda(o) {
    const fam = enFamilia();
    if (Array.isArray(o)) {
      for (let i = o.length - 1; i >= 0; i--) {
        const x = o[i];
        if (x && ((fam && x.soloArriendo === true) || (!fam && x.soloFamilia === true))) o.splice(i, 1);
        else porVivienda(o[i]);
      }
    } else if (o && typeof o === "object") {
      delete o.soloArriendo; delete o.soloFamilia;
      for (const k of Object.keys(o)) {
        const m = k.match(/^(.+)Familia(Uno)?$/);
        if (!m) continue;
        if (fam) o[m[1] + (m[2] || "")] = o[k];
        delete o[k];
      }
      for (const k of Object.keys(o)) porVivienda(o[k]);
    }
    return o;
  }

  /* Los JSON se escriben para dos y, donde cambia, traen la versión para una persona:
     el campo «textoUno» reemplaza a «texto» cuando viaja una sola; lo marcado con «soloDos»
     desaparece para una persona y lo marcado con «soloUno», para dos.
     Se aplica una vez al cargar, porque cambiar el grupo recarga la página. */
  function porGrupo(o) {
    const uno = N() === 1;
    if (Array.isArray(o)) {
      for (let i = o.length - 1; i >= 0; i--) {
        const x = o[i];
        if (x && ((uno && x.soloDos === true) || (!uno && x.soloUno === true))) o.splice(i, 1);
        else porGrupo(o[i]);
      }
    } else if (o && typeof o === "object") {
      for (const k of Object.keys(o)) {
        if (k.length > 3 && k.endsWith("Uno")) { if (uno) o[k.slice(0, -3)] = o[k]; delete o[k]; }
      }
      for (const k of Object.keys(o)) porGrupo(o[k]);
    }
    return o;
  }

  /* Rellena lo que falte (por ejemplo, después de traer datos del otro dispositivo). */
  function normalizar() {
    const c = plan.costos;
    if (estado.perfil) {
      const nombres = (estado.perfil.nombres || []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 2);
      estado.perfil.nombres = nombres.length ? nombres : ["Persona 1"];
      if (!["pareja", "amigos", "solo"].includes(estado.perfil.tipo)) estado.perfil.tipo = estado.perfil.nombres.length === 1 ? "solo" : "amigos";
      if (estado.perfil.nombres.length === 1) estado.perfil.tipo = "solo";
      if (!Array.isArray(estado.perfil.edades)) estado.perfil.edades = [];
      // Perfiles de antes de la pregunta por la vivienda: siguen como estaban (arriendo y colchón primero).
      if (!["arriendo", "familia"].includes(estado.perfil.vivienda)) estado.perfil.vivienda = "arriendo";
      if (!estado.perfil.requisitos || typeof estado.perfil.requisitos !== "object" || Array.isArray(estado.perfil.requisitos)) estado.perfil.requisitos = {};
      for (const [k, v] of Object.entries(estado.perfil.requisitos)) if (!["si", "no"].includes(v)) delete estado.perfil.requisitos[k];
      plan.personas = estado.perfil.nombres.slice();
    } else {
      plan.personas = ["Persona 1", "Persona 2"];
    }
    if (!Array.isArray(estado.ahorro) || estado.ahorro.length !== 2) estado.ahorro = [0, 0];
    estado.ahorro = estado.ahorro.map((x) => Number(x) || 0);
    for (const k of ["economia", "respuestas", "marcas", "movs"]) if (!estado[k] || typeof estado[k] !== "object") estado[k] = {};
    normalizarEconomia();
    if (!estado.contacto || typeof estado.contacto !== "object") estado.contacto = { 0: [], 1: [] };
    estado.colchonSueldos = Object.assign({}, colchonData.sueldos, estado.colchonSueldos || {});
    // Los montos viejos (sueldo mínimo de enero, sin gratificación) pasan a los nuevos
    if (estado.colchonSueldos.full === 440000) estado.colchonSueldos.full = colchonData.sueldos.full;
    if (estado.colchonSueldos.part === 320000) estado.colchonSueldos.part = colchonData.sueldos.part;
    if (!colchonData.mesesOpciones.includes(estado.colchonMeses)) estado.colchonMeses = 3;
    if (typeof estado.colchonPrimero !== "boolean") estado.colchonPrimero = true;
    if (typeof estado.colchonViaja !== "boolean") estado.colchonViaja = true;
    if (typeof estado.colchonOpcional !== "boolean") estado.colchonOpcional = false;
    if (!estado.combina || typeof estado.combina !== "object") estado.combina = { 0: "hoy", 1: "hoy", m0: false, m1: false };
    estado.tc = estado.tc || plan.tipoCambio.eur;
    // Datos que algunas vistas necesitan siempre, aunque la planilla todavía no los tenga.
    estado.arriendo = Object.assign({ precio: 650, tipo: "kalt", m2: 35, calef: "normal" }, estado.arriendo || {});
    if (!estado.vivirTope) estado.vivirTope = 350000;
    if (!Array.isArray(estado.deFiltros)) estado.deFiltros = [];
    if (!estado.vivTope) estado.vivTope = 900;
    estado.pasaje = estado.pasaje || c.pasaje.inicial;
    estado.pasajeIda = estado.pasajeIda || c.pasajeIda.inicial;
    estado.seguro = estado.seguro || c.seguro.inicial;
    if (!plan.colchones.some((x) => x.id === estado.colchon)) estado.colchon = "recomendado";
    if (!estado.viaje || estado.viaje.m == null) {
      const d = sumarMeses(new Date(hoy.getFullYear(), hoy.getMonth(), 1), 12);
      estado.viaje = { m: d.getMonth(), y: d.getFullYear() };
    }
    // El mes viene puesto por defecto; cuenta como elegido solo si lo eligieron (o ya marcaron esa tarea).
    if (typeof estado.viajeElegido !== "boolean") estado.viajeElegido = Boolean(estado.marcas["decidir.fecha.j"]);
  }

  const fechaViaje = () => new Date(estado.viaje.y, estado.viaje.m, 1);

  /* ---------- Economía de hoy ----------
     Cada persona anota lo que hace en la semana (uno o más trabajos, estudios, otras cosas) y
     lo que gana en cada trabajo. La casa tiene sus gastos, uno por uno. Como el sueldo y los
     gastos cambian de un mes a otro (bonos, el invierno en la cuenta de gas), se puede anotar
     lo que de verdad pasó cada mes: con eso se usa el promedio, o el mes más difícil. */
  const GASTOS_BASE = [
    ["arriendo", "arriendo", "Arriendo y gasto común"],
    ["luz", "servicio", "Luz"], ["agua", "servicio", "Agua"], ["gas", "servicio", "Gas"], ["internet", "servicio", "Internet y celular"],
    ["comida", "otro", "Supermercado y comida"], ["transporte", "otro", "Transporte"],
    ["deudas", "otro", "Deudas o créditos"], ["otrosCasa", "otro", "Otros de la casa"]
  ];
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esObjeto = (v) => v && typeof v === "object" && !Array.isArray(v);

  function normalizarEconomia() {
    const e = estado.economia;
    // De antes: un sueldo por persona y gastos de la casa en campos fijos.
    if (!esObjeto(estado.actividades)) {
      estado.actividades = {};
      [0, 1].forEach((i) => {
        const sueldo = Number(e["sueldo" + i]) || 0;
        if (sueldo) estado.actividades["antes" + i] = { p: i, tipo: "trabajo", nombre: "Trabajo", horas: 0, monto: sueldo, orden: i };
      });
    }
    if (!esObjeto(estado.gastosCasa)) {
      estado.gastosCasa = {};
      const cuentasAntes = Number(e.cuentas) || 0;
      GASTOS_BASE.forEach(([id, tipo, nombre], orden) => {
        if (cuentasAntes && ["luz", "agua", "gas", "internet"].includes(id)) return;
        estado.gastosCasa[id] = { tipo, nombre, monto: Number(e[id]) || 0, orden };
      });
      if (cuentasAntes) estado.gastosCasa.cuentas = { tipo: "servicio", nombre: "Luz, agua, gas e internet", monto: cuentasAntes, orden: 1 };
    }
    if (!esObjeto(estado.mesesEco)) estado.mesesEco = {};
    // Lo borrado en otro dispositivo llega como null
    for (const k of ["actividades", "gastosCasa", "mesesEco"]) {
      for (const [id, v] of Object.entries(estado[k])) if (!esObjeto(v)) delete estado[k][id];
    }
    if (!["mitad", "proporcional", "ahorro"].includes(estado.reparto)) estado.reparto = "mitad";
  }

  const listaActividades = (i) => Object.entries(estado.actividades || {})
    .filter(([, a]) => a.p === i).map(([id, a]) => Object.assign({ id }, a))
    .sort((x, y) => (x.orden || 0) - (y.orden || 0));
  const listaGastos = () => Object.entries(estado.gastosCasa || {})
    .map(([id, g]) => Object.assign({ id }, g)).sort((x, y) => (x.orden || 0) - (y.orden || 0));
  const claveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const nombreClaveMes = (k, corto) => { const [y, m] = k.split("-").map(Number); return corto ? MESES[m - 1].slice(0, 3) : `${MESES[m - 1]} ${y}`; };
  const promedio = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const anotado = (v) => v !== undefined && v !== null && v !== "";
  // Los últimos seis meses que tienen algo anotado
  const mesesAnotados = () => Object.entries(estado.mesesEco || {})
    .filter(([, m]) => Object.values(m.ing || {}).some(anotado) || Object.values(m.gas || {}).some(anotado))
    .sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 6);

  function economia() {
    const e = estado.economia || {};
    const n = (v) => Number(v) || 0;
    const per = [0, 1];
    const acts = per.map((i) => (activa(i) ? listaActividades(i) : []));
    const base = acts.map((l) => l.filter((a) => a.tipo === "trabajo").reduce((t, a) => t + n(a.monto), 0));
    const estudio = acts.map((l) => l.filter((a) => a.tipo === "estudio").reduce((t, a) => t + n(a.monto), 0));
    const horas = acts.map((l) => l.reduce((t, a) => t + n(a.horas), 0));
    const trabajos = acts.map((l) => l.filter((a) => a.tipo === "trabajo").length);
    const meses = mesesAnotados();
    const dificil = e.base === "dificil" && meses.length > 0;
    const registros = per.map((i) => meses.map(([, m]) => (m.ing || {})[i]).filter(anotado).map(Number));
    const sueldo = per.map((i) => (!activa(i) ? 0 : registros[i].length ? (dificil ? Math.min(...registros[i]) : promedio(registros[i])) : base[i]));
    const gastos = listaGastos().map((g) => {
      const r = meses.map(([, m]) => (m.gas || {})[g.id]).filter(anotado).map(Number);
      return Object.assign(g, { anotados: r, valor: r.length ? (dificil ? Math.max(...r) : promedio(r)) : n(g.monto) });
    });
    const casa = gastos.reduce((t, g) => t + g.valor, 0);
    const porTipo = (t) => gastos.filter((g) => g.tipo === t).reduce((x, g) => x + g.valor, 0);
    // Lo que cuesta estudiar es un gasto personal de quien estudia
    const personal = per.map((i) => (activa(i) ? n(e["personal" + i]) + estudio[i] : 0));
    const ingreso = sueldo[0] + sueldo[1];
    const parte = repartir(estado.reparto, sueldo, personal, casa);
    const queda = sueldo.map((x, i) => x - parte[i] - personal[i]);
    return {
      sueldo, casa, personal, ingreso, parte, queda, hayDatos: ingreso > 0,
      arriendo: porTipo("arriendo"), cuentas: porTipo("servicio"),
      base, estudio, horas, trabajos, gastos, meses, registros, dificil
    };
  }

  // Cómo se reparte la casa. «ahorro»: cada uno pone lo necesario para que los dos guarden
  // el mismo porcentaje de lo que ganan.
  function repartir(modo, sueldo, personal, casa) {
    if (N() === 1) return [casa, 0];
    const ingreso = sueldo[0] + sueldo[1];
    if (ingreso <= 0) return [casa / 2, casa / 2];
    if (modo === "proporcional") return sueldo.map((x) => casa * (x / ingreso));
    if (modo === "ahorro") {
      const tasa = (ingreso - casa - personal[0] - personal[1]) / ingreso;
      const p = sueldo.map((x, i) => x * (1 - tasa) - personal[i]);
      if (p[0] < 0) return [0, casa];
      if (p[1] < 0) return [casa, 0];
      return p;
    }
    return [casa / 2, casa / 2];
  }
  const tasaAhorro = (sueldo, parte, personal) => sueldo.map((x, i) => (x > 0 ? (x - parte[i] - personal[i]) / x : null));

  /* ---------- El colchón ---------- */
  const ETAPAS = ["deficit", "emergencia", "colchon", "alemania"];
  const totalColchon = () => Object.values(estado.movs || {}).reduce((s, m) => s + (m && Number(m.m) || 0), 0);

  function colchon({ extra = 0, pieza = null, arriendo = null } = {}) {
    const eco = economia();
    // Quien vive con su familia y no quiere colchón: meta cero, todo lo que sobra va al viaje.
    const meses = conColchon() ? estado.colchonMeses || 3 : 0;
    // pieza reemplaza arriendo y cuentas; arriendo reemplaza solo el arriendo con gasto común
    const casa = pieza != null ? eco.casa - eco.arriendo - eco.cuentas + pieza
      : arriendo != null ? eco.casa - eco.arriendo + arriendo : eco.casa;
    const gastoMes = casa + eco.personal[0] + eco.personal[1];
    const ingreso = eco.ingreso + extra;
    const disp = ingreso - gastoMes;
    const meta = gastoMes * meses;
    const emergencia = meses ? gastoMes : 0;
    // Viviendo con la familia puede no haber gastos de casa: basta con saber lo que entra.
    const hayDatos = eco.hayDatos && (gastoMes > 0 || !conColchon());
    const ahorrado = totalColchon();
    const falta = Math.max(0, meta - ahorrado);
    const mesesFalta = falta === 0 ? 0 : disp > 0 ? falta / disp : Infinity;
    const listo = falta === 0 ? hoy : isFinite(mesesFalta) ? sumarMeses(hoy, mesesFalta) : null;
    const faltaEmergencia = Math.max(0, emergencia - ahorrado);
    const listoEmergencia = faltaEmergencia === 0 ? hoy : disp > 0 ? sumarMeses(hoy, faltaEmergencia / disp) : null;
    let etapa = null;
    if (hayDatos) {
      if (!conColchon()) etapa = disp <= 0 ? "deficit" : "alemania";
      else if (falta === 0) etapa = "alemania";
      else if (disp <= 0) etapa = "deficit";
      else if (ahorrado < emergencia) etapa = "emergencia";
      else etapa = "colchon";
    }
    return {
      hayDatos, eco, gastoMes, ingreso, disp, meta, emergencia, ahorrado,
      falta, faltaEmergencia, mesesFalta, listo, listoEmergencia, etapa, meses
    };
  }

  /* Cuándo empieza el ahorro para Alemania: hoy, o cuando el colchón esté completo. */
  function inicioAlemania(c = colchon()) {
    if (!estado.colchonPrimero || !c.hayDatos || c.falta === 0) return hoy;
    return c.listo; // null si hoy no alcanza a ahorrar
  }

  /* Cuánto del colchón se suma a la plata del viaje al irse de Chile.
     Si el colchón viaja con ellos, no es un gasto aparte: es la primera parte del ahorro para Alemania. */
  function aporteDe(c) {
    if (!conColchon()) return c.ahorrado; // sin colchón, todo lo anotado es para el viaje
    if (!estado.colchonViaja) return 0;
    return estado.colchonPrimero && c.hayDatos ? Math.max(c.meta, c.ahorrado) : c.ahorrado;
  }

  /* Lo guardado para el viaje hasta hoy, sin proyectar el colchón que falta. */
  function tieneViaje(c) {
    const fuera = sumaActivas(estado.ahorro);
    if (!conColchon() || estado.colchonViaja) return fuera + c.ahorrado;
    return fuera + Math.max(0, c.ahorrado - c.meta);
  }

  /* Etapas de «Ahorrar para el viaje» (quien vive con su familia): que alcance el mes,
     el colchón si lo eligió, los fondos que pide la embajada, la meta completa y listo. */
  function etapasAhorro() {
    return colchonData.etapasAhorro.filter((e) => e.id !== "colchon" || (conColchon() && estado.colchonPrimero));
  }
  function etapaAhorro(c, r) {
    if (!c.hayDatos) return null;
    const tiene = tieneViaje(c);
    if (tiene >= r.meta) return "listo";
    if (c.disp <= 0) return "deficit";
    if (conColchon() && estado.colchonPrimero && c.falta > 0) return "colchon";
    if (tiene < r.congelado * N()) return "fondos";
    return "meta";
  }

  /* ---------- Cálculo del dinero para Alemania ---------- */
  function calcular(fecha, inicio, aporte) {
    if (aporte == null) aporte = aporteDe(colchon());
    const e = plan.embajada, c = plan.costos;
    const tc = estado.tc;
    const V = fecha || fechaViaje();
    const S = inicio || inicioAlemania() || hoy;
    const F = sumarMeses(V, -6);      // fondos congelados (90 días antes de la cita + margen)
    const D2 = sumarMeses(V, -1.5);   // compra de pasajes con visas aprobadas

    const visa = e.arancel * tc;
    const pasaje = estado.soloIda ? estado.pasajeIda : estado.pasaje;
    const gastoPersona = visa + estado.seguro + pasaje + c.documentos;
    const gastoTotal = gastoPersona * N() + (estado.pasaporte ? c.pasaporte : 0);

    const pruebaEur = e.solvencia + e.extraSinAlojamiento + (estado.soloIda ? e.extraSinRegreso : 0);
    const congelado = pruebaEur * tc * (1 + e.colchonCambio);
    const colchonEur = plan.colchones.find((x) => x.id === estado.colchon).eur;
    const colchonPersona = Math.max(colchonEur * tc, congelado);
    const meta = gastoTotal + colchonPersona * N();

    const ahorros = estado.ahorro.map((a, i) => (activa(i) ? a + aporte / N() : 0));
    const actual = sumaActivas(ahorros);
    const mesesF = mesesEntre(S, F);
    const mesesD2 = mesesEntre(S, D2);
    // Un monto mensual parejo por persona que cumple dos cosas:
    // tener su solvencia completa al congelar (F) y su meta completa al comprar pasajes (D2).
    const porPersona = ahorros.map((a, i) => {
      if (!activa(i)) return 0;
      const faltaF = Math.max(0, congelado - a);
      const faltaMeta = Math.max(0, meta / N() - a);
      if (faltaMeta === 0) return 0;
      if ((faltaF > 0 && mesesF < 0.25) || mesesD2 < 0.25) return Infinity;
      return Math.max(faltaF > 0 ? faltaF / mesesF : 0, faltaMeta / mesesD2);
    });
    const mensual = sumaActivas(porPersona);
    const fondosListos = ahorros.every((a, i) => !activa(i) || a >= congelado);

    return {
      V, S, F, D2, visa, pasaje, gastoPersona, gastoTotal, pruebaEur, congelado, colchonPersona, meta,
      actual, mesesF, mesesD2, porPersona, mensual, fondosListos,
      mesesViaje: mesesEntre(hoy, V), empiezaDespues: mesesEntre(hoy, S) > 0.5
    };
  }

  function fechaPosible(disponible, inicio, aporte) {
    if (disponible <= 0) return null;
    const base = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    for (let m = 3; m <= 96; m++) {
      const V = sumarMeses(base, m);
      const r = calcular(V, inicio, aporte);
      if (isFinite(r.mensual) && r.mensual <= disponible) return V;
    }
    return null;
  }

  /* ---------- La fecha según lo que de verdad van guardando ----------
     Suma todo lo anotado hasta "hasta" y mide el ritmo de los últimos días (entre 60 y 120),
     así un depósito grande adelanta la fecha y semanas sin anotar la van atrasando. */
  const DIA_MS = 864e5;
  function ritmoReal(hasta = hoy) {
    const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate()).getTime() + DIA_MS;
    const movs = Object.values(estado.movs || {})
      .filter((m) => m && m.m && m.f)
      .map((m) => { const [y, mm, d] = String(m.f).split("-").map(Number); return { t: new Date(y, mm - 1, d).getTime(), m: Number(m.m) }; })
      .filter((m) => m.t < fin);
    if (!movs.length) return null;
    const total = movs.reduce((s, m) => s + m.m, 0);
    const primero = Math.min(...movs.map((m) => m.t));
    const dias = Math.min(120, Math.max(60, Math.round((fin - primero) / DIA_MS)));
    const desde = fin - dias * DIA_MS;
    const enVentana = movs.filter((m) => m.t >= desde).reduce((s, m) => s + m.m, 0);
    return { total, dias, mensual: (enVentana / dias) * MES_DIAS };
  }

  function proyeccionReal(hasta = hoy) {
    const r = ritmoReal(hasta);
    if (!r) return null;
    const c = colchon();
    const quedaEnChile = estado.colchonViaja || !conColchon() ? 0 : (c.hayDatos ? c.meta : 0);
    const base = calcular(fechaViaje(), hoy, 0);
    const necesitaF = base.congelado * N() + quedaEnChile;
    const necesitaTodo = base.meta + quedaEnChile;
    const tiene = r.total + sumaActivas(estado.ahorro);
    const inicioMes = new Date(hasta.getFullYear(), hasta.getMonth(), 1);
    let fecha = null;
    for (let m = 3; m <= 120; m++) {
      const V = sumarMeses(inicioMes, m);
      const enF = tiene + r.mensual * Math.max(0, mesesEntre(hasta, sumarMeses(V, -6)));
      const enD2 = tiene + r.mensual * Math.max(0, mesesEntre(hasta, sumarMeses(V, -1.5)));
      if (enF >= necesitaF && enD2 >= necesitaTodo) { fecha = V; break; }
    }
    return { ...r, tiene, necesita: necesitaTodo, fecha, quedaEnChile };
  }

  function simular(esc) {
    const s = estado.colchonSueldos;
    const suma = (esc.suma || []).reduce((a, k) => a + (Number(s[k]) || 0), 0);
    const extra = esc.reemplaza ? suma - economia().ingreso : suma;
    const c = colchon({ extra, pieza: esc.pieza ? Number(s.pieza) || 0 : null });
    const inicio = estado.colchonPrimero ? (c.falta === 0 ? hoy : c.listo) : hoy;
    const fecha = c.hayDatos && c.disp > 0 && inicio ? fechaPosible(c.disp, inicio, aporteDe(c)) : null;
    return { c, fecha, extra };
  }

  /* ---------- Una sola fuente para todos los números ----------
     ctx se recalcula cada vez que cambia algo; todo texto con {{clave}} lo usa. */
  let ctx = {};
  const t = (s) => String(s).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in ctx ? ctx[k] : m));
  const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const vivo = (raw) => `data-raw="${attr(raw)}"`;
  function refrescarVivos() {
    document.querySelectorAll("[data-raw]").forEach((n) => { n.innerHTML = t(n.dataset.raw); });
  }

  const num = (n) => n.toLocaleString("es-CL", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  const dec1 = (n) => n.toLocaleString("es-CL", { maximumFractionDigits: 1 });
  const luzMes = () => (plan.vivir.luzConsumoDos * plan.vivir.luzKwh) / 12;

  function contexto(r) {
    const e = plan.embajada, s = plan.sueldo, tc = estado.tc || plan.tipoCambio.eur;
    const ciudad = ciudades.ciudades.find((x) => x.id === estado.ciudad) || ciudades.ciudades[0];
    const gc = ciudad.gastos;
    const dosCompletas = ciudades.ingresos.find((x) => x.id === "dos-completas") || ciudades.ingresos[0];
    const eurDec = (n) => "€" + n.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const c = colchon();
    return {
      solvencia: euros(e.solvencia),
      extraIda: euros(e.extraSinRegreso),
      extraAloj: euros(e.extraSinAlojamiento),
      arancel: euros(e.arancel),
      arancelClp: pesos(e.arancel * tc),
      seguroMin: euros(e.seguroCoberturaMinima),
      pasaporte: pesos(plan.costos.pasaporte),
      margen: Math.round(e.colchonCambio * 100) + "%",
      pruebaEur: euros(r.pruebaEur),
      congelado: pesos(r.congelado),
      congeladoDos: pesos(r.congelado * N()),
      meta: millones(r.meta),
      gasto: millones(r.gastoTotal),
      llevan: millones(r.colchonPersona * N()),
      llevanEur: euros((r.colchonPersona * N()) / tc),
      mensual: isFinite(r.mensual) ? pesos(r.mensual) : "más de lo posible con esta fecha",
      fechaViaje: mesAnio(r.V),
      fechaFondos: mesAnio(r.F),
      fechaPasajes: mesAnio(r.D2),
      colchon: plan.colchones.find((x) => x.id === estado.colchon).nombre,
      hora2026: eurDec(s.hora2026),
      hora2027: eurDec(s.hora2027),
      brutoCompleta: euros(s.brutoCompleta2027),
      netoCompleta: euros(s.netoCompleta2027),
      ingresoDos: euros(dosCompletas ? dosCompletas.eur : 0),
      ciudad: ciudad.nombre,
      gastoCiudad: euros(gc.vivienda + gc.comida + gc.transporte + gc.otros),
      faltaMes: pesos(Math.max(0, -c.disp)),
      emergencia: pesos(c.emergencia),
      metaColchon: pesos(c.meta),
      mesesColchon: String(c.meses),
      ahorradoColchon: pesos(c.ahorrado),
      luzMes: euros(luzMes()),
      rundfunk: eurDec(plan.vivir.rundfunk),
      rundfunk2027: eurDec(plan.vivir.rundfunk2027),
      copagoHoyMin: num(plan.vivir.copagoHoy[0]),
      copagoHoyMax: num(plan.vivir.copagoHoy[1]),
      copago2027Min: num(plan.vivir.copago2027[0]),
      copago2027Max: num(plan.vivir.copago2027[1]),
      dticket: eurDec(plan.vivir.deutschlandticket),
      dticket2027: eurDec(plan.vivir.deutschlandticket2027),
      minijob2026: euros(plan.sueldo.minijob2026),
      minijob2027: euros(plan.sueldo.minijob2027),
      voltajeAlemania: `${plan.llegar.voltaje} V y ${plan.llegar.frecuencia} Hz`,
      inviernoMedia: `${dec1(plan.llegar.inviernoMedia)}\u00a0°C`,
      inviernoMin: `${plan.llegar.inviernoMin < 0 ? "−" : ""}${dec1(Math.abs(plan.llegar.inviernoMin))}\u00a0°C`,
      remediosMeses: `${plan.llegar.remediosMeses} meses`,
      delitosBaja: `un ${dec1(plan.llegar.delitosBaja)}\u00a0%`,
      violenciaBaja: `un ${dec1(plan.llegar.violenciaBaja)}\u00a0%`,
      plazoAGG: `${["", "un mes", "dos meses", "tres meses", "cuatro meses"][plan.llegar.plazoAGGMeses] || plan.llegar.plazoAGGMeses + " meses"}`,
      pasaporteExterior: `US$\u00a0${plan.llegar.pasaporteExteriorUsd[0]} más US$\u00a0${plan.llegar.pasaporteExteriorUsd[1]}`,
      salvoconductoDias: String(plan.llegar.salvoconductoDias),
      diasCongelado: String(e.diasCongelado),
      paisesWH: (() => { const l = plan.extranjero.paisesWorkingHolidayLatam; return l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}` : l.join(""); })(),
      comisionRut: num(plan.extranjero.comisionCuentaRut) + "%",
      efectivo: `€${plan.extranjero.efectivoLlegada[0]}–${plan.extranjero.efectivoLlegada[1]}`,
      edadMinima: String(e.edadMinima),
      edadMaxima: String(e.edadMaxima),
      plazoEdad: plazoEdad(r)
    };
  }

  /* Para volver a poner en pantalla lo guardado cuando llegan datos del otro dispositivo. */
  const sincronizadores = [];

  /* ---------- Inicio ---------- */
  /* ¿Ya eligieron el mes de viaje? Mientras no, Inicio no muestra fechas calculadas. */
  const conFecha = () => estado.viajeElegido === true;

  /* La plata del viaje contada como una historia: total = lo que se paga antes + lo que llevan,
     y de lo que llevan, lo que queda congelado. Cada cifra se toca para ver de dónde sale.
     Todos los montos salen de calcular(). */
  let plataAbierta = null;
  function pintarNumeros(r) {
    const caja = $("#numeros");
    const txt = plan.plataInicio, det = txt.detalle;
    const dos = N() === 2;
    const cada = dos && estado.plataVista === "persona";
    const tc = estado.tc;
    const pasaporte = estado.pasaporte ? plan.costos.pasaporte : 0;
    // En «cada uno», el pasaporte queda fuera: lo paga solo quien lo saca (se dice en el detalle).
    const m = cada
      ? { meta: r.gastoPersona + r.colchonPersona, gasto: r.gastoPersona, llevan: r.colchonPersona, congelado: r.congelado }
      : { meta: r.meta, gasto: r.gastoTotal, llevan: r.colchonPersona * N(), congelado: r.congelado * N() };
    const desde = conFecha() ? `<strong>${t(txt.desde)}</strong>` : txt.desdeSinFecha;
    const cifra = (parte, valor) => `<button type="button" class="cifra c-${parte}" data-parte="${parte}" aria-expanded="${plataAbierta === parte}" aria-controls="plata-detalle">${valor}</button>`;
    const relleno = {
      meta: cifra("meta", millones(m.meta)),
      gasto: cifra("gasto", millones(m.gasto)),
      llevan: cifra("llevan", millones(m.llevan)),
      llevanTexto: millones(m.llevan),
      congelado: cifra("congelado", pesos(m.congelado)),
      congeladoCada: pesos(r.congelado),
      desde
    };
    const plantilla = cada ? txt.historiaPersona : txt.historia;
    const historia = plantilla.replace(/\{(\w+)\}/g, (x, k) => (k in relleno ? relleno[k] : x));

    // La barra: el largo total es la meta; rosado se gasta, verde se lleva (oscuro = congelado).
    const resto = Math.max(0, m.llevan - m.congelado);
    const barra = `<div class="plata-barra" aria-hidden="true">
        <span class="b-gasto" style="flex-grow:${m.gasto}"></span><span class="b-congelado" style="flex-grow:${m.congelado}"></span><span class="b-resto" style="flex-grow:${resto}"></span>
      </div>
      <div class="plata-escala" aria-hidden="true"><span style="flex-grow:${m.gasto}">se gasta</span><span style="flex-grow:${m.llevan}">${cada ? "lo lleva" : ld("se llevan", "te lo llevas")}</span></div>`;

    // Cuánto guardar al mes: solo con un mes elegido.
    let mes = "";
    // Sin mes elegido no hay cuota mensual: la frase de arriba ya pide elegirlo.
    if (conFecha() && isFinite(r.mensual) && r.mensual > 0) {
      const desdeS = r.empiezaDespues ? `, desde ${mesAnio(r.S)}` : "";
      let cuanto;
      if (!dos) cuanto = `necesitas guardar <strong>${pesos(r.mensual)}</strong> al mes${desdeS}`;
      else if (!cada) cuanto = `necesitan guardar <strong>${pesos(r.mensual)}</strong> al mes entre los dos${desdeS}`;
      else {
        const [a, b] = r.porPersona;
        cuanto = Math.round(a) === Math.round(b)
          ? `cada uno necesita guardar <strong>${pesos(a)}</strong> al mes${desdeS}`
          : `${escapar(plan.personas[0])} necesita guardar <strong>${pesos(a)}</strong> y ${escapar(plan.personas[1])}, <strong>${pesos(b)}</strong> al mes${desdeS}`;
      }
      mes = `<p class="plata-mes">Para viajar en ${mesAnio(r.V)}, ${cuanto}.</p>`;
    }

    // El detalle de la cifra tocada.
    let detalle = "";
    if (plataAbierta === "meta") {
      const cuando = conFecha() ? t(det.cuando) : det.cuandoSinFecha;
      detalle = `<p><b>${millones(m.gasto)}</b> + <b>${millones(m.llevan)}</b> = <b>${millones(m.meta)}</b>. ${det.meta.replace("{cuando}", cuando)}</p>`;
    } else if (plataAbierta === "gasto") {
      const partes = `visa ${pesos(r.visa)}, seguro ${pesos(estado.seguro)}, pasaje ${estado.soloIda ? "de ida " : ""}${pesos(r.pasaje)} y documentos ${pesos(plan.costos.documentos)}`;
      const pp = pasaporte ? (dos ? ` El pasaporte (${pesos(pasaporte)}) se suma una vez, para quien lo saca${cada ? "; no está en esta cuenta" : ""}.` : ` Más el pasaporte, ${pesos(pasaporte)}.`) : "";
      detalle = `<p>${det.gasto} ${dos ? "Por persona incluye" : "Incluye"} ${partes}.${pp}</p><a class="boton-texto" href="#dinero">Cambiar pasaje o seguro</a>`;
    } else if (plataAbierta === "llevan") {
      const col = plan.colchones.find((x) => x.id === estado.colchon);
      const minimo = r.colchonPersona > col.eur * tc;
      const base = minimo ? det.llevanMinimo.replace("{eur}", pesos(r.colchonPersona)) : t(det.llevan).replace("{eur}", `${euros(col.eur)} (${pesos(r.colchonPersona)})`);
      detalle = `<p>${base} ${minimo ? "" : t(col.texto)}</p><a class="boton-texto" href="#dinero">Elegir otro colchón</a>`;
    } else if (plataAbierta === "congelado") {
      const d = conFecha() ? t(det.desde) : det.desdeSinFecha;
      detalle = `<p>${t(det.congelado).replace("{desde}", d)}</p><a class="boton-texto" href="#ruta" data-estacion="fondos">Ver «Fondos congelados» en Los trámites</a>`;
    }

    caja.innerHTML = `
      <div class="plata-cabeza">
        <p class="visor-etiqueta">La plata del viaje</p>
        ${dos ? `<div class="plata-vista" role="group" aria-label="Ver los montos">
          <button type="button" data-vista="juntos" aria-pressed="${!cada}">Entre los dos</button><button type="button" data-vista="persona" aria-pressed="${cada}">Cada uno</button>
        </div>` : ""}
      </div>
      <p class="plata-historia">${historia}</p>
      ${barra}
      <div class="plata-detalle c-${plataAbierta || "nada"}" id="plata-detalle" aria-live="polite" ${detalle ? "" : "hidden"}>${detalle}</div>
      <p class="plata-que-es">${txt.queEs}</p>
      ${mes}
      <p class="plata-toca">Toca cada cifra para ver de dónde sale.</p>`;

    caja.querySelectorAll(".cifra").forEach((b) => b.addEventListener("click", () => {
      plataAbierta = plataAbierta === b.dataset.parte ? null : b.dataset.parte;
      pintarNumeros(r);
      const nb = caja.querySelector(`.cifra[data-parte="${b.dataset.parte}"]`);
      if (nb) nb.focus();
    }));
    caja.querySelectorAll("[data-vista]").forEach((b) => b.addEventListener("click", () => {
      estado.plataVista = b.dataset.vista; guardarLocal(); pintarNumeros(r);
    }));
    caja.querySelectorAll("[data-estacion]").forEach((a) => a.addEventListener("click", () => {
      estado.estacion = a.dataset.estacion; guardarLocal(); pintarLinea(); pintarEstacion();
    }));
  }

  function montarFecha() {
    const mes = $("#mes"), anio = $("#anio");
    mes.append(el("option", { value: "", disabled: true }, "elige el mes"));
    MESES.forEach((m, i) => mes.append(el("option", { value: i }, m)));
    for (let y = hoy.getFullYear(); y <= hoy.getFullYear() + 7; y++) anio.append(el("option", { value: y }, y));
    const mostrar = () => {
      mes.value = conFecha() ? estado.viaje.m : "";
      anio.value = estado.viaje.y;
      $(".frase-fecha").classList.toggle("por-elegir", !conFecha());
    };
    mostrar();
    sincronizadores.push(mostrar);
    const cambio = () => {
      if (mes.value === "") { estado.viaje = { m: estado.viaje.m, y: Number(anio.value) }; guardar(); return; }
      estado.viaje = { m: Number(mes.value), y: Number(anio.value) };
      // Elegir el mes es la primera tarea de Los trámites: queda marcada.
      if (!conFecha()) { estado.viajeElegido = true; estado.marcas["decidir.fecha.j"] = true; }
      mostrar();
      guardar(); todo();
    };
    mes.addEventListener("change", cambio);
    anio.addEventListener("change", cambio);
    $("#hoy-fecha").textContent = hoy.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
  }

  function pintarFrase(r) {
    const nodo = $("#frase-resultado");
    if (!conFecha()) {
      nodo.innerHTML = `<strong>${ld("Elijan el mes en que se van.", "Elige el mes en que te vas.")}</strong> Con esa fecha se calcula cuándo toca cada trámite y cuánto guardar al mes.`;
      return;
    }
    const meses = Math.round(r.mesesViaje);
    if (r.mesesViaje < 1) {
      nodo.innerHTML = "Esa fecha ya pasó o es muy pronto. Elijan un mes con al menos 7 meses de margen.";
      return;
    }
    let texto = `Faltan <strong>${meses} ${meses === 1 ? "mes" : "meses"}</strong>. `;
    const c = colchon();
    if (c.hayDatos && estado.colchonPrimero && c.falta > 0) {
      texto += c.listo
        ? `Primero el colchón: con lo que les queda hoy estaría listo en <strong>${mesAnio(c.listo)}</strong>. `
        : "Primero hay que frenar el déficit: hoy sale más plata de la que entra. ";
    }
    if (!isFinite(r.mensual)) {
      texto += "Con esta fecha no alcanzan los plazos de los fondos congelados. Prueben con un mes más adelante.";
    } else if (r.mensual === 0) {
      texto += "Con lo que ya tienen ahorrado para el viaje, la plata está lista. Solo falta recorrer la ruta.";
    } else if (c.hayDatos) {
      const disp = Math.max(0, c.disp);
      if (disp >= r.mensual) texto += `Después, con ${pesos(disp)} al mes, <strong>alcanza</strong> para esta fecha.`;
      else {
        const f = fechaPosible(disp);
        texto += f ? `Con lo que les queda hoy, la fecha más cercana que pueden sostener es <strong>${mesAnio(f)}</strong>.` : "Con lo que les queda hoy todavía no hay una fecha que se pueda sostener.";
      }
    }
    nodo.innerHTML = texto + avisosEdad(r);
  }

  /* «Estás aquí»: lo que ya marcaron en Los trámites y lo que les toca, con el link a esa estación. */
  function htmlEstasAqui() {
    let total = 0, hechas = 0;
    plan.ruta.forEach((est) => est.tareas.forEach((x) => { total++; if (tareaHecha(est, x)) hechas++; }));
    const aqui = `<b class="aqui-marca">${ld("Están aquí", "Estás aquí")}</b>`;
    const est = plan.ruta.find((e) => !estacionLista(e));
    if (!est) return `${aqui} ${ld("Marcaron", "Marcaste")} las ${total} tareas de <a href="#ruta">Los trámites</a>.`;
    const { tarea, faltan } = pendientes(est)[0];
    const falta = faltan.length && faltan.length < plan.personas.length ? ` (falta ${faltan.map(escapar).join(" y ")})` : "";
    return `${aqui} ${ld("Llevan", "Llevas")} <strong>${hechas} de ${total}</strong> tareas marcadas en Los trámites. ${ld("Les toca", "Te toca")} «${t(tarea.texto)}»${falta}, en <a href="#ruta" data-estacion="${est.id}">${est.nombre}</a>.`;
  }

  /* La línea completa: el colchón en Santiago y después la ruta a Alemania. */
  function pintarViaje() {
    if (enFamilia()) { pintarViajeAhorro(); return; }
    const c = colchon();
    const idx = c.etapa ? ETAPAS.indexOf(c.etapa) : -1;
    const rutaActual = plan.ruta.find((e) => !estacionLista(e));
    const colchonListo = idx === 3;
    const paradaHtml = (p) => `<a class="v-parada${p.lista ? " lista" : ""}${p.actual ? " actual" : ""}" href="${p.href}" ${p.est ? `data-estacion="${p.est}"` : ""} title="${escapar(p.nombre)}" aria-label="${escapar(p.nombre)}${p.lista ? ", lista" : ""}${p.actual ? ", aquí están" : ""}"></a>`;
    const pc = colchonData.etapas.slice(0, 3).map((e, i) => ({ nombre: e.nombre, lista: idx > i, actual: idx === i, href: "#colchon" }));
    const pr = plan.ruta.map((est) => ({
      nombre: est.nombre, lista: estacionLista(est), actual: colchonListo && rutaActual && rutaActual.id === est.id, href: "#ruta", est: est.id
    }));
    const llenoC = idx < 0 ? 0 : Math.min(1, c.meta > 0 ? c.ahorrado / c.meta : 0);
    const hechasR = pr.filter((p) => p.lista).length / pr.length;
    const aqui = htmlEstasAqui();
    $("#viaje-tramos").innerHTML = `
      <div class="v-tramo v-colchon">
        <p class="v-nombre">El colchón<span>Santiago</span></p>
        <div class="v-linea" style="--lleno:${llenoC}">${pc.map(paradaHtml).join("")}</div>
      </div>
      <div class="v-tramo v-alemania">
        <p class="v-nombre">El viaje<span>${conFecha() ? mesAnio(fechaViaje()) : "sin fecha"}</span></p>
        <div class="v-linea" style="--lleno:${hechasR}">${pr.map(paradaHtml).join("")}</div>
      </div>
      <p class="v-aqui">${aqui}</p>`;
    document.querySelectorAll("#viaje-tramos [data-estacion]").forEach((a) => a.addEventListener("click", () => {
      estado.estacion = a.dataset.estacion; guardarLocal(); pintarLinea(); pintarEstacion();
    }));
  }

  /* Viviendo con la familia, la línea parte con el ahorro y los trámites corren desde hoy. */
  function pintarViajeAhorro() {
    const c = colchon(), r = calcular();
    const etapas = etapasAhorro().filter((e) => e.id !== "listo");
    const id = etapaAhorro(c, r);
    const idx = id === "listo" ? etapas.length : etapas.findIndex((e) => e.id === id);
    const rutaActual = plan.ruta.find((e) => !estacionLista(e));
    const paradaHtml = (p) => `<a class="v-parada${p.lista ? " lista" : ""}${p.actual ? " actual" : ""}" href="${p.href}" ${p.est ? `data-estacion="${p.est}"` : ""} title="${escapar(p.nombre)}" aria-label="${escapar(p.nombre)}${p.lista ? ", lista" : ""}${p.actual ? `, ${ld("aquí están", "aquí estás")}` : ""}"></a>`;
    const pa = etapas.map((e, i) => ({ nombre: e.nombre, lista: idx > i, actual: idx === i, href: "#colchon" }));
    const pr = plan.ruta.map((est) => ({ nombre: est.nombre, lista: estacionLista(est), actual: rutaActual && rutaActual.id === est.id, href: "#ruta", est: est.id }));
    const llenoA = c.hayDatos ? Math.min(1, tieneViaje(c) / Math.max(1, r.meta)) : 0;
    const hechasR = pr.filter((p) => p.lista).length / pr.length;
    const aqui = htmlEstasAqui();
    $("#viaje-tramos").innerHTML = `
      <div class="v-tramo v-colchon">
        <p class="v-nombre">El ahorro<span>Santiago</span></p>
        <div class="v-linea" style="--lleno:${llenoA}">${pa.map(paradaHtml).join("")}</div>
      </div>
      <div class="v-tramo v-alemania">
        <p class="v-nombre">El viaje<span>${conFecha() ? mesAnio(fechaViaje()) : "sin fecha"}</span></p>
        <div class="v-linea" style="--lleno:${hechasR}">${pr.map(paradaHtml).join("")}</div>
      </div>
      <p class="v-aqui">${aqui}</p>`;
    document.querySelectorAll("#viaje-tramos [data-estacion]").forEach((a) => a.addEventListener("click", () => {
      estado.estacion = a.dataset.estacion; guardarLocal(); pintarLinea(); pintarEstacion();
    }));
  }

  /* Visor de «Ahorrar para el viaje»: lo guardado contra la meta, con la marca de los fondos. */
  function htmlVisorAhorro(c, enVentana) {
    const etiqueta = `<p class="visor-etiqueta">Etapa 0 · Ahorrar para el viaje</p>`;
    if (!c.hayDatos) {
      return `${etiqueta}
        <p class="visor-titulo">${ld("Primero, sus números", "Primero, tus números")}</p>
        <p>${ld("Anoten lo que gana cada uno y lo que gastan. Con eso se calcula cuánto pueden guardar al mes y para cuándo alcanza el viaje.", "Anota lo que ganas y lo que gastas. Con eso se calcula cuánto puedes guardar al mes y para cuándo alcanza el viaje.")}</p>
        <a class="boton" href="#economia">${ld("Anotar nuestra economía", "Anotar mi economía")}</a>`;
    }
    const r = calcular();
    const tiene = tieneViaje(c);
    const fondos = r.congelado * N();
    const pct = Math.min(100, (tiene / Math.max(1, r.meta)) * 100);
    const pctF = Math.min(100, (fondos / Math.max(1, r.meta)) * 100);
    const id = etapaAhorro(c, r);
    const etapa = etapasAhorro().find((e) => e.id === id);
    let cuando;
    if (id === "listo") cuando = ld("La plata del plan está. Lo que sigan guardando es margen.", "La plata del plan está. Lo que sigas guardando es margen.");
    else if (id === "deficit") cuando = `Faltan ${pesos(-c.disp)} al mes para cubrir los gastos.`;
    else if (id === "colchon") cuando = `Colchón completo en ${c.listo ? mesAnio(c.listo) : "—"}; después, todo al viaje.`;
    else if (id === "fondos") cuando = `${pesos(fondos)} ${conFecha() ? `antes de ${mesAnio(r.F)}` : "seis meses antes del viaje"}${ld(", la mitad en la cuenta de cada uno", "")}.`;
    else cuando = `Faltan ${pesos(r.meta - tiene)} para la meta, ${conFecha() ? `antes de ${mesAnio(r.D2)}` : "un mes y medio antes del viaje"}.`;
    const pide = isFinite(r.mensual) ? pesos(r.mensual) : "—";
    return `${etiqueta}
      <p class="visor-monto"><b>${pesos(tiene)}</b><span>de ${pesos(r.meta)}</span></p>
      <div class="tanque" role="img" aria-label="${ld("Llevan", "Llevas")} ${pesos(tiene)} de ${pesos(r.meta)}. La marca son los fondos que pide la embajada, ${pesos(fondos)}.">
        <span class="tanque-lleno" style="width:${pct}%"></span>
        <span class="tanque-marca" style="left:${pctF}%"><span>Fondos</span></span>
      </div>
      <p class="visor-estado"><strong>${etapa ? etapa.nombre : ""}</strong><br>${cuando}</p>
      ${enVentana ? `<dl class="visor-datos">
        <div><dt>${c.disp >= 0 ? ld("Les queda al mes", "Te queda al mes") : ld("Les falta al mes", "Te falta al mes")}</dt><dd class="${c.disp >= 0 ? "pos" : "neg"}">${pesos(Math.abs(c.disp))}</dd></div>
        <div><dt>El plan pide al mes</dt><dd>${pide}</dd></div>
        <div><dt>${conFecha() ? `Meta para ${mesAnio(r.V)}` : "Meta del viaje"}</dt><dd>${pesos(r.meta)}</dd></div>
      </dl>` : ""}
      <div class="visor-acciones">
        <button type="button" class="boton" data-anotar>Anotar ahorro</button>
        ${enVentana ? "" : `<a class="boton-texto" href="#colchon">Abrir el ahorro</a>`}
      </div>`;
  }

  function htmlVisorColchon(c, enVentana) {
    if (enFamilia()) return htmlVisorAhorro(c, enVentana);
    const etiqueta = `<p class="visor-etiqueta">Etapa 0 · El colchón</p>`;
    if (!c.hayDatos) {
      return `${etiqueta}
        <p class="visor-titulo">${ld("Primero, sus números", "Primero, tus números")}</p>
        <p>${ld("Anoten lo que gana cada uno y lo que se va en la casa. Con eso se calcula la meta del colchón y cuánto pueden guardar al mes.", "Anota lo que ganas y lo que se va en la casa. Con eso se calcula la meta del colchón y cuánto puedes guardar al mes.")}</p>
        <a class="boton" href="#economia">${ld("Anotar nuestra economía", "Anotar mi economía")}</a>`;
    }
    const pct = c.meta > 0 ? Math.min(100, (c.ahorrado / c.meta) * 100) : 0;
    const pctEm = c.meta > 0 ? Math.min(100, (c.emergencia / c.meta) * 100) : 0;
    const etapa = colchonData.etapas.find((e) => e.id === c.etapa);
    let cuando;
    if (c.etapa === "alemania") cuando = "Completo. Lo que sobre va al viaje.";
    else if (c.etapa === "deficit") cuando = `Faltan ${pesos(-c.disp)} al mes para cubrir los gastos.`;
    else if (c.etapa === "emergencia") cuando = `Un mes de gastos en ${c.listoEmergencia ? mesAnio(c.listoEmergencia) : "—"} · completo en ${c.listo ? mesAnio(c.listo) : "—"}.`;
    else cuando = `Completo en ${c.listo ? mesAnio(c.listo) : "—"}, guardando ${pesos(c.disp)} al mes.`;
    return `${etiqueta}
      <p class="visor-monto"><b>${pesos(c.ahorrado)}</b><span>de ${pesos(c.meta)}</span></p>
      <div class="tanque" role="img" aria-label="Llevan ${pesos(c.ahorrado)} de ${pesos(c.meta)}. La marca es un mes de gastos, ${pesos(c.emergencia)}.">
        <span class="tanque-lleno" style="width:${pct}%"></span>
        ${c.meses > 1 ? `<span class="tanque-marca" style="left:${pctEm}%"><span>1 mes</span></span>` : ""}
      </div>
      <p class="visor-estado"><strong>${etapa ? etapa.nombre : ""}</strong><br>${cuando}</p>
      ${enVentana ? `<dl class="visor-datos">
        <div><dt>Gastos de un mes</dt><dd>${pesos(c.gastoMes)}</dd></div>
        <div><dt>${c.disp >= 0 ? "Les queda al mes" : "Les falta al mes"}</dt><dd class="${c.disp >= 0 ? "pos" : "neg"}">${pesos(Math.abs(c.disp))}</dd></div>
        <div><dt>Meta: ${c.meses} ${c.meses === 1 ? "mes" : "meses"} de gastos</dt><dd>${pesos(c.meta)}</dd></div>
      </dl>` : ""}
      <div class="visor-acciones">
        <button type="button" class="boton" data-anotar>Anotar ahorro</button>
        ${enVentana ? "" : `<a class="boton-texto" href="#colchon">Abrir el colchón</a>`}
      </div>`;
  }

  /* La fecha al ritmo real: una línea de tiempo con la fecha de hoy y la de hace una semana. */
  function htmlRitmo(enVentana) {
    const etiqueta = `<p class="visor-etiqueta">Alemania, al ritmo de lo que anotan</p>`;
    const p = proyeccionReal();
    if (!p) {
      return `${etiqueta}<p class="visor-titulo">Todavía sin fecha</p>
        <p>Cada vez que anoten lo que guardan (o lo que sacan), aquí se recalcula la fecha de viaje con lo que de verdad llevan.</p>
        <div class="visor-acciones"><button type="button" class="boton" data-anotar>Anotar ahorro</button></div>`;
    }
    const antes = proyeccionReal(new Date(hoy.getTime() - 7 * DIA_MS));
    let cambio = "";
    if (antes && antes.fecha && p.fecha) {
      const dif = Math.round(mesesEntre(p.fecha, antes.fecha));
      cambio = dif > 0 ? `Hace una semana era ${mesAnio(antes.fecha)}: <strong>se adelantó ${dif} ${dif === 1 ? "mes" : "meses"}</strong>.`
        : dif < 0 ? `Hace una semana era ${mesAnio(antes.fecha)}: se atrasó ${-dif} ${dif === -1 ? "mes" : "meses"}.`
        : "Igual que hace una semana.";
    } else if (antes && !antes.fecha && p.fecha) cambio = "Hace una semana todavía no había fecha.";
    const ini = new Date(hoy.getFullYear(), 0, 1), fin = new Date(hoy.getFullYear() + 7, 0, 1);
    const pos = (d) => `${Math.min(100, Math.max(0, ((d - ini) / (fin - ini)) * 100))}%`;
    const anios = Array.from({ length: 8 }, (_, i) => hoy.getFullYear() + i);
    const pct = Math.min(100, (p.tiene / Math.max(1, p.necesita)) * 100);
    return `${etiqueta}
      <p class="ritmo-fecha">${p.fecha ? mesAnio(p.fecha) : "Al ritmo de estos días, todavía no llega"}</p>
      <div class="ritmo-linea" role="img" aria-label="${p.fecha ? `Fecha posible: ${mesAnio(p.fecha)}` : "Sin fecha posible todavía"}">
        <span class="ritmo-pista"></span>
        <span class="ritmo-hoy" style="left:${pos(hoy)}"></span>
        ${antes && antes.fecha && (!p.fecha || antes.fecha.getTime() !== p.fecha.getTime()) ? `<span class="ritmo-antes" style="left:${pos(antes.fecha)}"></span>` : ""}
        ${p.fecha ? `<span class="ritmo-viaje" style="left:${pos(p.fecha)}"></span>` : ""}
        ${anios.map((a) => `<span class="ritmo-anio" style="left:${pos(new Date(a, 0, 1))}">${a}</span>`).join("")}
      </div>
      <p class="ritmo-texto">Llevan <strong>${pesos(p.tiene)}</strong> de ${pesos(p.necesita)}${p.quedaEnChile ? " (con el colchón que queda en Chile)" : ""}. En los últimos ${p.dias} días guardaron al ritmo de <strong>${pesos(Math.max(0, p.mensual))} al mes</strong>. ${cambio}</p>
      <div class="ritmo-barra" aria-hidden="true"><i style="width:${pct}%"></i></div>
      ${enVentana ? `<p class="nota">Se recalcula cada día: un depósito grande la adelanta y las semanas sin anotar la van corriendo.${p.fecha ? ` <button type="button" class="boton-texto" id="usar-ritmo">Usar ${mesAnio(p.fecha)} como fecha de viaje</button>` : ""}</p>`
        : `<div class="visor-acciones"><button type="button" class="boton" data-anotar>Anotar ahorro</button><a class="boton-texto" href="#registro">Ver lo anotado</a></div>`}`;
  }

  function pintarVisores() {
    const c = colchon();
    $("#visor-colchon").innerHTML = htmlVisorColchon(c, false);
    $("#visor-ritmo").innerHTML = htmlRitmo(false);

    // Sin datos anotados, estos dos visores solo repetirían «anoten su economía»: se esconden.
    $("#visor-ritmo").hidden = !c.hayDatos && !ritmoReal();
    const mes = $("#visor-mes");
    mes.hidden = !c.hayDatos;
    if (!c.hayDatos) {
      mes.innerHTML = `<p class="visor-etiqueta">Cada mes</p><p class="visor-titulo">¿Entra más de lo que sale?</p><p>Aparece aquí cuando ${ld("anoten su", "anotes tu")} economía en la ventana ${lv("del colchón", "del ahorro")}.</p>`;
    } else {
      const max = Math.max(c.ingreso, c.gastoMes, 1);
      const vivienda = c.eco.arriendo + c.eco.cuentas;
      mes.innerHTML = `
        <p class="visor-etiqueta">Cada mes</p>
        <div class="mes-filas">
          <div class="mes-fila"><span>Entra</span><span class="mes-barra"><i class="entra" style="width:${(c.ingreso / max) * 100}%"></i></span><b>${pesos(c.ingreso)}</b></div>
          <div class="mes-fila"><span>Sale</span><span class="mes-barra"><i class="sale" style="width:${(c.gastoMes / max) * 100}%"></i></span><b>${pesos(c.gastoMes)}</b></div>
        </div>
        <p class="veredicto ${c.disp >= 0 ? "bien" : "mal"}">${c.disp >= 0 ? `Quedan ${pesos(c.disp)} para ${conColchon() && c.falta > 0 ? "el colchón" : "el viaje"}.` : `Faltan ${pesos(-c.disp)} cada mes.`}</p>
        ${vivienda > 0 && !enFamilia() ? `<p class="nota">La vivienda (arriendo, gasto común y cuentas) se lleva el ${Math.round((vivienda / c.ingreso) * 100)}% de lo que ganan.</p>` : ""}`;
    }

    const animo = $("#visor-animo");
    if (!animo.dataset.montado) {
      animo.dataset.montado = "1";
      animo.innerHTML = `<p class="visor-etiqueta">¿Cómo se sienten hoy?</p><div class="animo-botones"></div>`;
      const cont = animo.querySelector(".animo-botones");
      refugio.estados.forEach((e) => {
        const b = el("button", { type: "button", class: "estado" }, e.nombre);
        b.addEventListener("click", () => { estadoAbierto = e.id; location.hash = "#refugio"; pintarEstadoAbierto(); });
        cont.append(b);
      });
    }
  }

  /* ---------- Ventana: el colchón ---------- */
  function montarColchon() {
    $("#colchon-intro").textContent = colchonData.intro;
    const opcional = $("#colchon-opcional");
    const mostrarOpcional = () => { opcional.checked = estado.colchonOpcional; $("#ajustes-colchon").classList.toggle("sin-colchon", !conColchon()); };
    mostrarOpcional();
    sincronizadores.push(mostrarOpcional);
    opcional.addEventListener("change", () => { estado.colchonOpcional = opcional.checked; guardar(); mostrarOpcional(); todo(); });
    $("#sueldos-nota").textContent = colchonData.sueldosNota;

    document.querySelectorAll("[data-sueldo]").forEach((inp) => {
      const k = inp.dataset.sueldo;
      const mostrar = () => { const v = estado.colchonSueldos[k]; inp.value = v ? Number(v).toLocaleString("es-CL") : ""; };
      mostrar();
      sincronizadores.push(mostrar);
      inp.addEventListener("input", () => { estado.colchonSueldos[k] = soloDigitos(inp.value); guardar(); todo(); });
      inp.addEventListener("blur", mostrar);
    });

    const seg = $("#meses-colchon");
    colchonData.mesesOpciones.forEach((m) => {
      const b = el("button", { type: "button", "data-meses": m }, `${m} ${m === 1 ? "mes" : "meses"}`);
      b.addEventListener("click", () => { estado.colchonMeses = m; guardar(); marcarMeses(); todo(); });
      seg.append(b);
    });
    const marcarMeses = () => seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.meses) === estado.colchonMeses)));
    marcarMeses();
    sincronizadores.push(marcarMeses);

    const primero = $("#colchon-primero");
    const mostrarPrimero = () => { primero.checked = estado.colchonPrimero; };
    mostrarPrimero();
    sincronizadores.push(mostrarPrimero);
    primero.addEventListener("change", () => { estado.colchonPrimero = primero.checked; guardar(); todo(); });
    const viaja = $("#colchon-viaja");
    const mostrarViaja = () => { viaja.checked = estado.colchonViaja; };
    mostrarViaja();
    sincronizadores.push(mostrarViaja);
    viaja.addEventListener("change", () => { estado.colchonViaja = viaja.checked; guardar(); todo(); });

    const esc = $("#escenarios-botones");
    colchonData.escenarios.forEach((e) => {
      const b = el("button", { type: "button", class: "escenario", "data-esc": e.id });
      b.addEventListener("click", () => { estado.escenario = e.id; guardarLocal(); pintarEscenarios(); });
      esc.append(b);
    });

    const grid = $("#acciones-grid");
    colchonData.acciones.forEach((a) => {
      const k = claveMarca("col", a.id, "j");
      const card = el("div", { class: "accion", "data-tipo": a.tipo });
      card.innerHTML = `<p class="accion-tipo">${a.tipo}</p><h4>${a.titulo}</h4><p>${a.texto}</p>`;
      const b = el("button", { type: "button", class: "marca-persona", "data-marca": k, "aria-label": `${a.titulo}: hecho` }, "Hecho");
      b.addEventListener("click", () => { alternar(k); pintarAcciones(); });
      card.append(b);
      grid.append(card);
    });
  }

  function pintarAcciones() {
    document.querySelectorAll("#acciones-grid .accion").forEach((card) => {
      const b = card.querySelector("[data-marca]");
      const on = marcado(b.dataset.marca);
      b.setAttribute("aria-pressed", String(on));
      card.classList.toggle("hecha", on);
    });
  }

  function pintarEscenarios() {
    const escs = colchonData.escenarios;
    const sims = escs.map((e) => ({ e, s: simular(e) }));
    const hayDatos = sims[0].s.c.hayDatos;
    const maxMeses = Math.max(1, ...sims.map(({ s }) => (isFinite(s.c.mesesFalta) ? s.c.mesesFalta : 0)));
    const hasta = (x) => (x.fecha ? mesesEntre(hoy, x.fecha) : Infinity);
    const maxHasta = Math.max(1, ...sims.map(({ s }) => (isFinite(hasta(s)) ? hasta(s) : 0)));
    document.querySelectorAll("#escenarios-botones .escenario").forEach((b) => {
      const { e, s } = sims.find((x) => x.e.id === b.dataset.esc);
      const m = s.c.mesesFalta;
      let corto;
      if (!hayDatos) corto = e.detalle;
      else if (!conColchon()) corto = s.fecha ? `Alemania ${MESES[s.fecha.getMonth()].slice(0, 3)} ${s.fecha.getFullYear()}` : "No alcanza a ahorrar";
      else if (s.c.falta === 0) corto = "Colchón completo";
      else if (!isFinite(m)) corto = "No alcanza a ahorrar";
      else corto = `Colchón en ${Math.max(1, Math.ceil(m))} ${Math.ceil(m) <= 1 ? "mes" : "meses"}`;
      const ancho = !hayDatos ? 0 : !conColchon()
        ? (isFinite(hasta(s)) ? Math.max(4, (hasta(s) / maxHasta) * 100) : 0)
        : isFinite(m) ? Math.max(4, (m / maxMeses) * 100) : 0;
      b.innerHTML = `<span class="esc-nombre">${e.nombre}</span><span class="esc-corto">${corto}</span><span class="esc-barra" aria-hidden="true"><i style="width:${ancho}%"></i></span>`;
      b.setAttribute("aria-pressed", String(e.id === estado.escenario));
      b.classList.toggle("no-alcanza", hayDatos && (conColchon() ? !isFinite(m) : !s.fecha));
    });

    const caja = $("#escenario-resultado");
    const sel = sims.find((x) => x.e.id === estado.escenario) || sims[0];
    if (!hayDatos) {
      caja.innerHTML = `<p class="nota">${ld("Cuando anoten su economía, aquí aparece cuánto les queda al mes", "Cuando anotes tu economía, aquí aparece cuánto te queda al mes")}${conColchon() ? ", cuándo estaría listo el colchón" : ""} y desde cuándo ${ld("podrían", "podrías")} viajar en cada caso.</p>`;
      return;
    }
    const { c, fecha, extra } = sel.s;
    const base = sims[0].s;
    let compara = "";
    if (sel.e.id !== "hoy" && base.fecha && fecha) {
      const dif = Math.round(mesesEntre(fecha, base.fecha));
      if (dif > 0) compara = `${dif} ${dif === 1 ? "mes" : "meses"} antes que como están hoy.`;
    } else if (sel.e.id !== "hoy" && !base.fecha && fecha) compara = "Como están hoy no hay fecha posible: este camino la abre.";
    caja.innerHTML = `
      <div class="esc-cifras">
        <div class="esc-cifra"><span>${c.disp >= 0 ? "Les queda al mes" : "Les falta al mes"}</span><b class="${c.disp >= 0 ? "pos" : "neg"}">${pesos(Math.abs(c.disp))}</b></div>
        ${conColchon() ? `<div class="esc-cifra"><span>Colchón completo</span><b>${c.falta === 0 ? "Ya está" : c.listo ? mesAnio(c.listo) : "No llega"}</b></div>` : ""}
        <div class="esc-cifra"><span>Alemania, lo antes posible</span><b>${fecha ? mesAnio(fecha) : "—"}</b></div>
      </div>
      <p class="esc-explica">${sel.e.id === "hoy" ? "Con lo que ganan y gastan hoy." : `${sel.e.reemplaza ? `Entrarían ${pesos(c.ingreso)} al mes${ld(" entre los dos", "")}` : `Suma ${pesos(extra)} líquidos al mes`}${sel.e.pieza ? ` y cambia arriendo, gasto común y cuentas por una pieza de ${pesos(estado.colchonSueldos.pieza)}` : ""}.`} ${compara}
      ${fecha ? `<button type="button" class="boton-texto" id="usar-escenario">Usar ${mesAnio(fecha)} como fecha de viaje</button>` : ""}</p>`;
    const usar = $("#usar-escenario");
    if (usar) usar.addEventListener("click", () => {
      estado.viaje = { m: fecha.getMonth(), y: fecha.getFullYear() };
      guardar(); refrescarTodo();
      location.hash = "#inicio";
    });
  }

  const nombreMes = (d) => MESES[d.getMonth()].slice(0, 3);

  function pintarRegistro(c) {
    const movs = Object.entries(estado.movs || {})
      .filter(([, m]) => m && m.m)
      .map(([id, m]) => ({ id, ...m }))
      .sort((a, b) => String(b.f).localeCompare(String(a.f)) || b.id.localeCompare(a.id));

    // Barras: los últimos seis meses
    const meses = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const suma = movs.filter((m) => String(m.f).startsWith(clave)).reduce((s, m) => s + Number(m.m), 0);
      meses.push({ d, suma });
    }
    const pide = calcular().mensual;
    const objetivo = !c.hayDatos || c.disp <= 0 ? 0
      : conColchon() && c.etapa !== "alemania" ? c.disp
      : isFinite(pide) ? Math.min(pide, c.disp) : 0;
    const max = Math.max(objetivo, ...meses.map((m) => Math.abs(m.suma)), 1);
    $("#meses-barras").innerHTML = `
      <div class="barras" role="img" aria-label="Lo guardado en los últimos seis meses">
        ${objetivo ? `<span class="barras-meta" style="bottom:${(objetivo / max) * 100}%"><span>${pesos(objetivo)} al mes</span></span>` : ""}
        ${meses.map((m) => `
          <div class="barra-mes${m.d.getMonth() === hoy.getMonth() && m.d.getFullYear() === hoy.getFullYear() ? " este" : ""}">
            <span class="barra-valor">${m.suma ? pesos(m.suma) : ""}</span>
            <span class="barra-col"><i class="${m.suma < 0 ? "neg" : ""}" style="height:${(Math.abs(m.suma) / max) * 100}%"></i></span>
            <span class="barra-mes-nombre">${nombreMes(m.d)}</span>
          </div>`).join("")}
      </div>`;

    const cont = $("#movimientos");
    if (!movs.length) {
      cont.innerHTML = `<p class="nota">Todavía no hay nada anotado. Cada peso que guarden cuenta: anoten el primero.</p>`;
      return;
    }
    const verTodos = cont.dataset.todos === "1";
    const visibles = verTodos ? movs : movs.slice(0, 8);
    cont.innerHTML = "";
    const tira = el("div", { class: "tickets" });
    visibles.forEach((m) => {
      const [y, mm, dd] = String(m.f).split("-").map(Number);
      const fecha = y ? `${dd} ${MESES[mm - 1].slice(0, 3)}${y !== hoy.getFullYear() ? " " + y : ""}` : "";
      const tk = el("div", { class: "ticket" + (m.m < 0 ? " saca" : "") });
      tk.innerHTML = `<b>${m.m > 0 ? "+" : ""}${pesos(m.m)}</b><span>${escapar(m.q || "")}${fecha ? " · " + fecha : ""}</span>${m.n ? `<span class="ticket-nota">${escapar(m.n)}</span>` : ""}`;
      const borrar = el("button", { type: "button", class: "ticket-borrar", "aria-label": `Borrar ${pesos(m.m)} del ${fecha}` }, "×");
      borrar.addEventListener("click", () => {
        if (!borrar.classList.contains("seguro")) {
          borrar.classList.add("seguro"); borrar.textContent = "¿Borrar?";
          setTimeout(() => { if (borrar.isConnected) { borrar.classList.remove("seguro"); borrar.textContent = "×"; } }, 3500);
          return;
        }
        delete estado.movs[m.id]; guardar(); todo();
      });
      tk.append(borrar);
      tira.append(tk);
    });
    cont.append(tira);
    if (movs.length > 8) {
      const b = el("button", { type: "button", class: "boton-texto" }, verTodos ? "Ver menos" : `Ver los ${movs.length}`);
      b.addEventListener("click", () => { cont.dataset.todos = verTodos ? "" : "1"; pintarRegistro(colchon()); });
      cont.append(b);
    }
  }

  function pintarColchon() {
    const c = colchon();
    $("#colchon-visor").innerHTML = htmlVisorColchon(c, true);
    const etapas = enFamilia() ? etapasAhorro() : colchonData.etapas;
    const idx = enFamilia() ? etapas.findIndex((e) => e.id === etapaAhorro(c, calcular())) : c.etapa ? ETAPAS.indexOf(c.etapa) : -1;
    $("#etapas-linea").style.gridTemplateColumns = etapas.length === 4 ? "" : `repeat(${etapas.length}, minmax(5.4rem, 1fr))`;
    $("#etapas-linea").innerHTML = etapas.map((e, i) => `
      <li class="etapa${idx > i ? " lista" : ""}${idx === i ? " actual" : ""}">
        <span class="punto">${CHECK}</span>
        <span class="etapa-nombre">${e.nombre}</span>
        <span class="etapa-corto">${t(e.corto)}</span>
      </li>`).join("");
    const actual = etapas[idx];
    $("#etapa-texto").innerHTML = actual ? t(actual.texto) : ld("Anoten su economía para saber en qué etapa están.", "Anota tu economía para saber en qué etapa estás.");
    pintarEscenarios();
    pintarRegistro(c);
    $("#ritmo-real").innerHTML = htmlRitmo(true);
    const usar = $("#usar-ritmo");
    if (usar) usar.addEventListener("click", () => {
      const f = proyeccionReal().fecha;
      estado.viaje = { m: f.getMonth(), y: f.getFullYear() };
      guardar(); refrescarTodo(); location.hash = "#inicio";
    });
    // Cada largo de colchón con la fecha de Alemania que deja
    const guardado = estado.colchonMeses;
    document.querySelectorAll("#meses-colchon button").forEach((b) => {
      const m = Number(b.dataset.meses);
      estado.colchonMeses = m;
      const sim = simular({});
      estado.colchonMeses = guardado;
      b.innerHTML = `${m} ${m === 1 ? "mes" : "meses"}<small>${sim.c.hayDatos ? (sim.fecha ? `Alemania ${MESES[sim.fecha.getMonth()].slice(0, 3)} ${sim.fecha.getFullYear()}` : "sin fecha") : ""}</small>`;
    });
    pintarAcciones();
  }

  /* ---------- Anotar en el colchón ---------- */
  let movTipo = "mas";
  let movQuien = 2;
  function montarDialogo() {
    const d = $("#dialogo-mov");
    const quien = $("#dm-quien");
    const nombres = N() === 2 ? [...plan.personas, "Los dos"] : [...plan.personas];
    if (N() === 1) movQuien = 0;
    nombres.forEach((n, i) => {
      const b = el("button", { type: "button", "data-quien": i }, n);
      b.addEventListener("click", () => { movQuien = i; marcarQuien(); });
      quien.append(b);
    });
    const marcarQuien = () => quien.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.quien) === movQuien)));
    const marcarTipo = () => d.querySelectorAll("[data-tipo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tipo === movTipo)));
    d.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { movTipo = b.dataset.tipo; marcarTipo(); }));
    const monto = $("#dm-monto");
    monto.addEventListener("input", () => { const v = soloDigitos(monto.value); monto.value = v ? v.toLocaleString("es-CL") : ""; });

    document.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-anotar]");
      if (!b) return;
      movTipo = "mas"; marcarTipo(); marcarQuien();
      monto.value = ""; $("#dm-nota").value = ""; $("#dm-error").textContent = "";
      $("#dm-fecha").value = isoLocal(new Date());
      if (d.showModal) d.showModal(); else d.setAttribute("open", "");
      setTimeout(() => monto.focus(), 50);
    });
    $("#dm-cancelar").addEventListener("click", () => d.close());
    d.addEventListener("click", (ev) => { if (ev.target === d) d.close(); });
    $("#form-mov").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = soloDigitos(monto.value);
      if (!v) { $("#dm-error").textContent = "Escriban un monto."; monto.focus(); return; }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      estado.movs[id] = {
        f: $("#dm-fecha").value || isoLocal(new Date()),
        m: movTipo === "mas" ? v : -v,
        q: nombres[movQuien],
        n: $("#dm-nota").value.trim()
      };
      guardar(); todo();
      d.close();
      avisoBreve(movTipo === "mas" ? `Anotado: +${pesos(v)} al colchón` : `Anotado: ${pesos(-v)} del colchón`);
    });
  }

  let relojAviso;
  function avisoBreve(texto) {
    let n = $("#aviso-breve");
    if (!n) { n = el("p", { id: "aviso-breve", class: "aviso-breve", role: "status" }); document.body.append(n); }
    n.textContent = texto;
    n.classList.add("visible");
    clearTimeout(relojAviso);
    relojAviso = setTimeout(() => n.classList.remove("visible"), 2600);
  }

  /* ---------- Ruta ---------- */
  const claveMarca = (...p) => p.join(".");
  const marcado = (k) => Boolean(estado.marcas[k]);
  function alternar(k) { estado.marcas[k] = !estado.marcas[k]; if (!estado.marcas[k]) delete estado.marcas[k]; guardar(); }

  function tareaHecha(est, t) {
    if (t.juntos) return marcado(claveMarca(est.id, t.id, "j"));
    return plan.personas.every((_, i) => marcado(claveMarca(est.id, t.id, i)));
  }
  const estacionLista = (est) => est.tareas.every((t) => tareaHecha(est, t));

  function fechaEstacion(est) {
    if (est.offset == null) return { texto: "Ahora", pasada: false };
    const d = sumarMeses(fechaViaje(), est.offset);
    const etiqueta = est.offset === 0 ? `Llegada: ${mesAnio(d)}` : mesAnio(d);
    return { texto: etiqueta, pasada: d < hoy && !estacionLista(est), fecha: d };
  }

  const CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="#182638" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';

  function pintarLinea() {
    const ol = $("#linea");
    ol.innerHTML = "";
    plan.ruta.forEach((est) => {
      const f = fechaEstacion(est);
      const li = el("li", {
        class: ["parada", est.id === estado.estacion && "actual", estacionLista(est) && "lista", f.pasada && "pasada"].filter(Boolean).join(" ")
      });
      const b = el("button", { type: "button", "aria-current": est.id === estado.estacion ? "step" : false },
        `<span class="punto">${CHECK}</span><span><span class="parada-nombre">${est.nombre}</span><span class="parada-fecha">${f.texto}</span></span>`);
      b.addEventListener("click", () => { estado.estacion = est.id; guardarLocal(); pintarLinea(); pintarEstacion(); });
      li.append(b);
      ol.append(li);
    });
  }

  function pintarEstacion() {
    const panel = $("#estacion-panel");
    const i = plan.ruta.findIndex((e) => e.id === estado.estacion);
    const est = plan.ruta[i] || plan.ruta[0];
    const f = fechaEstacion(est);
    panel.innerHTML = "";
    panel.append(
      el("h3", {}, est.nombre),
      el("span", { class: "estacion-cuando" + (f.pasada ? " pasada" : "") }, f.pasada ? `Atrasado: era en ${f.texto}` : f.texto),
      el("p", { class: "estacion-detalle" }, t(est.detalle))
    );
    const tareas = el("div", { class: "tareas" });
    est.tareas.forEach((tarea) => {
      const fila = el("div", { class: "tarea" + (tareaHecha(est, tarea) ? " hecha" : "") });
      fila.append(el("span", { class: "tarea-texto" }, t(tarea.texto)));
      const marcas = el("div", { class: "marcas" });
      const quienes = tarea.juntos ? [["j", "Listo"]] : plan.personas.map((p, idx) => [idx, p]);
      quienes.forEach(([idx, nombre]) => {
        const k = claveMarca(est.id, tarea.id, idx);
        const b = el("button", { type: "button", class: "marca-persona", "aria-pressed": String(marcado(k)) }, nombre);
        b.setAttribute("aria-label", `${t(tarea.texto)}: ${tarea.juntos ? "listo" : nombre}`);
        b.addEventListener("click", () => { alternar(k); pintarLinea(); pintarEstacion(); pintarViaje(); });
        marcas.append(b);
      });
      fila.append(marcas);
      tareas.append(fila);
    });
    panel.append(tareas);

    const nav = el("div", { class: "estacion-nav" });
    const ant = el("button", { type: "button", class: "boton-texto", disabled: i <= 0 }, "Etapa anterior");
    const sig = el("button", { type: "button", class: "boton-texto", disabled: i >= plan.ruta.length - 1 }, "Siguiente etapa");
    ant.addEventListener("click", () => { estado.estacion = plan.ruta[i - 1].id; guardarLocal(); pintarLinea(); pintarEstacion(); });
    sig.addEventListener("click", () => { estado.estacion = plan.ruta[i + 1].id; guardarLocal(); pintarLinea(); pintarEstacion(); });
    nav.append(ant, sig);
    panel.append(nav);
  }

  /* ---------- Dinero ---------- */
  function montarControles() {
    const c = plan.costos;

    document.querySelectorAll("[data-persona]").forEach((n) => { n.textContent = plan.personas[Number(n.dataset.persona)]; });

    const seg = $("#colchones");
    plan.colchones.forEach((x) => {
      const b = el("button", { type: "button", "data-id": x.id }, `${x.nombre}<small>${euros(x.eur)}</small>`);
      b.addEventListener("click", () => { estado.colchon = x.id; guardar(); marcarColchon(); todo(); });
      seg.append(b);
    });
    const marcarColchon = () => seg.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.id === estado.colchon)));
    marcarColchon();
    sincronizadores.push(marcarColchon);

    const campoPesos = (id, get, set) => {
      const inp = $(id);
      const mostrar = () => { const v = get(); inp.value = v ? v.toLocaleString("es-CL") : ""; };
      mostrar();
      sincronizadores.push(mostrar);
      inp.addEventListener("input", () => { set(soloDigitos(inp.value)); guardar(); todo(); });
      inp.addEventListener("blur", mostrar);
    };
    campoPesos("#ahorro0", () => estado.ahorro[0], (v) => { estado.ahorro[0] = v; });
    campoPesos("#ahorro1", () => estado.ahorro[1], (v) => { estado.ahorro[1] = v; });
    campoPesos("#tc", () => estado.tc, (v) => { estado.tc = v || plan.tipoCambio.eur; });

    const rango = (id, conf, clave) => {
      const r = $(id), out = $(id + "-out");
      r.min = conf.min; r.max = conf.max; r.value = estado[clave];
      out.textContent = pesos(estado[clave]);
      r.oninput = () => { estado[clave] = Number(r.value); out.textContent = pesos(estado[clave]); guardar(); todo(); };
    };
    const ponerPasaje = () => {
      rango("#pasaje", estado.soloIda ? c.pasajeIda : c.pasaje, estado.soloIda ? "pasajeIda" : "pasaje");
      $("#pasaje-tipo").textContent = estado.soloIda ? "Pasaje solo de ida" : "Pasaje ida y vuelta";
      $("#pasaje-ayuda").textContent = estado.soloIda
        ? `Más barato ahora, pero la embajada pide €${plan.embajada.extraSinRegreso.toLocaleString("es-CL")} extra en la cuenta. Esa plata sigue siendo suya y sirve para comprar la vuelta cuando decidan.`
        : "La embajada recomienda comprarlo después de tener la cita. Busquen uno con cambio de fecha.";
      document.querySelectorAll("#tipo-pasaje button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.ida === "1") === estado.soloIda)));
    };
    document.querySelectorAll("#tipo-pasaje button").forEach((b) => b.addEventListener("click", () => {
      estado.soloIda = b.dataset.ida === "1"; guardar(); ponerPasaje(); todo();
    }));
    ponerPasaje();
    const ponerSeguro = () => rango("#seguro", c.seguro, "seguro");
    ponerSeguro();
    sincronizadores.push(ponerPasaje, ponerSeguro);

    const pp = $("#pasaporte-check");
    const mostrarPp = () => { pp.checked = estado.pasaporte; };
    mostrarPp();
    sincronizadores.push(mostrarPp);
    pp.addEventListener("change", () => { estado.pasaporte = pp.checked; guardar(); todo(); });
  }

  function pintarDinero(r) {
    $("#colchon-texto").textContent = t(plan.colchones.find((x) => x.id === estado.colchon).texto);
    const caja = $("#resultado");
    const p = plan.personas;
    const imposible = !isFinite(r.mensual);

    let titular;
    if (imposible) titular = "Con esta fecha no alcanzan los plazos. Muevan el viaje unos meses más adelante.";
    else if (r.mensual === 0) titular = "Ya tienen lo necesario. Ahora a cuidar que no baje.";
    else titular = `Meta para viajar en ${mesAnio(r.V)}: ${millones(r.meta)}${ld(" entre los dos", "")}.`;

    const gastoBarra = r.gastoTotal;
    const congBarra = r.congelado * N();
    const colchonBarra = Math.max(0, r.colchonPersona * N() - congBarra);

    const persona = (i) => r.porPersona[i] === 0 ? `${p[i]} ya tiene su parte` : `${p[i]}: ${pesos(r.porPersona[i])}`;
    const desde = r.empiezaDespues ? `desde ${mesAnio(r.S)}, cuando el colchón esté completo,` : "desde ahora";

    let porcentaje = "";
    const c = colchon();
    if (c.hayDatos && !imposible && r.mensual > 0) {
      const alcanza = c.disp >= r.mensual;
      porcentaje = `<div class="aviso">Ese ahorro es el <strong>${Math.round((r.mensual / c.ingreso) * 100)}%</strong> de lo que ${ld("ganan juntos", "ganas")}. ${alcanza
        ? `Con lo que ${ld("les", "te")} queda después de los gastos, alcanza.`
        : `Hoy ${ld("les", "te")} quedan ${pesos(Math.max(0, c.disp))} al mes después de los gastos: en la ventana <a href="#economia">El colchón</a> está la fecha más cercana que ${ld("pueden", "puedes")} sostener.`}</div>`;
    }

    const plegado = caja.querySelector(".pliegue-desglose");
    const desgloseAbierto = Boolean(plegado && plegado.open);
    caja.innerHTML = `
      <h3>${titular}</h3>
      ${imposible ? "" : `
      <div class="fases">
        <div class="fase">
          <span class="fase-monto">${pesos(r.mensual)}</span>
          <p>al mes${ld(" entre los dos", "")}, ${desde} hasta ${mesAnio(r.D2)}. ${plan.personas.map((_, i) => persona(i)).join(". ")}.</p>
        </div>
        <div class="fase" style="border-color: var(--suyo)">
          <span class="fase-monto">${pesos(r.congelado)}</span>
          <p>en ${ld("la cuenta de cada uno", "tu cuenta")} en ${mesAnio(r.F)}, sin tocarlos hasta la cita. ${r.fondosListos ? "Ya los tienen." : "Es el hito más importante del plan."}</p>
        </div>
      </div>`}
      ${porcentaje}
      <div class="barra-dinero" role="img" aria-label="Se gasta ${pesos(gastoBarra)}, queda congelado ${pesos(congBarra)} y colchón extra ${pesos(colchonBarra)}">
        <span class="b-gasto" style="flex-grow:${gastoBarra}"></span>
        <span class="b-congelado" style="flex-grow:${congBarra}"></span>
        <span class="b-colchon" style="flex-grow:${colchonBarra}"></span>
      </div>
      <div class="leyenda">
        <span><i style="background:var(--gasto)"></i>Se gasta antes de viajar: ${pesos(gastoBarra)}</span>
        <span class="leyenda-grupo">${ld("Llevan", "Llevas")} para vivir allá: ${pesos(congBarra + colchonBarra)}, de eso:</span>
        <span><i style="background:var(--suyo)"></i>congelado desde ${mesAnio(r.F)}: ${pesos(congBarra)}</span>
        ${colchonBarra > 0 ? `<span><i style="background:var(--suyo-claro)"></i>resto del colchón: ${pesos(colchonBarra)}</span>` : ""}
      </div>
      <details class="pliegue pliegue-desglose"${desgloseAbierto ? " open" : ""}>
        <summary><h4 class="pliegue-titulo">El desglose, concepto por concepto</h4><span class="pliegue-resumen">Visa, seguro, pasaje, documentos y lo que ${ld("llevan", "llevas")}${ld(", por persona y entre los dos", "")}.</span>${PLIEGUE_ACCION}</summary>
        <div class="pliegue-cuerpo">
      <table class="desglose">
        <thead><tr><th>Concepto</th><th>Por persona</th><th>${ld("Los dos", "Total")}</th></tr></thead>
        <tbody>
          <tr class="grupo"><td colspan="3">Se gasta antes de viajar</td></tr>
          <tr><td>Arancel de visa (€${plan.embajada.arancel})</td><td>${pesos(r.visa)}</td><td>${pesos(r.visa * N())}</td></tr>
          <tr><td>Seguro 12 meses</td><td>${pesos(estado.seguro)}</td><td>${pesos(estado.seguro * N())}</td></tr>
          <tr><td>${estado.soloIda ? "Pasaje solo de ida" : "Pasaje ida y vuelta"}</td><td>${pesos(r.pasaje)}</td><td>${pesos(r.pasaje * N())}</td></tr>
          <tr><td>Fotos, copias y traducciones</td><td>${pesos(plan.costos.documentos)}</td><td>${pesos(plan.costos.documentos * N())}</td></tr>
          ${estado.pasaporte ? `<tr><td>Pasaporte (solo uno)</td><td>—</td><td>${pesos(plan.costos.pasaporte)}</td></tr>` : ""}
          <tr class="grupo"><td colspan="3">${ld("Llevan para vivir allá", "Llevas para vivir allá")}</td></tr>
          <tr><td>Solvencia sin reserva de alojamiento${estado.soloIda ? " y sin pasaje de vuelta" : ""} (€${r.pruebaEur.toLocaleString("es-CL")} + 10% por el euro)</td><td>${pesos(r.congelado)}</td><td>${pesos(r.congelado * N())}</td></tr>
          ${r.colchonPersona > r.congelado ? `<tr><td>Resto del colchón</td><td>${pesos(r.colchonPersona - r.congelado)}</td><td>${pesos((r.colchonPersona - r.congelado) * N())}</td></tr>` : ""}
          <tr class="total"><td>Meta (se gasta + ${ld("llevan", "llevas")})</td><td>${pesos(r.meta / N())}</td><td>${pesos(r.meta)}</td></tr>
          ${r.actual > 0 ? `<tr><td>Ya ahorrado</td><td></td><td>${pesos(r.actual)}</td></tr><tr class="total"><td>Falta</td><td></td><td>${pesos(Math.max(0, r.meta - r.actual))}</td></tr>` : ""}
        </tbody>
      </table>
        </div>
      </details>
      <p class="nota">El colchón de Santiago no entra en esta cuenta: se queda como respaldo aquí.</p>`;
  }

  /* ---------- Carpeta ---------- */
  function pintarCarpeta() {
    const grid = $("#carpeta-grid");
    grid.innerHTML = "";
    plan.carpeta.forEach((d) => {
      const completo = plan.personas.every((_, i) => marcado(claveMarca("doc", d.id, i)));
      const card = el("div", { class: "doc" + (completo ? " completo" : "") });
      const det = el("details", {});
      det.innerHTML = `<summary><span class="doc-nombre">${d.nombre}</span><span class="doc-corto" ${vivo(d.corto)}>${t(d.corto)}</span></summary><p class="doc-detalle" ${vivo(d.detalle)}>${t(d.detalle)}</p>`;
      card.append(det);
      const marcas = el("div", { class: "marcas" });
      plan.personas.forEach((nombre, i) => {
        const k = claveMarca("doc", d.id, i);
        const b = el("button", { type: "button", class: "marca-persona", "aria-pressed": String(marcado(k)), "aria-label": `${d.nombre}: ${nombre}` }, nombre);
        b.addEventListener("click", () => {
          alternar(k);
          b.setAttribute("aria-pressed", String(marcado(k)));
          card.classList.toggle("completo", plan.personas.every((_, j) => marcado(claveMarca("doc", d.id, j))));
          resumenCarpeta();
        });
        marcas.append(b);
      });
      card.append(marcas);
      grid.append(card);
    });
    resumenCarpeta();
  }
  function resumenCarpeta() {
    const listos = plan.carpeta.filter((d) => plan.personas.every((_, i) => marcado(claveMarca("doc", d.id, i)))).length;
    $("#carpeta-resumen").textContent = `${plan.carpeta.length} documentos para la cita; ${listos === 0 ? "ninguno listo todavía" : listos === 1 ? "1 listo" : `${listos} listos`}${N() > 1 ? " para los dos" : ""}.`;
  }

  /* ---------- Ciudades ---------- */
  function montarCiudades() {
    const sel = $("#ciudad-selector");
    ciudades.ciudades.forEach((c) => {
      const b = el("button", { type: "button", role: "tab", id: "tab-" + c.id }, c.nombre);
      b.addEventListener("click", () => { estado.ciudad = c.id; guardar(); marcar(); todo(); });
      sel.append(b);
    });
    const marcar = () => sel.querySelectorAll("button").forEach((o) => o.setAttribute("aria-selected", String(o.id === "tab-" + estado.ciudad)));
    marcar();
    const ing = $("#ingreso-escenario");
    ciudades.ingresos.forEach((x) => ing.append(el("option", { value: x.id }, `${x.nombre} (≈ ${euros(x.eur)} líquidos)`)));
    const mostrarIng = () => { ing.value = ingresoElegido().id; };
    mostrarIng();
    sincronizadores.push(marcar, mostrarIng);
    ing.addEventListener("change", () => { estado.ingresoEscenario = ing.value; guardar(); todo(); });
    $("#ciudades-nota").textContent = ciudades.nota + t(" Ingresos con el sueldo mínimo de 2027 ({{hora2027}} la hora).");
  }

  function medidor(nombre, valor) {
    const barras = Array.from({ length: 5 }, (_, i) => `<i class="${i < valor ? "on" : ""}"></i>`).join("");
    return `<div class="medidor"><span>${nombre}</span><span class="medidor-barras" role="img" aria-label="${valor} de 5">${barras}</span></div>`;
  }

  const TRAMOS = [
    ["vivienda", "Arriendo"],
    ["comida", "Comida"],
    ["transporte", "Transporte"],
    ["otros", "Otros"]
  ];

  /* Solo están los escenarios del grupo (de una o de dos personas); si el guardado es del otro tipo, se usa el primero. */
  const ingresoElegido = () => ciudades.ingresos.find((x) => x.id === estado.ingresoEscenario) || ciudades.ingresos[0];

  function pintarCiudad() {
    const c = ciudades.ciudades.find((x) => x.id === estado.ciudad) || ciudades.ciudades[0];
    const ing = ingresoElegido();
    const g = c.gastos;
    const gasto = g.vivienda + g.comida + g.transporte + g.otros;
    const diff = ing.eur - gasto;
    const total = Math.max(gasto, ing.eur);
    const pct = (v) => (v / total) * 100;
    const tc = estado.tc || plan.tipoCambio.eur;

    const segmentos = TRAMOS.map(([k, nombre]) => {
      const v = g[k];
      return `<span class="tramo t-${k}" style="width:${pct(v)}%" title="${nombre}: ${euros(v)}">${pct(v) >= 13 ? `<b>${nombre}</b>` : ""}</span>`;
    }).join("");
    const resto = diff >= 0
      ? `<span class="tramo t-sobra" style="width:${pct(diff)}%" title="${ld("Les sobra", "Te sobra")}: ${euros(diff)}">${pct(diff) >= 13 ? `<b>${ld("Les sobra", "Te sobra")}</b>` : ""}</span>`
      : "";
    const marcaSueldo = diff < 0 ? `<span class="marca-sueldo" style="left:${pct(ing.eur)}%"><span>Hasta aquí alcanza el sueldo</span></span>` : "";

    const filas = TRAMOS.map(([k, nombre]) =>
      `<tr><td><i class="punto-color t-${k}"></i>${nombre}</td><td>${euros(g[k])}</td><td>${Math.round((g[k] / ing.eur) * 100)}%</td></tr>`).join("");

    document.querySelectorAll("#ciudad-selector button").forEach((b) => b.setAttribute("aria-selected", String(b.id === "tab-" + c.id)));
    $("#ciudad-panel").setAttribute("aria-labelledby", "tab-" + c.id);
    $("#ciudad-panel").innerHTML = `
      <div>
        <h3>${c.nombre}</h3>
        <p class="ciudad-rubros">${c.rubros}</p>
        <p>${c.texto}</p>
        <div class="medidores">
          ${medidor("Fácil sin alemán", c.sinAleman)}
          ${medidor(ld("Trabajo para su perfil", "Trabajo para tu perfil"), c.trabajo)}
          <p class="nota">${ld("Más rayitas llenas = mejor para ustedes.", "Más rayitas llenas = mejor para ti.")}</p>
        </div>
        <p class="colchon-ciudad">${ld("Lo que llevan", "Lo que llevas")} para vivir allá (${ctx.llevan} ≈ ${ctx.llevanEur}) ${ld("les", "te")} alcanza para unos <strong>${(((calcular().colchonPersona * N()) / tc) / gasto).toLocaleString("es-CL", { maximumFractionDigits: 1 })} meses</strong> en ${c.nombre} sin trabajar.</p>
        ${c.pieza ? `<p class="nota">Una pieza en piso compartido cuesta en promedio ${euros(c.pieza)} al mes por persona.</p>` : `<p class="nota">El alojamiento de personal suele descontarse del sueldo a un precio mucho menor que un arriendo.</p>`}
      </div>
      <div class="balance">
        <h4>${ld("¿Les alcanza el sueldo?", "¿Te alcanza el sueldo?")}</h4>
        <p class="balance-explica">${diff >= 0
          ? `La barra completa es todo lo que ${ld("ganan los dos", "ganas")} en un mes (${euros(ing.eur)}). Los tramos rojizos son lo que se va en vivir; el verde es lo que ${ld("les", "te")} queda.`
          : `La barra son los gastos del mes. La línea punteada marca lo que ${ld("ganan", "ganas")} (${euros(ing.eur)}): todo lo que queda a la derecha de la línea es plata que falta.`}</p>
        <div class="sueldo-barra${diff < 0 ? " pasado" : ""}" role="img" aria-label="${ld("Ganan", "Ganas")} ${euros(ing.eur)}, ${ld("gastan", "gastas")} ${euros(gasto)}, ${diff >= 0 ? ld("les sobra ", "te sobra ") + euros(diff) : ld("les falta ", "te falta ") + euros(-diff)}">
          ${segmentos}${resto}${marcaSueldo}
        </div>
        <table class="recibo">
          <thead><tr><th>En qué se va</th><th>Al mes</th><th>Del sueldo</th></tr></thead>
          <tbody>
            ${filas}
            <tr class="total"><td>Total gastos</td><td>${euros(gasto)}</td><td>${Math.round((gasto / ing.eur) * 100)}%</td></tr>
          </tbody>
        </table>
        <p class="veredicto ${diff >= 0 ? "bien" : "mal"}">${diff >= 0
          ? `${ld("Les sobran", "Te sobran")} cerca de ${euros(diff)} al mes (≈ ${pesos(diff * tc)}) para ahorrar o viajar.`
          : `${ld("Les faltan", "Te faltan")} cerca de ${euros(-diff)} al mes (≈ ${pesos(-diff * tc)}). Así se gastaría el colchón: ${ld("busquen", "busca")} más horas o una ciudad más barata.`}</p>
      </div>`;
  }

  /* ---------- Lo próximo ---------- */
  function pendientes(est) {
    const out = [];
    est.tareas.forEach((tarea) => {
      if (tareaHecha(est, tarea)) return;
      const faltan = tarea.juntos ? [] : plan.personas.filter((_, i) => !marcado(claveMarca(est.id, tarea.id, i)));
      out.push({ tarea, faltan });
    });
    return out;
  }

  /* ---------- Economía de cada uno ---------- */
  function montarEconomia() {
    document.querySelectorAll("[data-eco]").forEach((inp) => {
      const k = inp.dataset.eco;
      const mostrar = () => { const v = (estado.economia || {})[k]; inp.value = v ? Number(v).toLocaleString("es-CL") : ""; };
      mostrar();
      sincronizadores.push(mostrar);
      inp.addEventListener("input", () => { estado.economia = estado.economia || {}; estado.economia[k] = soloDigitos(inp.value); guardar(); todo(); });
      inp.addEventListener("blur", mostrar);
    });
    const botones = document.querySelectorAll("#reparto button");
    const marcar = () => botones.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.reparto === estado.reparto)));
    botones.forEach((b) => b.addEventListener("click", () => { estado.reparto = b.dataset.reparto; guardar(); marcar(); todo(); }));
    marcar();
    sincronizadores.push(marcar);
    pintarSemana(); pintarGastosCasa(); pintarMesesEco();
    sincronizadores.push(pintarSemana, pintarGastosCasa, pintarMesesEco);
  }

  /* Un campo de pesos que se formatea al salir y no se repinta mientras se escribe. */
  function campoPesos({ valor, alCambiar, etiqueta, placeholder = "", cero = false }) {
    const lab = document.createElement("label");
    lab.innerHTML = `<span>${etiqueta}</span><span class="campo-pesos"><input type="text" inputmode="numeric" autocomplete="off" placeholder="${attr(placeholder)}"></span>`;
    const inp = lab.querySelector("input");
    // En un mes anotado, un 0 escrito a propósito se muestra; en los montos de siempre, 0 es «vacío».
    const mostrar = (v) => { inp.value = anotado(v) && Number(v) ? Number(v).toLocaleString("es-CL") : (cero && anotado(v) ? "0" : ""); };
    mostrar(valor);
    inp.addEventListener("input", () => alCambiar(inp.value.trim() === "" ? "" : soloDigitos(inp.value)));
    inp.addEventListener("blur", () => mostrar(inp.value.trim() === "" ? "" : soloDigitos(inp.value)));
    return lab;
  }
  const cambioEco = () => { guardar(); todo(); };

  /* ----- La semana de cada uno ----- */
  const TIPOS_ACT = {
    trabajo: { nombre: "Trabajo", monto: "Sueldo líquido al mes", nuevo: "Trabajo" },
    estudio: { nombre: "Estudio", monto: "Lo que cuesta al mes (si cuesta)", nuevo: "Estudio" },
    otro: { nombre: "Otra cosa", monto: null, nuevo: "Otra cosa" }
  };
  const HORAS_SEMANA = 168, SUENO = 56;
  let ecoEditando = null; // id de la actividad abierta, solo en esta pantalla

  function pintarSemana() {
    const caja = $("#eco-semana");
    if (!caja) return;
    caja.innerHTML = "";
    [0, 1].filter(activa).forEach((i) => {
      const bloque = document.createElement("div");
      bloque.className = "sem-persona";
      bloque.dataset.p = i;
      bloque.innerHTML = `
        ${N() > 1 ? `<h4 class="sem-nombre">${escapar(plan.personas[i])}</h4>` : ""}
        <div class="sem-vivo"></div>
        <div class="sem-editor"></div>
        <div class="sem-agregar">${Object.entries(TIPOS_ACT).map(([t, x]) => `<button type="button" data-agregar="${t}">+ ${x.nuevo}</button>`).join("")}</div>`;
      caja.appendChild(bloque);
      bloque.querySelectorAll("[data-agregar]").forEach((btn) => btn.addEventListener("click", () => {
        const tipo = btn.dataset.agregar;
        const id = nuevoId();
        const orden = listaActividades(i).length;
        estado.actividades[id] = { p: i, tipo, nombre: "", horas: tipo === "trabajo" ? 45 : tipo === "estudio" ? 20 : 5, monto: 0, orden };
        ecoEditando = id;
        cambioEco();
        pintarSemana();
        const n = caja.querySelector(`.sem-editor input[data-campo="nombre"]`);
        if (n) n.focus();
      }));
      pintarSemanaVivo(i);
      pintarEditor(i);
    });
  }

  function pintarSemanaVivo(i) {
    const bloque = document.querySelector(`#eco-semana .sem-persona[data-p="${i}"]`);
    if (!bloque) return;
    const acts = listaActividades(i);
    const usadas = acts.reduce((t, a) => t + (Number(a.horas) || 0), 0);
    const libres = HORAS_SEMANA - SUENO - usadas;
    const ancho = (h) => `${(Math.max(0, h) / HORAS_SEMANA) * 100}%`;
    const eco = economia();
    const trabajos = acts.filter((a) => a.tipo === "trabajo");
    const sueldo = trabajos.reduce((t, a) => t + (Number(a.monto) || 0), 0);
    const resumen = !acts.length
      ? ld("Todavía nada anotado.", "Todavía nada anotado.")
      : `${trabajos.length ? `${pesos(sueldo)} al mes${trabajos.length > 1 ? ` en ${trabajos.length} trabajos` : ""}` : "Sin trabajo anotado"}${eco.registros[i] && eco.registros[i].length ? ` · promedio real ${pesos(eco.sueldo[i])}` : ""}. ${libres >= 0 ? `Quedan ${Math.round(libres)} h libres a la semana.` : `Se pasa por ${Math.round(-libres)} h de las que hay en una semana.`}`;
    bloque.querySelector(".sem-vivo").innerHTML = `
      <div class="sem-barra${libres < 0 ? " pasada" : ""}" role="img" aria-label="Semana: ${Math.round(usadas)} horas ocupadas, ${Math.max(0, Math.round(libres))} libres, ${SUENO} para dormir">
        <span class="sem-sueno" style="width:${ancho(SUENO)}" title="Dormir, 8 h al día"></span>
        ${acts.map((a) => `<span class="sem-${a.tipo}" style="width:${ancho(Number(a.horas) || 0)}" title="${attr(a.nombre || TIPOS_ACT[a.tipo].nombre)}: ${Number(a.horas) || 0} h"></span>`).join("")}
      </div>
      <p class="sem-resumen">${resumen}</p>
      ${acts.length ? `<div class="sem-chips">${acts.map((a) => `
        <button type="button" class="sem-chip sem-chip-${a.tipo}" data-act="${a.id}" aria-expanded="${ecoEditando === a.id}">
          <b>${escapar(a.nombre || TIPOS_ACT[a.tipo].nombre)}</b>
          <span>${Number(a.horas) || 0} h${a.tipo !== "otro" && Number(a.monto) ? ` · ${pesos(Number(a.monto))}` : ""}</span>
        </button>`).join("")}</div>` : ""}`;
    bloque.querySelectorAll("[data-act]").forEach((btn) => btn.addEventListener("click", () => {
      ecoEditando = ecoEditando === btn.dataset.act ? null : btn.dataset.act;
      pintarSemanaVivo(i); pintarEditor(i);
    }));
  }

  function pintarEditor(i) {
    const bloque = document.querySelector(`#eco-semana .sem-persona[data-p="${i}"]`);
    if (!bloque) return;
    const caja = bloque.querySelector(".sem-editor");
    caja.innerHTML = "";
    const a = ecoEditando && estado.actividades[ecoEditando];
    if (!a || a.p !== i) return;
    const id = ecoEditando;
    const tipo = TIPOS_ACT[a.tipo];
    const f = document.createElement("div");
    f.className = "sem-ficha";
    f.innerHTML = `
      <label><span>${a.tipo === "trabajo" ? "Dónde o qué" : a.tipo === "estudio" ? "Qué estudia" : "Qué es"}</span><input type="text" data-campo="nombre" maxlength="40" value="${attr(a.nombre || "")}" placeholder="${a.tipo === "trabajo" ? "Ej.: cafetería" : a.tipo === "estudio" ? "Ej.: alemán, carrera" : "Ej.: cuidar a alguien"}"></label>
      <label><span>Horas a la semana</span><input type="number" inputmode="numeric" min="0" max="112" data-campo="horas" value="${Number(a.horas) || 0}"></label>`;
    if (tipo.monto) f.appendChild(campoPesos({ valor: a.monto, etiqueta: tipo.monto, alCambiar: (v) => { a.monto = Number(v) || 0; cambioEco(); pintarSemanaVivo(i); } }));
    f.insertAdjacentHTML("beforeend", `<div class="sem-ficha-pie"><button type="button" class="enlace-boton" data-quitar>Quitar</button><button type="button" class="boton boton-claro" data-listo>Listo</button></div>`);
    caja.appendChild(f);
    f.querySelector('[data-campo="nombre"]').addEventListener("input", (e) => { a.nombre = e.target.value; guardar(); pintarSemanaVivo(i); });
    f.querySelector('[data-campo="horas"]').addEventListener("input", (e) => { a.horas = Math.max(0, Math.min(112, Number(e.target.value) || 0)); cambioEco(); pintarSemanaVivo(i); });
    f.querySelector("[data-quitar]").addEventListener("click", () => { delete estado.actividades[id]; ecoEditando = null; cambioEco(); pintarSemana(); });
    f.querySelector("[data-listo]").addEventListener("click", () => { ecoEditando = null; pintarSemanaVivo(i); pintarEditor(i); });
  }

  /* ----- Gastos de la casa ----- */
  function pintarGastosCasa() {
    const caja = $("#eco-gastos");
    if (!caja) return;
    caja.innerHTML = "";
    const eco = economia();
    eco.gastos.forEach((g) => {
      const nombre = g.id === "arriendo" && enFamilia() ? "Aporte a la casa familiar" : g.nombre;
      const lab = campoPesos({ valor: g.monto, etiqueta: escapar(nombre), alCambiar: (v) => { estado.gastosCasa[g.id].monto = Number(v) || 0; cambioEco(); pintarGastosPromedio(); } });
      lab.classList.add("gasto-casa");
      lab.dataset.gasto = g.id;
      lab.insertAdjacentHTML("beforeend", `<small class="gasto-prom"></small>`);
      if (g.propio) {
        const x = document.createElement("button");
        x.type = "button"; x.className = "gasto-quitar"; x.setAttribute("aria-label", `Quitar ${g.nombre}`); x.textContent = "×";
        x.addEventListener("click", (e) => { e.preventDefault(); delete estado.gastosCasa[g.id]; cambioEco(); pintarGastosCasa(); pintarMesesEco(); });
        lab.querySelector("span").appendChild(x);
      }
      caja.appendChild(lab);
    });
    const nuevo = document.createElement("div");
    nuevo.className = "gasto-nuevo";
    nuevo.innerHTML = `<input type="text" maxlength="30" placeholder="Otro gasto (ej.: mascota, jardín infantil)" aria-label="Nombre del gasto nuevo"><button type="button" class="boton boton-claro">Agregar</button>`;
    const agregar = () => {
      const t = nuevo.querySelector("input").value.trim();
      if (!t) { nuevo.querySelector("input").focus(); return; }
      const id = "g" + nuevoId();
      estado.gastosCasa[id] = { tipo: "otro", nombre: t, monto: 0, orden: listaGastos().length + 1, propio: true };
      cambioEco(); pintarGastosCasa(); pintarMesesEco();
      const inp = caja.querySelector(`[data-gasto="${id}"] input`); if (inp) inp.focus();
    };
    nuevo.querySelector("button").addEventListener("click", agregar);
    nuevo.querySelector("input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); agregar(); } });
    caja.appendChild(nuevo);
    pintarGastosPromedio();
  }
  function pintarGastosPromedio() {
    const eco = economia();
    eco.gastos.forEach((g) => {
      const s = document.querySelector(`#eco-gastos [data-gasto="${g.id}"] .gasto-prom`);
      if (s) s.textContent = g.anotados.length ? `${eco.dificil ? "Mes más caro" : "Promedio real"}: ${pesos(g.valor)}` : "";
    });
    const total = document.querySelector("#eco-gastos-total");
    if (total) total.textContent = pesos(eco.casa);
  }

  /* ----- Mes a mes ----- */
  let ecoMes = null; // mes abierto, solo en esta pantalla
  function ultimosMeses() {
    const out = [];
    for (let k = 0; k < 6; k++) out.push(claveMes(new Date(hoy.getFullYear(), hoy.getMonth() - k, 1)));
    return out;
  }
  function pintarMesesEco() {
    const caja = $("#eco-meses");
    if (!caja) return;
    const meses = ultimosMeses();
    if (!ecoMes || !meses.includes(ecoMes)) ecoMes = null;
    caja.innerHTML = `
      <div class="mes-grafico" id="mes-grafico"></div>
      <div class="mes-tira" role="group" aria-label="Elegir un mes para anotar">
        ${meses.slice().reverse().map((k) => `<button type="button" data-mes="${k}" aria-pressed="${ecoMes === k}">${nombreClaveMes(k, true)}</button>`).join("")}
      </div>
      <div class="mes-ficha" id="mes-ficha"></div>
      <div class="mes-base" id="mes-base"></div>`;
    caja.querySelectorAll("[data-mes]").forEach((b) => b.addEventListener("click", () => {
      ecoMes = ecoMes === b.dataset.mes ? null : b.dataset.mes;
      caja.querySelectorAll("[data-mes]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.mes === ecoMes)));
      pintarFichaMes();
    }));
    pintarFichaMes();
    pintarMesesVivo();
  }

  function pintarFichaMes() {
    const caja = $("#mes-ficha");
    if (!caja) return;
    caja.innerHTML = "";
    if (!ecoMes) return;
    const k = ecoMes;
    const reg = () => (estado.mesesEco[k] = estado.mesesEco[k] || { ing: {}, gas: {} });
    const actual = estado.mesesEco[k] || { ing: {}, gas: {} };
    const eco = economia();
    caja.insertAdjacentHTML("beforeend", `<p class="mes-titulo">${nombreClaveMes(k).replace(/^./, (c) => c.toUpperCase())}: lo que de verdad pasó. Lo que quede en blanco no cuenta.</p>`);
    const ing = document.createElement("div");
    ing.className = "mes-grupo";
    ing.innerHTML = `<p class="mes-sub">${ld("Lo que recibió cada uno, con bonos y extras", "Lo que recibiste, con bonos y extras")}</p>`;
    [0, 1].filter(activa).forEach((i) => {
      ing.appendChild(campoPesos({
        valor: (actual.ing || {})[i], cero: true, etiqueta: N() > 1 ? escapar(plan.personas[i]) : "Total del mes",
        placeholder: eco.base[i] ? Number(eco.base[i]).toLocaleString("es-CL") : "",
        alCambiar: (v) => { const r = reg(); r.ing = r.ing || {}; if (v === "") delete r.ing[i]; else r.ing[i] = v; cambioEco(); pintarMesesVivo(); pintarSemanaVivo(i); }
      }));
    });
    caja.appendChild(ing);
    const gas = document.createElement("div");
    gas.className = "mes-grupo";
    gas.innerHTML = `<p class="mes-sub">Lo que se gastó en la casa</p>`;
    eco.gastos.forEach((g) => {
      gas.appendChild(campoPesos({
        valor: (actual.gas || {})[g.id], cero: true, etiqueta: escapar(g.id === "arriendo" && enFamilia() ? "Aporte a la casa familiar" : g.nombre),
        placeholder: Number(g.monto) ? Number(g.monto).toLocaleString("es-CL") : "",
        alCambiar: (v) => { const r = reg(); r.gas = r.gas || {}; if (v === "") delete r.gas[g.id]; else r.gas[g.id] = v; cambioEco(); pintarMesesVivo(); pintarGastosPromedio(); }
      }));
    });
    caja.appendChild(gas);
    const pie = document.createElement("div");
    pie.className = "sem-ficha-pie";
    pie.innerHTML = `<button type="button" class="enlace-boton" data-borrar>Borrar lo anotado en este mes</button><button type="button" class="boton boton-claro" data-listo>Listo</button>`;
    pie.querySelector("[data-borrar]").addEventListener("click", () => { delete estado.mesesEco[k]; cambioEco(); pintarFichaMes(); pintarMesesVivo(); pintarGastosPromedio(); pintarSemana(); });
    pie.querySelector("[data-listo]").addEventListener("click", () => { ecoMes = null; pintarMesesEco(); });
    caja.appendChild(pie);
  }

  function pintarMesesVivo() {
    const eco = economia();
    const graf = $("#mes-grafico"), base = $("#mes-base");
    if (!graf) return;
    // Cada mes: lo que entró (todos) contra lo que salió en la casa y en lo personal.
    const filas = ultimosMeses().slice().reverse().map((k) => {
      const m = estado.mesesEco[k];
      const ent = m ? [0, 1].filter(activa).reduce((t, i) => t + (anotado((m.ing || {})[i]) ? Number(m.ing[i]) : eco.base[i]), 0) : null;
      const sal = m ? eco.gastos.reduce((t, g) => t + (anotado((m.gas || {})[g.id]) ? Number(m.gas[g.id]) : Number(g.monto) || 0), 0) + eco.personal[0] + eco.personal[1] : null;
      return { k, ent, sal, anot: Boolean(m && (Object.values(m.ing || {}).some(anotado) || Object.values(m.gas || {}).some(anotado))) };
    });
    const tope = Math.max(1, ...filas.flatMap((f) => [f.ent || 0, f.sal || 0]), eco.ingreso, eco.casa);
    const h = (v) => `${Math.max(0, (v / tope) * 100)}%`;
    const nAnot = eco.meses.length;
    graf.innerHTML = nAnot ? `
      <div class="mes-barras" role="img" aria-label="Lo que entró y salió en los meses anotados">
        ${filas.map((f) => `<div class="mes-col${f.anot ? "" : " vacia"}${f.k === ecoMes ? " elegida" : ""}">
          <div class="mes-par">${f.anot ? `<i class="m-ent" style="height:${h(f.ent)}"></i><i class="m-sal" style="height:${h(f.sal)}"></i>` : ""}</div>
          <span>${nombreClaveMes(f.k, true)}</span></div>`).join("")}
        <div class="mes-linea" style="bottom:calc(1.4rem + (100% - 1.4rem) * ${Math.min(1, eco.ingreso / tope)})" title="Lo que usa el plan"></div>
      </div>
      <p class="mes-leyenda"><i class="m-ent"></i>Entró <i class="m-sal"></i>Salió <i class="m-lin"></i>Lo que usa el plan</p>` : "";
    if (!base) return;
    if (!nAnot) { base.innerHTML = `<p class="eco-ayuda">Toca un mes para anotarlo. Mientras no haya meses anotados, el plan usa los sueldos y gastos de arriba.</p>`; return; }
    const rango = [0, 1].filter(activa).map((i) => eco.registros[i]).flat();
    const entra = filas.filter((f) => f.anot).map((f) => f.ent);
    base.innerHTML = `
      <p class="eco-ayuda">Con ${nAnot} ${nAnot === 1 ? "mes anotado" : "meses anotados"}: en promedio ${ld("entran", "entran")} ${pesos(promedio(entra))} al mes${entra.length > 1 ? `, entre ${pesos(Math.min(...entra))} y ${pesos(Math.max(...entra))}` : ""}.${rango.length ? "" : " Falta anotar lo que entró."}</p>
      <div class="segmentos-claros" role="group" aria-label="Con qué mes planear">
        <button type="button" data-base="promedio" aria-pressed="${!eco.dificil}">Planear con un mes promedio</button>
        <button type="button" data-base="dificil" aria-pressed="${eco.dificil}">Con el mes más difícil</button>
      </div>`;
    base.querySelectorAll("[data-base]").forEach((b) => b.addEventListener("click", () => {
      estado.economia.base = b.dataset.base; cambioEco(); pintarMesesVivo(); pintarGastosPromedio(); [0, 1].forEach(pintarSemanaVivo);
    }));
  }

  function pintarReparto(eco) {
    document.querySelectorAll("#reparto [data-reparto]").forEach((btn) => {
      const span = btn.querySelector("span");
      if (!span) return;
      if (!eco.hayDatos || N() === 1) { span.textContent = ""; return; }
      const parte = repartir(btn.dataset.reparto, eco.sueldo, eco.personal, eco.casa);
      const t = tasaAhorro(eco.sueldo, parte, eco.personal);
      span.textContent = plan.personas.map((nom, i) => `${nom} ${pesos(parte[i])} · guarda ${t[i] == null ? "—" : Math.round(t[i] * 100) + "%"}`).join("\n");
    });
  }

  function pintarEconomia(r) {
    const caja = $("#economia-resultado");
    const eco = economia();
    pintarReparto(eco);
    [0, 1].forEach(pintarSemanaVivo);
    const p = plan.personas;
    if (!eco.hayDatos) {
      caja.innerHTML = `<p class="eco-vacio">${ld("Anoten al menos lo que gana cada uno", "Anota al menos lo que ganas")} para ver el desglose.</p>`;
      return;
    }
    const c = colchon();
    // Mientras se arma el colchón, lo que le queda a cada uno va al colchón; después, al viaje.
    const armando = estado.colchonPrimero && c.falta > 0;
    const necesita = armando
      ? eco.queda.map((q) => Math.max(0, q))
      : r.porPersona.map((x) => (isFinite(x) ? x : 0));
    const persona = (i) => {
      const s = eco.sueldo[i] || 0;
      const libre = eco.queda[i] - necesita[i];
      const total = Math.max(s, eco.parte[i] + eco.personal[i] + necesita[i], 1);
      const w = (v) => `${Math.max(0, (v / total) * 100)}%`;
      return `
        <div class="eco-persona">
          <div class="eco-fila"><h4>${p[i]}</h4><b>${pesos(s)}</b></div>
          <div class="eco-barra${libre < 0 ? " pasado" : ""}" role="img" aria-label="${p[i]}: aporta ${pesos(eco.parte[i])} a la casa, ${pesos(eco.personal[i])} en gastos personales">
            <span class="e-casa" style="width:${w(eco.parte[i])}"></span>
            <span class="e-personal" style="width:${w(eco.personal[i])}"></span>
            <span class="e-ahorro" style="width:${w(necesita[i])}"></span>
            ${s < total ? `<span class="marca-sueldo" style="left:${(s / total) * 100}%"></span>` : ""}
          </div>
          <table class="recibo">
            <tbody>
              <tr><td><i class="punto-color e-casa"></i>${lv("Su parte de la casa", "Aporte a la casa")}</td><td>${pesos(eco.parte[i])}</td></tr>
              <tr><td><i class="punto-color e-personal"></i>Gastos personales</td><td>${pesos(eco.personal[i])}</td></tr>
              <tr class="total"><td>Le queda al mes</td><td class="${eco.queda[i] >= 0 ? "pos" : "neg"}">${pesos(eco.queda[i])}</td></tr>
              ${armando ? "" : `<tr><td><i class="punto-color e-ahorro"></i>Necesita ahorrar para el viaje</td><td>${pesos(necesita[i])}</td></tr>
              <tr class="total"><td>${libre >= 0 ? "Le sobra" : "Le falta"}</td><td class="${libre >= 0 ? "pos" : "neg"}">${pesos(Math.abs(libre))}</td></tr>`}
            </tbody>
          </table>
        </div>`;
    };

    const disponible = Math.max(0, c.disp);
    const alcanza = isFinite(r.mensual) && r.mensual <= disponible;
    const posible = alcanza ? null : fechaPosible(disponible);
    const pctCasa = Math.round(((eco.casa + eco.personal[0] + eco.personal[1]) / eco.ingreso) * 100);

    let veredicto;
    if (c.disp <= 0) {
      veredicto = `<p class="veredicto mal">Hoy sale más plata de la que entra: faltan ${pesos(-c.disp)} al mes. ${lv("Antes del colchón y del viaje", "Antes de ahorrar para el viaje")}, el primer paso es cerrar esa diferencia: sumar un ingreso o bajar un gasto grande. ${ld("Prueben", "Prueba")} los caminos de «¿Y si…?» más abajo.</p>`;
    } else if (alcanza) {
      veredicto = `<p class="veredicto bien">Con ${pesos(disponible)} al mes${ld(" entre los dos", "")} ${armando ? `${ld("arman", "armas")} el colchón para ${c.listo ? mesAnio(c.listo) : "—"} y después ` : ""}alcanza para viajar en ${mesAnio(r.V)}.</p>`;
    } else if (posible) {
      veredicto = `<p class="veredicto mal">${ld("Les", "Te")} quedan ${pesos(disponible)} al mes. ${armando ? `Primero va el colchón (listo en ${c.listo ? mesAnio(c.listo) : "—"}); con eso, ` : `Con lo que ${ld("ganan", "ganas")} hoy, `}la fecha más cercana que ${ld("pueden", "puedes")} sostener para Alemania es <strong>${mesAnio(posible)}</strong>.</p>
        <button type="button" class="boton" id="usar-fecha">Usar ${mesAnio(posible)} como fecha de viaje</button>
        <p class="nota">Cada cambio que ${ld("anoten", "anotes")} arriba se refleja acá al tiro.${posible.getFullYear() - hoy.getFullYear() >= 4 ? ` Ojo: la visa exige tener ${plan.embajada.edadMaxima} años o menos al momento de postular; ${ld("revisen que esa fecha les calce a los dos", "revisa que esa fecha te calce")}.` : ""}</p>`;
    } else {
      veredicto = `<p class="veredicto mal">Con ${pesos(disponible)} al mes todavía no hay una fecha que se pueda sostener. Sumar un ingreso es lo que más mueve los plazos.</p>`;
    }

    caja.innerHTML = `
      <p class="nota eco-leyenda">${ld("Cada barra es lo que le toca cubrir a cada uno al mes: su parte de la casa, sus gastos y lo que puede guardar", "La barra es lo que te toca cubrir al mes: la casa, tus gastos y lo que puedes guardar")}${armando ? " para el colchón" : " para el viaje"}. ${ld("La línea punteada marca su sueldo.", "La línea punteada marca tu sueldo.")}</p>
      <div class="eco-personas">${plan.personas.map((_, i) => persona(i)).join("")}</div>
      <p class="nota">${ld("Entre los dos ganan", "Ganas")} ${pesos(eco.ingreso)} al mes y el ${pctCasa}% se va en la casa y gastos personales${eco.arriendo ? `; solo el arriendo y el gasto común son el ${Math.round((eco.arriendo / eco.ingreso) * 100)}%` : ""}.</p>
      ${veredicto}`;
    const usar = $("#usar-fecha");
    if (usar) usar.addEventListener("click", () => {
      estado.viaje = { m: posible.getMonth(), y: posible.getFullYear() };
      estado.viajeElegido = true; estado.marcas["decidir.fecha.j"] = true;
      guardar(); refrescarTodo();
      location.hash = "#inicio";
    });
  }

  /* ---------- Cuando dudemos ---------- */
  function progreso() {
    let total = 0, hechas = 0;
    plan.ruta.forEach((est) => est.tareas.forEach((t) => { total++; if (tareaHecha(est, t)) hechas++; }));
    const preguntas = refugio.grupos.flatMap((g) => g.temas.flatMap((t) => t.preguntas));
    const respondidas = preguntas.filter((q) => plan.personas.every((_, i) => ((estado.respuestas[q.id] || {})[i] || "").trim())).length;
    return { total, hechas, preguntas: preguntas.length, respondidas };
  }

  function montarRefugio() {
    $("#refugio-intro").textContent = refugio.intro;
    const cont = $("#estados");
    refugio.estados.forEach((e) => {
      const b = el("button", { type: "button", class: "estado", "aria-pressed": "false", "data-estado": e.id }, e.nombre);
      b.addEventListener("click", () => {
        estadoAbierto = estadoAbierto === e.id ? null : e.id;
        pintarEstadoAbierto();
      });
      cont.append(b);
    });
    pintarPreguntasDeciden();
    pintarMalMes();
    pintarFamilia();
    const c = refugio.consecuencias;
    $("#consecuencias").innerHTML = `
      <div class="consecuencias-grid">
        <div class="cons bien"><h4>Si sale bien</h4>${c.bien.map((x) => `<p>${x}</p>`).join("")}</div>
        <div class="cons mal"><h4>${ld("Si vamos sin plan", "Si voy sin plan")}</h4>${c.mal.map((x) => `<p>${x}</p>`).join("")}</div>
      </div>
      <p class="cons-cierre">${c.cierre}</p>`;
    $("#apoyo").textContent = refugio.apoyo;
    $("#copiar-respuestas").addEventListener("click", copiarRespuestas);
  }

  let estadoAbierto = null;
  function pintarEstadoAbierto() {
    const caja = $("#estado-respuesta");
    document.querySelectorAll("#estados .estado").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.estado === estadoAbierto)));
    const e = refugio.estados.find((x) => x.id === estadoAbierto);
    if (!e) { caja.hidden = true; return; }
    let texto = t(e.texto);
    if (e.dinamico) {
      const pr = progreso();
      const r = calcular();
      const est = plan.ruta.find((x) => !estacionLista(x));
      const c = colchon();
      const enColchon = c.hayDatos && c.etapa && c.etapa !== "alemania" ? ` En el colchón ${ld("llevan", "llevas")} ${pesos(c.ahorrado)} de ${pesos(c.meta)}.` : "";
      texto = `${ld("Llevan", "Llevas")} <strong>${pr.hechas} de ${pr.total}</strong> tareas de la ruta y ${ld("respondieron juntos", "respondiste")} <strong>${pr.respondidas} de ${pr.preguntas}</strong> preguntas que deciden.${enColchon} ${est ? `En los trámites ${ld("están", "estás")} en «${est.nombre}».` : ld("Terminaron la ruta.", "Terminaste la ruta.")} ${r.fondosListos ? "Los fondos de solvencia ya están." : `Para ${ctx.fechaFondos} ${ld("cada uno necesita", "necesitas")} ${ctx.congelado} en ${ld("su", "tu")} cuenta.`} Ir lento también es avanzar.`;
    }
    if (e.id === "plata") {
      const c = colchon();
      if (c.hayDatos) texto += ` Hoy ${c.disp >= 0 ? `${ld("les", "te")} quedan ${pesos(c.disp)} al mes` : `faltan ${pesos(-c.disp)} al mes`}, y el primer paso es el colchón.`;
    }
    caja.innerHTML = `<h3>${e.nombre}</h3><p>${texto}</p><div class="estado-ir">${e.ir.map(([href, txt]) => `<a href="${href}">${txt}</a>`).join("")}</div>`;
    caja.hidden = false;
  }

  function areaRespuesta(id, i, etiqueta) {
    const valor = ((estado.respuestas[id] || {})[i]) || "";
    const area = el("textarea", { rows: "2", "aria-label": etiqueta, placeholder: `${plan.personas[i]} escribe aquí…` });
    area.value = valor;
    let reloj;
    area.addEventListener("input", () => {
      estado.respuestas[id] = estado.respuestas[id] || {};
      estado.respuestas[id][i] = area.value;
      clearTimeout(reloj);
      reloj = setTimeout(() => { guardar(); contarRespuestas(); }, 400);
    });
    return area;
  }

  function contarRespuestas() {
    const pr = progreso();
    $("#contador-respuestas").textContent = `${ld("Respondidas por los dos", "Respondidas")}: ${pr.respondidas} de ${pr.preguntas}.`;
    $("#deciden-resumen").textContent = `${pr.preguntas} preguntas para responder antes de postular. ${ld("Respondidas por los dos", "Respondidas")}: ${pr.respondidas}.`;
    document.querySelectorAll(".pregunta-decide").forEach((n) => {
      const r = estado.respuestas[n.dataset.id] || {};
      n.classList.toggle("respondida", plan.personas.every((_, i) => (r[i] || "").trim()));
    });
  }

  function pintarPreguntasDeciden() {
    const cont = $("#grupos-preguntas");
    const abiertas = new Set([...cont.querySelectorAll("details[open]")].map((d) => d.dataset.id));
    cont.innerHTML = "";
    refugio.grupos.forEach((g) => {
      const grupo = el("div", { class: "grupo-deciden " + g.id });
      grupo.append(el("h4", { class: "grupo-nombre" }, g.nombre), el("p", { class: "grupo-texto" }, g.texto));
      g.temas.filter((tema) => N() === 2 || !tema.soloDos).forEach((tema) => {
        const bloque = el("div", { class: "tema-deciden" });
        bloque.append(el("h5", {}, tema.nombre));
        tema.preguntas.forEach((q) => {
          const d = el("details", { class: "pregunta-decide", "data-id": q.id, open: abiertas.has(q.id) });
          d.append(el("summary", {}, `<span class="pd-marca" aria-hidden="true"></span><span>${q.texto}</span>`));
          const cuerpo = el("div", { class: "pd-cuerpo" });
          cuerpo.append(el("p", { class: "pd-ayuda" }, q.ayuda));
          const dos = el("div", { class: "pd-areas" });
          plan.personas.forEach((nombre, i) => {
            const l = el("label", {}, `<span>${nombre}</span>`);
            l.append(areaRespuesta(q.id, i, `${q.texto}: respuesta de ${nombre}`));
            dos.append(l);
          });
          cuerpo.append(dos);
          d.append(cuerpo);
          bloque.append(d);
        });
        grupo.append(bloque);
      });
      cont.append(grupo);
    });
    contarRespuestas();
  }

  function pintarMalMes() {
    const MAL_DATO = ld("Con el plan actual llevan para vivir allá <strong>{{llevan}}</strong> entre los dos (≈ {{llevanEur}}), más los sueldos que vayan ganando. Es la misma cifra de «Llevan para vivir allá» en la ventana La plata.",
      "Con el plan actual llevas para vivir allá <strong>{{llevan}}</strong> (≈ {{llevanEur}}), más los sueldos que vayas ganando. Es la misma cifra de «Llevas para vivir allá» en la ventana La plata.");
    const m = refugio.malMes;
    const caja = $("#mal-mes");
    $("#mal-mes-titulo").innerHTML = m.titulo;
    caja.innerHTML = `<p>${m.texto}</p>
      <p class="mal-dato" ${vivo(MAL_DATO)}>${t(MAL_DATO)}</p>`;
    const grid = el("div", { class: "mal-campos" });
    m.campos.forEach((c) => {
      const l = el("label", { class: "mal-campo" }, `<span>${c.texto}</span>`);
      const area = el("textarea", { rows: "2", placeholder: ld("Respuesta de los dos…", "Tu respuesta…") });
      area.value = ((estado.respuestas[c.id] || {}).j) || "";
      let reloj;
      area.addEventListener("input", () => {
        estado.respuestas[c.id] = { j: area.value };
        clearTimeout(reloj); reloj = setTimeout(guardar, 400);
      });
      l.append(area);
      grid.append(l);
    });
    caja.append(grid);
  }

  function pintarFamilia() {
    const f = refugio.familia;
    const caja = $("#familia");
    caja.innerHTML = `<p>${f.texto}</p><div class="familia-grid" id="familia-grid"></div>
      <div class="familia-consejos">${f.consejos.map((x) => `<p>${x}</p>`).join("")}</div>`;
    const grid = $("#familia-grid");
    plan.personas.forEach((nombre, i) => {
      const col = el("div", { class: "familia-col" });
      col.append(el("h4", {}, `El contacto de ${nombre}`));
      const filas = el("div", { class: "contactos" });
      const lista = () => (estado.contacto[i] = estado.contacto[i] || []);
      const redibujar = () => {
        filas.innerHTML = "";
        if (!lista().length) filas.append(el("p", { class: "nota" }, ld("Todavía no hay nadie. Agreguen a quien quieran, o a nadie.", "Todavía no hay nadie. Agrega a quien quieras, o a nadie.")));
        lista().forEach((c, k) => {
          const fila = el("div", { class: "contacto" });
          const quien = el("input", { type: "text", placeholder: "¿Con quién?", "aria-label": "Con quién" });
          quien.value = c.quien || "";
          quien.addEventListener("input", () => { c.quien = quien.value; guardar(); });
          const sel = (opciones, clave, etiqueta) => {
            const s = el("select", { "aria-label": etiqueta });
            opciones.forEach((o) => s.append(el("option", { value: o }, o)));
            s.value = c[clave] || opciones[0];
            c[clave] = s.value;
            s.addEventListener("change", () => { c[clave] = s.value; guardar(); });
            return s;
          };
          const quitar = el("button", { type: "button", class: "quitar", "aria-label": "Quitar" }, "×");
          quitar.addEventListener("click", () => { lista().splice(k, 1); guardar(); redibujar(); });
          fila.append(quien, sel(f.frecuencias, "cada", "Cada cuánto"), sel(f.medios, "como", "Cómo"), quitar);
          filas.append(fila);
        });
      };
      const agregar = el("button", { type: "button", class: "boton-texto" }, "Agregar a alguien");
      agregar.addEventListener("click", () => { lista().push({}); guardar(); redibujar(); });
      redibujar();
      col.append(filas, agregar);
      grid.append(col);
    });
  }

  async function copiarRespuestas() {
    const lineas = [];
    refugio.grupos.forEach((g) => g.temas.forEach((t) => t.preguntas.forEach((q) => {
      const r = estado.respuestas[q.id] || {};
      if (!plan.personas.some((_, i) => (r[i] || "").trim())) return;
      lineas.push(`• ${q.texto}`);
      plan.personas.forEach((n, i) => { if ((r[i] || "").trim()) lineas.push(`  ${n}: ${r[i].trim()}`); });
      lineas.push("");
    })));
    refugio.malMes.campos.forEach((c) => {
      const v = ((estado.respuestas[c.id] || {}).j || "").trim();
      if (v) lineas.push(`• ${c.texto}`, `  ${v}`, "");
    });
    const texto = lineas.length ? `${ld("Nuestras respuestas", "Mis respuestas")} (Proyecto Alemania)\n\n${lineas.join("\n")}` : "";
    const aviso = $("#copiado-respuestas");
    if (!texto) { aviso.textContent = "Todavía no hay respuestas escritas."; return; }
    try { await navigator.clipboard.writeText(texto); aviso.textContent = ld("Copiadas. Pueden pegarlas en WhatsApp o en una nota.", "Copiadas. Puedes pegarlas en WhatsApp o en una nota."); }
    catch { aviso.textContent = "No se pudo copiar automáticamente en este navegador."; }
  }

  /* ---------- Prepararse ---------- */
  const vozAlemana = () => {
    if (!("speechSynthesis" in window)) return null;
    return speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("de")) || null;
  };
  function decir(texto) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto.replace("…", ""));
    u.lang = "de-DE";
    u.rate = 0.85;
    const v = vozAlemana();
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }

  function montarPreparacion() {
    const tabs = document.querySelectorAll("#prepararse .pestanas [role=tab]");
    const elegir = (id) => {
      estado.pestana = id; guardarLocal();
      tabs.forEach((tb) => {
        const on = tb.id === "tab-" + id;
        tb.setAttribute("aria-selected", String(on));
        tb.tabIndex = on ? 0 : -1;
        $("#" + tb.getAttribute("aria-controls")).hidden = !on;
      });
    };
    tabs.forEach((tb, i) => {
      tb.addEventListener("click", () => elegir(tb.id.replace("tab-", "")));
      tb.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const sig = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        sig.focus(); sig.click();
      });
    });
    pintarAleman();
    pintarHospedaje();
    pintarExperiencias();
    elegir(estado.pestana || "aleman");
  }

  function pintarAleman() {
    const a = prep.aleman;
    const hayVoz = "speechSynthesis" in window;
    const plan12 = a.plan.map((f) => `
      <div class="fase-aleman">
        <span class="fase-semanas">${f.semanas}</span>
        <h4>${f.nombre}</h4>
        <p>${f.texto}</p>
        <p class="fase-meta"><strong>Al terminar:</strong> ${f.meta}</p>
      </div>`).join("");
    const recursos = a.recursos.map((r) => `
      <a class="recurso" href="${r.url}" target="_blank" rel="noopener">
        <span class="recurso-precio">${r.precio}</span>
        <span class="recurso-nombre">${r.nombre}</span>
        <span class="recurso-nivel">${r.nivel}</span>
        <span class="recurso-texto">${r.texto}</span>
      </a>`).join("");
    const panel = $("#panel-aleman");
    panel.innerHTML = `
      <p class="prep-intro">${a.intro}</p>
      <div class="plan-aleman">${plan12}</div>
      <div class="pliegues">
        <details class="pliegue">
          <summary><h3 class="pliegue-titulo">Frases para el primer día</h3><span class="pliegue-resumen">${a.frases.length} frases con su significado y cómo se pronuncian.</span>${PLIEGUE_ACCION}</summary>
          <div class="pliegue-cuerpo">
          <p class="nota">Toquen una tarjeta para ver qué significa y cómo se dice.${hayVoz ? " El botón de sonido la lee en alemán." : ""}</p>
          <div class="frases" id="frases"></div>
          <p class="nota">${a.nota}</p>
          </div>
        </details>
        <details class="pliegue">
          <summary><h3 class="pliegue-titulo">Dónde estudiar</h3><span class="pliegue-resumen">${a.recursos.length} cursos y apps, con su precio y su nivel.</span>${PLIEGUE_ACCION}</summary>
          <div class="pliegue-cuerpo"><div class="recursos">${recursos}</div></div>
        </details>
      </div>`;
    const cont = $("#frases");
    a.frases.forEach((f) => {
      const card = el("div", { class: "frase" });
      const voltear = el("button", { type: "button", class: "frase-cara", "aria-expanded": "false" },
        `<span class="frase-de" lang="de">${f.de}</span><span class="frase-es">${f.es}</span><span class="frase-pron">${f.pron}</span>`);
      voltear.addEventListener("click", () => {
        const abierta = card.classList.toggle("abierta");
        voltear.setAttribute("aria-expanded", String(abierta));
      });
      card.append(voltear);
      if (hayVoz) {
        const oir = el("button", { type: "button", class: "frase-oir", "aria-label": `Escuchar: ${f.de}` },
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>');
        oir.addEventListener("click", () => decir(f.de));
        card.append(oir);
      }
      cont.append(card);
    });
  }

  function pintarHospedaje() {
    const h = prep.hospedaje;
    const tramo = (pasos, titulo, clase) => `
      <div class="tramo-hospedaje ${clase}">
        <h3 class="prep-titulo">${titulo}</h3>
        <ol class="pasos">${pasos.map((p) => `<li><span class="paso-punto" aria-hidden="true"></span><div><h4>${p.nombre}</h4><p>${p.texto}</p></div></li>`).join("")}</ol>
      </div>`;
    const panel = $("#panel-hospedaje");
    panel.innerHTML = `
      <p class="prep-intro">${h.intro}</p>
      <div class="hospedaje-ruta">
        ${tramo(h.desdeChile, "Desde Chile", "desde-chile")}
        ${tramo(h.alLlegar, "Al llegar", "al-llegar")}
      </div>
      <div class="pliegues">
      <details class="pliegue">
        <summary><h3 class="pliegue-titulo">Mensaje para pedir una pieza</h3><span class="pliegue-resumen">En alemán, listo para copiar, con su traducción.</span>${PLIEGUE_ACCION}</summary>
        <div class="pliegue-cuerpo">
      <div class="plantilla">
        <div class="plantilla-cabeza">
          <div class="segmentos-claros" role="group" aria-label="Idioma del mensaje">
            <button type="button" data-idioma="de" aria-pressed="true">En alemán</button>
            <button type="button" data-idioma="es" aria-pressed="false">Qué dice</button>
          </div>
        </div>
        <pre class="plantilla-texto" id="plantilla-texto"></pre>
        <div class="plantilla-pie">
          <button type="button" class="boton" id="copiar">Copiar mensaje en alemán</button>
          <span class="nota" id="copiado" aria-live="polite"></span>
        </div>
        <p class="nota">Cambien [Stadt] por la ciudad y [Datum] por la fecha (por ejemplo, 1. April).</p>
      </div>
        </div>
      </details>
      <details class="pliegue">
        <summary><h3 class="pliegue-titulo">Señales de estafa</h3><span class="pliegue-resumen">${h.alertas.length} señales: si un anuncio tiene cualquiera, no ${ld("paguen", "pagues")} nada.</span>${PLIEGUE_ACCION}</summary>
        <div class="pliegue-cuerpo">
      <div class="alertas">
        <p class="nota">Si un anuncio tiene cualquiera de estas, no paguen nada.</p>
        <div class="alertas-grid">${h.alertas.map((x) => `<p class="alerta">${x}</p>`).join("")}</div>
      </div>
        </div>
      </details>
      </div>`;
    const texto = $("#plantilla-texto");
    let idioma = "de";
    const mostrar = () => {
      texto.textContent = plantillaGrupo()[idioma];
      texto.lang = idioma;
      panel.querySelectorAll("[data-idioma]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.idioma === idioma)));
    };
    panel.querySelectorAll("[data-idioma]").forEach((b) => b.addEventListener("click", () => { idioma = b.dataset.idioma; mostrar(); }));
    mostrar();
    $("#copiar").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(plantillaGrupo().de);
        $("#copiado").textContent = "Mensaje copiado.";
      } catch {
        $("#copiado").textContent = "No se pudo copiar automáticamente: seleccionen el texto y cópienlo a mano.";
      }
    });
  }

  function pintarExperiencias() {
    const n = new Set((anoData.relatos || []).map((x) => x.nombre)).size;
    $("#panel-experiencias").innerHTML = `
      <p class="prep-intro">Los relatos de personas que vivieron en Alemania están todos en un solo lugar, ordenados por el mes del año en que les pasó y con el enlace a lo que contaron.</p>
      <a class="boton" href="#el-ano">Ver lo que contaron ${n} personas en «${ld("Su año allá", "Tu año allá")}»</a>`;
  }


  /* ---------- Su año allá: calendario desde el mes de viaje ---------- */
  const ESTACION_NOMBRE = { invierno: "Invierno", primavera: "Primavera", verano: "Verano", "otoño": "Otoño" };
  const mayus = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const mesCorto = (f) => mayus(f.toLocaleDateString("es-CL", { month: "short" }).replace(".", ""));

  /* Paradas: «antes» y los 12 meses de la visa, con su fecha real según el plan. */
  function paradasAno() {
    const V = calcular().V;
    const paradas = [{ id: "antes", fecha: null }];
    for (let i = 0; i < 12; i++) paradas.push({ id: "m" + (i + 1), n: i + 1, fecha: new Date(V.getFullYear(), V.getMonth() + i, 1) });
    return paradas;
  }

  /* Cada momento cae en el mes en que suele pasar. */
  const MOMENTO_MES = { semana: [1, "La primera semana"], mes: [2, "Primeras cartas y primer sueldo"], finmes: [3, "Ya en rutina: lo de todos los meses"], viajar: [4, "Viajar por Europa"], quedarse: [6, "Si quieren quedarse después"], aviso: [9, "Tres meses antes de volver"], irse: [12, "Antes de volver"] };

  /* Cada relato está en el mes en que le pasó (0 = antes de volar) o, si depende de la estación, en su mes del calendario. */
  function relatosDeParada(p) {
    const R = anoData.relatos || [];
    if (p.id === "antes") return R.filter((x) => x.mes === 0);
    const mesCal = p.fecha.getMonth() + 1;
    const orden = (x) => (x.nivel === "persona" ? 0 : 1);
    return R.filter((x) => x.mes === p.n || (x.mes == null && x.mesCalendario === mesCal)).sort((a, b) => orden(a) - orden(b));
  }

  function itemsDeParada(p) {
    const A = anoData;
    if (p.id === "antes") return [{ titulo: null, items: A.items.filter((x) => x.momento === "antes") }];
    const grupos = Object.entries(MOMENTO_MES)
      .filter(([, [n]]) => n === p.n)
      .map(([m, [, titulo]]) => ({ titulo, items: A.items.filter((x) => x.momento === m) }));
    const mesCal = p.fecha.getMonth() + 1;
    const delMes = A.items.filter((x) => x.momento === "invierno" && x.mesCalendario === mesCal);
    if (delMes.length) grupos.push({ titulo: mesCal === 12 ? "Fin de año" : mesCal === 1 ? "Pleno invierno" : "Llega el invierno", items: delMes });
    return grupos.filter((g) => g.items.length);
  }

  function montarAno() {
    $("#ano-modo").addEventListener("click", (e) => {
      const b = e.target.closest("[data-anomodo]");
      if (!b) return;
      estado.anoModo = b.dataset.anomodo; guardar(); pintarAno();
    });
    $("#ano-cuerpo").addEventListener("click", (e) => {
      const b = e.target.closest("[data-ir-parada]");
      if (!b) return;
      estado.anoModo = "mes"; estado.anoMomento = b.dataset.irParada; guardar(); pintarAno();
      $("#ano-linea").scrollIntoView({ block: "start", behavior: "smooth" });
    });
    $("#ano-linea").addEventListener("click", (e) => {
      const b = e.target.closest("[data-parada]");
      if (!b) return;
      estado.anoMomento = b.dataset.parada; guardar(); pintarAno();
      const sel = $(`#ano-linea [data-parada="${estado.anoMomento}"]`);
      if (sel) sel.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    });
    $("#ano-linea").addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
      const ids = paradasAno().map((x) => x.id);
      const i = ids.indexOf(estado.anoMomento) + (e.key === "ArrowRight" ? 1 : -1);
      if (i < 0 || i >= ids.length) return;
      e.preventDefault();
      estado.anoMomento = ids[i]; guardar(); pintarAno();
      $(`#ano-linea [data-parada="${ids[i]}"]`).focus();
    });
  }

  function pintarAno() {
    const A = anoData;
    if (!A || !ctx) return;
    if (!$("#ano-intro").childElementCount) $("#ano-intro").innerHTML = `<p>${t(A.intro)}</p>` + resumenRelatos();
    const paradas = paradasAno();
    if (!paradas.some((x) => x.id === estado.anoMomento)) {
      // Por defecto: el mes en que van, o «antes» si todavía no viajan.
      const actual = paradas.find((x) => x.fecha && x.fecha.getFullYear() === hoy.getFullYear() && x.fecha.getMonth() === hoy.getMonth());
      estado.anoMomento = actual ? actual.id : "antes";
    }
    const cal = Object.fromEntries(A.calendario.map((c) => [c.mes, c]));
    $("#ano-linea").innerHTML = paradas.map((p) => {
      const sel = p.id === estado.anoMomento;
      const n = relatosDeParada(p).length;
      const est = p.fecha ? cal[p.fecha.getMonth() + 1].estacion : "";
      return `<button type="button" role="tab" class="ano-estacion" data-parada="${p.id}" data-estacion="${est}" aria-selected="${sel}" tabindex="${sel ? 0 : -1}">
        <span class="ano-punto" aria-hidden="true">${n ? `<span class="ano-n">${n}</span>` : ""}</span>
        <span class="sr">${n} ${n === 1 ? "relato" : "relatos"}</span>
        <span class="ano-nombre">${p.fecha ? mesCorto(p.fecha) : "Antes"}</span>
        <span class="ano-cuando">${p.fecha ? (p.n === 1 || p.fecha.getMonth() === 0 ? p.fecha.getFullYear() : `mes ${p.n}`) : "de volar"}</span>
      </button>`;
    }).join("");

    const modo = estado.anoModo === "personas" ? "personas" : "mes";
    document.querySelectorAll("#ano-modo button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.anomodo === modo)));
    $("#ano-linea").hidden = modo !== "mes";
    $("#ano-mes").hidden = modo !== "mes";
    if (modo === "personas") { pintarPersonas(paradas); return; }

    const p = paradas.find((x) => x.id === estado.anoMomento);
    const cab = $("#ano-mes");
    // Cada mes: título y una línea de resumen (estación, a qué hora oscurece y el trabajo).
    // Las fechas y lo que hay para hacer quedan en un pliegue.
    if (!p.fecha) {
      cab.innerHTML = `<p class="ano-mes-titulo">Antes de volar</p><p class="ano-mes-resumen">Desde la visa aprobada hasta el avión de ${t("{{fechaViaje}}")}.</p>`;
    } else {
      const c = cal[p.fecha.getMonth() + 1];
      cab.dataset.estacion = c.estacion;
      cab.innerHTML = `
        <p class="ano-mes-titulo">${mayus(mesAnio(p.fecha))}</p>
        <p class="ano-mes-sub">Mes ${p.n} de 12 en Alemania</p>
        <p class="ano-mes-resumen"><strong>${ESTACION_NOMBRE[c.estacion]}.</strong> Oscurece cerca de las ${c.anochece} en Berlín. ${c.trabajo}</p>
        ${c.fechas || c.hacer ? `
        <details class="pliegue ano-mes-mas">
          <summary><h4 class="pliegue-titulo">${c.fechas && c.hacer ? "Fechas y para hacer" : c.fechas ? "Fechas del mes" : "Para hacer"}</h4>${PLIEGUE_ACCION}</summary>
          <div class="pliegue-cuerpo">
            <dl class="ano-datos">
              ${c.fechas ? `<div class="ano-dato-largo"><dt>Fechas</dt><dd>${c.fechas}</dd></div>` : ""}
              ${c.hacer ? `<div class="ano-dato-largo"><dt>Para hacer</dt><dd>${c.hacer}</dd></div>` : ""}
            </dl>
          </div>
        </details>` : ""}`;
    }
    if (!p.fecha) delete cab.dataset.estacion;

    const nombreTema = Object.fromEntries(A.temas.map((x) => [x.id, x.nombre]));
    const grupos = itemsDeParada(p);
    const relatos = relatosDeParada(p);
    const cuerpo = $("#ano-cuerpo");

    const conNombre = relatos.filter((x) => x.nivel === "persona").map((x) => escapar(x.nombre));
    const nForos = relatos.length - conNombre.length;
    const quienes = [...conNombre, ...(nForos ? [nForos === 1 ? "un foro o blog" : `${nForos} foros o blogs`] : [])];
    const listaY = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(", ") + " y " + xs[xs.length - 1] : xs[0] || "");
    const htmlRelatos = relatos.length ? `
      <details class="pliegue ano-bloque ano-relatos">
        <summary><h3 class="pliegue-titulo">Lo que contaron <span class="pliegue-n">${relatos.length}</span></h3><span class="pliegue-resumen">${listaY(quienes)}</span>${PLIEGUE_ACCION}</summary>
        <div class="pliegue-cuerpo">
        <p class="ano-bloque-sub">Primero las personas con nombre; después foros y blogs. Cada relato enlaza a su texto original.</p>
        <div class="relatos">${relatos.map((x) => `
          <article class="relato" data-nivel="${x.nivel}">
            <p class="relato-nivel">${x.nivel === "persona" ? "Persona con nombre" : "Foro o blog"}</p>
            <header>
              <p class="relato-nombre">${escapar(x.nombre)}</p>
              <p class="relato-meta">${escapar(x.pais === "no lo dice" ? "País no indicado" : x.pais)} · ${escapar(x.ciudad)}</p>
            </header>
            <p class="relato-contexto">${escapar(x.contexto)}</p>
            <p class="relato-texto">${escapar(x.texto)}</p>
            ${x.notaPagina ? `<p class="relato-nota"><strong>Nota de esta página:</strong> ${escapar(x.notaPagina)}</p>` : ""}
            <footer class="relato-pie">
              <span class="relato-sello">${escapar(mayus(x.formato))}${x.idioma !== "español" ? ` · traducido del ${escapar(x.idioma)}` : ""}</span>
              <a href="${x.url}" target="_blank" rel="noopener">Leer el original en ${escapar(x.fuente)}</a>
            </footer>
          </article>`).join("")}
        </div>
        </div>
      </details>` : "";

    const nItems = grupos.reduce((s, g) => s + g.items.length, 0);
    const temasMes = [...new Set(grupos.flatMap((g) => g.items.map((it) => nombreTema[it.tema].toLowerCase())))];
    const htmlGuia = grupos.length ? `
      <details class="pliegue ano-bloque ano-guia">
        <summary><h3 class="pliegue-titulo">Lo que conviene saber <span class="pliegue-n">${nItems}</span></h3><span class="pliegue-resumen">${nItems === 1 ? "Una pregunta" : `${nItems} preguntas`} de ${listaY(temasMes)}.</span>${PLIEGUE_ACCION}</summary>
        <div class="pliegue-cuerpo">
        <p class="ano-bloque-sub">Información general, no experiencia de alguien en particular. Sale de fuentes oficiales y de guías, enlazadas en cada punto. Toquen una pregunta para ver la respuesta.</p>
        ${grupos.map((g) => `
          ${g.titulo ? `<h4 class="ano-grupo">${g.titulo}</h4>` : ""}
          ${g.items.map((it) => `
          <details class="ano-miedo" data-tema="${it.tema}">
            <summary><span class="ano-etiqueta">${nombreTema[it.tema]}</span><h5 class="ano-pregunta">${it.miedo}</h5>${PLIEGUE_ACCION}</summary>
            <div class="ano-pasos">
              <div class="ano-paso"><h6>Lo que suele pasar</h6><p>${t(it.realidad)}</p></div>
              <div class="ano-paso ano-hacer"><h6>Qué hacer</h6><p>${t(it.hacer)}</p></div>
            </div>
            ${it.fuentes.length ? `<p class="ano-fuentes">Fuentes: ${it.fuentes.map((f) => `<a href="${f.url}" target="_blank" rel="noopener">${f.nombre}</a>`).join(", ")}</p>` : ""}
          </details>`).join("")}`).join("")}
        </div>
      </details>` : "";

    const vacio = !relatos.length && !grupos.length
      ? `<p class="ano-vacio">Nadie contó algo propio de este mes y no hay datos especiales: suele ser rutina. Arriendo a comienzo de mes, buzón una vez por semana y alemán. Lo de todos los meses está en el mes 3.</p>` : "";

    cuerpo.innerHTML = `<div class="pliegues">${htmlRelatos + htmlGuia}</div>` + vacio + `<p class="ano-nota">${t(A.nota)}</p>`;
  }

  /* Vista «Todas las personas»: cada una con todo lo que contó y el mes donde aparece. */
  function pintarPersonas(paradas) {
    const R = anoData.relatos || [];
    const dondeEsta = (x) => paradas.find((p) => (p.id === "antes" ? x.mes === 0 : x.mes === p.n || (x.mes == null && x.mesCalendario === p.fecha.getMonth() + 1)));
    const porNombre = new Map();
    R.forEach((x) => { if (!porNombre.has(x.nombre)) porNombre.set(x.nombre, []); porNombre.get(x.nombre).push(x); });
    const gente = [...porNombre.values()].sort((a, b) => (a[0].nivel === "persona" ? 0 : 1) - (b[0].nivel === "persona" ? 0 : 1));
    const etiqueta = (p) => (p.id === "antes" ? "Antes de volar" : `Mes ${p.n} · ${mesCorto(p.fecha)}`);
    $("#ano-cuerpo").innerHTML = `
      <div class="relatos personas">${gente.map((lista) => {
        const x = lista[0];
        return `
        <details class="relato relato-plegable" data-nivel="${x.nivel}">
          <summary>
          <p class="relato-nivel">${x.nivel === "persona" ? "Persona con nombre" : "Foro o blog"}</p>
          <header>
            <p class="relato-nombre">${escapar(x.nombre)}</p>
            <p class="relato-meta">${escapar(x.pais === "no lo dice" ? "País no indicado" : x.pais)} · ${escapar(x.ciudad)} · ${lista.length === 1 ? "1 momento" : `${lista.length} momentos`}</p>
          </header>
          ${PLIEGUE_ACCION}
          </summary>
          <p class="relato-contexto">${escapar(x.contexto)}</p>
          ${lista.map((y) => { const p = dondeEsta(y); return `
            <div class="persona-momento">
              ${p ? `<button type="button" class="persona-mes" data-ir-parada="${p.id}">${etiqueta(p)}</button>` : ""}
              <p class="relato-texto">${escapar(y.texto)}</p>
              ${y.notaPagina ? `<p class="relato-nota"><strong>Nota de esta página:</strong> ${escapar(y.notaPagina)}</p>` : ""}
            </div>`; }).join("")}
          <footer class="relato-pie">
            <span class="relato-sello">${escapar(mayus(x.formato))}${x.idioma !== "español" ? ` · traducido del ${escapar(x.idioma)}` : ""}</span>
            <a href="${x.url}" target="_blank" rel="noopener">Leer el original en ${escapar(x.fuente)}</a>
          </footer>
        </details>`; }).join("")}
      </div>
      <p class="ano-nota">${t(anoData.nota)}</p>`;
  }

  /* Resumen de quiénes contaron, para que se vea de dónde viene todo. */
  function resumenRelatos() {
    const R = anoData.relatos || [];
    const personas = new Set(R.filter((x) => x.nivel === "persona").map((x) => x.nombre)).size;
    const foros = new Set(R.filter((x) => x.nivel !== "persona").map((x) => x.nombre)).size;
    const paises = new Set(R.map((x) => x.pais).filter((x) => !x.startsWith("no lo dice"))).size;
    const idiomas = new Set(R.map((x) => x.idioma)).size;
    return `<details class="pliegue ano-criterio">
      <summary><h3 class="pliegue-titulo">De dónde salen los relatos</h3><span class="pliegue-resumen">${personas} personas con nombre y ${foros} textos de foros o blogs, de ${paises} países y en ${idiomas} idiomas.</span>${PLIEGUE_ACCION}</summary>
      <div class="pliegue-cuerpo"><p>${anoData.criterio}</p></div>
    </details>`;
  }

  /* ---------- Cómo leer un precio de arriendo ---------- */
  const TIPOS_PRECIO = [
    ["kalt", "Kaltmiete", "Solo el departamento"],
    ["warm", "Warmmiete", "Departamento + gastos de la casa"],
    ["todo", "Todo incluido", "Incluye luz e internet"]
  ];
  const CALEFACCION = [["poco", "Poca", 0.7], ["normal", "Como el promedio", 1], ["mucho", "Mucha", 1.45]];

  function montarArriendo() {
    const a = () => estado.arriendo;
    const tipos = $("#tipo-precio");
    TIPOS_PRECIO.forEach(([id, nombre, sub]) => {
      const b = el("button", { type: "button", "data-tipo": id }, `${nombre}<small>${sub}</small>`);
      b.addEventListener("click", () => { a().tipo = id; guardar(); pintarArriendo(); });
      tipos.append(b);
    });
    const calef = $("#calefaccion");
    CALEFACCION.forEach(([id, nombre]) => {
      const b = el("button", { type: "button", "data-calef": id }, nombre);
      b.addEventListener("click", () => { a().calef = id; guardar(); pintarArriendo(); });
      calef.append(b);
    });
    const precio = $("#precio-anuncio"), m2 = $("#m2");
    precio.value = a().precio; m2.value = a().m2;
    precio.addEventListener("input", () => { a().precio = Number(precio.value) || 0; guardar(); pintarArriendo(); });
    m2.addEventListener("input", () => { a().m2 = Number(m2.value) || 0; guardar(); pintarArriendo(); });
  }

  function pintarArriendo() {
    const a = estado.arriendo, v = plan.vivir;
    const precioIn = $("#precio-anuncio"), m2In = $("#m2");
    if (precioIn && document.activeElement !== precioIn) precioIn.value = a.precio;
    if (m2In && document.activeElement !== m2In) m2In.value = a.m2;
    document.querySelectorAll("#tipo-precio button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tipo === a.tipo)));
    document.querySelectorAll("#calefaccion button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.calef === a.calef)));
    const calefaccion = v.calefaccionM2 * a.m2;
    const frias = (v.nebenkostenM2 - v.calefaccionM2) * a.m2;
    const luz = luzMes();
    const capas = [
      ["base", "Departamento (Kaltmiete)", null],
      ["frias", "Agua, basura, conserje, escalera", frias],
      ["calor", "Calefacción y agua caliente", calefaccion],
      ["luz", "Luz", luz],
      ["internet", "Internet", v.internet],
      ["radio", "Tasa de radio y TV (una por vivienda)", v.rundfunk]
    ];
    const incluidas = { kalt: ["base"], warm: ["base", "frias", "calor"], todo: ["base", "frias", "calor", "luz", "internet", "radio"] }[a.tipo];
    const dentro = capas.filter(([id]) => id !== "base" && incluidas.includes(id)).reduce((s, c) => s + c[2], 0);
    const base = Math.max(0, a.precio - dentro);
    capas[0][2] = base;
    const total = capas.reduce((s, c) => s + c[2], 0);
    const extra = total - a.precio;
    const max = Math.max(total, 1);

    const filas = capas.slice().reverse().map(([id, nombre, monto]) => {
      const inc = incluidas.includes(id);
      return `<div class="capa c-${id}${inc ? " incluida" : ""}">
        <span class="capa-barra" style="width:${Math.max(4, (monto / max) * 100)}%"></span>
        <span class="capa-nombre">${nombre}</span>
        <span class="capa-monto">${euros(monto)}</span>
        <span class="capa-estado">${inc ? "Ya está en el precio" : "Se suma aparte"}</span>
      </div>`;
    }).join("");

    const tc = estado.tc || plan.tipoCambio.eur;
    const tipoNombre = TIPOS_PRECIO.find((x) => x[0] === a.tipo)[1];
    $("#arriendo-resultado").innerHTML = `
      <div class="capas">${filas}</div>
      <p class="arriendo-total">Si el anuncio dice <strong>${euros(a.precio)} ${tipoNombre}</strong>, en realidad pagarían cerca de <strong>${euros(total)} al mes</strong> (≈ ${pesos(total * tc)})${extra > 1 ? `: ${euros(extra)} más que el número del anuncio` : ""}.</p>`;

    // Ajuste anual de la calefacción
    const factor = CALEFACCION.find((x) => x[0] === a.calef)[2];
    const adelantoAnual = calefaccion * 12;
    const realAnual = adelantoAnual * factor;
    const dif = realAnual - adelantoAnual;
    const caja = $("#ajuste-resultado");
    if (a.tipo === "kalt" || a.tipo === "warm") {
      caja.innerHTML = `
        <div class="aa-meses" aria-hidden="true">${Array.from({ length: 12 }, () => `<span></span>`).join("")}<b></b></div>
        <p>Cada mes ${ld("pagan", "pagas")} un adelanto de ${euros(calefaccion)} por calefacción y agua caliente (${euros(adelantoAnual)} en el año). A fin de año se mide lo que <strong>${ld("ustedes usaron", "tú usaste")}</strong>: ${euros(realAnual)}.</p>
        <p class="aa-veredicto ${dif > 1 ? "mal" : dif < -1 ? "bien" : "neutro"}">${dif > 1 ? `${ld("Tendrían", "Tendrías")} que pagar ${euros(dif)} de diferencia en la liquidación anual.` : dif < -1 ? `${ld("Les", "Te")} devolverían ${euros(-dif)}.` : `${ld("Quedarían", "Quedarías")} a mano: el adelanto coincidió con lo que ${ld("usaron", "usaste")}.`}</p>`;
    } else {
      caja.innerHTML = `<p>Con todo incluido pagan un monto fijo. La liquidación anual la ve quien arrienda el departamento; pregunten por escrito si después les pueden cobrar una diferencia.</p>`;
    }
  }

  /* ---------- Dudas ---------- */
  const normal = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  /* Todas las dudas: primero los temas; al elegir uno aparecen sus preguntas.
     Lo que se escribe en el buscador revisa todas las preguntas y respuestas, sin importar el tema. */
  let dudaAbierta = false;
  function montarDudas() {
    // Los temas y dudas que solo sirven a dos personas ya vienen fuera (porGrupo).
    if (estado.tema && !dudas.temas.some((tm) => tm.id === estado.tema)) estado.tema = null;
    dudas.dudas = dudas.dudas.filter((d) => dudas.temas.some((tm) => tm.id === d.tema));
    if (!dudas.dudas.some((d) => d.id === estado.duda)) estado.duda = null;
    const buscar = $("#buscar");
    if (N() === 1 && buscar.dataset.placeholderUno) buscar.placeholder = buscar.dataset.placeholderUno;
    $("#temas").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tema]");
      if (b) elegirTema(b.dataset.tema);
    });
    $("#dudas-volver").addEventListener("click", () => {
      if (buscar.value) buscar.value = "";
      elegirTema(null);
      const primero = $("#temas button");
      if (primero) primero.focus({ preventScroll: true });
    });
    buscar.addEventListener("input", () => { dudaAbierta = false; pintarPreguntas(); });
    if (!estado.duda) estado.duda = dudas.dudas[0].id;
  }

  function elegirTema(id) {
    estado.tema = id; dudaAbierta = false; guardarLocal();
    pintarPreguntas();
    if (id) {
      const titulo = $("#dudas-lista-titulo");
      titulo.focus({ preventScroll: true });
      if (angosta.matches) $("#dudas-lista-cabeza").scrollIntoView({ block: "start" });
    }
  }

  function pintarPreguntas() {
    const q = normal($("#buscar").value.trim());
    const cont = $("#preguntas");
    const resp = $("#respuesta");
    if (resp && cont.contains(resp)) $(".dudas-cuerpo").append(resp);
    cont.innerHTML = "";
    const enTemas = !q && !estado.tema;
    const temaSel = dudas.temas.find((tm) => tm.id === estado.tema);

    // Vista de temas: cada tema con cuántas preguntas tiene.
    const temas = $("#temas");
    temas.hidden = !enTemas;
    if (enTemas) {
      temas.innerHTML = dudas.temas.map((tm) => {
        const n = dudas.dudas.filter((d) => d.tema === tm.id).length;
        return `<button type="button" class="tema-tarjeta" data-tema="${tm.id}"><b>${tm.nombre}</b><span>${n} ${n === 1 ? "pregunta" : "preguntas"}</span></button>`;
      }).join("");
    }
    $(".dudas-cuerpo").hidden = enTemas;

    const visibles = enTemas ? [] : dudas.dudas.filter((d) =>
      (q ? normal(d.pregunta + " " + t(d.respuesta).replace(/<[^>]+>/g, " ")).includes(q) : d.tema === estado.tema));

    const cabeza = $("#dudas-lista-cabeza");
    cabeza.hidden = enTemas;
    $("#dudas-lista-titulo").textContent = q
      ? `${visibles.length} ${visibles.length === 1 ? "pregunta" : "preguntas"} con «${$("#buscar").value.trim()}»`
      : temaSel ? temaSel.nombre : "";
    if (enTemas) return;

    if (!visibles.length) {
      cont.append(el("p", { class: "vacio" }, ld("No hay una respuesta con esa palabra todavía. Prueben con otra, o agréguenla en data/dudas.json.", "No hay una respuesta con esa palabra todavía. Prueba con otra, o agrégala en data/dudas.json.")));
    }
    // En pantalla ancha la respuesta está siempre a la derecha: que sea una de la lista.
    if (!angosta.matches && visibles.length && !visibles.some((d) => d.id === estado.duda)) estado.duda = visibles[0].id;
    const marcada = angosta.matches ? (dudaAbierta ? estado.duda : null) : estado.duda;
    visibles.forEach((d) => {
      const temaD = q ? dudas.temas.find((tm) => tm.id === d.tema) : null;
      const b = el("button", { type: "button", class: "pregunta", "aria-pressed": String(d.id === marcada) },
        `${d.pregunta}${temaD ? `<small class="pregunta-tema">${temaD.nombre}</small>` : ""}`);
      if (angosta.matches) b.setAttribute("aria-expanded", String(d.id === marcada));
      b.addEventListener("click", () => {
        dudaAbierta = angosta.matches ? !(d.id === estado.duda && dudaAbierta) : true;
        estado.duda = d.id; guardarLocal();
        const marca = angosta.matches ? (dudaAbierta ? d.id : null) : d.id;
        cont.querySelectorAll(".pregunta").forEach((o) => {
          const si = o === b && marca === d.id;
          o.setAttribute("aria-pressed", String(si));
          if (angosta.matches) o.setAttribute("aria-expanded", String(si));
        });
        pintarRespuesta();
        ubicarRespuesta();
        if (angosta.matches && dudaAbierta) b.scrollIntoView({ block: "start" });
      });
      cont.append(b);
    });
    pintarRespuesta();
    ubicarRespuesta();
  }

  /* En pantallas angostas la respuesta aparece justo debajo de la pregunta elegida */
  const angosta = window.matchMedia("(max-width: 860px)");
  /* En una sola columna (celular y tablet vertical), la ficha del trabajo elegido no queda
     debajo de toda la lista: se abre justo bajo su fila al tocarla y se cierra al tocarla de nuevo. */
  const columnaUnica = window.matchMedia("(max-width: 1099px)");
  const fichaAbierta = {};
  function guardarFicha(escala, ficha) { if (ficha.parentElement !== escala.parentElement) escala.parentElement.append(ficha); }
  function ubicarFicha(escala, ficha, clave) {
    const fila = escala.querySelector('.escala-fila[aria-pressed="true"]');
    if (!columnaUnica.matches) { ficha.hidden = false; return; }
    const abierta = Boolean(fila && fichaAbierta[clave]);
    if (fila) fila.setAttribute("aria-expanded", String(abierta));
    ficha.hidden = !abierta;
    if (abierta) fila.after(ficha);
  }
  function tocarFila(clave, id, actual) {
    fichaAbierta[clave] = columnaUnica.matches ? !(id === actual && fichaAbierta[clave]) : true;
  }
  /* En el celular la respuesta se abre bajo su pregunta y se cierra al tocarla de nuevo. */
  function ubicarRespuesta() {
    const r = $("#respuesta");
    const elegida = $("#preguntas .pregunta[aria-pressed='true']");
    if (angosta.matches && elegida) { elegida.after(r); r.hidden = false; }
    else { $(".dudas-cuerpo").append(r); r.hidden = angosta.matches; }
  }
  angosta.addEventListener("change", () => { if (dudas) pintarPreguntas(); });

  function pintarRespuesta() {
    const d = dudas.dudas.find((x) => x.id === estado.duda) || dudas.dudas[0];
    const tema = dudas.temas.find((tm) => tm.id === d.tema);
    $("#respuesta").innerHTML = `<p class="respuesta-tema">${tema ? tema.nombre : ""}</p><h3>${d.pregunta}</h3><div class="respuesta-cuerpo">${t(d.respuesta)}</div>`;
  }

  /* ---------- Ventana: las lucas (la cascada de prioridades) ---------- */
  const DIA_PAGO = [
    ["Lo que no se negocia, primero", "Apenas llega el sueldo, paguen arriendo y cuentas. Así nunca se gasta por accidente la plata del techo."],
    ["El colchón se separa el mismo día", "Transfieran lo del colchón a una cuenta aparte antes de gastar en otra cosa. Lo que no se ve, no se gasta."],
    ["La comida, por semana", "Dividan lo del supermercado en cuatro montos. Si una semana sobra, pasa a la siguiente."],
    ["Lo que sobre a fin de mes, al colchón", "El último día del mes, todo lo que quedó en la cuenta del día a día se va a la del colchón."],
    ["Si un mes no alcanza, se recorta desde abajo", "El orden de los baldes dice qué se sacrifica primero: nunca el techo ni la comida."]
  ];

  function montarLucas() {
    const r = $("#lucas-ingreso"), out = $("#lucas-ingreso-out");
    const poner = (v) => { estado.lucasIngreso = v; r.value = v; out.textContent = pesos(v); };
    r.addEventListener("input", () => { poner(Number(r.value)); pintarLucas(); });
    const atajos = $("#lucas-atajos");
    const opciones = () => {
      const eco = economia(), s = estado.colchonSueldos;
      return [
        ["hoy", "Lo que ganan hoy", eco.ingreso],
        ["full", "+ un full time", eco.ingreso + (Number(s.full) || 0)],
        ["ambos", "+ full y part time", eco.ingreso + (Number(s.full) || 0) + (Number(s.part) || 0)],
        ["meta", "La meta: $3 millones", 3000000]
      ];
    };
    atajos.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const o = opciones().find((x) => x[0] === b.dataset.atajo);
      if (o) { poner(o[2]); pintarLucas(); }
    });
    montarLucas.atajos = (actual) => {
      atajos.innerHTML = opciones().map(([id, nombre, v]) => `<button type="button" data-atajo="${id}" aria-pressed="${v === actual}">${nombre}<small>${pesos(v)}</small></button>`).join("");
    };
    montarLucas.poner = poner;
    $("#dia-pago").innerHTML = DIA_PAGO.map(([titulo, texto], i) => `<div class="pago"><span class="pago-num">${i + 1}</span><h4>${titulo}</h4><p>${texto}</p></div>`).join("");
  }

  function baldes(ingreso) {
    const eco = economia();
    const e = estado.economia || {};
    const n = (k) => Number(e[k]) || 0;
    const probar = estado.probarVivienda;
    const techo = probar ? probar.monto + (probar.conCuentas ? 0 : n("cuentas")) : n("arriendo") + n("cuentas");
    const lista = [
      { id: "techo", nombre: "Techo", detalle: probar ? `${probar.nombre}${probar.conCuentas ? "" : " + luz, agua, gas e internet"}` : "Arriendo, gasto común, luz, agua, gas e internet", necesita: techo },
      { id: "comer", nombre: "Comer y moverse", detalle: "Supermercado, transporte y lo demás de la casa", necesita: n("comida") + n("transporte") + n("otrosCasa") },
      { id: "cada", nombre: ld("Lo de cada uno", "Lo personal"), detalle: ld("Celular, salud, estudios y gustos de cada uno", "Celular, salud, estudios y gustos"), necesita: eco.personal[0] + eco.personal[1] },
      { id: "deudas", nombre: "Cuotas de deudas", detalle: "Para que no crezcan ni lleguen a DICOM", necesita: n("deudas") }
    ].filter((b) => b.id !== "deudas" || b.necesita > 0);
    if (enFamilia() && !probar) { lista[0].nombre = "Aporte a la casa"; lista[0].detalle = ld("Lo que ponen en la casa de su familia, si aportan", "Lo que pones en la casa de tu familia, si aportas"); }
    const c = colchon({ extra: ingreso - eco.ingreso, pieza: probar && probar.conCuentas ? probar.monto : null, arriendo: probar && !probar.conCuentas ? probar.monto : null });
    const r = calcular();
    let resto = ingreso;
    lista.forEach((b) => { b.recibe = Math.min(resto, b.necesita); resto -= b.recibe; });
    const fijo = lista.reduce((s, b) => s + b.necesita, 0);
    const colchonB = { id: "colchon", nombre: "El colchón", necesita: c.falta, recibe: Math.min(resto, c.falta), flexible: true };
    resto -= colchonB.recibe;
    colchonB.detalle = c.falta === 0 ? "Completo: se queda quieto como respaldo" : `Faltan ${pesos(c.falta)} para ${c.meses} ${c.meses === 1 ? "mes" : "meses"} de gastos`;
    const alemaniaNecesita = isFinite(r.mensual) ? r.mensual : 0;
    const alemaniaB = { id: "alemania", nombre: "Alemania", necesita: alemaniaNecesita, recibe: Math.min(resto, alemaniaNecesita), flexible: true };
    alemaniaB.detalle = alemaniaNecesita ? `El plan pide ${pesos(alemaniaNecesita)} al mes para viajar en ${mesAnio(r.V)}` : "Ya tienen lo necesario para el viaje";
    resto -= alemaniaB.recibe;
    return { lista: [...lista, ...(conColchon() ? [colchonB] : []), alemaniaB], sobra: resto, fijo, c, r };
  }

  function pintarLucas() {
    if (!montarLucas.poner) return;
    const eco = economia();
    const ingreso = estado.lucasIngreso != null ? estado.lucasIngreso : eco.ingreso || 0;
    $("#lucas-ingreso").value = ingreso; $("#lucas-ingreso-out").textContent = pesos(ingreso);
    montarLucas.atajos(ingreso);
    const probando = $("#lucas-probando");
    if (estado.probarVivienda) {
      probando.hidden = false;
      probando.innerHTML = `Probando vivir en <strong>${escapar(estado.probarVivienda.nombre)}</strong> (${pesos(estado.probarVivienda.monto)}). <button type="button" class="boton-texto" id="dejar-probar">Volver a la vivienda de hoy</button>`;
      $("#dejar-probar").addEventListener("click", () => { estado.probarVivienda = null; pintarLucas(); pintarVivir(); });
    } else probando.hidden = true;

    if (!eco.hayDatos) {
      $("#cascada").innerHTML = "";
      $("#lucas-resumen").innerHTML = `<p class="visor-etiqueta">${ld("Primero, sus números", "Primero, tus números")}</p><p>${ld("Anoten lo que ganan y gastan", "Anota lo que ganas y gastas")} en la ventana del colchón y aquí aparece cómo se reparte cada mes.</p><a class="boton" href="#economia">${ld("Anotar nuestra economía", "Anotar mi economía")}</a>`;
      return;
    }
    const { lista, sobra, fijo, c } = baldes(ingreso);
    let seco = false;
    $("#cascada").innerHTML = lista.map((b) => {
      const pct = b.necesita > 0 ? Math.min(100, (b.recibe / b.necesita) * 100) : 100;
      const lleno = b.necesita === 0 || b.recibe >= b.necesita;
      const marca = !seco && !lleno && !b.flexible;
      const aqui = !seco && b.recibe < b.necesita ? ' <span class="balde-aqui">Aquí se acaba la plata</span>' : "";
      const clase = ["balde", "bd-" + b.id, lleno ? "lleno" : "", seco ? "seco" : "", marca ? "falta" : ""].filter(Boolean).join(" ");
      if (b.recibe < b.necesita) seco = true;
      const cifra = b.flexible
        ? (b.id === "colchon" && b.necesita === 0 ? "Completo" : `${pesos(b.recibe)} este mes`)
        : `${pesos(b.recibe)} de ${pesos(b.necesita)}`;
      return `<li class="${clase}">
        <span class="balde-punto" aria-hidden="true"></span>
        <div class="balde-texto">
          <div class="balde-fila"><h4>${b.nombre}</h4><b>${cifra}</b></div>
          <p>${b.detalle}${aqui}</p>
          <span class="balde-barra" aria-hidden="true"><i style="width:${b.flexible && b.id === "colchon" && b.necesita > 0 ? Math.min(100, (b.recibe / Math.max(b.necesita, 1)) * 100) : pct}%"></i></span>
        </div>
      </li>`;
    }).join("");

    const paraAhorrar = Math.max(0, ingreso - fijo);
    const meses = c.falta > 0 && paraAhorrar > 0 ? Math.ceil(c.falta / paraAhorrar) : null; // c ya considera la vivienda que se prueba
    const extra = ingreso - eco.ingreso;
    const pv = estado.probarVivienda;
    const sim = colchon({ extra, pieza: pv && pv.conCuentas ? pv.monto : null, arriendo: pv && !pv.conCuentas ? pv.monto : null });
    const inicio = estado.colchonPrimero ? (sim.falta === 0 ? hoy : sim.listo) : hoy;
    const fecha = sim.disp > 0 && inicio ? fechaPosible(sim.disp, inicio, aporteDe(sim)) : null;
    const cubreBasico = ingreso >= fijo;
    $("#lucas-resumen").innerHTML = `
      <p class="visor-etiqueta">Con ${pesos(ingreso)} al mes</p>
      <p class="visor-titulo">${cubreBasico ? "Lo básico está cubierto" : "No alcanza para lo básico"}</p>
      <p>${cubreBasico ? `Después de lo que no se negocia quedan <strong>${pesos(paraAhorrar)}</strong> para ahorrar.` : `Faltan <strong>${pesos(fijo - ingreso)}</strong> para cubrir techo, comida y ${ld("lo de cada uno", "lo personal")}.`}</p>
      <dl class="visor-datos">
        <div><dt>Gastos que no se negocian</dt><dd>${pesos(fijo)}</dd></div>
        ${conColchon() ? `<div><dt>Colchón completo</dt><dd>${c.falta === 0 ? "Ya está" : meses ? `en ${meses} ${meses === 1 ? "mes" : "meses"}` : "—"}</dd></div>` : ""}
        <div><dt>Alemania, lo antes posible</dt><dd>${fecha ? mesAnio(fecha) : "—"}</dd></div>
        ${sobra > 0 ? `<div><dt>Sobra después de todo</dt><dd class="pos">${pesos(sobra)}</dd></div>` : ""}
      </dl>
      <p class="nota">Es una simulación: no cambia sus datos.</p>`;
  }

  /* ---------- Ventana: trabajos ---------- */
  const ESCALA_MAX = 2200000;
  function montarTrabajos() {
    $("#trabajos-intro").textContent = trabajosData.intro;
    $("#trabajos-conclusion").textContent = trabajosData.conclusion;
    $("#trabajos-corto").textContent = trabajosData.conclusionCorta || "";
    const idsFiltro = new Set(trabajosData.filtros.map((x) => x.id));
    estado.filtrosTrabajo = (estado.filtrosTrabajo || []).filter((id) => idsFiltro.has(id));
    const idsTrabajo = new Set(["hoy", "full-min", "part-min", ...trabajosData.trabajos.map((t) => t.id)]);
    plan.personas.forEach((_, i) => { if (!idsTrabajo.has(estado.combina[i])) estado.combina[i] = "hoy"; });
    const f = $("#trabajos-filtros");
    f.innerHTML = trabajosData.filtros.map((x) => `<button type="button" data-filtro="${x.id}">${x.nombre}</button>`).join("");
    f.addEventListener("click", (e) => {
      const b = e.target.closest("[data-filtro]");
      if (!b) return;
      const id = b.dataset.filtro;
      const s = new Set(estado.filtrosTrabajo);
      if (s.has(id)) s.delete(id); else s.add(id);
      estado.filtrosTrabajo = [...s];
      pintarTrabajos();
    });
    $("#escala").addEventListener("click", (e) => {
      const b = e.target.closest("[data-trabajo]");
      if (!b) return;
      tocarFila("trabajos", b.dataset.trabajo, estado.trabajo);
      estado.trabajo = b.dataset.trabajo;
      pintarTrabajos();
      if (angosta.matches && fichaAbierta.trabajos) $("#trabajo-detalle").scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    columnaUnica.addEventListener("change", () => pintarTrabajos());
    $("#postular-armar").addEventListener("click", (e) => {
      const k = e.target.closest("[data-kw]"), x = e.target.closest("[data-extra]");
      if (k) buscaK = k.dataset.kw;
      if (x) { const v = x.dataset.extra; if (buscaExtras.has(v)) buscaExtras.delete(v); else buscaExtras.add(v); }
      if (k || x) pintarPostular();
    });
    $("#plataformas").addEventListener("click", (e) => {
      const a = e.target.closest("[data-copiar]");
      if (!a) return;
      const texto = a.dataset.copiar;
      if (navigator.clipboard) navigator.clipboard.writeText(texto).then(() => avisoBreve(`Copiado: «${texto}». Péguenlo en el buscador.`), () => {});
    });
    const todas = new Map();
    trabajosData.trabajos.forEach((t) => t.fuentes.forEach((x) => todas.set(x.url, x)));
    todas.set(trabajosData.medianaFuente.url, trabajosData.medianaFuente);
    pintarFuentesVista($("#trabajos-fuentes"), trabajosData.revisado, [...todas.values()]);

    const cont = $("#combina-personas");
    plan.personas.forEach((nombre, i) => {
      const fila = el("div", { class: "combina-persona" });
      fila.innerHTML = `<label><span>${nombre}</span><select data-combina="${i}">
        <option value="hoy">Sigue como hoy</option>
        <optgroup label="Con el sueldo mínimo">
          <option value="full-min">Full time con sueldo mínimo (con gratificación)</option>
          <option value="part-min">Part time de 30 horas (con gratificación)</option>
        </optgroup>
        <optgroup label="Trabajos del estudio">
          ${trabajosData.trabajos.map((t) => `<option value="${t.id}">${t.nombre}</option>`).join("")}
        </optgroup>
      </select></label>
      <label class="check-chico"><input type="checkbox" data-mantiene="${i}"> y mantiene su trabajo de hoy</label>`;
      cont.append(fila);
    });
    const vive = el("div", { class: "combina-persona combina-vive" });
    vive.innerHTML = `<label><span>Dónde viven</span><select data-vive>
      <option value="hoy">Donde viven hoy</option>
      <option value="pieza">Pieza para dos, cuentas incluidas</option>
      <optgroup label="Departamento 1D (arriendo promedio + gasto común)">
        ${barriosData.comunas.map((c) => `<option value="${c.id}">${c.nombre}</option>`).join("")}
      </optgroup>
    </select></label>`;
    cont.append(vive);
    cont.addEventListener("change", (e) => {
      const v = e.target.closest("[data-vive]");
      if (v) estado.combina.vive = v.value;
      const s = e.target.closest("[data-combina]"), m = e.target.closest("[data-mantiene]");
      if (s) estado.combina[s.dataset.combina] = s.value;
      if (m) estado.combina["m" + m.dataset.mantiene] = m.checked;
      guardar(); pintarCombina();
    });
    const mostrar = () => {
      plan.personas.forEach((_, i) => {
        cont.querySelector(`[data-combina="${i}"]`).value = estado.combina[i] || "hoy";
        cont.querySelector(`[data-mantiene="${i}"]`).checked = Boolean(estado.combina["m" + i]);
      });
      cont.querySelector("[data-vive]").value = estado.combina.vive || "hoy";
    };
    mostrar();
    sincronizadores.push(mostrar);
  }

  /* Las fuentes de cada vista quedan en un pliegue al final: se ven completas al tocarlo. */
  function pintarFuentesVista(caja, revisado, lista) {
    const { det, cuerpo } = pliegue({ titulo: "Fuentes", resumen: `${lista.length} enlaces, revisados el ${fechaTexto(revisado)}` });
    cuerpo.innerHTML = lista.map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${x.nombre}</a>`).join("");
    caja.replaceChildren(det);
  }

  const fechaTexto = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} de ${MESES[m - 1]} de ${y}`; };

  function pintarTrabajos() {
    const filtros = new Set(estado.filtrosTrabajo || []);
    document.querySelectorAll("#trabajos-filtros button").forEach((b) => b.setAttribute("aria-pressed", String(filtros.has(b.dataset.filtro))));
    const visibles = trabajosData.trabajos.filter((t) => [...filtros].every((f) => t.tags.includes(f)));
    if (!visibles.some((t) => t.id === estado.trabajo)) estado.trabajo = visibles[0] ? visibles[0].id : null;
    const x = (v) => `${Math.min(100, (v / ESCALA_MAX) * 100)}%`;
    const meta = trabajosData.metaPersona, med = trabajosData.mediana;
    guardarFicha($("#escala"), $("#trabajo-detalle"));
    $("#escala").innerHTML = `
      <div class="escala-ejes" aria-hidden="true">
        <span class="eje-med" style="left:${x(med)}"><span>Mitad de Chile ${pesos(med)}</span></span>
        <span class="eje-meta" style="left:${x(meta)}"><span>Meta ${pesos(meta)}</span></span>
      </div>
      ${visibles.length ? visibles.map((t) => `
        <button type="button" class="escala-fila" data-trabajo="${t.id}" aria-pressed="${t.id === estado.trabajo}">
          <span class="escala-nombre"><i class="entrada entrada-${t.entrada}" title="${trabajosData.entradas[t.entrada]}"></i>${t.nombre}</span>
          <span class="escala-pista"><i style="left:${x(t.min)};width:calc(${x(t.max)} - ${x(t.min)})"></i></span>
          <span class="escala-monto">${pesos(t.min)} – ${pesos(t.max)}</span>
        </button>`).join("") : `<p class="nota">Ningún trabajo cumple todos esos filtros a la vez.</p>`}
      <div class="escala-pie" aria-hidden="true"><span>$0</span><span>${pesos(ESCALA_MAX / 2)}</span><span>${pesos(ESCALA_MAX)}</span></div>`;
    const t = trabajosData.trabajos.find((j) => j.id === estado.trabajo);
    // Si la persona abrió «Qué piden…», sigue abierto al cambiar de trabajo.
    const plegado = $("#trabajo-detalle .pliegue");
    const detalleAbierto = Boolean(plegado && plegado.open);
    $("#trabajo-detalle").innerHTML = t ? `
      <p class="visor-etiqueta">Líquido al mes, según avisos de 2026</p>
      <h3>${t.nombre}</h3>
      <p class="detalle-rango">${pesos(t.min)} a ${pesos(t.max)}</p>
      <p>${t.detalle}</p>
      ${t.buscar ? `<a class="boton detalle-buscar" href="#postular">Buscar avisos de esto</a>` : ""}
      <details class="pliegue pliegue-oscuro"${detalleAbierto ? " open" : ""}>
        <summary><h4 class="pliegue-titulo">Qué piden y cuánto cuesta entrar</h4><span class="pliegue-resumen">${t.ojo ? "Requisitos, dónde buscar, un aviso importante y fuentes." : "Requisitos, dónde buscar y fuentes."}</span>${PLIEGUE_ACCION}</summary>
        <div class="pliegue-cuerpo">
      <p class="detalle-req"><strong>Piden:</strong> ${t.requisitos}</p>
      <p class="detalle-req detalle-entrada entrada-txt-${t.entrada}"><strong>Para entrar:</strong> ${t.costo || "no hay que pagar nada antes."}</p>
      ${t.donde ? `<p class="detalle-req"><strong>Dónde buscar:</strong> ${t.donde}</p>` : ""}
      ${t.ojo ? `<p class="detalle-ojo"><strong>Ojo:</strong> ${t.ojo}</p>` : ""}
      <div class="detalle-tags">${t.tags.map((g) => `<span>${(trabajosData.filtros.find((f) => f.id === g) || {}).nombre || trabajosData.entradas[g] || g}</span>`).join("")}</div>
      <div class="detalle-fuentes">${t.fuentes.map((f) => `<a href="${f.url}" target="_blank" rel="noopener">${f.nombre}</a>`).join("")}</div>
        </div>
      </details>` : "";
    ubicarFicha($("#escala"), $("#trabajo-detalle"), "trabajos");
    pintarPostular();
    pintarCombina();
  }

  /* Dónde postular: las palabras del trabajo elegido, armadas como búsqueda en cada portal. */
  let buscaK = null;
  const buscaExtras = new Set();
  const enGuiones = (q) => q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  function pintarPostular() {
    const caja = $("#postular-armar");
    if (!caja) return;
    const t = trabajosData.trabajos.find((j) => j.id === estado.trabajo);
    const claves = (t && t.buscar) || [];
    if (!claves.includes(buscaK)) buscaK = claves[0] || null;
    const q = [buscaK, ...buscaExtras].filter(Boolean).join(" ");
    caja.innerHTML = t && buscaK ? `
      <p class="postular-para">Buscando <strong>${t.nombre}</strong>. Elijan las palabras:</p>
      <div class="postular-claves" role="group" aria-label="Palabras para buscar">
        ${claves.map((k) => `<button type="button" data-kw="${attr(k)}" aria-pressed="${k === buscaK}">${k}</button>`).join("")}
        <span class="postular-mas">${trabajosData.agregados.map((x) => `<button type="button" data-extra="${attr(x)}" aria-pressed="${buscaExtras.has(x)}">+ ${x}</button>`).join("")}</span>
      </div>` : `<p class="postular-para">Elijan un trabajo de la escala para armar la búsqueda.</p>`;
    $("#plataformas").innerHTML = trabajosData.plataformas.map((p) => {
      const url = q && p.busca ? p.busca.replace("{q}", encodeURIComponent(q)).replace("{guion}", enGuiones(q)) : (p.inicio || p.busca.replace(/\/(trabajo-|jobs).*$/, "/"));
      const accion = q ? (p.busca ? `Ver «${escapar(q)}»` : `Copia «${escapar(q)}» y abre`) : "Abrir";
      return `<a class="plataforma" href="${url}" target="_blank" rel="noopener" ${q && !p.busca ? `data-copiar="${attr(q)}"` : ""}>
        <span class="plataforma-nombre">${p.nombre}</span>
        <span class="plataforma-para">${p.para}</span>
        <span class="plataforma-accion">${accion} ↗</span></a>`;
    }).join("");
  }

  function pintarCombina() {
    const caja = $("#combina-resultado");
    if (!caja) return;
    const eco = economia();
    const sm = estado.colchonSueldos;
    const medio = (id) => {
      if (id === "full-min") return Number(sm.full) || 0;
      if (id === "part-min") return Number(sm.part) || 0;
      const t = trabajosData.trabajos.find((j) => j.id === id);
      return t ? (t.min + t.max) / 2 : 0;
    };
    const ingresos = plan.personas.map((_, i) => {
      const sel = estado.combina[i] || "hoy";
      const hoyI = eco.sueldo[i] || 0;
      if (sel === "hoy") return hoyI;
      return medio(sel) + (estado.combina["m" + i] ? hoyI : 0);
    });
    const total = ingresos[0] + ingresos[1];
    if (!eco.hayDatos) {
      caja.innerHTML = `<p class="nota">${ld("Anoten lo que gana cada uno", "Anota lo que ganas")} en la ventana del colchón para comparar con lo de hoy.</p>`;
      return;
    }
    const extra = total - eco.ingreso;
    const vive = estado.combina.vive || "hoy";
    const comuna = barriosData.comunas.find((x) => x.id === vive);
    const pieza = vive === "pieza" ? barriosData.pieza.max : null;
    const arriendo = comuna ? comuna.arriendo + barriosData.gastosComunes : null;
    const c = colchon({ extra, pieza, arriendo });
    const inicio = estado.colchonPrimero ? (c.falta === 0 ? hoy : c.listo) : hoy;
    const fecha = c.disp > 0 && inicio ? fechaPosible(c.disp, inicio, aporteDe(c)) : null;
    const metaDos = trabajosData.metaPersona * N();
    const vivienda = pieza != null ? pieza : (arriendo != null ? arriendo : eco.arriendo) + eco.cuentas;
    const viviendaTexto = pieza != null ? "la pieza (todo incluido)" : comuna ? `${comuna.nombre} con gasto común y cuentas` : "la vivienda de hoy con cuentas";
    caja.innerHTML = `
      <div class="combina-barra" role="img" aria-label="Entrarían ${pesos(total)} de una meta de ${pesos(metaDos)}">
        <i style="width:${Math.min(100, (total / metaDos) * 100)}%"></i>
        <span>${Math.round((total / metaDos) * 100)}% de la meta de ${millones(metaDos)}</span>
      </div>
      <div class="esc-cifras">
        <div class="esc-cifra"><span>Entrarían al mes</span><b>${pesos(total)}</b></div>
        ${conColchon() ? `<div class="esc-cifra"><span>Colchón completo</span><b>${c.falta === 0 ? "Ya está" : c.listo ? mesAnio(c.listo) : "No llega"}</b></div>` : ""}
        <div class="esc-cifra"><span>Alemania, lo antes posible</span><b>${fecha ? mesAnio(fecha) : "—"}</b></div>
      </div>
      <p class="esc-explica">Vivienda: ${viviendaTexto}, ${pesos(vivienda)} al mes (${Math.round((vivienda / Math.max(total, 1)) * 100)}% de lo que entraría). ${c.disp > 0 ? `Después de todos los gastos les quedarían ${pesos(c.disp)} al mes.` : `Seguiría faltando ${pesos(-c.disp)} al mes.`}</p>
      <div class="combina-botones">
        <button type="button" class="boton" id="combina-lucas">Ver este mes en Las lucas</button>
        ${fecha ? `<button type="button" class="boton-texto" id="usar-combina">Usar ${mesAnio(fecha)} como fecha de viaje</button>` : ""}
      </div>`;
    $("#combina-lucas").addEventListener("click", () => {
      estado.lucasIngreso = total;
      estado.probarVivienda = pieza != null ? { nombre: "una pieza para dos", monto: pieza, conCuentas: true }
        : comuna ? { nombre: comuna.nombre, monto: arriendo, conCuentas: false } : null;
      location.hash = "#lucas";
      pintarLucas();
    });
    const usar = $("#usar-combina");
    if (usar) usar.addEventListener("click", () => {
      estado.viaje = { m: fecha.getMonth(), y: fecha.getFullYear() };
      guardar(); refrescarTodo(); location.hash = "#inicio";
    });
  }

  /* ---------- Ventana: dónde vivir ---------- */
  const COLOR_LINEA = { L1: "#e2231a", L2: "#f6a800", L3: "#8c5a2b", L4: "#1b5fa8", L4A: "#3aa9e0", L5: "#2e9a4a", L6: "#8a3c97" };
  function montarVivir() {
    $("#vivir-intro").textContent = barriosData.intro;
    $("#vivir-region").textContent = `${barriosData.regionVictimizacion} ${barriosData.linea7}`;
    columnaUnica.addEventListener("change", () => pintarVivir());
    const r = $("#vivir-tope"), out = $("#vivir-tope-out");
    if (!estado.vivirTope) estado.vivirTope = 350000;
    r.value = estado.vivirTope; out.textContent = pesos(estado.vivirTope);
    r.addEventListener("input", () => { estado.vivirTope = Number(r.value); out.textContent = pesos(estado.vivirTope); pintarVivir(); });
    $("#carriles").addEventListener("click", (e) => {
      const b = e.target.closest("[data-comuna]");
      if (!b) return;
      tocarFila("vivir", b.dataset.comuna, estado.comunaSel);
      estado.comunaSel = b.dataset.comuna;
      pintarVivir();
      if (angosta.matches && fichaAbierta.vivir) $("#comuna-detalle").scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    pintarFuentesVista($("#vivir-fuentes"), barriosData.revisado, barriosData.fuentes);
  }

  const chipsLineas = (ls) => ls.map((l) => `<span class="linea-chip" style="--c:${COLOR_LINEA[l] || "#182638"}">${l}</span>`).join("");

  function pintarVivir() {
    if (!barriosData) return;
    const tope = estado.vivirTope || 350000;
    const gc = barriosData.gastosComunes;
    const p = barriosData.pieza;
    const items = [
      { id: "pieza", nombre: "Pieza para dos", arriendo: p.min, max: p.max, lineas: [], seguridad: "sin-dato", pieza: true },
      ...barriosData.comunas
    ];
    if (!items.some((c) => c.id === estado.comunaSel)) estado.comunaSel = "san-miguel";
    guardarFicha($("#carriles"), $("#comuna-detalle"));
    $("#carriles").innerHTML = barriosData.niveles.map((n) => {
      const enCarril = items.filter((c) => c.seguridad === n.id && !c.pieza).sort((a, b) => a.arriendo - b.arriendo);
      if (n.id === "sin-dato") enCarril.unshift(items[0]);
      if (!enCarril.length) return "";
      return `<div class="carril carril-${n.id}">
        <p class="carril-nombre">${n.id === "sin-dato" ? "Otras opciones" : n.nombre}</p>
        <div class="carril-chips">${enCarril.map((c) => {
          const sobre = c.arriendo > tope;
          return `<button type="button" class="comuna-chip${sobre ? " sobre" : ""}" data-comuna="${c.id}" aria-pressed="${c.id === estado.comunaSel}">
            <span class="chip-nombre">${c.nombre}</span>
            <span class="chip-precio">${c.pieza ? `${pesos(c.arriendo)}–${pesos(c.max).replace("$", "")}` : pesos(c.arriendo)}</span>
            ${c.lineas.length ? `<span class="chip-lineas">${chipsLineas(c.lineas)}</span>` : ""}
          </button>`;
        }).join("")}</div>
      </div>`;
    }).join("");

    const c = items.find((x) => x.id === estado.comunaSel);
    const eco = economia();
    const total = c.pieza ? c.max : c.arriendo + gc;
    const nivel = barriosData.niveles.find((n) => n.id === c.seguridad);
    const pct = eco.ingreso ? Math.round((total / eco.ingreso) * 100) : null;
    $("#comuna-detalle").innerHTML = `
      <p class="visor-etiqueta">${c.pieza ? "Pieza, cuentas incluidas" : `Seguridad: ${nivel.nombre.toLowerCase()}`}</p>
      <h3>${c.nombre}</h3>
      ${c.lineas.length ? `<p class="detalle-lineas">${chipsLineas(c.lineas)} <span>Metro</span></p>` : ""}
      <div class="esc-cifras">
        <div class="esc-cifra"><span>${c.pieza ? "Arriendo" : "Arriendo 1D (2025)"}</span><b>${c.pieza ? `${pesos(c.arriendo)}–${pesos(c.max).replace("$", "")}` : pesos(c.arriendo)}</b></div>
        <div class="esc-cifra"><span>${c.pieza ? "Total al mes" : `Con gasto común (~${pesos(gc)})`}</span><b>${pesos(total)}</b></div>
        <div class="esc-cifra"><span>De lo que ganan hoy</span><b class="${pct != null && pct > 40 ? "neg" : "pos"}">${pct != null ? pct + "%" : "—"}</b></div>
      </div>
      ${c.pieza ? `<p>${barriosData.pieza.nota}</p>` : `${c.senales.map((s) => `<p class="senal">${s}</p>`).join("")}<p class="nota">${c.nota}</p>`}
      <button type="button" class="boton" id="probar-vivienda">Probar en Las lucas</button>`;
    $("#probar-vivienda").addEventListener("click", () => {
      estado.probarVivienda = c.pieza
        ? { nombre: "una pieza para dos", monto: c.max, conCuentas: true }
        : { nombre: c.nombre, monto: c.arriendo + gc, conCuentas: false };
      location.hash = "#lucas";
      pintarLucas();
    });
    // En una sola columna la ficha se abre bajo el grupo de la comuna tocada.
    const ficha = $("#comuna-detalle");
    const chip = $("#carriles .comuna-chip[aria-pressed='true']");
    if (!columnaUnica.matches) { ficha.hidden = false; return; }
    const abierta = Boolean(chip && fichaAbierta.vivir);
    if (chip) { chip.setAttribute("aria-expanded", String(abierta)); chip.setAttribute("aria-pressed", String(abierta)); }
    ficha.hidden = !abierta;
    if (abierta) chip.closest(".carril").append(ficha);
  }

  /* ---------- Buscar allá: trabajo y vivienda en Alemania ---------- */
  const ENTRADA_CLASE = { libre: "libre", certificado: "curso", ojo: "inversion" };
  const HORAS_MES = 173.33, LIQUIDO = 0.72;
  let deClave = null;
  const deExtras = new Set();

  function ciudadBuscar() {
    const ids = Object.keys(buscarData.vivienda.ciudades);
    if (!ids.includes(estado.ciudad) && estado.ciudad !== "temporada") return ids[0];
    return estado.ciudad;
  }

  function montarBuscarAlla() {
    if (!buscarData) return;
    const b = buscarData;
    $("#buscar-intro").textContent = b.intro;
    $("#de-nota").textContent = b.trabajo.nota;
    $("#viv-intro").textContent = b.vivienda.intro;
    estado.deFiltros = estado.deFiltros || [];
    estado.vivTope = estado.vivTope || 900;

    // Ciudad compartida con «¿Dónde llegamos?»
    $("#buscar-ciudades").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-bciudad]");
      if (!btn) return;
      estado.ciudad = btn.dataset.bciudad; guardar(); todo();
    });

    // Pestañas
    const tabs = document.querySelectorAll("#buscar-alla [role=tab]");
    const elegir = (id) => {
      estado.buscarPestana = id; guardar();
      tabs.forEach((t) => {
        const on = t.id === "tab-buscar-" + id;
        t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
        $("#" + t.getAttribute("aria-controls")).hidden = !on;
      });
    };
    tabs.forEach((t) => t.addEventListener("click", () => elegir(t.id.replace("tab-buscar-", ""))));
    elegir(estado.buscarPestana || "trabajo");

    // Trabajo
    const f = $("#de-filtros");
    f.innerHTML = b.trabajo.filtros.map((x) => `<button type="button" data-dfiltro="${x.id}">${x.nombre}</button>`).join("");
    f.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dfiltro]");
      if (!btn) return;
      const set = new Set(estado.deFiltros);
      const id = btn.dataset.dfiltro;
      if (set.has(id)) set.delete(id); else set.add(id);
      estado.deFiltros = [...set]; guardar(); pintarBuscarAlla();
    });
    $("#de-escala").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-detrabajo]");
      if (!btn) return;
      tocarFila("alla", btn.dataset.detrabajo, estado.deTrabajo);
      estado.deTrabajo = btn.dataset.detrabajo; guardar(); pintarBuscarAlla();
      if (angosta.matches && fichaAbierta.alla) $("#de-detalle").scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    columnaUnica.addEventListener("change", () => pintarDeTrabajos());
    $("#de-armar").addEventListener("click", (e) => {
      const k = e.target.closest("[data-dkw]"), x = e.target.closest("[data-dextra]");
      if (k) deClave = k.dataset.dkw;
      if (x) { const v = x.dataset.dextra; if (deExtras.has(v)) deExtras.delete(v); else deExtras.add(v); }
      if (k || x) pintarDePortales();
    });
    const copiarAlAbrir = (e) => {
      const a = e.target.closest("[data-copiar]");
      if (!a) return;
      const texto = a.dataset.copiar;
      if (navigator.clipboard) navigator.clipboard.writeText(texto).then(() => avisoBreve(`Copiado: «${texto}». Péguenlo en el buscador.`), () => {});
    };
    $("#de-portales").addEventListener("click", copiarAlAbrir);
    $("#viv-portales").addEventListener("click", copiarAlAbrir);

    // Vivienda
    const r = $("#viv-tope"), out = $("#viv-tope-out");
    r.value = estado.vivTope; out.textContent = euros(estado.vivTope);
    r.addEventListener("input", () => { estado.vivTope = Number(r.value); out.textContent = euros(estado.vivTope); guardar(); pintarViviendaAlla(); });
    $("#viv-opciones").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-bciudad]");
      if (btn) { estado.ciudad = btn.dataset.bciudad; guardar(); todo(); }
    });

    montarMappe();

    // Fuentes
    const todas = new Map();
    b.trabajo.trabajos.forEach((t) => t.fuentes.forEach((x) => todas.set(x.url, x)));
    b.vivienda.fuentes.forEach((x) => todas.set(x.url, x));
    pintarFuentesVista($("#buscar-fuentes"), b.revisado, [...todas.values()]);
  }

  function montarMappe() {
    const V = buscarData.vivienda;
    const grid = $("#viv-mappe");
    grid.innerHTML = "";
    V.mappe.forEach((d) => {
      const completo = plan.personas.every((_, i) => marcado(claveMarca("mappe", d.id, i)));
      const card = el("div", { class: "doc" + (completo ? " completo" : "") });
      card.innerHTML = `<details><summary><span class="doc-nombre">${d.nombre}</span><span class="doc-corto">Toquen para ver qué es</span></summary><p class="doc-detalle">${d.texto}</p></details>`;
      const marcas = el("div", { class: "marcas" });
      plan.personas.forEach((nombre, i) => {
        const k = claveMarca("mappe", d.id, i);
        const b = el("button", { type: "button", class: "marca-persona", "aria-pressed": String(marcado(k)), "aria-label": `${d.nombre}: ${nombre}` }, nombre);
        b.addEventListener("click", () => {
          alternar(k);
          b.setAttribute("aria-pressed", String(marcado(k)));
          card.classList.toggle("completo", plan.personas.every((_, j) => marcado(claveMarca("mappe", d.id, j))));
        });
        marcas.append(b);
      });
      card.append(marcas);
      grid.append(card);
    });
  }

  function pintarBuscarAlla() {
    if (!buscarData) return;
    const idC = ciudadBuscar();
    $("#buscar-ciudades").innerHTML = ciudades.ciudades.map((c) =>
      `<button type="button" data-bciudad="${c.id}" aria-pressed="${c.id === idC}">${c.nombre}</button>`).join("");
    pintarDeTrabajos();
    pintarViviendaAlla();
  }

  function pintarDeTrabajos() {
    const T = buscarData.trabajo;
    const filtros = new Set(estado.deFiltros || []);
    document.querySelectorAll("#de-filtros button").forEach((b) => b.setAttribute("aria-pressed", String(filtros.has(b.dataset.dfiltro))));
    const visibles = T.trabajos.filter((t) => [...filtros].every((f) => t.tags.includes(f)));
    if (!visibles.some((t) => t.id === estado.deTrabajo)) estado.deTrabajo = visibles[0] ? visibles[0].id : null;
    const max = T.escalaMax, minimo = plan.sueldo.hora2027;
    const x = (v) => `${Math.min(100, (v / max) * 100)}%`;
    const eur2 = (v) => "€" + v.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    guardarFicha($("#de-escala"), $("#de-detalle"));
    const plegado = $("#de-detalle .pliegue");
    const detalleAbierto = Boolean(plegado && plegado.open);
    $("#de-escala").innerHTML = `
      <div class="escala-ejes" aria-hidden="true">
        <span class="eje-meta" style="left:${x(minimo)}"><span>Mínimo 2027 ${eur2(minimo)}</span></span>
      </div>
      ${visibles.length ? visibles.map((t) => `
        <button type="button" class="escala-fila" data-detrabajo="${t.id}" aria-pressed="${t.id === estado.deTrabajo}">
          <span class="escala-nombre"><i class="entrada entrada-${ENTRADA_CLASE[t.entrada]}" title="${T.entradas[t.entrada]}"></i>${t.nombre}</span>
          <span class="escala-pista"><i style="left:${x(t.min)};width:calc(${x(t.max)} - ${x(t.min)})"></i></span>
          <span class="escala-monto">${eur2(t.min)} – ${eur2(t.max)} la hora · ${T.idiomas[t.idioma]}</span>
        </button>`).join("") : `<p class="nota">Ningún trabajo cumple todos esos filtros a la vez.</p>`}
      <div class="escala-pie" aria-hidden="true"><span>€0</span><span>${eur2(max / 2)}</span><span>${eur2(max)} la hora</span></div>`;

    const t = T.trabajos.find((j) => j.id === estado.deTrabajo);
    const idC = ciudadBuscar();
    const c = ciudades.ciudades.find((z) => z.id === idC) || ciudades.ciudades[0];
    const gastoCiudad = c.gastos.vivienda + c.gastos.comida + c.gastos.transporte + c.gastos.otros;
    if (t) {
      const medio = (t.min + t.max) / 2;
      const liquidoMes = medio * HORAS_MES * LIQUIDO;
      const dos = liquidoMes * N();
      const sobra = dos - gastoCiudad;
      $("#de-detalle").innerHTML = `
        <p class="visor-etiqueta">${t.de}</p>
        <h3>${t.nombre}</h3>
        <p class="detalle-rango">${eur2(t.min)} a ${eur2(t.max)} la hora</p>
        <div class="esc-cifras">
          <div class="esc-cifra"><span>Líquido al mes, jornada completa</span><b>${euros(liquidoMes)}</b></div>
          <div class="esc-cifra"><span>${ld("Los dos en esto", "Al mes")}</span><b>${euros(dos)}</b></div>
          <div class="esc-cifra"><span>Después de vivir en ${c.nombre}</span><b class="${sobra >= 0 ? "pos" : "neg"}">${sobra >= 0 ? "+" : "−"}${euros(Math.abs(sobra))}</b></div>
        </div>
        <p>${t.detalle}</p>
        <a class="boton detalle-buscar" href="#de-postular">Buscar avisos de esto</a>
        <details class="pliegue pliegue-oscuro"${detalleAbierto ? " open" : ""}>
          <summary><h4 class="pliegue-titulo">Idioma, qué piden y cuánto cuesta entrar</h4><span class="pliegue-resumen">${t.ojo ? "Requisitos, dónde buscar, un aviso importante y fuentes." : "Requisitos, dónde buscar y fuentes."}</span>${PLIEGUE_ACCION}</summary>
          <div class="pliegue-cuerpo">
        <p class="detalle-req"><strong>Idioma:</strong> ${T.idiomas[t.idioma]}.</p>
        <p class="detalle-req"><strong>Piden:</strong> ${t.requisitos}</p>
        <p class="detalle-req detalle-entrada entrada-txt-${ENTRADA_CLASE[t.entrada]}"><strong>Para entrar:</strong> ${t.costo || (t.entrada === "libre" ? "no hay que pagar nada antes." : T.entradas[t.entrada] + ".")}</p>
        ${t.donde ? `<p class="detalle-req"><strong>Dónde buscar:</strong> ${t.donde}</p>` : ""}
        ${t.ojo ? `<p class="detalle-ojo"><strong>Ojo:</strong> ${t.ojo}</p>` : ""}
        <div class="detalle-tags">${t.tags.map((g) => `<span>${(T.filtros.find((f) => f.id === g) || {}).nombre || g}</span>`).join("")}</div>
        ${t.fuentes.length ? `<div class="detalle-fuentes">${t.fuentes.map((f) => `<a href="${f.url}" target="_blank" rel="noopener">${f.nombre}</a>`).join("")}</div>` : ""}
          </div>
        </details>`;
    } else $("#de-detalle").innerHTML = "";
    ubicarFicha($("#de-escala"), $("#de-detalle"), "alla");
    pintarDePortales();
  }

  function pintarDePortales() {
    const T = buscarData.trabajo;
    const t = T.trabajos.find((j) => j.id === estado.deTrabajo);
    const claves = (t && t.buscar) || [];
    if (!claves.includes(deClave)) deClave = claves[0] || null;
    const q = [deClave, ...deExtras].filter(Boolean).join(" ");
    const idC = ciudadBuscar();
    const datosC = buscarData.vivienda.ciudades[idC];
    const ciudadDe = datosC ? datosC.de : "";
    const nombreC = (ciudades.ciudades.find((z) => z.id === idC) || {}).nombre || "";
    $("#de-armar").innerHTML = t && deClave ? `
      <p class="postular-para">Buscando <strong>${t.nombre}</strong>${ciudadDe ? ` en <strong>${nombreC}</strong>` : ""}. Elijan las palabras:</p>
      <div class="postular-claves" role="group" aria-label="Palabras para buscar">
        ${claves.map((k) => `<button type="button" data-dkw="${attr(k)}" aria-pressed="${k === deClave}">${k}</button>`).join("")}
        <span class="postular-mas">${T.agregados.map((x) => `<button type="button" data-dextra="${attr(x)}" aria-pressed="${deExtras.has(x)}">+ ${x}</button>`).join("")}</span>
      </div>` : `<p class="postular-para">Elijan un trabajo de la escala para armar la búsqueda.</p>`;
    const grupo = `latinos en ${ciudadDe || "Alemania"}`;
    $("#de-portales").innerHTML = T.portales.map((p) => {
      let url, accion, copiar = "";
      if (p.grupos) { url = p.grupos.replace("{grupo}", encodeURIComponent(grupo)); accion = `Buscar «${grupo}»`; }
      else if (p.busca && q) {
        url = p.busca.replace("{q}", encodeURIComponent(q)).replace("{guion}", enGuiones(q))
          .replace("{ciudad}", encodeURIComponent(ciudadDe)).replace("{ciudadGuion}", enGuiones(ciudadDe || "deutschland"));
        accion = `Ver «${escapar(q)}»`;
      } else { url = p.inicio || p.busca.split("?")[0]; accion = q ? `Copia «${escapar(q)}» y abre` : "Abrir"; if (q) copiar = `data-copiar="${attr(q)}"`; }
      return `<a class="plataforma" href="${url}" target="_blank" rel="noopener" ${copiar}>
        <span class="plataforma-nombre">${p.nombre}</span>
        <span class="plataforma-para">${p.para}</span>
        <span class="plataforma-accion">${accion} ↗</span></a>`;
    }).join("");
  }

  function pintarViviendaAlla() {
    const V = buscarData.vivienda;
    const tope = estado.vivTope || 900;
    const idC = ciudadBuscar();
    const tc = estado.tc || plan.tipoCambio.eur;
    // Opciones de vivienda para los dos, en cada ciudad
    $("#viv-opciones").innerHTML = `<div class="viv-grid">${ciudades.ciudades.map((c) => {
      const dos = N() === 1 && c.pieza ? c.pieza : c.gastos.vivienda;
      const piezas = c.pieza ? c.pieza * N() : null;
      const alcanza = dos <= tope;
      return `<button type="button" class="viv-ciudad${alcanza ? "" : " sobre"}" data-bciudad="${c.id}" aria-pressed="${c.id === idC}">
        <span class="viv-nombre">${c.nombre}</span>
        <span class="viv-monto">${euros(dos)}<small> al mes${ld(" para los dos", "")}</small></span>
        <span class="viv-detalle">${c.pieza ? (N() === 2 ? `Dos piezas en piso compartido: ${euros(piezas)}` : `Una pieza en piso compartido: ${euros(c.pieza)}`) : "Alojamiento de personal, descontado del sueldo"}</span>
        <span class="viv-estado">${alcanza ? "Entra en lo que pueden pagar" : `Se pasa por ${euros(dos - tope)}`}</span>
      </button>`;
    }).join("")}</div>
    <p class="nota">${ld("«Para los dos» es la estimación", "Para una persona se usa el precio promedio de una pieza; para dos, la estimación")} de vivienda del capítulo «¿Dónde llegamos?» (pieza para dos o estudio pequeño, con gastos). Las primeras semanas en hostal salen cerca de ${euros(V.hostalNoche * N() * 30)} al mes${ld(" para los dos", "")} (≈ ${pesos(V.hostalNoche * N() * 30 * tc)}): sirven para llegar, no para quedarse.</p>`;

    // Portales de la ciudad elegida
    const datos = V.ciudades[idC];
    const nombreC = (ciudades.ciudades.find((z) => z.id === idC) || {}).nombre || "";
    $("#viv-portales").innerHTML = datos ? V.portales.map((p) => {
      let url, accion, copiar = "";
      if (p.plantilla) { url = p.plantilla.replace("{wg}", datos.wg).replace("{immowelt}", datos.immowelt); accion = `Ver ${nombreC}`; }
      else if (p.grupos) { const g = `latinos en ${datos.de}`; url = p.grupos.replace("{grupo}", encodeURIComponent(g)); accion = `Buscar «${g}»`; }
      else { const c = p.copiar.replace("{de}", datos.de); url = p.inicio; accion = `Copia «${c}» y abre`; copiar = `data-copiar="${attr(c)}"`; }
      return `<a class="plataforma" href="${url}" target="_blank" rel="noopener" ${copiar}>
        <span class="plataforma-nombre">${p.nombre}</span>
        <span class="plataforma-para">${p.para}</span>
        <span class="plataforma-accion">${accion} ↗</span></a>`;
    }).join("") : `<p class="nota">En los hoteles de temporada el alojamiento viene con el trabajo: búsquenlo en la pestaña Trabajo, con el filtro «Con alojamiento».</p>`;

  }

  /* ---------- Bienvenida y perfil del grupo ---------- */
  const nombresTexto = () => plan.personas.join(" y ");

  function plantillaGrupo() {
    const tipo = estado.perfil ? estado.perfil.tipo : "amigos";
    const base = prep.hospedaje.plantillas[tipo] || prep.hospedaje.plantillas.amigos;
    const de = plan.personas.join(" und "), es = plan.personas.join(" y ");
    return { de: base.de.replace(/\{nombres\}/g, de), es: base.es.replace(/\{nombres\}/g, es) };
  }

  /* Textos fijos de la página que cambian si viaja una sola persona. */
  function aplicarPerfil() {
    const uno = N() === 1;
    const h1 = $("#titulo-inicio");
    if (h1) h1.textContent = uno ? `Un año en Alemania, ${plan.personas[0]}.` : "Un año en Alemania, los dos.";
    // data-uno puede traer HTML simple (<strong>, <a>, <code>); data-titulo-uno y data-aria-uno cambian títulos y etiquetas.
    // data-familia (y data-familia-uno) reemplazan el texto si viven con su familia; gana sobre data-uno.
    const fam = enFamilia();
    document.body.classList.toggle("en-familia", fam);
    document.querySelectorAll("[data-uno], [data-familia]").forEach((n) => {
      if (n.dataset.dos === undefined) n.dataset.dos = n.innerHTML;
      const d = n.dataset;
      const textoFam = fam && d.familia !== undefined ? (uno && d.familiaUno !== undefined ? d.familiaUno : d.familia) : null;
      n.innerHTML = textoFam != null ? textoFam : uno && d.uno !== undefined ? d.uno : d.dos;
    });
    document.querySelectorAll("[data-titulo-familia]").forEach((n) => { if (fam) n.dataset.titulo = n.dataset.tituloFamilia; });
    document.querySelectorAll("[data-solo-familia]").forEach((n) => { n.hidden = !fam; });
    document.querySelectorAll("[data-solo-arriendo]").forEach((n) => { n.hidden = fam; });
    document.querySelectorAll("[data-titulo-uno]").forEach((n) => {
      if (n.dataset.tituloDos === undefined) n.dataset.tituloDos = n.dataset.titulo;
      n.dataset.titulo = uno ? n.dataset.tituloUno : n.dataset.tituloDos;
    });
    document.querySelectorAll("[data-aria-uno]").forEach((n) => {
      if (n.dataset.ariaDos === undefined) n.dataset.ariaDos = n.getAttribute("aria-label");
      n.setAttribute("aria-label", uno ? n.dataset.ariaUno : n.dataset.ariaDos);
    });
    document.querySelectorAll('[data-persona="1"]').forEach((n) => {
      const cont = n.closest("label") || n.parentElement;
      if (cont) cont.hidden = uno;
    });
    const reparto = $("#reparto");
    if (reparto) { const fs = reparto.closest("fieldset"); if (fs) fs.hidden = uno; }
    const movPrimero = document.querySelector('[data-quien="2"]');
    if (movPrimero) movPrimero.hidden = uno;
  }

  /* Edad: la visa exige tener entre edadMinima y edadMaxima años al postular (plan.json > embajada).
     Se postula unos dos meses y medio antes del viaje. */
  function edadesAlPostular(r) {
    if (!estado.perfil) return [];
    const postula = sumarMeses(r.V, -2.5);
    const anios = Math.max(0, Math.floor(mesesEntre(hoy, postula) / 12));
    return plan.personas.map((nombre, i) => {
      const e = Number(estado.perfil.edades[i]) || null;
      return { nombre, e, alPostular: e ? e + anios : null, postula };
    });
  }

  function avisosEdad(r) {
    const { edadMinima: min, edadMaxima: max } = plan.embajada;
    return edadesAlPostular(r).map(({ nombre, e, alPostular, postula }) => {
      if (!e) return "";
      const quien = ld(`${escapar(nombre)} tendría`, "Tendrías");
      if (alPostular < min) return ` <span class="aviso-edad">${quien} unos ${alPostular} años al postular, en ${mesAnio(postula)}: la visa se pide desde los ${min}. ${ld("Revisen que los cumpla antes o muevan la fecha.", "Revisa que los cumplas antes o mueve la fecha.")}</span>`;
      if (e > max || alPostular > max) return ` <span class="aviso-edad">${quien} más de ${max} años al postular, en ${mesAnio(postula)}: la visa se pide con ${max} como máximo. Conviene adelantar la fecha.</span>`;
      return "";
    }).join("");
  }

  /* Respuesta de la duda «edad»: cuántos años le quedan a cada persona antes del límite. */
  function plazoEdad(r) {
    const { edadMinima: min, edadMaxima: max } = plan.embajada;
    const uno = N() === 1;
    const gente = edadesAlPostular(r).filter((x) => x.e);
    const regla = `El límite es tener entre ${min} y ${max} años el día que se presenta la solicitud en la embajada.`;
    if (!gente.length) {
      return `${regla} ${uno ? "Si anotas tu edad en «Quién viaja», aquí aparece cuántos años te quedan." : "Si anotan sus edades en «Quiénes viajan», aquí aparece cuántos años le quedan a cada uno."}`;
    }
    const anos = (n) => `${n} ${n === 1 ? "año" : "años"}`;
    const frase = ({ nombre, e }) => {
      const n = escapar(nombre);
      if (e < min) return uno ? `Todavía no tienes ${min}: podrás postular en unos ${anos(min - e)}.` : `${n} todavía no tiene ${min}: podrá postular en unos ${anos(min - e)}.`;
      if (e > max) return uno ? `Con ${e} años ya pasaste el límite y la embajada no recibe la solicitud.` : `${n}, con ${e} años, ya pasó el límite y la embajada no recibe su solicitud.`;
      const q = max - e;
      if (q === 0) return uno ? `Con ${max} te queda menos de un año: puedes postular hasta el día antes de cumplir ${max + 1}.` : `A ${n}, con ${max}, le queda menos de un año: puede postular hasta el día antes de cumplir ${max + 1}.`;
      const quedan = q === 1 ? "queda" : "quedan";
      return uno ? `Con ${e} te ${quedan} al menos ${anos(q)}: puedes postular hasta antes de cumplir ${max + 1}.` : `A ${n}, con ${e}, le ${quedan} al menos ${anos(q)}: puede postular hasta antes de cumplir ${max + 1}.`;
    };
    const lineas = gente.map(frase);
    const sinEdad = edadesAlPostular(r).filter((x) => !x.e).map((x) => escapar(x.nombre));
    if (sinEdad.length) lineas.push(`Falta anotar la edad de ${sinEdad.join(" y ")} en «Quiénes viajan».`);
    const minQuedan = Math.min(...gente.map((x) => max - x.e));
    const fecha = gente.find((x) => x.e <= max && x.alPostular > max);
    const veredicto = fecha ? "Hay que apurarse." : minQuedan >= 2 ? (uno ? "Tienes tiempo." : "Tienen tiempo.") : minQuedan >= 0 ? "Conviene no dejarlo para después." : "";
    const conFecha = fecha ? ` Con el viaje en ${mesAnio(r.V)}, ${uno ? "postularías" : `${escapar(fecha.nombre)} postularía`} con más de ${max}: hay que adelantar la fecha.` : "";
    return `${veredicto} ${regla} ${lineas.join(" ")}${conFecha}`.trim();
  }

  /* «¿Pueden ir?»: los requisitos de la embajada como una línea de paradas. Se tocan uno por uno;
     un «no» no bloquea: explica qué significa y deja seguir. Las respuestas quedan en estado.perfil.requisitos. */
  let puedesCrudo = null;
  let puedesAbierto = null;
  function textoPuedes(o, k, uno) { return t(uno && o[k + "Uno"] != null ? o[k + "Uno"] : o[k]); }

  function pintarPuedes() {
    const b = perfilBorrador;
    const uno = b.nombres.length === 1;
    const reqs = puedesCrudo.requisitos;
    const resp = b.requisitos;
    const hechos = reqs.filter((r) => resp[r.id]).length;
    const noes = reqs.filter((r) => resp[r.id] === "no");
    $("#puedes-titulo").textContent = uno ? "¿Puedes ir?" : "¿Pueden ir?";
    $("#puedes-intro").textContent = uno
      ? `Lo que pide la embajada para la Working Holiday. Toca cada parada y responde; si algo no lo cumples, te explicamos qué significa.`
      : `Lo que pide la embajada para la Working Holiday, a cada persona. Toquen cada parada y respondan; si algo no lo cumplen, les explicamos qué significa.`;
    $("#puedes-fuente").href = puedesCrudo.fuente;
    $("#puedes-resumen").textContent = `Los ${reqs.length} requisitos de la embajada${uno ? "" : ", para cada persona"}: ${hechos === 0 ? "ninguno respondido todavía" : `${hechos} de ${reqs.length} respondidos`}${noes.length ? `, ${noes.length} por revisar` : ""}.`;

    if (puedesAbierto == null) {
      const pendiente = reqs.find((r) => !resp[r.id]);
      puedesAbierto = pendiente ? pendiente.id : "fin";
    }
    $("#puedes-linea").innerHTML = reqs.map((r, i) => {
      const v = resp[r.id];
      const estadoTxt = v === "si" ? ", cumplido" : v === "no" ? ", por revisar" : "";
      return `<button type="button" class="pp${v ? " pp-" + v : ""}" data-req="${r.id}" aria-pressed="${puedesAbierto === r.id}" aria-label="${escapar(r.nombre)}${estadoTxt}">
        <span class="pp-punto" aria-hidden="true">${v === "si" ? CHECK : v === "no" ? "!" : i + 1}</span><span class="pp-nombre">${escapar(r.nombre)}</span></button>`;
    }).join("") + `<button type="button" class="pp pp-fin${hechos === reqs.length ? " pp-listo" : ""}" data-req="fin" aria-pressed="${puedesAbierto === "fin"}" aria-label="Resumen"><span class="pp-punto" aria-hidden="true"></span><span class="pp-nombre">Resumen</span></button>`;

    // La parada abierta queda a la vista dentro de la línea (sin mover la página).
    const linea = $("#puedes-linea"), activa = linea.querySelector('[aria-pressed="true"]');
    if (activa) linea.scrollLeft = Math.max(0, activa.offsetLeft - (linea.clientWidth - activa.offsetWidth) / 2);
    const ficha = $("#puedes-ficha");
    if (puedesAbierto === "fin") {
      let cuerpo;
      if (hechos < reqs.length) {
        cuerpo = `<p class="ficha-titulo">${uno ? "Te faltan" : "Faltan"} ${reqs.length - hechos} de ${reqs.length}</p>
          <p>No es obligatorio responder todo para empezar. ${uno ? "Puedes volver a esto desde «Quién viaja»." : "Pueden volver a esto desde «Quiénes viajan»."}</p>`;
      } else if (!noes.length) {
        cuerpo = `<p class="ficha-titulo">${uno ? "Cumples" : "Cumplen"} los ${reqs.length} requisitos</p>
          <p>${uno ? "Lo que queda es juntar la plata y hacer los trámites a tiempo: eso es lo que ordena esta página." : "Lo que queda es juntar la plata y hacer los trámites a tiempo: eso es lo que ordena esta página."}</p>`;
      } else {
        cuerpo = `<p class="ficha-titulo">${noes.length === 1 ? "Un punto por revisar" : `${noes.length} puntos por revisar`}</p>
          <p>${noes.map((r) => `<button type="button" class="boton-texto" data-req="${r.id}">${escapar(r.nombre)}</button>`).join(" · ")}</p>
          <p>${uno ? "Puedes seguir igual: la página sirve para planear aunque algo esté pendiente." : "Pueden seguir igual: la página sirve para planear aunque algo esté pendiente."}</p>`;
      }
      ficha.innerHTML = `<div class="ficha ficha-fin">${cuerpo}</div>`;
      return;
    }
    const r = reqs.find((x) => x.id === puedesAbierto);
    const v = resp[r.id];
    let pista = "";
    if (r.id === "edad") {
      const { edadMinima: min, edadMaxima: max } = plan.embajada;
      const edades = b.nombres.map((_, i) => Number(b.edades[i]) || null);
      if (edades.every(Boolean)) {
        const fuera = edades.some((e) => e < min || e > max);
        const dicho = uno ? `Anotaste ${edades[0]} años` : `Anotaron ${edades.join(" y ")} años`;
        const juicio = fuera ? (uno ? "hoy estás fuera del rango." : "hoy alguien está fuera del rango.")
          : uno ? `hoy estás dentro. Si estás cerca de los ${max}, la fecha de viaje importa.` : `hoy están dentro. Si alguien está cerca de los ${max}, la fecha de viaje importa.`;
        pista = `<p class="ficha-pista">${dicho}: ${juicio}</p>`;
      }
    }
    ficha.innerHTML = `
      <div class="ficha${v ? " ficha-" + v : ""}">
        <p class="ficha-num">${reqs.indexOf(r) + 1} de ${reqs.length} · ${escapar(r.nombre)}</p>
        <p class="ficha-regla">${textoPuedes(r, "regla", uno)}</p>
        ${pista}
        <p class="ficha-pregunta">${textoPuedes(r, "pregunta", uno)}</p>
        <div class="ficha-botones" role="group" aria-label="Respuesta">
          <button type="button" data-resp="si" aria-pressed="${v === "si"}">${textoPuedes(r, "si", uno)}</button>
          <button type="button" data-resp="no" aria-pressed="${v === "no"}">No, o no sé</button>
        </div>
        ${v === "no" ? `<div class="ficha-significa"><p><strong>Qué significa.</strong> ${textoPuedes(r, "noSignifica", uno)}</p>
          <button type="button" class="boton-texto" data-seguir>Entendido, ${uno ? "sigo" : "seguimos"}</button></div>` : ""}
      </div>`;
  }

  function siguientePuedes(desde) {
    const reqs = puedesCrudo.requisitos;
    const i = reqs.findIndex((x) => x.id === desde);
    const resto = [...reqs.slice(i + 1), ...reqs.slice(0, i)];
    const p = resto.find((x) => !perfilBorrador.requisitos[x.id]);
    return p ? p.id : "fin";
  }

  function pintarVivienda() {
    const b = perfilBorrador;
    const uno = b.nombres.length === 1;
    $("#vivienda-titulo").textContent = uno ? "¿Pagas arriendo o vives con tu familia?" : "¿Pagan arriendo o viven con su familia?";
    const [arr, fam] = document.querySelectorAll("#perfil-vivienda button");
    arr.textContent = uno ? "Pago arriendo" : "Pagamos arriendo";
    fam.textContent = uno ? "Vivo con mi familia" : "Vivimos con familia";
    document.querySelectorAll("#perfil-vivienda button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.vivienda === b.vivienda)));
    const notas = {
      arriendo: uno ? "Primero armas un colchón de unos meses de gastos en Santiago y después ahorras para el viaje." : "Primero arman un colchón de unos meses de gastos en Santiago y después ahorran para el viaje.",
      familia: uno ? "Lo que guardes va directo al viaje. El colchón y «Dónde vivir» quedan disponibles, pero como opción." : "Lo que guarden va directo al viaje. El colchón y «Dónde vivir» quedan disponibles, pero como opción."
    };
    $("#vivienda-nota").textContent = notas[b.vivienda] || (uno ? "Cambia el primer paso: armar un colchón para el arriendo o ahorrar directo para el viaje." : "Cambia el primer paso: armar un colchón para el arriendo o ahorrar directo para el viaje.");
  }

  let perfilBorrador = null;
  function montarBienvenida() {
    const p = estado.perfil;
    perfilBorrador = p ? copia(p) : { nombres: ["", ""], tipo: "amigos", edades: [], vivienda: null, requisitos: {} };
    if (p && p.nombres.length === 1) perfilBorrador.nombres = [p.nombres[0]];
    const form = $("#perfil-form");
    $("#perfil-titulo").textContent = p ? (p.nombres.length === 1 ? "Tu perfil" : "Su grupo") : "¿Quiénes viajan?";
    $("#perfil-guardar").textContent = p ? "Guardar cambios" : "Empezar";

    const dibujar = () => {
      const b = perfilBorrador;
      const dos = b.nombres.length === 2;
      document.querySelectorAll("#perfil-cuantos button").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.cuantos) === b.nombres.length)));
      $("#perfil-tipo").hidden = !dos;
      document.querySelectorAll("#perfil-tipo button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.tipo === b.tipo)));
      $("#perfil-personas").innerHTML = b.nombres.map((nom, i) => `
        <div class="perfil-persona">
          <label><span>${dos ? (i === 0 ? "Nombre de la primera persona" : "Nombre de la segunda persona") : "Tu nombre"}</span>
            <input type="text" data-pnombre="${i}" value="${escapar(nom)}" autocomplete="given-name" maxlength="24"></label>
          <label class="perfil-edad"><span>Edad hoy</span>
            <input type="number" data-pedad="${i}" value="${b.edades[i] || ""}" min="14" max="60" inputmode="numeric"></label>
        </div>`).join("");
      pintarPuedes();
      pintarVivienda();
    };
    $("#perfil-cuantos").addEventListener("click", (e) => {
      const x = e.target.closest("[data-cuantos]");
      if (!x) return;
      const n = Number(x.dataset.cuantos);
      const b = perfilBorrador;
      b.nombres = n === 1 ? [b.nombres[0] || ""] : [b.nombres[0] || "", b.nombres[1] || ""];
      if (n === 2 && b.tipo === "solo") b.tipo = "amigos";
      dibujar();
    });
    $("#perfil-tipo").addEventListener("click", (e) => {
      const x = e.target.closest("[data-tipo]");
      if (x) { perfilBorrador.tipo = x.dataset.tipo; dibujar(); }
    });
    $("#perfil-personas").addEventListener("input", (e) => {
      const nn = e.target.closest("[data-pnombre]"), ed = e.target.closest("[data-pedad]");
      if (nn) perfilBorrador.nombres[Number(nn.dataset.pnombre)] = nn.value;
      if (ed) { perfilBorrador.edades[Number(ed.dataset.pedad)] = Number(ed.value) || null; if (puedesAbierto === "edad") pintarPuedes(); }
    });
    $("#puedes").addEventListener("click", (e) => {
      const ir = e.target.closest("[data-req]"), resp = e.target.closest("[data-resp]"), seguir = e.target.closest("[data-seguir]");
      const b = perfilBorrador;
      if (ir) puedesAbierto = ir.dataset.req;
      else if (resp) {
        b.requisitos[puedesAbierto] = resp.dataset.resp;
        if (resp.dataset.resp === "si") puedesAbierto = siguientePuedes(puedesAbierto);
      } else if (seguir) puedesAbierto = siguientePuedes(puedesAbierto);
      else return;
      pintarPuedes();
      const foco = $("#puedes-ficha button[aria-pressed='true'], #puedes-ficha [data-seguir], #puedes-ficha button");
      if ((resp || seguir) && foco) foco.focus({ preventScroll: true });
    });
    $("#perfil-vivienda").addEventListener("click", (e) => {
      const x = e.target.closest("[data-vivienda]");
      if (x) { perfilBorrador.vivienda = x.dataset.vivienda; $("#perfil-error").textContent = ""; pintarVivienda(); }
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const b = perfilBorrador;
      const nombres = b.nombres.map((x) => x.trim());
      const uno = nombres.length === 1;
      if (nombres.some((x) => !x)) { $("#perfil-error").textContent = nombres.length === 2 ? "Escriban los dos nombres." : "Escribe tu nombre."; return; }
      if (nombres.length === 2 && nombres[0].toLowerCase() === nombres[1].toLowerCase()) { $("#perfil-error").textContent = "Usen nombres distintos para no confundirse."; return; }
      if (!b.vivienda) { $("#perfil-error").textContent = uno ? "Elige si pagas arriendo o vives con tu familia." : "Elijan si pagan arriendo o viven con su familia."; return; }
      const requisitos = {};
      for (const r of puedesCrudo.requisitos) if (b.requisitos[r.id]) requisitos[r.id] = b.requisitos[r.id];
      estado.perfil = { nombres, tipo: uno ? "solo" : b.tipo, edades: nombres.map((_, i) => b.edades[i] || null), vivienda: b.vivienda, requisitos };
      guardar();
      // Recargar es lo más simple y seguro: toda la página se arma de nuevo con los nombres.
      location.hash = "#inicio";
      setTimeout(() => location.reload(), 300);
    });
    dibujar();
  }

  /* ---------- Ventanas ---------- */
  const VISTAS = ["bienvenida", "inicio", "colchon", "lucas", "trabajos", "vivir", "dinero", "ciudades", "ruta", "prepararse", "buscar-alla", "el-ano", "dudas", "refugio", "conectar"];
  const DENTRO = {
    economia: "colchon", escenarios: "colchon", registro: "colchon", acciones: "colchon", "ajustes-colchon": "colchon",
    carpeta: "ruta", combinador: "trabajos", postular: "trabajos", "leer-arriendo": "ciudades", "de-postular": "buscar-alla", "preguntas-que-deciden": "refugio", familia: "refugio", "mal-mes": "refugio", contenido: null
  };
  const CON_ANOTAR = new Set(["inicio", "colchon", "lucas"]);
  let vistaActual = null;

  function leerHash() {
    const crudo = location.hash.slice(1);
    const [id, query = ""] = crudo.split("?");
    return { id: decodeURIComponent(id || ""), params: new URLSearchParams(query) };
  }

  function rutear() {
    const { id, params } = leerHash();
    if (id === "contenido") { $("#contenido").focus(); return; }
    // Un id de algo que está dentro de una vista lleva a esa vista, aunque no esté en DENTRO.
    const dentroDe = (x) => { const n = x && document.getElementById(x); const v = n && n.closest(".vista"); return v ? v.id : null; };
    let vista = VISTAS.includes(id) ? id : (id in DENTRO ? DENTRO[id] : dentroDe(id)) || "inicio";
    // Sin grupo configurado, se parte por la bienvenida (salvo al abrir un enlace para conectar).
    if (!estado.perfil && vista !== "conectar") vista = "bienvenida";
    const cambio = vista !== vistaActual;
    if (cambio) {
      document.querySelectorAll(".vista").forEach((s) => { s.hidden = s.id !== vista; });
      document.querySelectorAll("[data-vista]").forEach((a) => {
        if (a.dataset.vista === vista) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      });
      const sec = document.getElementById(vista);
      const titulo = vista === "inicio" ? "Proyecto Alemania" : sec.dataset.titulo;
      $("#titulo-movil").textContent = titulo;
      document.title = vista === "inicio" && estado.perfil ? `Proyecto Alemania de ${nombresTexto()}` : `${titulo} · Proyecto Alemania`;
      document.querySelector(".fab").hidden = !CON_ANOTAR.has(vista);
      document.querySelector("#abrir-mas").classList.toggle("activo", ["vivir", "refugio", "dinero", "ciudades", "buscar-alla", "ruta", "prepararse", "el-ano", "dudas", "conectar", "bienvenida"].includes(vista));
      vistaActual = vista;
      if (vista === "dudas") ubicarRespuesta();
    }
    cerrarMas();
    const destino = id && id !== vista ? document.getElementById(id) : null;
    if (destino) abrirHasta(destino);
    if (destino) requestAnimationFrame(() => destino.scrollIntoView({ block: "start" }));
    else if (cambio) window.scrollTo({ top: 0, behavior: "instant" });
    if (vista === "conectar") pintarConectar(params);
  }

  function montarVentanas() {
    window.addEventListener("hashchange", rutear);
    // Un enlace a algo que está dentro de un pliegue cerrado lo abre, aunque el hash ya sea ese.
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const href = a.getAttribute("href");
      const id = decodeURIComponent(href.slice(1).split("?")[0]);
      const t = id && document.getElementById(id);
      if (!t || t.classList.contains("vista")) return;
      abrirHasta(t);
      if (location.hash === href) { e.preventDefault(); t.scrollIntoView({ block: "start" }); }
    });
    const mas = $("#mas"), abrir = $("#abrir-mas");
    abrir.addEventListener("click", () => {
      const abierto = !mas.hidden;
      if (abierto) cerrarMas();
      else { mas.hidden = false; abrir.setAttribute("aria-expanded", "true"); requestAnimationFrame(() => mas.classList.add("abierto")); mas.querySelector("a").focus(); }
    });
    mas.addEventListener("click", (e) => { if (e.target.closest("[data-cerrar-mas]")) cerrarMas(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !mas.hidden) { cerrarMas(); abrir.focus(); } });
    document.querySelectorAll("[data-sincro]").forEach((b) => b.addEventListener("click", () => { location.hash = "#conectar"; }));

    // «Sigue»: el orden natural de las ventanas
    // Mismo orden del menú: primero el plan de Alemania, después lo de Santiago.
    // Viviendo con la familia, «Dónde vivir» es opcional y no entra en la secuencia.
    const ORDEN = [["ruta", "1. Los trámites"], ["dinero", "2. La plata"], ["ciudades", "3. ¿Dónde llegamos?"], ["prepararse", "4. Prepararse para llegar"],
      ["colchon", lv("0. El colchón", "0. Ahorrar para el viaje")], ["lucas", "Las lucas"], ["trabajos", "Trabajos"],
      ...(enFamilia() ? [] : [["vivir", "Dónde vivir"]]), ["refugio", ld("Cuando dudemos", "Cuando dudes")], ["dudas", "Todas las dudas"]];
    ORDEN.forEach(([id], i) => {
      const sec = document.getElementById(id);
      const sig = ORDEN[i + 1];
      if (!sec || !sig) return;
      const destino = sec.querySelector(".colchon-principal") || sec.querySelector(".refugio-dentro") || sec;
      destino.append(el("a", { class: "siguiente", href: "#" + sig[0] }, `<span>Sigue</span>${sig[1]}`));
    });
  }

  function cerrarMas() {
    const mas = $("#mas");
    if (mas.hidden) return;
    mas.classList.remove("abierto");
    $("#abrir-mas").setAttribute("aria-expanded", "false");
    setTimeout(() => { if (!mas.classList.contains("abierto")) mas.hidden = true; }, 200);
  }

  /* ---------- Guardar entre los dos ---------- */
  const TEXTOS_SINCRO = {
    local: ["Solo en este dispositivo", "Solo aquí"],
    sincronizando: ["Sincronizando…", "Sincronizando"],
    pendiente: ["Guardando…", "Guardando"],
    ok: ["Al día con la planilla", "Al día"],
    sinred: ["Sin internet: se envía después", "Sin red"],
    error: ["No se pudo sincronizar", "Revisar"]
  };

  function hace(ms) {
    if (!ms) return "nunca";
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return "recién";
    const m = Math.round(s / 60);
    if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `hace ${h} h`;
    return new Date(ms).toLocaleDateString("es-CL", { day: "numeric", month: "long" });
  }

  function pintarSincro(s) {
    const [largo, corto] = TEXTOS_SINCRO[s.tipo] || TEXTOS_SINCRO.local;
    document.querySelectorAll("[data-sincro]").forEach((b) => {
      b.dataset.estado = s.tipo;
      b.querySelector(".sincro-texto").textContent = b.classList.contains("sincro-mini") ? corto : largo;
      b.title = s.detalle || largo;
    });
    if (vistaActual === "conectar") pintarConectar();
    if (scriptAntiguo() && (registroNovedades().script || 0) < novedadesData.scriptMinimo && !$("#dialogo-nuevo").open) abrirAvisos({ script: true });
  }

  /* ---------- Lo nuevo ----------
     Un aviso corto que aparece una vez por dispositivo cuando se publica algo nuevo
     (data/novedades.json), y otro si la planilla tiene un código más antiguo del que la
     página necesita. Quien entra por primera vez no ve novedades pasadas. */
  const CLAVE_NOVEDADES = "proyecto-alemania-novedades";
  function registroNovedades() {
    try { return JSON.parse(localStorage.getItem(CLAVE_NOVEDADES)) || {}; } catch { return {}; }
  }
  function anotarNovedades(cambio) {
    try { localStorage.setItem(CLAVE_NOVEDADES, JSON.stringify(Object.assign(registroNovedades(), cambio))); } catch { /* sin espacio */ }
  }
  function scriptAntiguo() {
    const s = window.Sincro ? window.Sincro.estado() : null;
    return Boolean(novedadesData && s && s.conectado && s.script && s.script < (novedadesData.scriptMinimo || 1));
  }
  function novedadesPorVer() {
    const visto = registroNovedades().visto || "";
    return (novedadesData.novedades || []).filter((n) => n.id > visto).slice(0, 2);
  }
  function montarNovedades() {
    const lista = novedadesData.novedades || [];
    const r = registroNovedades();
    // Primera vez en este dispositivo y sin grupo: es alguien nuevo, todo lo publicado ya es parte de la página.
    if (!("visto" in r) && !estado.perfil) anotarNovedades({ visto: lista.length ? lista[0].id : "" });
    $("#nuevo-cerrar").addEventListener("click", cerrarAvisos);
    $("#dialogo-nuevo").addEventListener("cancel", cerrarAvisos);
    window.addEventListener("hashchange", () => {
      if (avisoPendiente && vistaActual !== "bienvenida") { avisoPendiente = false; abrirAvisos({}); } else revisarNovedades();
    });
    setTimeout(revisarNovedades, 900);
  }
  let avisoPendiente = false;
  function revisarNovedades() {
    if (!novedadesData || vistaActual === "bienvenida" || !estado.perfil) return;
    if (novedadesPorVer().length) abrirAvisos({});
  }
  function abrirAvisos({ script = false }) {
    const d = $("#dialogo-nuevo");
    if (vistaActual === "bienvenida") { avisoPendiente = true; return; }
    const nuevas = novedadesPorVer();
    const conScript = script || ((registroNovedades().script || 0) < novedadesData.scriptMinimo && scriptAntiguo());
    if (!nuevas.length && !conScript) return;
    const fecha = (id) => { const [y, m, dd] = id.split("-").map(Number); return `${dd} de ${MESES[m - 1]}`; };
    $("#nuevo-cuerpo").innerHTML = `
      ${nuevas.length ? `<p class="nuevo-fecha">Desde el ${fecha(nuevas[nuevas.length - 1].id)}</p>
      <div class="nuevo-items">${nuevas.flatMap((n) => n.items).map((x) => x.ir
        ? `<a class="nuevo-item" href="${attr(x.ir)}" data-cerrar-nuevo><strong>${escapar(x.titulo)}</strong><span>${escapar(x.texto)}</span></a>`
        : `<div class="nuevo-item"><strong>${escapar(x.titulo)}</strong><span>${escapar(x.texto)}</span></div>`).join("")}</div>` : ""}
      ${conScript ? `<div class="aviso-script aviso-script-dialogo">
        <p><strong>Hay que actualizar el código de la planilla.</strong> ${ld("La de ustedes", "La tuya")} sigue guardando, pero tiene una versión anterior y le faltan funciones nuevas. Basta que lo haga una persona.</p>
        <ol class="pasos-script">
          <li>${ld("Copien", "Copia")} el código nuevo con el botón de abajo: ya trae ${ld("su", "tu")} clave puesta.</li>
          <li>${ld("Abran la planilla, vayan a Extensiones → Apps Script, borren todo el código y peguen el nuevo. Guarden.", "Abre la planilla, ve a Extensiones → Apps Script, borra todo el código y pega el nuevo. Guarda.")}</li>
          <li>${ld("Vayan a Implementar → Gestionar implementaciones, toquen el lápiz, en Versión elijan", "Ve a Implementar → Gestionar implementaciones, toca el lápiz, en Versión elige")} «Nueva versión» e Implementar. La dirección sigue siendo la misma.</li>
        </ol>
        <button type="button" class="boton" id="nuevo-copiar">Copiar el código nuevo</button>
        <p class="nota" id="nuevo-copiado" aria-live="polite"></p>
      </div>` : ""}`;
    $("#nuevo-titulo").textContent = nuevas.length ? "Lo nuevo en la página" : "Una actualización para la planilla";
    d.dataset.script = conScript ? "1" : "";
    d.querySelectorAll("[data-cerrar-nuevo]").forEach((a) => a.addEventListener("click", cerrarAvisos));
    const copiar = $("#nuevo-copiar");
    if (copiar) copiar.addEventListener("click", copiarCodigoConClave);
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  }
  function cerrarAvisos() {
    const d = $("#dialogo-nuevo");
    const lista = novedadesData.novedades || [];
    const cambio = { visto: lista.length ? lista[0].id : "" };
    if (d.dataset.script) cambio.script = novedadesData.scriptMinimo;
    anotarNovedades(cambio);
    if (d.open) { if (d.close) d.close(); else d.removeAttribute("open"); }
  }
  async function copiarCodigoConClave() {
    const aviso = $("#nuevo-copiado");
    const con = window.Sincro ? window.Sincro.conexion() : null;
    try {
      let texto = await fetch("apps-script/Codigo.gs", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(); return r.text(); });
      if (con && con.clave) texto = texto.replace("'cambien-esta-clave'", "'" + con.clave.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'");
      await navigator.clipboard.writeText(texto);
      aviso.textContent = "Código copiado, con la clave puesta.";
    } catch {
      aviso.innerHTML = 'No se pudo copiar. Ábrelo <a href="apps-script/Codigo.gs" target="_blank" rel="noopener">aquí</a>, cópialo a mano y cambia «cambien-esta-clave» por la clave.';
    }
  }

  let conectarParams = null;
  function pintarConectar(params) {
    if (params && (params.get("u") || params.get("c"))) conectarParams = params;
    const panel = $("#conectar-panel");
    if (panel.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
    const con = window.Sincro ? window.Sincro.conexion() : null;
    const s = window.Sincro ? window.Sincro.estado() : { tipo: "local" };
    if (!con) {
      const u = conectarParams ? conectarParams.get("u") || "" : "";
      const c = conectarParams ? conectarParams.get("c") || "" : "";
      panel.innerHTML = `
        <div class="conectar-tarjeta">
          <p class="visor-etiqueta">Este dispositivo</p>
          <p class="visor-titulo">${u ? "Les llegó un enlace para conectar" : "Todavía guarda solo aquí"}</p>
          <p>${u ? "La dirección y la clave ya están puestas. Toquen Conectar." : "Cuando tengan la dirección de la planilla, péguenla aquí con su clave."}</p>
          <form class="conectar-form" id="conectar-form" novalidate>
            <label><span>Dirección de la aplicación web</span><input type="url" id="con-url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" spellcheck="false" value="${escapar(u)}"></label>
            <label><span>Clave</span><input type="password" id="con-clave" autocomplete="off" value="${escapar(c)}"></label>
            <p class="dm-error" id="con-error" aria-live="polite"></p>
            <button type="submit" class="boton" id="con-boton">Conectar</button>
          </form>
        </div>`;
      $("#conectar-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const boton = $("#con-boton");
        boton.disabled = true; boton.textContent = "Conectando…";
        $("#con-error").textContent = "";
        try {
          await window.Sincro.conectar($("#con-url").value, $("#con-clave").value);
          conectarParams = null;
          history.replaceState(null, "", "#conectar");
          document.activeElement.blur();
          pintarConectar();
          avisoBreve("Conectado: este dispositivo ya ve lo mismo que la planilla");
        } catch (err) {
          $("#con-error").textContent = err.message;
          boton.disabled = false; boton.textContent = "Conectar";
        }
      });
      return;
    }
    const [largo] = TEXTOS_SINCRO[s.tipo] || TEXTOS_SINCRO.local;
    panel.innerHTML = `
      <div class="conectar-tarjeta conectada" data-estado="${s.tipo}">
        <p class="visor-etiqueta">Este dispositivo</p>
        <p class="visor-titulo"><span class="sincro-punto" aria-hidden="true"></span>${largo}</p>
        <p>${s.detalle ? escapar(s.detalle) : `Última sincronización: ${hace(s.ultima)}. Revisa cambios cada 45 segundos mientras la página está abierta.`}</p>
        <div class="conectar-botones">
          <button type="button" class="boton" id="con-ahora">Sincronizar ahora</button>
          <button type="button" class="boton boton-claro" id="con-compartir">Mandar el enlace a otro dispositivo</button>
          ${s.planilla ? `<a class="boton boton-claro" href="${escapar(s.planilla)}" target="_blank" rel="noopener">Abrir la planilla</a>` : ""}
        </div>
        <p class="nota" id="con-nota" aria-live="polite">${ld("El enlace lleva la clave: mándenlo solo entre ustedes.", "El enlace lleva la clave: ábrelo solo en tus dispositivos.")}</p>
        <button type="button" class="boton-texto" id="con-salir">Desconectar este dispositivo</button>
      </div>`;
    $("#con-ahora").addEventListener("click", () => window.Sincro.ahora());
    $("#con-compartir").addEventListener("click", async () => {
      const enlace = `${location.origin}${location.pathname}#conectar?u=${encodeURIComponent(con.url)}&c=${encodeURIComponent(con.clave)}`;
      try {
        if (navigator.share) { await navigator.share({ title: "Proyecto Alemania", text: ld("Toca este enlace para conectar tu teléfono con el nuestro:", "Abre este enlace para conectar este dispositivo:"), url: enlace }); return; }
        await navigator.clipboard.writeText(enlace);
        $("#con-nota").textContent = "Enlace copiado. Pásenlo por WhatsApp y que el otro lo abra en su teléfono.";
      } catch { /* cancelado */ }
    });
    $("#con-salir").addEventListener("click", () => {
      const b = $("#con-salir");
      if (!b.classList.contains("seguro")) { b.classList.add("seguro"); b.textContent = "Tocar otra vez para desconectar"; return; }
      window.Sincro.desconectar();
      pintarConectar();
    });
    if (scriptAntiguo()) {
      panel.querySelector(".conectar-tarjeta").insertAdjacentHTML("afterbegin", `
        <div class="aviso-script">
          <p><strong>El código de ${ld("su", "tu")} planilla es de una versión anterior.</strong> Sigue guardando, pero le faltan cosas nuevas. Actualizarlo toma un par de minutos y no cambia la dirección.</p>
          <button type="button" class="boton boton-claro" data-ver-script>Ver cómo actualizarlo</button>
        </div>`);
      panel.querySelector("[data-ver-script]").addEventListener("click", () => abrirAvisos({ script: true }));
    }
  }

  function montarCodigo() {
    $("#copiar-codigo").addEventListener("click", async () => {
      const aviso = $("#codigo-copiado");
      try {
        const texto = await fetch("apps-script/Codigo.gs", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(); return r.text(); });
        await navigator.clipboard.writeText(texto);
        aviso.textContent = "Código copiado.";
      } catch {
        aviso.innerHTML = 'No se pudo copiar. Ábranlo <a href="apps-script/Codigo.gs" target="_blank" rel="noopener">aquí</a> y cópienlo a mano.';
      }
    });
  }

  /* ---------- Pie ---------- */
  function pintarPie() {
    const [y, m, d] = plan.actualizado.split("-").map(Number);
    $("#pie-fecha").textContent = `Datos revisados el ${d} de ${MESES[m - 1]} de ${y}. Euro a ${pesos(plan.tipoCambio.eur)} según ${plan.tipoCambio.fuente}.`;
    const f = $("#fuentes");
    $("#fuentes-cuantas").textContent = `${plan.fuentes.length} enlaces a las páginas oficiales y estudios de donde salen los datos`;
    plan.fuentes.forEach((x) => f.append(el("a", { href: x.url, target: "_blank", rel: "noopener" }, x.nombre)));
  }

  /* ---------- Glosario ----------
     Los términos de data/glosario.json se marcan solos en cualquier texto de la página
     (la primera vez que aparecen en cada párrafo). Al tocarlos se abre
     una tarjeta con la explicación, sin moverse de donde se está. Un observador marca
     también lo que se pinta después, así que ninguna vista tiene que llamarlo. */
  let glosario = null;
  const GLOSA_NO = ".glosa, a, button, summary, input, textarea, select, option, code, script, style, svg, .glosa-tarjeta, [data-sin-glosario], [contenteditable]";
  const GLOSA_AMBITO = "p, li, dd, dt, td, th, figcaption, h2, h3, h4, label, .respuesta, dialog, .vista, .pie";

  function montarGlosario(datos) {
    const lista = (datos && datos.terminos) || [];
    if (!lista.length) return;
    const porForma = new Map();
    lista.forEach((x) => x.formas.forEach((f) => porForma.set(f, x)));
    const formas = [...porForma.keys()].sort((a, b) => b.length - a.length)
      .map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    glosario = { porId: new Map(lista.map((x) => [x.id, x])), porForma, re: new RegExp(`(?<![\\p{L}\\d-])(${formas.join("|")})(?![\\p{L}\\d-])`, "u") };

    const tarjeta = el("div", { class: "glosa-tarjeta", id: "glosa-tarjeta", role: "dialog", "aria-modal": "false", hidden: true });
    document.body.append(tarjeta);
    let abierta = null;

    const cerrar = (devolverFoco) => {
      if (!abierta) return;
      const b = abierta; abierta = null;
      tarjeta.hidden = true;
      b.setAttribute("aria-expanded", "false");
      if (devolverFoco && b.isConnected) b.focus();
    };
    const ubicar = () => {
      if (!abierta) return;
      const r = abierta.getBoundingClientRect();
      const m = 12, w = tarjeta.offsetWidth, h = tarjeta.offsetHeight;
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const x = Math.min(Math.max(m, r.left + r.width / 2 - w / 2), vw - w - m);
      const abajo = r.bottom + 10 + h <= vh - m || r.top - 10 - h < m;
      tarjeta.style.left = `${x}px`;
      tarjeta.style.top = `${abajo ? r.bottom + 10 : r.top - 10 - h}px`;
      tarjeta.dataset.lado = abajo ? "abajo" : "arriba";
      tarjeta.style.setProperty("--flecha", `${Math.min(Math.max(18, r.left + r.width / 2 - x), w - 18)}px`);
    };
    const abrir = (b) => {
      const x = glosario.porId.get(b.dataset.termino);
      if (!x) return;
      if (abierta === b) { cerrar(true); return; }
      cerrar(false);
      const fuentes = (x.fuentes || []).map((f) => `<a href="${attr(f.url)}" target="_blank" rel="noopener">${escapar(f.nombre)}</a>`).join(" · ");
      tarjeta.setAttribute("aria-label", `${x.termino}: ${x.dice}`);
      tarjeta.innerHTML = `<div class="glosa-cabeza"><p class="glosa-termino" lang="de">${escapar(x.termino)}</p><button type="button" class="glosa-cerrar" aria-label="Cerrar">×</button></div>`
        + `<p class="glosa-dice">${escapar(x.dice)}</p><p class="glosa-def">${t(x.definicion)}</p>`
        + (fuentes ? `<p class="glosa-fuente">Fuente: ${fuentes}</p>` : "");
      tarjeta.hidden = false;
      abierta = b;
      b.setAttribute("aria-expanded", "true");
      ubicar();
    };

    document.addEventListener("click", (ev) => {
      const b = ev.target.closest(".glosa");
      if (b) { ev.preventDefault(); ev.stopPropagation(); abrir(b); return; }
      if (ev.target.closest(".glosa-cerrar")) { cerrar(true); return; }
      if (abierta && !ev.target.closest(".glosa-tarjeta")) cerrar(false);
    }, true);
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && abierta) { cerrar(true); return; }
      const b = ev.target.closest && ev.target.closest(".glosa");
      if (b && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); abrir(b); }
    });
    window.addEventListener("resize", ubicar);
    window.addEventListener("scroll", () => {
      if (!abierta) return;
      const r = abierta.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || !abierta.isConnected) cerrar(false); else ubicar();
    }, { passive: true, capture: true });

    marcarGlosario(document.body);
    let pendientes = new Set(), programado = false;
    const obs = new MutationObserver((ms) => {
      ms.forEach((m) => m.addedNodes.forEach((n) => {
        const raiz = n.nodeType === 1 ? n : n.parentElement;
        if (raiz && !raiz.closest(".glosa-tarjeta") && !(n.nodeType === 1 && n.classList.contains("glosa"))) pendientes.add(raiz);
      }));
      if (pendientes.size && !programado) {
        programado = true;
        requestAnimationFrame(() => {
          programado = false;
          const lote = pendientes; pendientes = new Set();
          obs.disconnect();
          lote.forEach((r) => { if (r.isConnected) marcarGlosario(r); });
          obs.observe(document.body, { childList: true, subtree: true });
          if (abierta && !abierta.isConnected) cerrar(false);
        });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function marcarGlosario(raiz) {
    if (!glosario || raiz.closest && raiz.closest(GLOSA_NO)) return;
    const textos = [];
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && !n.parentElement.closest(GLOSA_NO) && glosario.re.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT)
    });
    while (w.nextNode()) textos.push(w.currentNode);
    textos.forEach((n) => {
      const ambito = n.parentElement.closest(GLOSA_AMBITO) || document.body;
      let nodo = n;
      for (;;) {
        const m = glosario.re.exec(nodo.data);
        if (!m) break;
        const x = glosario.porForma.get(m[1]);
        if (ambito.querySelector(`.glosa[data-termino="${x.id}"]`)) {
          // Ya está marcado en esta parte: se sigue buscando otros términos más adelante.
          const resto = nodo.splitText(m.index + m[1].length);
          nodo = resto;
          continue;
        }
        const palabra = nodo.splitText(m.index);
        const resto = palabra.splitText(m[1].length);
        // Un span (no un button) para que el texto corte línea como el resto de la frase.
        const b = el("span", { class: "glosa", role: "button", tabindex: "0", "data-termino": x.id, "aria-expanded": "false", "aria-controls": "glosa-tarjeta", title: `${x.termino}: ${x.dice}` });
        b.textContent = m[1];
        b.setAttribute("lang", "de");
        palabra.replaceWith(b);
        nodo = resto;
      }
    });
  }

  /* ---------- Todo junto ---------- */
  function todo() {
    const r = calcular();
    ctx = contexto(r);
    pintarNumeros(r);
    pintarFrase(r);
    pintarViaje();
    pintarLinea();
    pintarEstacion();
    pintarDinero(r);
    pintarEconomia(r);
    pintarCiudad();
    pintarColchon();
    pintarVisores();
    pintarLucas();
    pintarTrabajos();
    pintarVivir();
    pintarBuscarAlla();
    pintarArriendo();
    pintarAno();
    pintarEstadoAbierto();
    if (dudas && $("#respuesta").innerHTML) pintarRespuesta();
    refrescarVivos();
  }

  /* Cuando llegan datos del otro dispositivo: todo vuelve a leerse del estado. */
  /* Cuando llegan cambios del otro dispositivo se repinta todo. Antes de eso se anota qué
     estaba abierto y dónde iba leyendo, para dejarlo igual después. */
  // El estado que se comparte, con las claves ordenadas para poder compararlo.
  function compartido() {
    const orden = (v) => Array.isArray(v) ? v.map(orden)
      : v && typeof v === "object" ? Object.keys(v).sort().reduce((o, k) => (v[k] === undefined ? o : (o[k] = orden(v[k]), o)), {}) : v;
    const o = {};
    for (const k of Object.keys(estado)) if (!LOCALES.has(k)) o[k] = estado[k];
    return JSON.stringify(orden(o));
  }

  function clavePliegue(d) {
    if (d.id) return "#" + d.id;
    if (d.dataset.id) return "@" + d.dataset.id;
    const zona = d.closest("[id]");
    const s = d.querySelector("summary");
    return (zona ? zona.id : "") + "|" + (s ? s.textContent.trim().slice(0, 80) : "");
  }
  function fotoPantalla() {
    const pliegues = new Map();
    document.querySelectorAll("details").forEach((d) => pliegues.set(clavePliegue(d), d.open));
    const volteadas = new Set([...document.querySelectorAll(".abierta[id], .abierta[data-id]")].map((x) => x.id || x.dataset.id));
    const foco = document.activeElement && document.activeElement.id;
    return { pliegues, volteadas, foco, x: window.scrollX, y: window.scrollY };
  }
  function devolverPantalla(f) {
    document.querySelectorAll("details").forEach((d) => {
      const k = clavePliegue(d);
      if (f.pliegues.has(k) && d.open !== f.pliegues.get(k)) d.open = f.pliegues.get(k);
    });
    f.volteadas.forEach((id) => { const x = document.getElementById(id) || document.querySelector(`[data-id="${CSS.escape(id)}"]`); if (x) x.classList.add("abierta"); });
    if (f.foco) { const x = document.getElementById(f.foco); if (x && document.activeElement !== x) x.focus({ preventScroll: true }); }
    window.scrollTo(f.x, f.y);
  }

  function refrescarTodo() {
    sincronizadores.forEach((f) => f());
    pintarCarpeta();
    pintarPreguntasDeciden();
    pintarMalMes();
    pintarFamilia();
    todo();
  }

  async function iniciar() {
    try {
      const cargar = (u) => fetch(u, { cache: "no-cache" }).then((x) => { if (!x.ok) throw new Error(u); return x.json(); });
      [plan, ciudades, dudas, prep, refugio, colchonData, trabajosData, barriosData, buscarData, anoData, novedadesData] = await Promise.all([
        cargar("data/plan.json"), cargar("data/ciudades.json"), cargar("data/dudas.json"),
        cargar("data/preparacion.json"), cargar("data/refugio.json"), cargar("data/colchon.json"),
        cargar("data/trabajos.json"), cargar("data/barrios.json"), cargar("data/buscar-alemania.json"), cargar("data/el-ano.json"),
        cargar("data/novedades.json").catch(() => ({ novedades: [], scriptMinimo: 1 }))
      ]);
      // La bienvenida necesita los requisitos en singular y plural, porque el grupo puede cambiar antes de guardarlo.
      puedesCrudo = copia(plan.puedesIr);
      [plan, ciudades, dudas, prep, refugio, colchonData, trabajosData, barriosData, buscarData, anoData].forEach((o) => porGrupo(porVivienda(o)));
    } catch (err) {
      $("#frase-resultado").textContent = "No se pudieron cargar los datos. Si abriste el archivo directo desde la carpeta, usa la página publicada o un servidor local (ver README).";
      return;
    }
    normalizar();
    montarVentanas();
    montarFecha();
    montarControles();
    ctx = contexto(calcular());
    montarBienvenida();
    montarEconomia();
    montarColchon();
    montarDialogo();
    montarLucas();
    montarTrabajos();
    montarVivir();
    montarBuscarAlla();
    montarAno();
    montarRefugio();
    montarCiudades();
    montarArriendo();
    montarDudas();
    pintarCarpeta();
    montarPreparacion();
    pintarPreguntas();
    pintarPie();
    montarCodigo();
    montarNovedades();
    aplicarPerfil();
    todo();
    rutear();
    // El glosario es un extra: si no carga, la página sigue igual.
    fetch("data/glosario.json", { cache: "no-cache" })
      .then((x) => (x.ok ? x.json() : null))
      .then((g) => { if (g) montarGlosario(porGrupo(g)); })
      .catch(() => { /* sin glosario */ });

    if (window.Sincro) {
      window.Sincro.iniciar({
        obtener: () => estado,
        aplicar: (nuevo) => {
          const antes = JSON.stringify(estado.perfil || null);
          const previo = compartido();
          for (const k of Object.keys(estado)) if (!LOCALES.has(k)) delete estado[k];
          const base = copia(DEFAULTS);
          for (const k of LOCALES) delete base[k];
          Object.assign(estado, base, nuevo);
          normalizar();
          guardarLocal();
          if (JSON.stringify(estado.perfil || null) !== antes) { location.reload(); return; }
          if (compartido() === previo) return; // nada que se vea cambió: no se repinta // nada que se vea cambió: no se repinta
          const foto = fotoPantalla();
          refrescarTodo();
          devolverPantalla(foto);
        },
        locales: LOCALES,
        alCambiar: pintarSincro
      });
    }

    if ("serviceWorker" in navigator && location.protocol === "https:") {
      navigator.serviceWorker.register("sw.js").catch(() => { /* sin modo sin conexión */ });
    }
  }

  iniciar();
})();
