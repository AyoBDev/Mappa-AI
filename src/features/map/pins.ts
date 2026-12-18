import type { Observation } from "@/lib/schemas";

/** Pins are plain DOM because MapLibre markers take an element. Lime only; synthetic is hatched and tagged. */
export const SYNTHETIC_TAG_TEXT = "DEMO / SYNTHETIC";
const PIN_SIZE_PX = 28;
const HATCH = "repeating-linear-gradient(45deg, var(--color-navy) 0 2px, var(--color-lime) 2px 7px)";

function pinName(observation: Observation): string {
  const name = `${observation.label ?? observation.classKey ?? "Observation"} ${observation.id}`;
  return observation.isSynthetic ? `${name} ${SYNTHETIC_TAG_TEXT}` : name;
}

export function buildPinElement(observation: Observation, selected: boolean, onClick: (id: string) => void): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", pinName(observation));
  button.setAttribute("aria-pressed", String(selected));
  button.className = "flex cursor-pointer flex-col items-center gap-1";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick(observation.id);
  });

  const dot = document.createElement("span");
  dot.setAttribute("aria-hidden", "true");
  dot.className = "block rounded-pill border-2 border-navy bg-lime";
  dot.style.width = dot.style.height = `${PIN_SIZE_PX}px`;
  if (selected) dot.style.boxShadow = "0 0 0 4px var(--color-navy)";
  if (observation.isSynthetic) {
    button.dataset.synthetic = "true";
    dot.style.backgroundImage = HATCH;
  }
  button.appendChild(dot);

  if (observation.isSynthetic) {
    const tag = document.createElement("span");
    tag.className = "type-caption rounded-sm bg-navy px-2 font-bold whitespace-nowrap text-paper";
    tag.textContent = SYNTHETIC_TAG_TEXT;
    button.appendChild(tag);
  }
  return button;
}

export function buildDeviceElement(): HTMLElement {
  const marker = document.createElement("div");
  marker.setAttribute("role", "img");
  marker.setAttribute("aria-label", "Capture device position");
  marker.className = "relative size-4 rounded-pill border-2 border-lime bg-navy";
  return marker;
}
