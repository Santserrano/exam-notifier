// ============================================================================
// DEMO PARA EL ORAL · Fábrica Simple (NotificationFactory)
// Tests extra en español, escritos para la exposición del final de IS2.
// Mismo enfoque que src/test/notifications/NotificationFactory.test.ts:
// se instancia la fábrica real y se comprueba QUÉ clase concreta devuelve.
// No se envía nada: solo se prueba la decisión de creación.
// ============================================================================

import { EmailNotification } from "../../../src/core/notifications/EmailNotification";
import {
  NotificationFactory,
  notificationFactory,
} from "../../../src/core/notifications/NotificationFactory";
import { PushNotification } from "../../../src/core/notifications/PushNotification";
import { NotificationType } from "../../../src/core/notifications/types";
import { WhatsAppNotification } from "../../../src/core/notifications/WhatsAppNotification";

// Datos de un aviso cualquiera (mismo formato que usa MesaService).
const datosAviso = {
  title: "Nueva mesa asignada",
  body: "Hola, se te asignó una mesa de Ingeniería de Software II",
  recipient: "docente@ucp.edu.ar",
};

// Claves VAPID con formato válido (igual que el test original).
// PushNotification las valida en su constructor: sin claves, ni siquiera se puede crear.
const aBase64Url = (bytes: number) =>
  Buffer.alloc(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

beforeAll(() => {
  process.env.RESEND_API_KEY = "clave-de-prueba";
  process.env.VAPID_PUBLIC_KEY = aBase64Url(65);
  process.env.VAPID_PRIVATE_KEY = aBase64Url(32);
});

// QUÉ: la fábrica elige la clase concreta según el tipo de canal.
// POR QUÉ: la creación queda en UN solo lugar; el cliente no hace "new" de cada canal.
// DECÍ: «Le paso un tipo y la fábrica me devuelve el objeto concreto detrás del contrato Notification.»
describe("Fábrica Simple: NotificationFactory", () => {
  // QUÉ: tipo "email" → EmailNotification.
  // POR QUÉ: es el caso que muestro en el switch (case "email").
  // DECÍ: «Esto demuestra que el cliente (MesaService) no usa 'new': le pide el objeto a la fábrica.»
  it("devuelve un Email cuando le pido 'email'", () => {
    const aviso = notificationFactory.createNotification("email", datosAviso);
    expect(aviso).toBeInstanceOf(EmailNotification);
  });

  // QUÉ: tipo "whatsapp" → WhatsAppNotification.
  // POR QUÉ: mismo método, otra rama del switch, otra clase concreta.
  // DECÍ: «Cambia el parámetro, cambia el producto concreto; la llamada es la misma.»
  it("devuelve un WhatsApp cuando le pido 'whatsapp'", () => {
    const aviso = notificationFactory.createNotification("whatsapp", datosAviso);
    expect(aviso).toBeInstanceOf(WhatsAppNotification);
  });

  // QUÉ: tipo "push" → PushNotification.
  // POR QUÉ: completa los tres canales del diagrama.
  // DECÍ: «Push necesita claves VAPID para construirse; por eso el test las prepara antes.»
  it("devuelve un Push cuando le pido 'push'", () => {
    const aviso = notificationFactory.createNotification("push", datosAviso);
    expect(aviso).toBeInstanceOf(PushNotification);
  });

  // QUÉ: un tipo que no existe → la fábrica lanza un error con mensaje claro.
  // POR QUÉ: la fábrica también es el lugar donde se rechaza lo no soportado (rama default).
  // DECÍ: «Si piden un canal que no existe, falla en la fábrica y no más adelante en el envío.»
  it("lanza un error cuando le pido un tipo que no existe", () => {
    const tipoInexistente = "sms" as NotificationType;
    expect(() =>
      notificationFactory.createNotification(tipoInexistente, datosAviso),
    ).toThrow("Tipo de notificación no soportado: sms");
  });

  // QUÉ: los tres objetos creados tienen el método send() (cumplen la interfaz Notification).
  // POR QUÉ: las interfaces de TypeScript no existen en ejecución; se comprueba el contrato por su forma.
  // DECÍ: «Esto es el polimorfismo: el servicio llama a send() sin saber qué clase concreta recibió.»
  it("lo que devuelve cumple la interfaz Notification (tiene send())", () => {
    const fabrica = new NotificationFactory();
    const tipos: NotificationType[] = ["email", "whatsapp", "push"];

    for (const tipo of tipos) {
      const aviso = fabrica.createNotification(tipo, datosAviso);
      expect(typeof aviso.send).toBe("function");
    }
  });
});
