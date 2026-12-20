// Only fixed element names, attributes and classes. All projected geometry is numeric.
const areaTypes = ["land", "water", "woods", "rocks"];
const lineTypes = ["grid", "boundaries", "ridges", "rivers", "streams", "beaches",
  "streets", "highways", "bridges", "leaders", "trails", "ferries",
  "roads", "shuttles", "walks", "flights"];
const pointTypes = ["islands", "peaks", "places", "airports", "destinations", "north"];
const labelTypes = ["region", "water", "place", "street", "note", "distance"];

function number(n) {
  if (!Number.isFinite(n) || Math.abs(n) > 15000) throw new TypeError("Invalid coordinate");
  return n;
}

function vertex([x, y]) {
  return number(x) + "," + number(y);
}

function add(parent, tag, role, attributes = {}, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  if (role) el.setAttribute("class", "geo-" + role);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  if (text !== undefined) el.textContent = text;
  if (parent) parent.append(el);
  return el;
}

function path(line) {
  return "M" + line.map(vertex).join("L");
}

function dot(parent, role, [x, y], radius) {
  add(parent, "circle", role, {cx: number(x), cy: number(y), r: radius});
}

// Offset each arrowhead along its final tangent so the airport stays visible.
function arrival(parent, line) {
  const [x, y] = line[line.length - 1];
  const [a, b] = line[line.length - 2];
  const [startX, startY] = line[0];
  const scale = Math.min(1, Math.max(0, (Math.hypot(x - startX, y - startY) - 16) / 20));
  const angle = Math.atan2(y - b, x - a) * 180 / Math.PI;
  add(parent, "path", "arrival", {
    d: "M0 0L-11 -5L-8 0L-11 5Z",
    transform: "translate(" + vertex([x, y]) + ") rotate(" + angle + ") translate(-10 0) scale(" + scale + ")"
  });
}

export function drawChart(chart) {
  const [w, h] = chart.extent;
  const svg = add(null, "svg", "chart", {
    viewBox: "0 0 " + number(w) + " " + number(h),
    role: "img", focusable: "false", "aria-label": chart.title
  });
  add(svg, "title", null, {}, chart.title);
  const names = chart.stops.map((stop, i) => (i + 1) + ". " + stop.name);
  const stopNames = new Set(chart.stops.map(stop => stop.name));
  const description = [chart.description, ...names, ...chart.labels.map(l => l.text).filter(t => !stopNames.has(t))]
    .filter(Boolean).join(" · ");
  add(svg, "desc", null, {}, description);
  const art = add(svg, "g", "art", {"aria-hidden": "true"});
  add(art, "rect", "sea", {width: w, height: h});
  for (const kind of areaTypes) {
    const rings = chart.areas[kind];
    if (rings.length) add(art, "path", kind, {d: rings.map(r => path(r) + "Z").join("")});
  }
  for (const kind of lineTypes) {
    for (const line of chart.lines[kind]) {
      if (kind === "walks" || kind === "streets") {
        add(art, "path", kind + "-edge", {d: path(line)});
      }
      add(art, "path", kind, {d: path(line)});
      if (kind === "flights") arrival(art, line);
    }
  }
  for (const turn of chart.turns) {
    add(art, "path", "arrival", {
      d: "M0 0L-12 -8L-12 8Z",
      transform: "translate(" + vertex(turn.at) + ") rotate(" + number(turn.bearing) + ")"
    });
  }
  for (const plane of chart.planes) {
    add(art, "path", "plane", {
      d: "M18 0Q16 -2.5 11 -2.5H4L-5 -15H-9L-5 -2.5H-12L-16 -7H-18L-16 0L-18 7H-16L-12 2.5H-5L-9 15H-5L4 2.5H11Q16 2.5 18 0Z",
      transform: "translate(" + vertex(plane.at) + ") rotate(" + number(plane.bearing) + ")"
    });
  }
  for (const kind of pointTypes) {
    for (const point of chart.points[kind]) {
      const transform = "translate(" + vertex(point) + ")";
      if (kind === "peaks") {
        add(art, "path", kind, {d: "M0 -10L10 7H-10Z", transform});
      } else if (kind === "north") {
        add(art, "path", kind, {d: "M0 -12L-6 10L0 6L6 10Z", transform});
      } else {
        if (kind === "destinations") dot(art, "ring", point, 11);
        dot(art, kind, point, kind === "islands" ? 3 : 7);
      }
    }
  }
  for (const label of chart.labels) {
    if (!labelTypes.includes(label.kind)) throw new TypeError("Unknown label");
    add(art, "text", "label-" + label.kind, {
      transform: "translate(" + vertex(label.at) + ") rotate(" + number(label.bearing) + ")"
    }, label.text);
  }
  chart.stops.forEach(({at: [x, y]}, i) => {
    dot(art, "stop", [x, y], 12);
    add(art, "text", "number", {x, y: y + 4.5}, String(i + 1));
  });
  return svg;
}
