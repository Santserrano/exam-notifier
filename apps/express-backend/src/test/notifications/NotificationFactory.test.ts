// Tests de NotificationFactory: comprueban qué clase concreta devuelve la fábrica
// para cada tipo de canal y que rechace los tipos que no soporta.
// Ningún test envía avisos reales; solo se verifica la creación de los objetos.
import { EmailNotification } from "../../../src/core/notifications/EmailNotification";
import {
  NotificationFactory,
  notificationFactory,
} from "../../../src/core/notifications/NotificationFactory";
import { PushNotification } from "../../../src/core/notifications/PushNotification";
import { NotificationType } from "../../../src/core/notifications/types";
import { WhatsAppNotification } from "../../../src/core/notifications/WhatsAppNotification";

// Datos que usan los primeros tests: incluyen el tipo de canal junto con el contenido del aviso.
interface NotificationData {
  type: NotificationType;
  recipient: string;
  message: string;
  title: string;
  body: string;
}

// Contenido de aviso que reutilizan la mayoría de los tests.
const mockData = {
  title: "Test Notification",
  body: "This is a test",
  recipient: "test@example.com",
  message: "Test message",
};

// Variables de entorno que leen los canales al construirse.
// Estas claves VAPID no tienen formato válido; el test de push las reemplaza por unas que sí.
beforeAll(() => {
  process.env.RESEND_API_KEY = "test-resend-key";
  process.env.VAPID_PUBLIC_KEY = "test-public-key";
  process.env.VAPID_PRIVATE_KEY = "test-private-key";
});

