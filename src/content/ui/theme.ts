export type Theme = "light" | "dark";

function parseColor(input: string): [number, number, number] | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;

  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    const digits = hex[1]!;
    if (digits.length === 3) {
      return [
        parseInt(digits[0]! + digits[0]!, 16),
        parseInt(digits[1]! + digits[1]!, 16),
        parseInt(digits[2]! + digits[2]!, 16),
      ];
    }
    return [
      parseInt(digits.slice(0, 2), 16),
      parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16),
    ];
  }

  const rgb = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const parts = rgb[1]!.split(",").map((part) => Number.parseFloat(part.trim()));
    if (parts.length < 3 || parts.slice(0, 3).some((n) => Number.isNaN(n))) return null;
    const alpha = parts.length >= 4 ? parts[3]! : 1;
    if (alpha === 0) return null;
    return [parts[0]!, parts[1]!, parts[2]!];
  }

  return null;
}

/** Pick the overlay theme from the page's background colour. */
export function themeFor(backgroundColor: string): Theme {
  const rgb = parseColor(backgroundColor);
  if (!rgb) return "light";
  const [r, g, b] = rgb;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5 ? "dark" : "light";
}
