import type { ContourElement, Point } from "../engine/openings";

export function contourToSvgPath(
  elements: ContourElement[],
  toScreen: (point: Point) => Point,
) {
  return elements.map((element) => {
    const start = toScreen(element.kind === "line"
      ? element.a
      : {
        x: element.center.x + element.radius * Math.cos(element.a1),
        y: element.center.y + element.radius * Math.sin(element.a1),
      });
    if (element.kind === "line") {
      const end = toScreen(element.b);
      return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
    }
    const end = toScreen({
      x: element.center.x + element.radius * Math.cos(element.a2),
      y: element.center.y + element.radius * Math.sin(element.a2),
    });
    const center = toScreen(element.center);
    const radius = Math.hypot(start.x - center.x, start.y - center.y);
    const largeArc = element.a2 - element.a1 > Math.PI ? 1 : 0;
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`;
  }).join(" ");
}

export function angleInSector(angle: number, start: number, end: number) {
  const tau = 2 * Math.PI;
  const normalize = (value: number) => ((value % tau) + tau) % tau;
  return normalize(angle - start) <= normalize(end - start) + 1e-9;
}
