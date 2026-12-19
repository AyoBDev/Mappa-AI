import type { Observation } from "@/lib/schemas";

/** Pins are plain DOM because MapLibre markers take an element. Lime only; synthetic is hatched and tagged. */
export const SYNTHETIC_TAG_TEXT = "DEMO / SYNTHETIC";
const PIN_SIZE_PX = 22;
const SELECTED_PIN_SIZE_PX = 32;
const PIN_SHADOW = "0 2px 6px rgba(16, 44, 64, 0.35)";
const SELECTED_HALO = "0 0 0 6px rgba(216, 255, 0, 0.45), 0 4px 10px rgba(16, 44, 64, 0.4)";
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
  dot.className = "block rounded-pill border-2 bg-lime transition-all duration-150";
  const size = selected ? SELECTED_PIN_SIZE_PX : PIN_SIZE_PX;
  dot.style.width = dot.style.height = `${size}px`;
  dot.style.borderColor = selected ? "var(--color-navy)" : "var(--color-white)";
  dot.style.backgroundColor = selected ? "var(--color-lime)" : "var(--color-navy)";
  dot.style.boxShadow = selected ? SELECTED_HALO : PIN_SHADOW;
  if (observation.isSynthetic) {
    button.dataset.synthetic = "true";
    dot.style.backgroundImage = HATCH;
    dot.style.backgroundColor = "var(--color-lime)";
  }
  button.appendChild(dot);

  if (observation.isSynthetic) {
    const tag = document.createElement("span");
    tag.className = "rounded-pill bg-navy px-2 py-px text-[10px] leading-4 font-bold tracking-wide whitespace-nowrap text-paper shadow-md";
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
