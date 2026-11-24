import { demoIdentity, type EmployeeSession } from "./session";

const key = "vafri.demo.employee";
const eventName = "vafri-demo-session";
let memoryIdentity: string | null = null;

export function storedDemoIdentity(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return memoryIdentity;
  }
}

export function readDemoSession(): EmployeeSession | null {
  const identity = storedDemoIdentity();
  return identity === null ? null : demoIdentity(identity);
}

export function saveDemoSession(session: EmployeeSession): void {
  memoryIdentity = session.employeeNumber;
  try {
    sessionStorage.setItem(key, session.employeeNumber);
  } catch {
    /* Memory fallback for restricted browsers. */
  }
  window.dispatchEvent(new Event(eventName));
}

export function clearDemoSession(): void {
  memoryIdentity = null;
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Session remains memory-only. */
  }
  window.dispatchEvent(new Event(eventName));
}

export function subscribeDemoSession(listener: () => void): () => void {
  window.addEventListener(eventName, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(eventName, listener);
    window.removeEventListener("storage", listener);
  };
}
