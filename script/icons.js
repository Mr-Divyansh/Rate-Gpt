/* Inline SVG icons (stroke style). Replaces the unpkg "lucide@latest" dependency. */
const ICONS = {
  pin: ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z', 'M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z'],
  search: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z', 'm21 21-4.3-4.3'],
  clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 6v6l4 2'],
  check: ['M20 6 9 17l-5-5'],
  arrow: ['M5 12h14', 'm12 5 7 7-7 7'],
  external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
  up: ['m5 15 7-7 7 7'],
  down: ['m19 9-7 7-7-7'],
  refresh: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
  info: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 16v-4', 'M12 8h.01'],
  home: ['m3 10 9-7 9 7', 'M5 9v12h14V9', 'M9 21v-7h6v7'],
  sun: ['M12 2v2', 'm4.93 4.93 1.41 1.41', 'M2 12h2', 'm4.93 19.07 1.41-1.41', 'M12 20v2', 'm17.66 17.66 1.41 1.41', 'M20 12h2', 'm17.66 6.34 1.41-1.41', 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'],
  chart: ['M3 20h18', 'M6 20v-8', 'M12 20V4', 'M18 20v-12'],
  leaf: ['M20 4c-9 0-15 4-15 11a5 5 0 0 0 5 5c7 0 11-6 10-16Z', 'M5 20c3-5 7-8 12-11'],
  book: ['M12 7v14', 'M3 18V5c4-2 7-1 9 2 2-3 5-4 9-2v13c-4-2-7-1-9 2-2-3-5-4-9-2Z'],
  mail: ['M3 5h18v14H3z', 'm3 7 9 6 9-6'],
  phone: ['M5.5 3.5 8 3l2 4.5-2 1.5a15 15 0 0 0 7 7l1.5-2 4.5 2-.5 2.5A2 2 0 0 1 18 20 14 14 0 0 1 4 6a2 2 0 0 1 1.5-2.5Z'],
  sprout: ['M12 21v-9', 'M12 15c-4.5 0-7-2.5-7-7 4.5 0 7 2.5 7 7Z', 'M12 12c0-4.5 2.5-7 7-7 0 4.5-2.5 7-7 7Z'],
  shield: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z', 'm9 12 2 2 4-4'],
  bolt: ['M13 2 3 14h7l-1 8 12-12h-7l-1-8Z'],
};

const GITHUB_MARK = "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.333-1.754-1.333-1.754-1.09-.745.084-.729.084-.729 1.205.084 1.84 1.237 1.84 1.237 1.07 1.834 2.807 1.304 3.492.997.108-.776.418-1.305.762-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.47-2.38 1.235-3.22-.123-.303-.536-1.523.117-3.176 0 0 1.008-.322 3.3 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.046.138 3.006.404 2.29-1.552 3.296-1.23 3.296-1.23.655 1.653.243 2.873.12 3.176.77.84 1.233 1.91 1.233 3.22 0 4.61-2.807 5.625-5.479 5.92.43.372.823 1.102.823 2.222 0 1.606-.015 2.9-.015 3.293 0 .322.216.694.825.576C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";

export function icon(name, size = 18) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("icon");
  if (name === "github") {
    svg.setAttribute("fill", "currentColor");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", GITHUB_MARK);
    svg.append(path);
    return svg;
  }
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  for (const d of ICONS[name] ?? []) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/* <span data-icon="arrow"></span> → inline SVG */
export function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (el.firstElementChild) return;
    el.append(icon(el.dataset.icon, Number(el.dataset.size) || 18));
  });
}
