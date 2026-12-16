const admin = require('firebase-admin');

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// Días festivos oficiales en Colombia (2026 - 2027)
const FESTIVOS = new Set([
  // 2026
  "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03",
  "2026-05-01", "2026-05-18", "2026-06-08", "2026-06-15", "2026-06-29",
  "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12", "2026-11-02",
  "2026-11-16", "2026-12-08", "2026-12-25",
  // 2027
  "2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26",
  "2027-05-01", "2027-05-10", "2027-05-31", "2027-06-07", "2027-06-28",
  "2027-07-20", "2027-08-07", "2027-08-16", "2027-10-18", "2027-11-01",
  "2027-11-15", "2027-12-08", "2027-12-25"
]);

const GRUPOS = [
  { label: "0 y 1", digitos: [0, 1] },
  { label: "2 y 3", digitos: [2, 3] },
  { label: "4 y 5", digitos: [4, 5] },
  { label: "6 y 7", digitos: [6, 7] },
  { label: "8 y 9", digitos: [8, 9] }
];

// Semilla: Martes 15 de diciembre de 2026 -> índice 2 (placas 4 y 5)
const FECHA_SEMILLA = new Date(Date.UTC(2026, 11, 15));
const INDICE_SEMILLA = 2;

function formatoISO(fechaUTC) {
  return fechaUTC.toISOString().split('T')[0];
}

function esDomingo(fechaUTC) {
  return fechaUTC.getUTCDay() === 0;
}

function esSabado(fechaUTC) {
  return fechaUTC.getUTCDay() === 6;
}

function esFestivo(fechaUTC) {
  return FESTIVOS.has(formatoISO(fechaUTC));
}

function obtenerGrupoRestriccion(fechaUTC) {
  if (esDomingo(fechaUTC) || esSabado(fechaUTC) || esFestivo(fechaUTC)) return null;

  let diasRotacion = 0;
  let actual = new Date(FECHA_SEMILLA.getTime());
  const paso = fechaUTC >= FECHA_SEMILLA ? 1 : -1;

  while (actual.getTime() !== fechaUTC.getTime()) {
    if (paso === 1) {
      actual.setUTCDate(actual.getUTCDate() + 1);
      if (!esDomingo(actual)) diasRotacion++;
    } else {
      if (!esDomingo(actual)) diasRotacion--;
      actual.setUTCDate(actual.getUTCDate() - 1);
    }
  }

  const indice = (((INDICE_SEMILLA + diasRotacion) % 5) + 5) % 5;
  return GRUPOS[indice];
}

function extraerUltimoNumero(placaTexto) {
  const match = String(placaTexto).match(/\d(?=[^\d]*$)/);
  return match ? Number(match[0]) : NaN;
}

async function ejecutar() {
  const ahoraColombia = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const mananaUTC = new Date(Date.UTC(
    ahoraColombia.getUTCFullYear(),
    ahoraColombia.getUTCMonth(),
    ahoraColombia.getUTCDate() + 1
  ));

  const grupoManana = obtenerGrupoRestriccion(mananaUTC);

  if (!grupoManana) {
    console.log(`Mañana (${formatoISO(mananaUTC)}) no hay Pico y Placa (fin de semana o festivo).`);
    return;
  }

  console.log(`Mañana (${formatoISO(mananaUTC)}) tienen Pico y Placa las placas: ${grupoManana.label}`);

  const snapshot = await db.collection('suscripciones').get();
  if (snapshot.empty) {
    console.log("No hay usuarios suscritos.");
    return;
  }

  const envios = [];
  snapshot.forEach(doc => {
    const data = doc.data();
    if (!data.token) return;

    let placasAfectadas = [];

    if (Array.isArray(data.placas) && data.placas.length > 0) {
      placasAfectadas = data.placas.filter(p => {
        const dig = extraerUltimoNumero(p);
        return !isNaN(dig) && grupoManana.digitos.includes(dig);
      });
    } else if (data.digito !== undefined) {
      const dig = Number(data.digito);
      if (grupoManana.digitos.includes(dig)) {
        placasAfectadas = [data.placa || `terminada en ${dig}`];
      }
    }

    if (placasAfectadas.length > 0) {
      const textoPlacas = placasAfectadas.length === 1
        ? `Tu placa ${placasAfectadas[0]} tiene`
        : `Tus placas ${placasAfectadas.join(' y ')} tienen`;

      envios.push(
        admin.messaging().send({
          token: data.token,
          notification: {
            title: `🚗 Pico y Placa mañana en Pasto`,
            body: `${textoPlacas} restricción mañana (${formatoISO(mananaUTC)}) de 7:30 a.m. a 7:00 p.m.`
          }
        }).catch(err => {
          console.error(`Error enviando a ${doc.id}:`, err.code);
          if (err.code === 'messaging/registration-token-not-registered') {
            return db.collection('suscripciones').doc(doc.id).delete();
          }
        })
      );
    }
  });

  await Promise.all(envios);
  console.log(`Proceso completado. Notificaciones procesadas: ${envios.length}`);
}

ejecutar();
