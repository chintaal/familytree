import type { Node } from "@xyflow/react";
import type { PersonNodeData } from "../canvas/layout.ts";

const namespace = "http://www.w3.org/2000/svg";
function element(tag: string, attrs: Record<string, string | number> = {}, text?: string) {
  const el = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Pure vector paths and selectable text; print/export is independent of the screen viewport. */
export async function canvasVector(
  nodes: Node[],
  canvas: HTMLElement,
  title: string,
): Promise<SVGSVGElement> {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const svg = document.createElementNS(namespace, "svg");
  const canvasStyle = getComputedStyle(canvas);
  for (const node of nodes) {
    const data = node.data as PersonNodeData;
    left = Math.min(left, node.position.x);
    top = Math.min(top, node.position.y);
    right = Math.max(right, node.position.x + data.nodeW);
    bottom = Math.max(bottom, node.position.y + data.nodeH);
  }
  if (!nodes.length) throw new Error("Choose a chart with at least one person.");
  svg.setAttribute(
    "viewBox",
    [left - 24, top - 24, right - left + 48, bottom - top + 48].join(" "),
  );
  svg.append(
    element("title", {}, title),
    element("rect", {
      x: left - 24,
      y: top - 24,
      width: right - left + 48,
      height: bottom - top + 48,
      fill: canvasStyle.getPropertyValue("--color-bg").trim() || "#fffefa",
    }),
  );
  for (const path of canvas.querySelectorAll<SVGPathElement>(".react-flow__edge-path")) {
    const d = path.getAttribute("d");
    if (!d) continue;
    const style = getComputedStyle(path);
    svg.append(
      element("path", {
        d,
        fill: "none",
        stroke: style.stroke,
        "stroke-width": style.strokeWidth,
        "stroke-dasharray": style.strokeDasharray,
      }),
    );
  }
  const cards = new Map(
    Array.from(canvas.querySelectorAll<HTMLElement>(".rf-card"), (card) => [
      card.closest<HTMLElement>(".react-flow__node")?.dataset.id,
      card,
    ]),
  );
  const portraits = new Map(
    Array.from(canvas.querySelectorAll<HTMLImageElement>(".rf-card__portrait"), (img) => [
      img.closest<HTMLElement>(".react-flow__node")?.dataset.id,
      img,
    ]),
  );
  for (const [i, node] of nodes.entries()) {
    const data = node.data as PersonNodeData;
    const card = cards.get(node.id);
    const cardStyle = card && getComputedStyle(card);
    const name = card?.querySelector(".rf-card__name");
    const nameStyle = name && getComputedStyle(name);
    const pill = canvas.dataset.nodeShape === "pill";
    const padding = pill ? Math.round(data.nodeW * 0.12) : 14;
    const radius = cardStyle ? Number.parseFloat(cardStyle.borderTopLeftRadius) : 16;
    const g = element("g", {
      transform: `translate(${node.position.x},${node.position.y})`,
      "font-family": nameStyle?.fontFamily || "sans-serif",
    });
    const clip = element("clipPath", { id: "person-" + i });
    clip.append(
      element("rect", {
        x: padding,
        y: 4,
        width: data.nodeW - padding * 2,
        height: data.nodeH - 8,
      }),
    );
    const text = element("g", { "clip-path": `url(#person-${i})` });
    const portrait = portraits.get(node.id);
    let nameX = padding;
    if (portrait && data.portraitUrl) {
      await portrait.decode().catch(() => undefined);
      if (portrait.naturalWidth && portrait.naturalHeight) {
        // Embed the selected crop so the downloaded chart also works away from the archive.
        const thumb = document.createElement("canvas");
        thumb.width = thumb.height = 88;
        const ctx = thumb.getContext("2d");
        if (ctx) {
          const side = Math.min(portrait.naturalWidth, portrait.naturalHeight);
          ctx.beginPath();
          ctx.arc(44, 44, 44, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(
            portrait,
            (portrait.naturalWidth - side) / 2,
            (portrait.naturalHeight - side) / 2,
            side,
            side,
            0,
            0,
            88,
            88,
          );
          text.append(
            element("image", {
              x: padding,
              y: 7,
              width: 36,
              height: 36,
              href: thumb.toDataURL("image/png"),
            }),
          );
          nameX = padding + 44;
        }
      }
    }
    text.append(
      element(
        "text",
        {
          x: nameX,
          y: 30,
          "font-size": 16,
          "font-weight": 600,
          fill: nameStyle?.color || "#183c29",
        },
        data.name,
      ),
    );
    const detail = [data.showSubtitle ? data.sub : null, data.showDates ? data.dob : null].filter(
      Boolean,
    );
    detail.forEach((s, j) =>
      text.append(
        element(
          "text",
          {
            x: padding,
            y: 51 + j * 17,
            "font-size": 12,
            fill: canvasStyle.getPropertyValue("--color-muted").trim() || "#43564b",
          },
          String(s),
        ),
      ),
    );
    g.append(
      element("title", {}, data.name),
      element("rect", {
        width: data.nodeW,
        height: data.nodeH,
        rx: Math.min(radius, data.nodeH / 2, data.nodeW / 2),
        fill: cardStyle?.backgroundColor || "#f5f7ef",
        stroke: cardStyle?.borderTopColor || "#77947b",
        "stroke-width": cardStyle?.borderTopWidth || 1,
      }),
      clip,
      text,
    );
    svg.append(g);
  }
  return svg;
}

export function standaloneVector(source: SVGSVGElement): SVGSVGElement {
  const svg = source.cloneNode(true) as SVGSVGElement;
  const original = [source, ...source.querySelectorAll("*")],
    copy = [svg, ...svg.querySelectorAll("*")];
  original.forEach((el, i) => {
    const style = getComputedStyle(el);
    for (const prop of [
      "fill",
      "stroke",
      "stroke-width",
      "font-family",
      "font-size",
      "font-weight",
      "color",
    ])
      copy[i].setAttribute(prop, style.getPropertyValue(prop));
    copy[i].removeAttribute("tabindex");
    copy[i].removeAttribute("role");
  });
  svg.removeAttribute("style");
  svg.removeAttribute("height");
  svg.removeAttribute("width");
  return svg;
}

export function saveVector(svg: SVGSVGElement, name: string) {
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".svg";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printTiles(svg: SVGSVGElement, name: string) {
  const [left, top, width, height] = (svg.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .map(Number);
  if (!width || !height) throw new Error("This chart has no printable area.");
  const cols = Math.ceil(width / 1000),
    rows = Math.ceil(height / 720);
  const output = document.createElement("section");
  output.className = "chart-print-output tile-print-output";
  const template = document.createElementNS(namespace, "svg");
  const content = element("g", { id: "print-chart-content" });
  content.append(...Array.from(svg.childNodes));
  template.append(content);
  template.setAttribute("width", "0");
  template.setAttribute("height", "0");
  template.style.position = "absolute";
  output.append(template);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const sheet = document.createElement("section");
      sheet.className = "chart-sheet";
      const heading = document.createElement("h1");
      heading.textContent = name.replace(/[-_]/g, " ");
      const map = document.createElementNS(namespace, "svg");
      map.setAttribute(
        "viewBox",
        [left + x * 1000, top + y * 720, Math.min(width, 1000), Math.min(height, 720)].join(" "),
      );
      map.append(element("use", { href: "#print-chart-content" }));
      const footer = document.createElement("p");
      footer.textContent = `Row ${y + 1} of ${rows} · Column ${x + 1} of ${cols} · Page ${y * cols + x + 1} of ${rows * cols}`;
      sheet.append(heading, map, footer);
      output.append(sheet);
    }
  document.querySelector(".chart-print-output")?.remove();
  document.body.append(output);
  document.body.classList.add("printing-chart", "printing-tiles");
  const cleanup = () => {
    output.remove();
    document.body.classList.remove("printing-chart", "printing-tiles");
  };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
}
