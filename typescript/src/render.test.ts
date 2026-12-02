// Unit tests for the renderers — pure functions, no network needed
import { describe, it, expect } from "vitest";
import { renderTerminal, renderHTML, renderPrometheus, SimpleForecast, LocationInfo } from "./render";
import { formatCustom } from "./format";

const loc: LocationInfo = {
  provinsi: "DKI Jakarta",
  kotkab: "Kota Adm. Jakarta Pusat",
  kecamatan: "Kemayoran",
  desa: "Kemayoran",
  lat: -6.1647,
  lon: 106.8454,
  adm4: "31.71.03.1001",
};

// Times picked so day slots are 06:00-17:59, night 18:00-05:59
function slot(time: string, weather: number, condition: string, precipMm = 0): SimpleForecast {
  return {
    time, temp: 31, condition, conditionEn: "Sunny",
    humidity: 60, windSpeed: 7.2, windDir: "NE",
    cloudCover: 20, precipMm, rainProb: Math.round(precipMm * 100), weather,
  };
}

const sunnyDay   = slot("2026-10-20 13:00:00", 0, "Cerah");
const rainySlot  = slot("2026-10-21 13:00:00", 61, "Hujan Ringan", 2.8); // real BMKG rain code
const stormSlot  = slot("2026-10-22 13:00:00", 95, "Hujan Petir", 5);    // real BMKG storm code
const nightClear = slot("2026-10-20 22:00:00", 0, "Cerah");              // night → moon

describe("renderTerminal", () => {
  it("renders the sunny 5-line icon in the header", () => {
    const out = renderTerminal(loc, [sunnyDay]);
    // Sun rays + disc from cuaca-rs ICON_SUNNY
    expect(out).toContain("\\ . /");
    expect(out).toContain("(   )");
    expect(out).toContain("/ ' \\");
    expect(out).toContain("Cerah");
  });

  it("shows the moon for clear night", () => {
    const out = renderTerminal(loc, [nightClear]);
    expect(out).toContain("--.");   // moon .--.
    expect(out).toContain("`--'");
    expect(out).not.toContain("\\ . /"); // no sun rays at night
  });

  it("renders rain code 61 with the rain icon (regression: was sunny fallback)", () => {
    const out = renderTerminal(loc, [rainySlot]);
    expect(out).toContain("(___(__)"); // rain cloud
    expect(out).toContain("ʻ ʻ");        // light rain drops
    expect(out).toContain("Hujan Ringan");
  });

  it("renders precipitation in millimetres, never as a percentage", () => {
    const out = renderTerminal(loc, [rainySlot]);
    expect(out).toContain("2.8 mm rain");
    expect(out).not.toContain("280%");
    expect(out).not.toContain("% rain");
  });

  it("renders thunderstorm code 95 with ⚡", () => {
    const out = renderTerminal(loc, [stormSlot]);
    expect(out).toContain("⚡");
    expect(out).toContain("Hujan Petir");
  });

  it("expands 256-color tokens in icon lines", () => {
    const out = renderTerminal(loc, [sunnyDay]);
    expect(out).toContain("\x1b[38;5;226m"); // yellow sun
  });
});

describe("renderHTML", () => {
  it("renders rain code 61 with colored ASCII art (regression: was sun)", () => {
    const out = renderHTML(loc, [rainySlot]);
    expect(out).toContain("(___(__)");        // rain cloud art
    expect(out).toContain("ac-111");          // light-blue drops
    expect(out).not.toContain("\\ . /");    // no sun rays
    expect(out).toContain("Hujan Ringan");    // condition from API
  });

  it("renders precipitation in millimetres in the hero and slots", () => {
    const out = renderHTML(loc, [rainySlot]);
    expect(out).toContain("2.8 mm");
    expect(out).toContain("2.8mm");
    expect(out).not.toContain("280%");
  });

  it("renders sunny hero art with xterm-226 color", () => {
    const out = renderHTML(loc, [sunnyDay]);
    expect(out).toContain("\\ . /");         // hero sun art
    expect(out).toContain("ac-226");          // yellow
  });

  it("renders thunderstorm 95 with lightning bolt in art", () => {
    const out = renderHTML(loc, [stormSlot]);
    expect(out).toContain("\u26A1");         // ⚡
    expect(out).toContain("ac-33");           // blue rain
    expect(out).toContain("Hujan Petir");
  });

  it("includes favicon and Open Graph meta for link unfurls", () => {
    const out = renderHTML(loc, [sunnyDay]);
    expect(out).toContain('rel="icon"');           // inline SVG favicon, no external request
    expect(out).toContain('og:title');             // e.g. "cuaca — Kemayoran: +31°C Cerah"
    expect(out).toContain('og:description');
    expect(out).toContain('twitter:card');
  });

  it("keeps single °C unit in current-temp", () => {
    const out = renderHTML(loc, [sunnyDay]);
    expect(out).toContain('class="temp-unit">°C');
    // temp-value must be the bare number (no °C inside)
    expect(out).toMatch(/class="temp-value[^"]*">\+31</);
  });
});


