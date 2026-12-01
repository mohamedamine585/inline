import { writeFileSync } from "node:fs";
import { ApproxTextMeasurer } from "@inline/core";
import { classModelToScene, type ClassModel } from "@inline/diagram-class";
import { ElkLayoutEngine } from "@inline/layout";
import { renderSvg } from "@inline/renderer-svg";

// Hardcoded model (kept for tests; the real input is now examples/*.inline.yml, see render.ts).
export const orderSystem: ClassModel = {
  title: "Order System",
  classes: [
    { name: "Customer", attributes: [{ text: "+ id: UUID" }, { text: "+ name: String" }],
      methods: [{ text: "+ placeOrder(): Order" }] },
    { name: "Premium", attributes: [{ text: "+ discount: Percent" }], methods: [] },
    { name: "Order", attributes: [{ text: "+ id: UUID" }, { text: "+ total: Money" }],
      methods: [{ text: "+ cancel(): void" }] },
    { name: "OrderLine", attributes: [{ text: "+ qty: int" }], methods: [] },
    { name: "Payable", stereotype: "interface", attributes: [],
      methods: [{ text: "+ pay(): Receipt" }] },
  ],
  relations: [
    { from: "Premium", to: "Customer", kind: "inheritance" },
    { from: "Customer", to: "Order", kind: "association", label: "places", fromMult: "1", toMult: "*" },
    { from: "Order", to: "OrderLine", kind: "composition", fromMult: "1", toMult: "1..*" },
    { from: "Order", to: "Payable", kind: "realization" },
  ],
};

const scene = await classModelToScene(orderSystem, { measurer: new ApproxTextMeasurer(), layout: new ElkLayoutEngine() });
writeFileSync("examples/out/order-system.scene.json", JSON.stringify(scene, null, 2));
writeFileSync("examples/out/order-system.svg", renderSvg(scene));
console.log(`wrote examples/out/order-system.{svg,scene.json} (${scene.width}x${scene.height})`);
