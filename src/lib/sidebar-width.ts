export const SIDEBAR_WIDTH_STORAGE_KEY = "sidebar_width";
export const SIDEBAR_WIDTH_VAR = "--sidebar-width-saved";
export const SIDEBAR_WIDTH_MIN = 208;
export const SIDEBAR_WIDTH_MAX = 420;

export function clampSidebarWidth(px: number) {
  return Math.round(
    Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, px)),
  );
}

// Runs inline in <head>, so it must stay self-contained ES5.
// Restores the dragged sidebar width before first paint.
export const sidebarWidthScript = `(function(){try{var w=parseInt(localStorage.getItem("${SIDEBAR_WIDTH_STORAGE_KEY}"),10);if(w>=${SIDEBAR_WIDTH_MIN}&&w<=${SIDEBAR_WIDTH_MAX})document.documentElement.style.setProperty("${SIDEBAR_WIDTH_VAR}",w+"px")}catch(e){}})()`;

export function applySidebarWidth(px: number | null) {
  const root = document.documentElement.style;
  if (px === null) root.removeProperty(SIDEBAR_WIDTH_VAR);
  else root.setProperty(SIDEBAR_WIDTH_VAR, `${px}px`);
}
