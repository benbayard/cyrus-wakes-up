import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";
import { installTestDriverOutsideProduction } from "./test-driver.ts";

void installTestDriverOutsideProduction();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("index.html is missing the #root element");
}
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