describe("renderPrometheus", () => {
  it("exposes current conditions as labeled gauges", () => {
    const out = renderPrometheus(loc, [rainySlot]);
    expect(out).toContain("# TYPE cuaca_temperature_celsius gauge");
    expect(out).toContain('cuaca_temperature_celsius{location="Kemayoran",adm4="31.71.03.1001"} 31');
    expect(out).toContain("cuaca_precipitation_mm");
    expect(out).toContain('cuaca_precipitation_mm{location="Kemayoran",adm4="31.71.03.1001"} 2.8');
    expect(out).not.toContain("cuaca_rain_probability_percent");
    expect(out).toContain("cuaca_weather_code{");
  });

  it("includes HELP lines and trailing newline", () => {
    const out = renderPrometheus(loc, [sunnyDay]);
    expect(out).toContain("# HELP cuaca_temperature_celsius Current temperature (C)");
    expect(out.endsWith("\n")).toBe(true);
  });
});

describe("renderTerminal cache status", () => {
  it("shows fresh when MISS", () => {
    const out = renderTerminal(loc, [sunnyDay], [], "id", "MISS");
    expect(out).toContain("fresh from BMKG");
  });

  it("shows cached when HIT", () => {
    const out = renderTerminal(loc, [sunnyDay], [], "id", "MEMHIT");
    expect(out).toContain("cached");
  });

  it("shows stale when STALE", () => {
    const out = renderTerminal(loc, [sunnyDay], [], "id", "STALE");
    expect(out).toContain("stale");
  });
});

describe("renderHTML cache status", () => {
  it("shows fresh when MISS", () => {
    const out = renderHTML(loc, [sunnyDay], [], "MISS");
    expect(out).toContain("fresh from BMKG");
  });

  it("shows cached when HIT", () => {
    const out = renderHTML(loc, [sunnyDay], [], "MEMHIT");
    expect(out).toContain("cached");
  });

  it("shows stale when STALE", () => {
    const out = renderHTML(loc, [sunnyDay], [], "STALE");
    expect(out).toContain("stale");
  });
});

describe("renderPrometheus cache status", () => {
  it("shows cache_status metric as 1 for fresh", () => {
    const out = renderPrometheus(loc, [sunnyDay], "MISS");
    expect(out).toContain('cuaca_cache_status{location="Kemayoran",adm4="31.71.03.1001"} 1');
  });

  it("shows cache_status metric as 0 for cached", () => {
    const out = renderPrometheus(loc, [sunnyDay], "MEMHIT");
    expect(out).toContain('cuaca_cache_status{location="Kemayoran",adm4="31.71.03.1001"} 0');
  });
});

describe("formatCustom cache status", () => {
  it("shows fresh label", () => {
    const out = formatCustom("{ICON} {t}°C {condition}", sunnyDay, loc, "MISS");
    expect(out).toContain("[cuaca: fresh]");
  });

  it("shows cached label", () => {
    const out = formatCustom("{ICON} {t}°C {condition}", sunnyDay, loc, "MEMHIT");
    expect(out).toContain("[cuaca: cached]");
  });

  it("renders precipitation placeholders in millimetres", () => {
    const out = formatCustom("{rain}|{rain_mm}|{tp}", rainySlot, loc, "MISS");
    expect(out).toContain("[cuaca: fresh] 2.8|2.8|2.8");
  });
});

describe("renderTerminal empty forecast", () => {
  it("renders empty forecast gracefully without crash", () => {
    const out = renderTerminal(loc, []);
    expect(out).toContain("No forecast data available.");
    expect(out).toContain("Kemayoran");
    expect(out).toContain("BMKG");
  });
});

describe("renderHTML empty forecast", () => {
  it("renders empty forecast page without crash", () => {
    const out = renderHTML(loc, []);
    expect(out).toContain("No forecast data available.");
    expect(out).toContain("Kemayoran");
  });
});

describe("renderPrometheus empty forecast", () => {
  it("renders empty forecast metrics without crash", () => {
    const out = renderPrometheus(loc, []);
    expect(out).toContain("cuaca_weather_code");
    expect(out).toContain("cuaca_temperature_celsius");
    expect(out).toContain("# TYPE cuaca_temperature_celsius gauge");
  });
});
