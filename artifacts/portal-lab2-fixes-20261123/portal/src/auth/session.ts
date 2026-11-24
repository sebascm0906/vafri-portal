export const portalRoles = [
  "almacen",
  "atencion",
  "gerencia",
  "subgerencia",
  "contabilidad",
  "distribuidores",
] as const;

export type PortalRole = (typeof portalRoles)[number];

export type EmployeeSession = {
  employeeNumber: string;
  name: string;
  role: PortalRole;
};

type DemoEmployee = EmployeeSession & { pin: string };

const demoEmployees: readonly DemoEmployee[] = [
  {
    employeeNumber: "D1001",
    pin: "2468",
    name: "Distribuidor Norte · Demo",
    role: "distribuidores",
  },
  {
    employeeNumber: "D1002",
    pin: "1357",
    name: "Distribuidor Sur · Demo",
    role: "distribuidores",
  },
  {
    employeeNumber: "3107",
    pin: "2048",
    name: "Carlos Ramírez",
    role: "almacen",
  },
  {
    employeeNumber: "4102",
    pin: "5081",
    name: "Andrea Ruiz",
    role: "atencion",
  },
  {
    employeeNumber: "6101",
    pin: "3814",
    name: "Lucía Méndez",
    role: "gerencia",
  },
  {
    employeeNumber: "7101",
    pin: "4926",
    name: "Elena Rojas",
    role: "subgerencia",
  },
  {
    employeeNumber: "5204",
    pin: "1947",
    name: "María López",
    role: "contabilidad",
  },
];

/** Public demonstration identity only; this is not a production session token. */
export function demoIdentity(employeeNumber: string): EmployeeSession | null {
  const employee = demoEmployees.find(
    (candidate) => candidate.employeeNumber === employeeNumber,
  );
  return employee
    ? {
        employeeNumber: employee.employeeNumber,
        name: employee.name,
        role: employee.role,
      }
    : null;
}

export function demoAccess(role: PortalRole): {
  employeeNumber: string;
  pin: string;
} {
  const employee = demoEmployees.find((candidate) => candidate.role === role)!;
  return { employeeNumber: employee.employeeNumber, pin: employee.pin };
}

export function authenticateDemoEmployee(
  employeeNumber: string,
  pin: string,
): EmployeeSession | null {
  const employee = demoEmployees.find(
    (candidate) =>
      candidate.employeeNumber === employeeNumber.trim() &&
      candidate.pin === pin.trim(),
  );

  if (!employee) return null;

  return {
    employeeNumber: employee.employeeNumber,
    name: employee.name,
    role: employee.role,
  };
}
