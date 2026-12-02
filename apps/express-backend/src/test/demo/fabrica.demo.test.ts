// Tests de NotificationFactory escritos en español: verifican que la fábrica devuelva
// la clase concreta correcta para cada canal, que rechace tipos desconocidos y que
// todo lo que crea tenga el método send(). No se envía ningún aviso real.

import { EmailNotification } from "../../../src/core/notifications/EmailNotification";
import {
  NotificationFactory,
  notificationFactory,
} from "../../../src/core/notifications/NotificationFactory";
import { PushNotification } from "../../../src/core/notifications/PushNotification";
import { NotificationType } from "../../../src/core/notifications/types";
import { WhatsAppNotification } from "../../../src/core/notifications/WhatsAppNotification";

// Contenido de aviso con el mismo formato que arma MesaService.
const datosAviso = {
  title: "Nueva mesa asignada",
  body: "Hola, se te asignó una mesa de Ingeniería de Software II",
  recipient: "docente@ucp.edu.ar",
};

// Genera una clave en base64 URL-safe del largo pedido.
// PushNotification valida las claves VAPID al construirse, así que necesitan un formato válido.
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

// La fábrica concentra la creación: recibe el tipo de canal y devuelve el objeto
// concreto, de modo que quien la usa no necesita conocer cada clase.
describe("Fábrica Simple: NotificationFactory", () => {
  // El tipo "email" corresponde a EmailNotification.
  it("devuelve un Email cuando le pido 'email'", () => {
    const aviso = notificationFactory.createNotification("email", datosAviso);
    expect(aviso).toBeInstanceOf(EmailNotification);
  });

  // Mismo método con otro tipo: la fábrica elige otra clase concreta.
  it("devuelve un WhatsApp cuando le pido 'whatsapp'", () => {
    const aviso = notificationFactory.createNotification("whatsapp", datosAviso);
    expect(aviso).toBeInstanceOf(WhatsAppNotification);
  });

  // Push solo se puede construir con claves VAPID válidas, cargadas en el beforeAll.
  it("devuelve un Push cuando le pido 'push'", () => {
    const aviso = notificationFactory.createNotification("push", datosAviso);
    expect(aviso).toBeInstanceOf(PushNotification);
  });

  // Un canal que no existe se rechaza en la fábrica, con un mensaje que indica el tipo pedido.
  it("lanza un error cuando le pido un tipo que no existe", () => {
    const tipoInexistente = "sms" as NotificationType;
    expect(() =>
      notificationFactory.createNotification(tipoInexistente, datosAviso),
    ).toThrow("Tipo de notificación no soportado: sms");
  });

  // Las interfaces de TypeScript no existen en ejecución, así que el contrato Notification
  // se comprueba verificando que cada objeto creado tenga un método send().
  it("lo que devuelve cumple la interfaz Notification (tiene send())", () => {
    const fabrica = new NotificationFactory();
    const tipos: NotificationType[] = ["email", "whatsapp", "push"];

    for (const tipo of tipos) {
      const aviso = fabrica.createNotification(tipo, datosAviso);
      expect(typeof aviso.send).toBe("function");
    }
  });
});
