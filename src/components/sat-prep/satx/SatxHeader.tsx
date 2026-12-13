/**
 * Page-level actions for the SAT Prep header. The layout owns the header;
 * each page renders <SatxHeaderActions> with its own buttons and they are
 * portalled into the header's action slot (next to the "SAT Prep" title on
 * desktop, under the tabs on phones).
 *
 * Outside the layout (unit tests, server render) there is no slot and the
 * actions render nothing.
 */

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const SatxHeaderSlot = createContext<HTMLElement | null>(null);

export function SatxHeaderActions({
  children,
  phone = "show",
}: {
  children: ReactNode;
  /** "hide": the page offers the same action elsewhere on phones. */
  phone?: "show" | "hide";
}) {
  const slot = useContext(SatxHeaderSlot);
  if (!slot) return null;
  return createPortal(
    <div className={`satx-head__actions${phone === "hide" ? " is-phone-hidden" : ""}`}>{children}</div>,
    slot,
  );
}