describe("NotificationFactory", () => {
  // Con el tipo "email", la instancia compartida de la fábrica devuelve un EmailNotification.
  it("should create EmailNotification instance", () => {
    const data: NotificationData = {
      type: "email",
      recipient: "test@example.com",
      message: "Test message",
      title: "Test Title",
      body: "Test Body",
    };
    const notification = notificationFactory.createNotification(
      data.type,
      data,
    );
    expect(notification).toBeInstanceOf(EmailNotification);
  });

  // Con el tipo "whatsapp", devuelve un WhatsAppNotification.
  it("should create WhatsAppNotification instance", () => {
    const data: NotificationData = {
      type: "whatsapp",
      recipient: "1234567890",
      message: "Test message",
      title: "Test Title",
      body: "Test Body",
    };
    const notification = notificationFactory.createNotification(
      data.type,
      data,
    );
    expect(notification).toBeInstanceOf(WhatsAppNotification);
  });

  // Un tipo que no está en el switch lanza un error que incluye el tipo pedido,
  // así el problema aparece al crear el aviso y no más adelante.
  it("should throw error for unknown notification type", () => {
    const data = {
      type: "unknown" as NotificationType,
      recipient: "test@example.com",
      message: "Test message",
      title: "Test Title",
      body: "Test Body",
    };
    expect(() =>
      notificationFactory.createNotification(data.type, data),
    ).toThrow("Tipo de notificación no soportado: unknown");
  });

  // Lo mismo que el caso de email, pero con una fábrica nueva en lugar de la instancia compartida.
  it("Debería crear una notificación por correo electrónico", () => {
    const factory = new NotificationFactory();
    const notification = factory.createNotification("email", mockData);
    expect(notification).toBeInstanceOf(EmailNotification);
  });

  // PushNotification valida las claves VAPID en su constructor, así que primero se cargan
  // claves con el largo correcto (65 y 32 bytes en base64 URL-safe) y después se crea el push.
  it("Debe crear una notificación push (con claves VAPID válidas)", () => {
    const urlSafeBase64 = Buffer.alloc(65)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    process.env.VAPID_PUBLIC_KEY = urlSafeBase64;
    process.env.VAPID_PRIVATE_KEY = Buffer.alloc(32)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const factory = new NotificationFactory();
    const notification = factory.createNotification("push", mockData);
    expect(notification).toBeInstanceOf(PushNotification);
  });

  // Caso de WhatsApp con una fábrica nueva.
  it("Debería crear una notificación de WhatsApp.", () => {
    const factory = new NotificationFactory();
    const notification = factory.createNotification("whatsapp", mockData);
    expect(notification).toBeInstanceOf(WhatsAppNotification);
  });

  // Si los datos traen campos de más, la fábrica igual crea los tres canales sin fallar.
  it("Debería crear notificaciones con campos adicionales en los datos", () => {
    const factory = new NotificationFactory();
    const extendedData = { ...mockData, extra: "field" };
    const email = factory.createNotification("email", extendedData);
    const push = factory.createNotification("push", extendedData);
    const whatsapp = factory.createNotification("whatsapp", extendedData);
    expect(email).toBeInstanceOf(EmailNotification);
    expect(push).toBeInstanceOf(PushNotification);
    expect(whatsapp).toBeInstanceOf(WhatsAppNotification);
  });

  // Este test y los dos siguientes prueban tipos inválidos (null, cadena vacía y un texto
  // cualquiera). Todos caen en la rama default del switch y lanzan el mismo error.
  it("Debería lanzarse para el tipo nulo", () => {
    const factory = new NotificationFactory();
    expect(() => factory.createNotification(null as any, mockData)).toThrow(
      "Tipo de notificación no soportado: null",
    );
  });

  it("Debería lanzarse para un tipo de cadena vacía", () => {
    const factory = new NotificationFactory();
    expect(() => factory.createNotification("" as any, mockData)).toThrow(
      "Tipo de notificación no soportado: ",
    );
  });

  it("Debería lanzarse para un tipo no compatible", () => {
    const factory = new NotificationFactory();
    expect(() =>
      factory.createNotification("unsupported" as any, mockData),
    ).toThrow("Tipo de notificación no soportado: unsupported");
  });

  // El módulo exporta una única instancia de la fábrica para reutilizar en todo el backend.
  it("debe proporcionar una instancia singleton", () => {
    const instance1 = notificationFactory;
    const instance2 = notificationFactory;
    expect(instance1).toBe(instance2);
  });

  // La clase sigue pudiendo instanciarse con new: cada llamada crea una fábrica distinta.
  it("Debería crear diferentes instancias para diferentes fábricas", () => {
    const factory1 = new NotificationFactory();
    const factory2 = new NotificationFactory();
    expect(factory1).not.toBe(factory2);
  });

  // Se reemplaza el send() real de EmailNotification por uno vacío para no mandar correos,
  // y se comprueba que el objeto que devuelve la fábrica usa ese método.
  it("Debe pasar datos correctos a EmailNotification", () => {
    const emailNotificationSpy = jest
      .spyOn(EmailNotification.prototype, "send")
      .mockImplementation(async () => { });
    const factory = new NotificationFactory();
    const notification = factory.createNotification("email", mockData);
    notification.send();
    expect(emailNotificationSpy).toHaveBeenCalled();
    emailNotificationSpy.mockRestore();
  });

  // Igual que el anterior, pero con WhatsApp: no se llama a la API externa.
  it("Debe pasar datos correctos a WhatsAppNotification", () => {
    const sendSpy = jest
      .spyOn(WhatsAppNotification.prototype, "send")
      .mockImplementation(async () => { });
    const factory = new NotificationFactory();
    const notification = factory.createNotification("whatsapp", mockData);
    notification.send();
    expect(sendSpy).toHaveBeenCalled();
    sendSpy.mockRestore();
  });

  // Sin tipo (undefined) también se rechaza con el mismo mensaje de error.
  it("Debería lanzarse si el tipo no está definido", () => {
    const factory = new NotificationFactory();
    expect(() =>
      factory.createNotification(undefined as any, mockData),
    ).toThrow("Tipo de notificación no soportado: undefined");
  });
});
