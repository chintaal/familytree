import { toPng } from "html-to-image";

export async function deliverChart(url: string, name: string, print = false) {
  if (!print) {
    const link = document.createElement("a");
    link.download = `${name}.png`;
    link.href = url;
    link.click();
    return;
  }
  document.querySelector(".chart-print-output")?.remove();
  const output = document.createElement("section");
  output.className = "chart-print-output";
  const heading = document.createElement("h1");
  heading.textContent = name.replace(/[-_]/g, " ");
  const img = new Image();
  img.alt = heading.textContent;
  img.src = url;
  output.append(heading, img);
  document.body.append(output);
  await img.decode();
  document.body.classList.add("printing-chart");
  const cleanup = () => {
    document.body.classList.remove("printing-chart");
    output.remove();
  };
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
}

export async function exportStage(
  root: HTMLElement | null,
  name: string,
  print = false,
): Promise<void> {
  if (!root) return;
  const canvas = root.querySelector<HTMLElement>(".ft-chart-canvas");
  if (canvas) {
    canvas.dispatchEvent(new CustomEvent("ft-export-chart", { detail: { print, name } }));
    return;
  }
  const svg = root.querySelector<SVGSVGElement>("svg[data-family-chart]");
  if (!svg) throw new Error("Choose a chart with recorded people first.");
  const target = svg.parentElement ?? root;
  const bg =
    getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim() || "#fff";
  const url = await toPng(target, {
    backgroundColor: bg,
    pixelRatio: 2,
    filter: (node) => !(node instanceof HTMLElement && node.classList.contains("no-print")),
  });
  await deliverChart(url, name, print);
}

export async function exportVector(root: HTMLElement | null, name: string, tile = false) {
  if (!root) return;
  const canvas = root.querySelector<HTMLElement>(".ft-chart-canvas");
  if (canvas) {
    canvas.dispatchEvent(new CustomEvent("ft-vector-chart", { detail: { name, tile } }));
    return;
  }
  const source = root.querySelector<SVGSVGElement>("svg[data-family-chart]");
  if (!source) throw new Error("Choose a chart with recorded people first.");
  const { standaloneVector, saveVector, printTiles } = await import("./chartVector.ts");
  const svg = standaloneVector(source);
  if (tile) printTiles(svg, name);
  else saveVector(svg, name);
}
