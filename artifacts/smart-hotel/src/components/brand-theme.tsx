import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetHotelContextQueryKey } from "@workspace/api-client-react";
import { useHotel } from "@/lib/hotel";

function hsl(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `${h * 60} ${d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0}% ${l * 100}%`;
}

// Keep the existing semantic color/opacity utilities themed without rewriting each page.
function themeRules() {
  const colors = { "#142B45": "var(--hotel-primary,#142B45)", "#C9A66B": "var(--hotel-gold,#C9A66B)", "#8a6a35": "color-mix(in srgb,var(--hotel-gold,#C9A66B) 72%,black)" };
  const properties = { bg: "background-color", text: "color", border: "border-color", ring: "--tw-ring-color", from: "--tw-gradient-from", via: "--tw-gradient-via", to: "--tw-gradient-to" };
  const rules: string[] = [];
  for (const [hex, color] of Object.entries(colors)) {
    for (const [utility, property] of Object.entries(properties)) {
      for (const opacity of [100, 95, 90, 80, 75, 70, 65, 60, 50, 40, 35, 30, 25, 20, 15, 10, 8, 5]) {
        const token = `${utility}-[${hex}]${opacity === 100 ? "" : `/${opacity}`}`;
        const selectors = [`.${CSS.escape(token)}`];
        for (const state of ["hover", "focus", "active"]) selectors.push(`.${CSS.escape(`${state}:${token}`)}:${state}`);
        rules.push(`${selectors.join(",")}{${property}:${opacity === 100 ? color : `color-mix(in srgb,${color} ${opacity}%,transparent)`}}`);
      }
    }
    rules.push(`svg [fill="${hex}"]{fill:${color}}svg [stroke="${hex}"]{stroke:${color}}`);
  }
  return rules.join("\n") + ".gold-rule{background:var(--hotel-gold)}";
}

export function BrandTheme() {
  const ctx = useHotel();
  const qc = useQueryClient();
  const previous = useRef<string | undefined>(undefined);
  const identity = ctx.data ? (ctx.data.user ? `u:${ctx.data.user.id}:${ctx.data.user.role}` : ctx.data.guest ? `g:${ctx.data.guest.id}` : "anonymous") : undefined;
  useEffect(() => {
    if (!identity) return;
    if (previous.current !== undefined && previous.current !== identity) {
      const contextKey = JSON.stringify(getGetHotelContextQueryKey());
      void qc.resetQueries({ predicate: q => JSON.stringify(q.queryKey) !== contextKey });
    }
    previous.current = identity;
  }, [identity, qc]);
  useEffect(() => {
    const s = ctx.data?.settings;
    if (!s) return;
    const root = document.documentElement;
    root.style.setProperty("--hotel-primary", s.primaryColor);
    root.style.setProperty("--hotel-gold", s.goldColor);
    root.style.setProperty("--primary", hsl(s.primaryColor));
    root.style.setProperty("--ring", hsl(s.goldColor));
  }, [ctx.data?.settings]);
  useEffect(() => {
    const style = document.createElement("style");
    style.dataset.hotelTheme = "true";
    style.textContent = themeRules();
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
  return null;
}
