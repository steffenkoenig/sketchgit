import type { ReactElement, ReactNode } from "react";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import en from "../../messages/en.json";

function Provider({ children }: { children: ReactNode }) {
  return <NextIntlClientProvider locale="en" messages={en}>{children}</NextIntlClientProvider>;
}

/** Render a component that reads its texts from the catalogue, in English. */
export function renderWithMessages(element: ReactElement) {
  return render(element, { wrapper: Provider });
}
