// ============================================================================
// DEMO PARA EL ORAL · MesaService.createMesa() como CLIENTE de la fábrica
// Tests extra en español, escritos para la exposición del final de IS2.
// Mismo enfoque que src/test/services/mesaService.test.ts:
// Prisma, la fábrica y la configuración de avisos se reemplazan por DOBLES DE PRUEBA (mocks).
// No hay base de datos ni envíos reales: se prueba cómo coordina el servicio.
// ============================================================================

// 1. Dobles de prueba (se definen antes de importar el código real).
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

// 2. Se reemplazan los módulos reales por los dobles.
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

// 3. Recién ahora se importa el código real que se prueba.
import { MesaService } from "../../../src/service/mesaService";

// ---------------------------------------------------------------------------
// Datos de ejemplo
// ---------------------------------------------------------------------------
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
  smsEnabled: true, // ojo: en el código, smsEnabled habilita WhatsApp
};

// Tipos de aviso que el servicio le pidió a la fábrica, en orden.
const tiposPedidosALaFabrica = () =>
  mockNotificationFactory.createNotification.mock.calls.map(
    ([tipo]: [string]) => tipo,
  );

// QUÉ: createMesa guarda la mesa y, por cada canal habilitado, pide el aviso a la fábrica.
// POR QUÉ: muestra a MesaService como CLIENTE de la Fábrica Simple.
// DECÍ: «El servicio decide CUÁNDO y QUÉ canal; la fábrica decide QUÉ clase construir.»
describe("MesaService.createMesa: cliente de la Fábrica Simple", () => {
  let servicio: MesaService;
  let envio: jest.Mock;

  beforeAll(() => {
    // Silencio los console.log del servicio para que la salida se lea limpia.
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

    // Cada aviso que "fabrica" el doble tiene un send() que no envía nada.
    envio = jest.fn().mockResolvedValue(undefined);
    mockNotificationFactory.createNotification.mockImplementation(() => ({
      send: envio,
    }));
  });

  // QUÉ: con datos válidos, la mesa se guarda y la respuesta es exitosa.
  // POR QUÉ: es el camino feliz del alta.
  // DECÍ: «Prisma está simulado: compruebo que se pidió guardar la mesa, sin base real.»
  it("guarda la mesa y responde éxito cuando los datos son válidos", async () => {
    const resultado = await servicio.createMesa(datosMesa);

    expect(resultado.success).toBe(true);
    expect(resultado.data).toEqual(mesaGuardada);
    expect(mockPrisma.mesaDeExamen.create).toHaveBeenCalledTimes(1);
  });

  // QUÉ: con todos los canales activos, pide 3 avisos por docente (titular y vocal) y llama a send() en cada uno.
  // POR QUÉ: es el punto donde el servicio USA la fábrica y el contrato send().
  // DECÍ: «Seis pedidos a la fábrica: push, email y WhatsApp para el titular y lo mismo para el vocal.»
  it("pide a la fábrica un aviso por canal para el titular y para el vocal", async () => {
    await servicio.createMesa(datosMesa);

    expect(tiposPedidosALaFabrica()).toEqual([
      "push", "email", "whatsapp", // titular
      "push", "email", "whatsapp", // vocal
    ]);
    expect(envio).toHaveBeenCalledTimes(6);
  });

  // QUÉ: si el docente solo habilitó email, la fábrica solo recibe pedidos de "email".
  // POR QUÉ: la elección del canal depende de la configuración de cada persona.
  // DECÍ: «La configuración decide qué canales se piden; la fábrica no sabe nada de preferencias.»
  it("solo pide los canales que cada docente tiene habilitados", async () => {
    mockNotificacionService.getConfigByProfesor.mockResolvedValue({
      webPushEnabled: false,
      emailEnabled: true,
      smsEnabled: false,
    });

    await servicio.createMesa(datosMesa);

    expect(tiposPedidosALaFabrica()).toEqual(["email", "email"]);
  });

  // QUÉ: si faltan datos obligatorios, no se guarda nada ni se avisa a nadie.
  // POR QUÉ: valida antes de persistir.
  // DECÍ: «Sin datos completos, ni Prisma ni la fábrica llegan a usarse.»
  it("no guarda ni avisa si faltan datos obligatorios", async () => {
    const resultado = await servicio.createMesa({ ...datosMesa, profesor: "" });

    expect(resultado.success).toBe(false);
    expect(resultado.error).toBe("Faltan datos requeridos");
    expect(mockPrisma.mesaDeExamen.create).not.toHaveBeenCalled();
    expect(mockNotificationFactory.createNotification).not.toHaveBeenCalled();
  });

  // QUÉ: si el profesor no existe, no se guarda la mesa.
  // POR QUÉ: verifica las entidades relacionadas antes del alta.
  // DECÍ: «Ojo: la ruta igual responde 201 con success:false; es parte de mi autocrítica.»
  it("no guarda la mesa si el profesor no existe", async () => {
    const resultado = await servicio.createMesa({
      ...datosMesa,
      profesor: "no-existe",
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error).toBe("Profesor no encontrado");
    expect(mockPrisma.mesaDeExamen.create).not.toHaveBeenCalled();
  });

  // QUÉ: en modalidad virtual se guarda el link de Webex y no el aula.
  // POR QUÉ: regla de negocio según modalidad (la misma que valida la ruta con 400).
  // DECÍ: «La modalidad decide qué dato hace falta para asistir: aula o enlace.»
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

  // QUÉ: si falla un envío, el servicio responde success:false AUNQUE la mesa ya se guardó.
  // POR QUÉ: documenta el comportamiento actual que propongo mejorar (no lo cambia).
  // DECÍ: «Separaría el alta del aviso: hoy el estado de la mesa y el del envío vienen mezclados.»
  it("AUTOCRÍTICA: si falla un aviso responde error aunque la mesa ya se guardó", async () => {
    envio.mockRejectedValueOnce(new Error("proveedor caído"));

    const resultado = await servicio.createMesa(datosMesa);

    expect(mockPrisma.mesaDeExamen.create).toHaveBeenCalledTimes(1); // la mesa SÍ se guardó
    expect(resultado.success).toBe(false); // pero la respuesta dice que falló
    expect(resultado.data).toBeUndefined();
  });
});
