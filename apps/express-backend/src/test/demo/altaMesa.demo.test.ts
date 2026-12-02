// Tests de MesaService.createMesa escritos en español: verifican el alta de una mesa
// y cómo el servicio pide los avisos a la fábrica según la configuración de cada docente.
// Prisma, la fábrica y la configuración se reemplazan por mocks: no hay base de datos ni envíos reales.

// Mocks de las dependencias. Se definen antes de importar el servicio.
const mockPrisma = {
  mesaDeExamen: { create: jest.fn() },
  profesor: { findUnique: jest.fn() },
  carrera: { findUnique: jest.fn() },
  materia: { findUnique: jest.fn() },
};

const mockNotificationFactory = {
  createNotification: jest.fn(),
};

const mockNotificacionService = {
  getConfigByProfesor: jest.fn(),
};

// Reemplaza los módulos reales por los mocks.
jest.mock("../../../src/lib/prisma", () => ({
  __esModule: true,
  prisma: mockPrisma,
}));
jest.mock("../../../src/core/notifications/NotificationFactory", () => ({
  __esModule: true,
  notificationFactory: mockNotificationFactory,
}));
jest.mock("../../../src/service/NotificationService", () => ({
  __esModule: true,
  notificacionService: mockNotificacionService,
}));

// El servicio se importa después de los jest.mock para que use los mocks.
import { MesaService } from "../../../src/service/mesaService";

// Datos de ejemplo de una mesa con su titular, vocal, carrera y materia.
const datosMesa = {
  profesor: "titular-1",
  vocal: "vocal-1",
  carrera: "sistemas",
  materia: "is2",
  fecha: "2026-12-03T13:00:00.000Z",
};

const titular = {
  id: "titular-1",
  nombre: "Ana",
  email: "ana@ucp.edu.ar",
  telefono: "3794000001",
};
const vocal = {
  id: "vocal-1",
  nombre: "Bruno",
  email: "bruno@ucp.edu.ar",
  telefono: "3794000002",
};
const carrera = { id: "sistemas", nombre: "Ingeniería en Sistemas" };
const materia = { id: "is2", nombre: "Ingeniería de Software II", carrera };

const mesaGuardada = {
  id: 1,
  profesor: titular,
  vocal,
  carrera,
  materia,
  fecha: new Date(datosMesa.fecha),
  descripcion: "Mesa de examen",
};

const todosLosCanales = {
  webPushEnabled: true,
  emailEnabled: true,
  smsEnabled: true, // en el código, smsEnabled es el que habilita WhatsApp
};

// Lista, en orden, los tipos de aviso que el servicio le pidió a la fábrica.
const tiposPedidosALaFabrica = () =>
  mockNotificationFactory.createNotification.mock.calls.map(
    ([tipo]: [string]) => tipo,
  );

