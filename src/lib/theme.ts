export type Theme = "light" | "dark";

/** What the user picked; "system" means nothing stored. */
export type ThemePreference = Theme | "system";

export const THEME_STORAGE_KEY = "theme";

/** Browser and installed-app title bar colour, matching the page surface. */
export const THEME_COLORS: Record<Theme, string> = {
  light: "#ffffff",
  dark: "#000000",
};

// Runs inline in <head>, so it must stay self-contained ES5.
// No stored choice falls back to the OS preference, and keeps following it
// while the page is open; a choice made in another tab applies here too.
// The theme-color metas carry OS media queries, so their content is rewritten
// to the applied theme whenever the `dark` class flips or Next re-renders them.
export const themeScript = `(function(){try{var r=document.documentElement;var m=matchMedia("(prefers-color-scheme: dark)");var c=function(){var v=r.classList.contains("dark")?"${THEME_COLORS.dark}":"${THEME_COLORS.light}";var l=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<l.length;i++)if(l[i].getAttribute("content")!==v)l[i].setAttribute("content",v)};var a=function(){var t=localStorage.getItem("${THEME_STORAGE_KEY}");var d=t==="dark"||(t!=="light"&&m.matches);r.classList.toggle("dark",d);c()};a();if(m.addEventListener)m.addEventListener("change",a);else m.addListener(a);addEventListener("storage",function(e){if(e.key==="${THEME_STORAGE_KEY}"||e.key===null)a()});if(window.MutationObserver){new MutationObserver(c).observe(r,{attributes:true,attributeFilter:["class"]});new MutationObserver(c).observe(document.head,{childList:true,subtree:true})}}catch(e){}})()`;

export function systemTheme(): Theme {
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}
