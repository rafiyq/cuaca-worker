// Custom format templates (Waybar-style) + helpers

import type { SimpleForecast, LocationInfo } from "./render";
import { weatherEmoji, asciiIconSingle } from "./render";

// ===== Custom Format (Waybar-style) =====
export function formatCustom(template: string, current: SimpleForecast, location: LocationInfo, cacheStatus: string = "MISS"): string {
  if (!current) return "No forecast data available.";
  const hour = new Date(current.time).getHours();
  const icon = weatherEmoji(current.weather, hour);
  const asciiIcon = asciiIconSingle(current.weather, hour);
  const windArrow = getWindArrow(current.windDir);
  
  const result = template
    .replace(/\{ICON\}/g, icon)
    .replace(/\{ICON_ASCII\}/g, asciiIcon)
    .replace(/\{t\}/g, String(current.temp))
    .replace(/\{temp\}/g, formatTemp(current.temp))
    .replace(/\{hu\}/g, String(current.humidity))
    .replace(/\{humidity\}/g, String(current.humidity))
    .replace(/\{tcc\}/g, String(current.cloudCover))
    .replace(/\{cloud\}/g, String(current.cloudCover))
    .replace(/\{tp\}/g, String(current.precipMm))
    .replace(/\{rain_mm\}/g, String(current.precipMm))
    .replace(/\{rain\}/g, String(current.precipMm))
    .replace(/\{ws\}/g, current.windSpeed.toFixed(1))
    .replace(/\{wind\}/g, current.windSpeed.toFixed(1))
    .replace(/\{wd_deg\}/g, String(current.windDir))
    .replace(/\{wd\}/g, current.windDir)
    .replace(/\{wind_dir\}/g, current.windDir)
    .replace(/\{weather_desc\}/g, current.condition)
    .replace(/\{weather_desc_en\}/g, current.conditionEn)
    .replace(/\{condition\}/g, current.condition)
    .replace(/\{vs_text\}/g, current.windSpeed >= 10 ? "Windy" : "Calm")
    .replace(/\{desa\}/g, location.desa)
    .replace(/\{kecamatan\}/g, location.kecamatan)
    .replace(/\{kotkab\}/g, location.kotkab)
    .replace(/\{provinsi\}/g, location.provinsi);
  
  const label = cacheStatus === "MISS" ? "fresh" : "cached";
  return `[cuaca: ${label}] ${result}`;
}

// ===== Helpers =====
export function formatTemp(temp: number): string {
  return `${temp >= 0 ? "+" : ""}${temp}°C`;
}

export function formatTempNum(temp: number): string {
  const sign = temp >= 0 ? "+" : "";
  return `${sign}${temp}`;
}

export function getWindArrow(dir: string): string {
  const arrows: Record<string, string> = {
    "N": "↑", "NNE": "↑", "NE": "↗", "ENE": "→",
    "E": "→", "ESE": "→", "SE": "↘", "SSE": "↓",
    "S": "↓", "SSW": "↓", "SW": "↙", "WSW": "←",
    "W": "←", "WNW": "←", "NW": "↖", "NNW": "↑",
  };
  return arrows[dir] || "↗";
}
