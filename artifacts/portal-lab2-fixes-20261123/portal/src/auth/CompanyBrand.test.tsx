import React from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CompanyBrand } from "./CompanyBrand";
afterEach(cleanup);
it("muestra el logo de MEF de cada empresa activa", () => {
  render(<CompanyBrand companyName="MEF" fallback="VAFRI" />);
  expect(screen.getByRole("img", { name: "MEF Materiales Valladolid" }).getAttribute("src")).toContain("mef.png");
  expect(screen.queryByText("VAFRI")).toBeNull();
  cleanup();
  render(<CompanyBrand companyName="Vafri" fallback="VAFRI" />);
  expect(screen.getByRole("img", { name: "Vafri Ceramic" }).getAttribute("src")).toContain("vafri.png");
  cleanup();
  render(<CompanyBrand companyName="Fricciones Valladolid" fallback="VAFRI" />);
  expect(screen.getByText("VAFRI")).toBeTruthy();
  expect(screen.queryByRole("img")).toBeNull();
});
