import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./ui/tokens.css";
import "./styles.css";
import { installTestDriverOutsideProduction } from "./test-driver.ts";

void installTestDriverOutsideProduction();

/**
 * Dev-only: `?modelGallery` shows every 3D model with its states instead of the game.
 * Behind `import.meta.env.DEV` so production builds drop the gallery code entirely.
 */
const isModelGalleryRequested = import.meta.env.DEV && new URLSearchParams(window.location.search).has("modelGallery");
const ModelGallery = lazy(() =>
  import("./models/ModelGallery.tsx").then((galleryModule) => ({ default: galleryModule.ModelGallery })),
);

/** Dev-only: `?uiGallery` shows every screen and UI component in every state. */
const isUiGalleryRequested = import.meta.env.DEV && new URLSearchParams(window.location.search).has("uiGallery");
// Created only in dev builds, so production bundles leave out the gallery and its sample images.
const UiGallery = import.meta.env.DEV
  ? lazy(() => import("./ui/UiGallery.tsx").then((galleryModule) => ({ default: galleryModule.UiGallery })))
  : null;

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("index.html is missing the #root element");
}
createRoot(rootElement).render(
  <StrictMode>
    {isModelGalleryRequested ? (
      <Suspense fallback={null}>
        <ModelGallery />
      </Suspense>
    ) : isUiGalleryRequested && UiGallery ? (
      <Suspense fallback={null}>
        <UiGallery />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
