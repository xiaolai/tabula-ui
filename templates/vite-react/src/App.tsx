import { TabulaProvider } from "@tabula-ui/react";
import { UiGalleryPage } from "@tabula-ui/react/gallery";

export function App() {
  return (
    <TabulaProvider>
      <UiGalleryPage />
    </TabulaProvider>
  );
}