// createMesa guarda la mesa y después, por cada canal habilitado, le pide un aviso
// a la fábrica y llama a send(). El servicio decide qué canales usar y la fábrica
// decide qué clase construir.
describe("MesaService.createMesa: cliente de la Fábrica Simple", () => {
  let servicio: MesaService;
  let envio: jest.Mock;

  beforeAll(() => {
    // Silencia los console.log y console.error del servicio para que la salida quede limpia.
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    servicio = new MesaService();

    mockPrisma.profesor.findUnique.mockImplementation(({ where }) => {
      if (where.id === titular.id) return Promise.resolve(titular);
      if (where.id === vocal.id) return Promise.resolve(vocal);
      return Promise.resolve(null);
    });
    mockPrisma.carrera.findUnique.mockResolvedValue(carrera);
    mockPrisma.materia.findUnique.mockResolvedValue(materia);
    mockPrisma.mesaDeExamen.create.mockResolvedValue(mesaGuardada);

    mockNotificacionService.getConfigByProfesor.mockResolvedValue(
      todosLosCanales,
    );

    // Cada aviso que devuelve la fábrica simulada tiene un send() que no envía nada.
    envio = jest.fn().mockResolvedValue(undefined);
    mockNotificationFactory.createNotification.mockImplementation(() => ({
      send: envio,
    }));
  });

  // Con datos válidos la mesa se guarda una vez y la respuesta es exitosa.
  it("guarda la mesa y responde éxito cuando los datos son válidos", async () => {
    const resultado = await servicio.createMesa(datosMesa);

    expect(resultado.success).toBe(true);
    expect(resultado.data).toEqual(mesaGuardada);
    expect(mockPrisma.mesaDeExamen.create).toHaveBeenCalledTimes(1);
  });

  // Con todos los canales activos se piden tres avisos por docente (push, email y WhatsApp)
  // y se llama a send() en cada uno.
  it("pide a la fábrica un aviso por canal para el titular y para el vocal", async () => {
    await servicio.createMesa(datosMesa);

    expect(tiposPedidosALaFabrica()).toEqual([
      "push", "email", "whatsapp", // titular
      "push", "email", "whatsapp", // vocal
    ]);
    expect(envio).toHaveBeenCalledTimes(6);
  });

  // Los canales salen de la configuración de cada docente: si solo tiene email
  // activado, la fábrica solo recibe pedidos de email.
  it("solo pide los canales que cada docente tiene habilitados", async () => {
    mockNotificacionService.getConfigByProfesor.mockResolvedValue({
      webPushEnabled: false,
      emailEnabled: true,
      smsEnabled: false,
    });

    await servicio.createMesa(datosMesa);

    expect(tiposPedidosALaFabrica()).toEqual(["email", "email"]);
  });

  // Si faltan datos obligatorios se corta antes de guardar y no se manda ningún aviso.
  it("no guarda ni avisa si faltan datos obligatorios", async () => {
    const resultado = await servicio.createMesa({ ...datosMesa, profesor: "" });

    expect(resultado.success).toBe(false);
    expect(resultado.error).toBe("Faltan datos requeridos");
    expect(mockPrisma.mesaDeExamen.create).not.toHaveBeenCalled();
    expect(mockNotificationFactory.createNotification).not.toHaveBeenCalled();
  });

  // Antes de guardar se verifica que el profesor exista. Si no existe, la mesa no se crea
  // (la ruta HTTP igual responde 201 con success: false).
  it("no guarda la mesa si el profesor no existe", async () => {
    const resultado = await servicio.createMesa({
      ...datosMesa,
      profesor: "no-existe",
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error).toBe("Profesor no encontrado");
    expect(mockPrisma.mesaDeExamen.create).not.toHaveBeenCalled();
  });

  // En modalidad virtual se guarda el link de Webex y se descarta el aula, aunque venga cargada.
  it("en modalidad virtual guarda el link de Webex y no el aula", async () => {
    await servicio.createMesa({
      ...datosMesa,
      modalidad: "Virtual",
      webexLink: "https://ucp.webex.com/mesa-is2",
      aula: "Aula 5",
    });

    expect(mockPrisma.mesaDeExamen.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          modalidad: "Virtual",
          webexLink: "https://ucp.webex.com/mesa-is2",
          aula: undefined,
        }),
      }),
    );
  });

  // Comportamiento actual: si falla un envío, el servicio responde success: false aunque
  // la mesa ya quedó guardada. El estado del alta y el del aviso no se distinguen.
  it("AUTOCRÍTICA: si falla un aviso responde error aunque la mesa ya se guardó", async () => {
    envio.mockRejectedValueOnce(new Error("proveedor caído"));

    const resultado = await servicio.createMesa(datosMesa);

    expect(mockPrisma.mesaDeExamen.create).toHaveBeenCalledTimes(1); // la mesa se guardó igual
    expect(resultado.success).toBe(false); // pero la respuesta indica error
    expect(resultado.data).toBeUndefined();
  });
});
